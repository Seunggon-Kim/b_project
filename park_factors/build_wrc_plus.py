# -*- coding: utf-8 -*-
"""
COMPLETE builder for wrc_plus_comparison + weighted_pf_by_batter_season.
Rebuilds wOBA/wRAA (kbo_official_batter_stats + kbo_woba_weights_by_season) AND park-factor fields
(self_park_factor + play_by_play). Replaces the missing original builder so re-runs pick up new batting lines
AND new PBP. Formulas reverse-engineered exactly (wOBA verified to 1e-5).
  wOBA = (wBB*BB + wHBP*HBP + w1B*1B + w2B*2B + w3B*3B + wHR*HR)/(AB+BB+SF+HBP)   [BB incl IBB; 1B=H-2B-3B-HR]
  wRAA = (wOBA - lg_wOBA)/wOBA_scale * PA
  wRC  = K + (2 - PF)*100 ,  K = (wraa_per_pa / L[season])*100   (L = season run constant, derived from prior rows)
"""
import sqlite3, statistics
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "data_collection"))
from kbo_season import last_season  # noqa: E402
# DB 경로: 환경변수 KBO_DB 우선, 없으면 저장소 기준 상대경로.
# EC2 절대경로는 Windows 와 GitHub Actions 러너에서 동작하지 않습니다.
DB = os.environ.get("KBO_DB") or str(
    Path(__file__).resolve().parent.parent / "database" / "kbo_stats.db"
)
con=sqlite3.connect(DB); con.row_factory=sqlite3.Row; cur=con.cursor()
# 2008~2014 PBP 를 되채운 뒤로 2008년까지 봅니다(2026-08-29).
# 마지막 시즌은 한국 날짜의 올해입니다(data_collection/kbo_season.py).
# 2026 으로 박아 두면 2027 wRC+ 가 영영 안 생깁니다(2026-10-05 검토).
# 가중치가 없는 해(아직 경기 전)는 아래에서 건너뛰어 줄이 생기지 않습니다.
YEARS=list(range(2008, last_season()+1)); YSTR=[str(y) for y in YEARS]; WRC_MIN_PA=50

def stadium_full(short, season):
    if short in ('대전','한밭'): return '대전 한화생명 볼파크' if season>=2025 else '대전 한밭야구장'
    # PBP 구장 약칭을 정식 이름으로 바꿉니다.
    #
    # **빠진 이름이 있었습니다.** 한화 홈인 '한밭' 과 KIA 의 2013년까지
    # 홈인 '무등' 이 없었습니다. 그래서 그 구장의 타석이 가중 파크팩터
    # 계산에서 통째로 빠졌습니다. 군산·제주도 없었습니다.
    #
    # '광주' 는 2014년에 문을 연 챔피언스 필드입니다. 그 전 광주 경기는
    # 무등야구장이고 PBP 약칭도 '무등' 으로 따로 있습니다.
    return {'잠실':'서울종합운동장 야구장','사직':'사직야구장',
            '광주':'광주-KIA 챔피언스 필드','무등':'무등야구장',
            '문학':'인천 SSG 랜더스필드','수원':'케이티위즈파크',
            '고척':'고척스카이돔','목동':'목동야구장',
            '대구':'대구 삼성 라이온즈파크','시민':'대구시민운동장 야구장',
            '창원':'창원NC파크','마산':'마산종합운동장 야구장',
            '한밭':'대전 한밭야구장',
            '대전':'대전 한화생명 볼파크' if season>=2025 else '대전 한밭야구장',
            '울산':'울산문수야구장','청주':'청주야구장','포항':'포항야구장',
            '군산':'군산월명야구장','제주':'제주야구장'}.get(short, None)

self_pf={}
for r in cur.execute("SELECT season,stadium,run_pf,hr_pf,slg_pf FROM self_park_factor"):
    self_pf[(r['season'],r['stadium'])]=(r['run_pf'],r['hr_pf'],r['slg_pf'])
def pf_of(season,full,idx):
    v=self_pf.get((season,full)); return float(v[idx]) if v else 1000.0

W={r['season']:r for r in cur.execute("SELECT season,wOBA_scale,fg_w1B,fg_w2B,fg_w3B,fg_wHR,fg_wBB,fg_wHBP FROM kbo_woba_weights_by_season")}

# 팀별 홈구장입니다.
#
# 전에는 `team_stadium_by_season` 표만 읽었습니다. 그 표에 **2015년
# 이후만 있어서** 2008~2014 선수 918명 전원이 홈구장을 못 찾고 파크팩터
# 1000(중립)으로 계산됐습니다. 그 기간 wRC+ 에 구장 보정이 아예 들어가지
# 않았다는 뜻입니다.
#
# 이제 파크팩터 계산기와 같은 규칙(`team_park`)으로 정합니다. 판정이 한
# 곳에만 있어야 두 값이 어긋나지 않습니다. 표에 있는 값은 그대로 두고
# 빠진 시즌만 규칙으로 채웁니다.
from importlib import import_module as _im
_pf=_im('park_factors.compute_self_park_factors') if __package__ else None

def _team_park(team, season):
    """`compute_self_park_factors.team_park` 와 같은 규칙입니다."""
    if team in ('LG','두산','OB'): return '서울종합운동장 야구장'
    if team in ('KIA','HT'): return '광주-KIA 챔피언스 필드' if season>=2014 else '무등야구장'
    if team in ('KT','kt'): return '케이티위즈파크'
    if team in ('롯데','LT'): return '사직야구장'
    if team in ('SSG','SK'): return '인천 SSG 랜더스필드'
    if team in ('키움','넥센','히어로즈','우리','서울','WO'):
        return '고척스카이돔' if season>=2016 else '목동야구장'
    if team in ('NC',): return '창원NC파크' if season>=2019 else '마산종합운동장 야구장'
    if team in ('삼성','SS'): return '대구 삼성 라이온즈파크' if season>=2016 else '대구시민운동장 야구장'
    if team in ('한화','HH'): return '대전 한화생명 볼파크' if season>=2025 else '대전 한밭야구장'
    return None

latest=max(YEARS)
src=cur.execute("SELECT MAX(season) FROM team_stadium_by_season WHERE season < ?", (latest,)).fetchone()[0]
cur.execute("DELETE FROM team_stadium_by_season WHERE season=?", (latest,))
cur.execute("INSERT INTO team_stadium_by_season (player_team,season,stadium) SELECT player_team,?,stadium FROM team_stadium_by_season WHERE season=?", (latest,src))

# 표에 없는 (팀, 시즌)을 규칙으로 채웁니다.
_have={(r['player_team'],r['season']) for r in cur.execute("SELECT player_team,season FROM team_stadium_by_season")}
_add=[]
for _r in cur.execute("SELECT DISTINCT player_team, season FROM kbo_official_batter_stats WHERE season BETWEEN ? AND ?", (min(YEARS), max(YEARS))):
    _k=(_r['player_team'], _r['season'])
    if _k in _have: continue
    _p=_team_park(_r['player_team'], _r['season'])
    if _p: _add.append((_r['player_team'], _r['season'], _p))
if _add:
    cur.executemany("INSERT INTO team_stadium_by_season (player_team,season,stadium) VALUES (?,?,?)", _add)
    print(f"  team_stadium_by_season 에 {len(_add)}행 채움(규칙 기준)")

TEAM_PARK={(r['player_team'],r['season']):r['stadium'] for r in cur.execute("SELECT player_team,season,stadium FROM team_stadium_by_season")}

# 시즌 득점 상수 L 입니다. FanGraphs wRC+ 식의 리그 득점/타석입니다.
#
# 전에는 **이미 있는 `wrc_plus_comparison` 행에서 역산**했습니다
# (L = wraa_per_pa*100/K). 그 방식에는 두 가지 문제가 있었습니다.
#
#   1. 표에 없던 시즌은 만들 수 없습니다. 닭과 달걀입니다. 2008~2014
#      PBP 를 되채웠는데도 wRC+ 는 2015년부터였던 까닭입니다.
#   2. 값이 지난 실행에 묶입니다. 시즌이 진행 중이면 경기가 늘어도 L 은
#      그대로라 2026 이 6.9%, 2025 가 2.4% 어긋나 있었습니다.
#
# PBP 로 바로 셉니다. wOBA 가중치와 RE24 도 PBP 를 쓰므로 원천이 하나로
# 모입니다. 공식 기록으로 잰 값과 2015~2024 에서 ±0.05% 안에 듭니다.
#
# **득점은 모든 행에서, 타석은 타석 결과가 있는 행에서** 셉니다. 득점에
# 타석 필터를 걸면 도루·폭투·보크로 나는 득점이 빠져 L 이 2% 낮아집니다.
_runs={r['s']:r['v'] for r in cur.execute("""
    SELECT CAST(p.game_date AS INT)/10000 s, SUM(COALESCE(p.runs_scored,0)) v
      FROM play_by_play p JOIN games g ON g.game_id = p.gameID
     WHERE g.game_type='정규시즌'
       AND g.game_id NOT IN (SELECT game_id FROM truncated_games)
     GROUP BY s""")}
_pas={r['s']:r['v'] for r in cur.execute("""
    SELECT CAST(p.game_date AS INT)/10000 s,
           COUNT(DISTINCT p.gameID||'_'||p.pa_number) v
      FROM play_by_play p JOIN games g ON g.game_id = p.gameID
     WHERE g.game_type='정규시즌'
       AND g.game_id NOT IN (SELECT game_id FROM truncated_games)
       AND p.pa_result IS NOT NULL AND p.pa_result<>'' GROUP BY s""")}
L={s:_runs[s]/_pas[s] for s in _runs if _pas.get(s)}
print("season L:", {s:round(L[s],5) for s in sorted(L) if s in YEARS})

# 희생플라이가 빈 줄은 분모가 NULL 이라 SUM 에서 저절로 빠지는데 분자의 안타·홈런은
# 남습니다. 2017 이 그래서 .413(실제 .353)이었습니다. 줄을 통째로 뺍니다.
LGW={}
for r in cur.execute("""SELECT season, SUM(base_on_balls) bb, SUM(hit_by_pitch) hbp,
        SUM(single-double-triple-home_run) one, SUM(double) d2, SUM(triple) d3, SUM(home_run) hr,
        SUM(at_bat+base_on_balls+sacrifice_fly+hit_by_pitch) den FROM kbo_official_batter_stats
        WHERE at_bat+base_on_balls+sacrifice_fly+hit_by_pitch IS NOT NULL GROUP BY season"""):
    w=W.get(r['season'])
    if w and r['den']:
        LGW[r['season']]=(w['fg_wBB']*r['bb']+w['fg_wHBP']*r['hbp']+w['fg_w1B']*r['one']+w['fg_w2B']*r['d2']+w['fg_w3B']*r['d3']+w['fg_wHR']*r['hr'])/r['den']

PA={}
# 시즌은 game_date 에서 뽑고 포스트시즌은 games.game_type 으로 거릅니다.
#
# 전에는 gameID 앞 네 자리를 썼습니다. 포스트시즌은 그 자리에 연도 대신
# 시리즈 코드가 들어가(3333·4444·5555·7777) '3333' 시즌이 되어 저절로
# 빠졌는데, 정규시즌인 6666(순위결정전)까지 함께 빠졌습니다.
#
# wRC+ 는 정규시즌 기준 지표라 포스트시즌 타석이 들어가면 안 됩니다.
# 2008~2014 를 되채우면 포스트시즌 103경기가 더 들어오므로 명시적으로
# 거릅니다.
q=f"""SELECT p.batter_ID bid, CAST(p.game_date AS INT)/10000 season, p.stadium stadium,
       COUNT(DISTINCT p.gameID||'_'||p.pa_number) pa
       FROM play_by_play p JOIN games g ON g.game_id = p.gameID
       WHERE g.game_type='정규시즌'
         AND g.game_id NOT IN (SELECT game_id FROM truncated_games)
         AND CAST(p.game_date AS INT)/10000 IN ({",".join("%d"%y for y in YEARS)})
       GROUP BY p.batter_ID, season, p.stadium"""
for r in cur.execute(q):
    try: PA.setdefault((int(r['bid']),r['season']),[]).append((r['stadium'],r['pa']))
    except (TypeError,ValueError): continue

for t in ('wrc_plus_comparison','weighted_pf_by_batter_season'):
    cur.execute(f"DROP TABLE IF EXISTS {t}_bak"); cur.execute(f"CREATE TABLE {t}_bak AS SELECT * FROM {t}")
print("rolling backup -> *_bak")
cur.execute("DELETE FROM wrc_plus_comparison"); cur.execute("DELETE FROM weighted_pf_by_batter_season")

wrc_rows=[]; wpf_rows=[]
for b in cur.execute("""SELECT player_id,season,player_team,plate_appearance pa,at_bat ab,single h,double d2,triple d3,
        home_run hr,base_on_balls bb,intentional_base_on_balls ibb,hit_by_pitch hbp,sacrifice_fly sf
        FROM kbo_official_batter_stats WHERE plate_appearance>=1""").fetchall():
    season=b['season']; w=W.get(season); Ls=L.get(season); lgw=LGW.get(season)
    if not w or Ls is None or lgw is None: continue
    try: bid=int(b['player_id'])
    except (TypeError,ValueError): continue
    home=TEAM_PARK.get((b['player_team'],season)); dist=PA.get((bid,season),[])
    def wpf(idx):
        num=den=0
        for short,pa in dist: num+=pa*pf_of(season,stadium_full(short,season),idx); den+=pa
        return num/den if den else 1000.0
    wrun,whr,wslg=wpf(0),wpf(1),wpf(2)
    hrun=pf_of(season,home,0) if home else 1000.0; hhr=pf_of(season,home,1) if home else 1000.0; hslg=pf_of(season,home,2) if home else 1000.0
    home_pa=sum(pa for short,pa in dist if stadium_full(short,season)==home) if home else 0
    n_pa=b['pa']; rdiff=wrun-hrun
    wpf_rows.append((bid,season,n_pa,wrun,whr,wslg,home,home_pa,hrun,hhr,hslg,
                     round(home_pa/n_pa*100,1) if n_pa else 0, rdiff,
                     round(rdiff/hrun*100,2) if hrun else None, round((whr-hhr)/hhr*100,2) if hhr else None))
    if b['pa']<WRC_MIN_PA: continue
    one=b['h']-b['d2']-b['d3']-b['hr']; obp_den=b['ab']+b['bb']+b['sf']+b['hbp']
    if obp_den<=0: continue
    woba=(w['fg_wBB']*b['bb']+w['fg_wHBP']*b['hbp']+w['fg_w1B']*one+w['fg_w2B']*b['d2']+w['fg_w3B']*b['d3']+w['fg_wHR']*b['hr'])/obp_den
    wraa=(woba-lgw)/w['wOBA_scale']*b['pa']
    K=(wraa/b['pa'])/Ls*100.0
    pf_home=hrun; pf_half=(hrun+1000.0)/2.0; pf_weighted=wrun
    wrc_rows.append((bid,season,b['pa'],obp_den,woba,lgw,w['wOBA_scale'],wraa,hrun,wrun,pf_home,pf_half,pf_weighted,
                     K+(2.0-pf_home/1000.0)*100.0,K+(2.0-pf_half/1000.0)*100.0,K+(2.0-pf_weighted/1000.0)*100.0))

cur.executemany("""INSERT INTO weighted_pf_by_batter_season
    (batter_ID,season,n_PA,wpf_run,wpf_hr,wpf_slg,home_stadium,home_pa_n,home_run_pf,home_hr_pf,home_slg_pf,
     home_share,run_pf_diff,run_pf_diff_pct,hr_pf_diff_pct) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", wpf_rows)
cur.executemany("""INSERT INTO wrc_plus_comparison
    (batter_ID,season,PA,OBP_denom,wOBA,lg_wOBA,wOBA_scale,wRAA_FG,home_run_pf,wpf_run,pf_home,pf_half,pf_weighted,
     wRC_home,wRC_half,wRC_weighted) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""", wrc_rows)

cur.execute("DROP VIEW IF EXISTS v_stadium_pf")
cur.execute("""CREATE VIEW v_stadium_pf AS SELECT spf.season, spf.stadium AS stadium_full, sd.stadium_id, sd.primary_team,
    spf.run_pf, spf.single_pf, spf.double_pf, spf.triple_pf, spf.hr_pf, spf.slg_pf
    FROM self_park_factor spf LEFT JOIN stadium_dim sd ON spf.stadium = sd.full_name""")
# v_batter_wrc_plus 는 옛 EC2 DB 에만 있던 편의용 뷰입니다. 정의가 어디에도
# 남아 있지 않고(덤프·D1·저장소 모두), D1 에는 뷰가 하나도 없으며 화면도
# 뷰를 읽지 않습니다. 없으면 그냥 넘어갑니다. 예전에는 여기서
# `None[0]` 로 죽어 commit 전에 전부 되돌아갔습니다.
_vb=cur.execute("SELECT sql FROM sqlite_master WHERE name='v_batter_wrc_plus'").fetchone()
if _vb and _vb[0]:
    cur.execute("DROP VIEW IF EXISTS v_batter_wrc_plus")
    cur.execute(_vb[0].replace("JOIN statiz_park_factor pf","JOIN self_park_factor pf"))
else:
    print("  v_batter_wrc_plus 뷰가 없어 건너뜁니다(정의가 남아 있지 않습니다).")
con.commit()
print(f"built wrc={len(wrc_rows)}, weighted_pf={len(wpf_rows)}; team_stadium {latest}<-{src}")

print("\n=== validation NEW vs OLD(backup): mean wRC_half, mean wOBA delta, counts ===")
for r in cur.execute("""SELECT a.season, COUNT(*) n_new, ROUND(AVG(a.wRC_half),2) wrc_new,
    (SELECT ROUND(AVG(wRC_half),2) FROM wrc_plus_comparison_bak z WHERE z.season=a.season) wrc_old,
    (SELECT COUNT(*) FROM wrc_plus_comparison_bak z WHERE z.season=a.season) n_old,
    ROUND(AVG(a.wOBA-(SELECT b.wOBA FROM wrc_plus_comparison_bak b WHERE b.batter_ID=a.batter_ID AND b.season=a.season)),5) dwoba
    FROM wrc_plus_comparison a GROUP BY a.season ORDER BY a.season"""):
    print("  ", dict(r))
print("nulls:", cur.execute("SELECT COUNT(*) FROM wrc_plus_comparison WHERE wRC_half IS NULL").fetchone()[0])
print(f"{latest} sample (top wRC_half):")
for r in cur.execute("SELECT batter_ID, ROUND(wOBA,3) woba, PA, home_run_pf, ROUND(wRC_half,1) wrc FROM wrc_plus_comparison WHERE season=? ORDER BY wRC_half DESC LIMIT 5", (latest,)):
    print("   ", dict(r))
con.close()
