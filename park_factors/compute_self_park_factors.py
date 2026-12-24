# -*- coding: utf-8 -*-
"""
Compute self KBO park factors (2008-this year) from play_by_play and load into self_park_factor.
- Engine: FanGraphs operational form PF = 1000 * 10H/(9R+H)  (T=10, un-halved), Statiz convention.
- run_pf: per-game runs (home vs road). Components (1B/2B/3B/HR/SLG): per IN-PLAY PA.
- 3-year trailing window per season (forward-filled for earliest cohort; park-opening years use 1-2y).
- Smoothing X frozen (calibrated once vs Statiz 2025; the pipeline does NOT read Statiz at runtime).
Re-run safe: rebuilds self_park_factor from scratch each run (latest PBP -> updated current season).
"""
import sqlite3, datetime
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "data_collection"))
from kbo_season import last_season  # noqa: E402
sys.path.insert(0, str(Path(__file__).resolve().parent))
# 구장 이름·세 시즌 창·식은 FIP 파크팩터와 함께 쓰는 park_rules.py 에 있습니다.
from park_rules import ALL_TEAMS, park_full, ratio, team_park, window  # noqa: E402
# DB 경로: 환경변수 KBO_DB 우선, 없으면 저장소 기준 상대경로.
# EC2 절대경로는 Windows 와 GitHub Actions 러너에서 동작하지 않습니다.
DB = os.environ.get("KBO_DB") or str(
    Path(__file__).resolve().parent.parent / "database" / "kbo_stats.db"
)
con = sqlite3.connect(DB); con.row_factory = sqlite3.Row; cur = con.cursor()

# 2008~2014 PBP 를 되채운 뒤로 여기까지 볼 수 있습니다(2026-08-29).
# 마지막 시즌은 한국 날짜의 올해입니다(data_collection/kbo_season.py).
# 2026 으로 박아 두면 2027 파크팩터가 영영 안 생기고, 그러면 2027 wRC+ 도
# 중립(1000)으로 계산됩니다(2026-10-05 검토). 아직 경기가 없는 해는 줄이
# 생기지 않습니다(compute_year 가 그해 홈 경기가 없는 구장을 건너뜀).
# 창(window_for)은 앞이 모자랄 때만 뒤로 채우므로 기존 시즌 값은 그대로입니다.
FIRST_SEASON, LAST_SEASON = 2008, last_season()
VALID_YEARS = list(range(FIRST_SEASON, LAST_SEASON + 1))
# smoothing toward neutral 1000: Final = 1000 - (1000-raw)*X.  Calibrated once vs Statiz 2025 (run MAE~19).
X = {'run': 1.0, 'b1': 0.44, 'b2': 0.60, 'b3': 0.62, 'hr': 0.72, 'slg': 0.40}
COL = {'run':'run_pf','b1':'single_pf','b2':'double_pf','b3':'triple_pf','hr':'hr_pf','slg':'slg_pf'}
METRICS = ['run','b1','b2','b3','hr','slg']
def load_games(years):
    # 시즌은 game_date 에서 뽑습니다. **gameID 앞 네 자리를 쓰면 안 됩니다.**
    # 포스트시즌은 그 자리에 연도 대신 시리즈 코드가 들어가(3333·4444·
    # 5555·7777) '3333' 시즌이 되어 결과에서 빠집니다. 그동안은 그 사고가
    # 우연히 포스트시즌을 걸러 주고 있었지만, 정규시즌인 6666(순위결정전)
    # 까지 함께 버리고 있었습니다.
    #
    # 이제 game_date 로 시즌을 정하고 games.game_type 으로 포스트시즌을
    # 명시적으로 거릅니다. 파크팩터는 정규시즌 기준 지표입니다.
    ylist = ",".join("%d" % y for y in years)
    q = f"""SELECT p.gameID gameID, MAX(p.home) home, MAX(p.away) away,
            MAX(p.stadium) stadium,
            CAST(MAX(p.game_date) AS INT)/10000 season, SUM(p.runs_scored) total_runs,
            SUM(CASE WHEN p.pa_result IN ('안타','내야안타','번트 안타') THEN 1 ELSE 0 END) b1,
            SUM(CASE WHEN p.pa_result='2루타' THEN 1 ELSE 0 END) b2,
            SUM(CASE WHEN p.pa_result='3루타' THEN 1 ELSE 0 END) b3,
            SUM(CASE WHEN p.pa_result='홈런' THEN 1 ELSE 0 END) hr,
            SUM(CASE WHEN p.pa_result IS NOT NULL AND p.pa_result NOT IN
                ('삼진','볼넷','몸에 맞는 볼','자동 고의4구','고의4구','낫아웃 출루') THEN 1 ELSE 0 END) inplay
            FROM play_by_play p JOIN games g ON g.game_id = p.gameID
            WHERE g.game_type='정규시즌'
              -- 잘린 경기는 뺍니다. 네이버 PBP 가 도중에 끊긴 것이
              -- 2008~2013 에 105경기 있습니다(다시 받아도 같습니다).
              -- 그대로 두면 그 구장의 득점이 실제보다 적게 잡힙니다.
              AND g.game_id NOT IN (SELECT game_id FROM truncated_games)
              AND CAST(p.game_date AS INT)/10000 IN ({ylist})
            GROUP BY p.gameID"""
    games = []
    for r in cur.execute(q):
        g = dict(r); g['stadium_full'] = park_full(g['home'], g['stadium'], g['season'])
        g['tb'] = g['b1'] + 2*g['b2'] + 3*g['b3'] + 4*g['hr']; games.append(g)
    return games

ALLG = load_games(VALID_YEARS)

def window_for(Y):
    return window(Y, FIRST_SEASON, LAST_SEASON)

def rawpf(hn, hd, rn, rd):
    pf = ratio(hn / hd, rn / rd) if hd and rd else None
    return None if pf is None else 1000.0 * pf

def regress(raw, m): return None if raw is None else 1000.0 - (1000.0 - raw)*X[m]

def compute_year(Y):
    win = set(window_for(Y)); wg = [g for g in ALLG if g['season'] in win]
    parks = sorted({g['stadium_full'] for g in wg if g['stadium_full']})
    out = {}
    for p in parks:
        teams = {t for t in ALL_TEAMS for s in win if team_park(t, s) == p}
        home = [g for g in wg if g['stadium_full'] == p]
        S = {g['season'] for g in home}
        if Y not in S: continue
        road = [g for g in wg if g['away'] in teams and g['stadium_full'] != p and g['season'] in S]
        if not home or not road: continue
        run = rawpf(sum(g['total_runs'] for g in home), len(home), sum(g['total_runs'] for g in road), len(road))
        hin = sum(g['inplay'] for g in home); rin = sum(g['inplay'] for g in road)
        comp = {k: rawpf(sum(g[k] for g in home), hin, sum(g[k] for g in road), rin) for k in ('b1','b2','b3','hr','tb')}
        out[p] = {'yrs': len(S), 'win': sorted(S), 'games_Y': sum(1 for g in home if g['season']==Y),
                  'run': run, 'b1': comp['b1'], 'b2': comp['b2'], 'b3': comp['b3'], 'hr': comp['hr'], 'slg': comp['tb']}
    return out

now = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
cur.execute("DROP TABLE IF EXISTS self_park_factor")
cur.execute("""CREATE TABLE self_park_factor (
  season INTEGER, stadium TEXT, games INTEGER,
  run_pf INTEGER, single_pf INTEGER, double_pf INTEGER, triple_pf INTEGER, hr_pf INTEGER, slg_pf INTEGER,
  source TEXT DEFAULT 'self_pbp_3y', captured_at TEXT, yrs INTEGER, window TEXT,
  PRIMARY KEY (season, stadium) )""")
rows = []
for Y in VALID_YEARS:
    for p, d in sorted(compute_year(Y).items()):
        fin = {COL[m]: (None if d[m] is None else int(round(regress(d[m], m)))) for m in METRICS}
        rows.append((Y, p, d['games_Y'], fin['run_pf'], fin['single_pf'], fin['double_pf'], fin['triple_pf'],
                     fin['hr_pf'], fin['slg_pf'], 'self_pbp_3y', now, d['yrs'], ",".join(map(str, d['win']))))
cur.executemany("""INSERT INTO self_park_factor
  (season,stadium,games,run_pf,single_pf,double_pf,triple_pf,hr_pf,slg_pf,source,captured_at,yrs,window)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)""", rows)
con.commit()
print(f"[compute_self_park_factors] inserted {len(rows)} rows ({now})")
for r in cur.execute("SELECT season, COUNT(*) n FROM self_park_factor GROUP BY season ORDER BY season"):
    print(f"  {r['season']}: {r['n']} parks")
print(f"  {LAST_SEASON}:", [(r['stadium'], r['run_pf']) for r in cur.execute("SELECT stadium, run_pf FROM self_park_factor WHERE season=? ORDER BY run_pf", (LAST_SEASON,))])
con.close()
