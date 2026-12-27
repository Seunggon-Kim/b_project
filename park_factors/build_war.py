# -*- coding: utf-8 -*-
"""수비 제외 WAR 표를 만듭니다(batter_war_season, pitcher_war_season, war_constants, player_war_team_season).

주간 작업에서 RE24 다음에 돕니다. 앞 단계가 만든 wOBA 가중치·타자 구장 보정·RE24 를
읽고, 역할·수비 이닝·승리 확률은 play_by_play 에서 셉니다.
설계: docs/superpowers/specs/2026-12-24-war-design.md

    py park_factors/build_war.py            # 미리보기
    py park_factors/build_war.py --write    # 반영

계산이 실패하거나 검사(check)를 통과하지 못하면 아무것도 쓰지 않고 1 로 끝냅니다.
"""
import collections
import os
import sqlite3
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
for _p in (HERE, HERE.parent / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import fip_park_factor as fpf  # noqa: E402
import team_war as tw  # noqa: E402
import war_formula as wf  # noqa: E402
import win_expectancy as we  # noqa: E402
from kbo_season import last_season  # noqa: E402
from park_rules import park_full  # noqa: E402

DB = os.environ.get("KBO_DB") or str(HERE.parent / "database" / "kbo_stats.db")
FIRST_SEASON = 2008

STRIKEOUTS = {"삼진", "낫아웃 출루", "낫아웃 다른 주자 수비"}
INTENTIONAL = {"고의4구", "자동 고의4구"}
FREE_BASES = {"볼넷", "몸에 맞는 볼"}
PLAIN_OUTS = {"필드 아웃", "포스 아웃"}
DOUBLE_PLAY = "병살타"

# 저장 전 검사 기준입니다(설계 6-1).
MAX_SUM_GAP = 0.1
MAX_FIELD_GAP = 0.005
MAX_PIT_CORR = 0.003

BAT_COLS = ("season", "player_id", "pa", "bat", "sb_runs", "gdp_runs", "pos", "lg", "rep", "pf", "war")
PIT_COLS = ("season", "player_id", "ip_sp", "ip_rp", "fipr9", "pf", "gmli", "war_sp", "war_rp", "war")
CONST_COLS = ("season", "games", "rpw", "lg_ra9", "fip_const", "run_cs", "run_gdp",
              "bat_wins", "pit_wins", "pit_corr")

DDL = (
    """CREATE TABLE IF NOT EXISTS batter_war_season (
        season INTEGER NOT NULL, player_id INTEGER NOT NULL, pa INTEGER NOT NULL,
        bat REAL NOT NULL, sb_runs REAL NOT NULL, gdp_runs REAL NOT NULL, pos REAL NOT NULL,
        lg REAL NOT NULL, rep REAL NOT NULL, pf REAL NOT NULL, war REAL NOT NULL,
        PRIMARY KEY (season, player_id))""",
    """CREATE TABLE IF NOT EXISTS pitcher_war_season (
        season INTEGER NOT NULL, player_id INTEGER NOT NULL, ip_sp REAL NOT NULL, ip_rp REAL NOT NULL,
        fipr9 REAL NOT NULL, pf REAL NOT NULL, gmli REAL, war_sp REAL NOT NULL, war_rp REAL NOT NULL,
        war REAL NOT NULL, PRIMARY KEY (season, player_id))""",
    """CREATE TABLE IF NOT EXISTS war_constants (
        season INTEGER NOT NULL PRIMARY KEY, games INTEGER NOT NULL, rpw REAL NOT NULL,
        lg_ra9 REAL NOT NULL, fip_const REAL NOT NULL, run_cs REAL NOT NULL, run_gdp REAL NOT NULL,
        bat_wins REAL NOT NULL, pit_wins REAL NOT NULL, pit_corr REAL NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS player_war_team_season (
        season INTEGER NOT NULL, player_id INTEGER NOT NULL, team_id TEXT NOT NULL, war REAL NOT NULL,
        PRIMARY KEY (season, player_id, team_id))""",
)


def innings_to_outs(text):
    """'123 2/3' 이나 '2/3' 을 아웃 수로 바꿉니다."""
    outs = 0
    for t in str(text or "0").split():
        outs += int(t.split("/")[0]) if "/" in t else round(float(t) * 3)
    return outs


# ------------------------------------------------------------ 문자중계

# 순위결정전(6666)은 개인 기록에 들어가지 않아 뺍니다. 시즌은 games.season 입니다.
PBP_SQL = """
SELECT p.gameID, p.inning, p.inning_topbot, p.pa_number, p.outs,
       COALESCE(p.on_1b_id, 0) > 0, COALESCE(p.on_2b_id, 0) > 0, COALESCE(p.on_3b_id, 0) > 0,
       p.score_away, p.score_home, COALESCE(p.runs_scored, 0), COALESCE(p.pa_result, ''),
       p.pitcher_ID, p.batter_ID, p.home, p.away, p.stadium,
       p.pos_2_id, p.pos_3_id, p.pos_4_id, p.pos_5_id, p.pos_6_id, p.pos_7_id, p.pos_8_id, p.pos_9_id,
       p.pos_1_id
  FROM play_by_play p JOIN games g ON g.game_id = p.gameID
 WHERE g.game_type = '정규시즌' AND g.game_id NOT LIKE '6666%'
   AND p.game_date BETWEEN ? AND ?
 ORDER BY p.gameID, p.pbp_id"""


class Plate:
    """타석 하나입니다. 첫 행의 상황과 마지막 행의 상황·결과를 함께 둡니다."""
    __slots__ = ("outs", "base", "away", "home", "runs", "result", "pitcher", "batter",
                 "end_outs", "end_base", "end_runs", "fielders", "made")

    def __init__(self, r):
        self.outs, self.base = r[4], r[5] + 2 * r[6] + 4 * r[7]
        self.away, self.home, self.runs, self.result = r[8], r[9], 0, ""
        self.batter = r[13]

    def add(self, r):
        self.runs += r[10]
        self.pitcher = r[12]
        if r[11]:
            self.result, self.batter = r[11], r[13]
        self.end_outs, self.end_base, self.end_runs = r[4], r[5] + 2 * r[6] + 4 * r[7], r[10]
        self.fielders = (r[25],) + r[17:25]


class Season:
    """한 시즌 문자중계에서 센 것들입니다."""

    def __init__(self):
        self.halves = {}                                        # (경기, 이닝, 초) → [Plate]
        self.codes = {}                                         # 경기 → (홈, 원정, 구장 약칭)
        self.field_outs = collections.defaultdict(collections.Counter)   # 선수 → {자리: 아웃}
        self.position_outs = collections.Counter()              # 자리 → 아웃 합
        self.batting = collections.defaultdict(collections.Counter)      # 타자 → {pa, dh, ibb, gdp}
        self.roles = collections.defaultdict(dict)              # 투수 → {역할: [아웃, HR, BB+HBP, K, 경기]}
        self.faced = collections.defaultdict(collections.Counter)        # 투수 → {소속 팀 코드: 상대 타석}
        self.batted = collections.defaultdict(collections.Counter)       # 타자 → {소속 팀 코드: 타석}


def read_plates(con, season):
    s, last = Season(), None
    for r in con.execute(PBP_SQL, (season * 10000, season * 10000 + 9999)):
        half = (r[0], r[1], r[2] == "초")
        if r[4] is None or r[4] > 2 or r[8] is None or r[9] is None:
            continue
        if last != half + (r[3],):
            last = half + (r[3],)
            s.halves.setdefault(half, []).append(Plate(r))
            s.codes.setdefault(r[0], (r[14], r[15], r[16]))
        s.halves[half][-1].add(r)
    return s


def count_outs(halves):
    """타석마다 잡은 아웃(made)을 다음 타석의 아웃과의 차이로 셉니다.

    outs_on_play 칸은 삼진 아웃이 거의 빠져 있어 쓰지 않습니다. 끝내기 타석은 0 입니다.
    """
    for (_, inning, top), pas in halves.items():
        for p, nxt in zip(pas, pas[1:]):
            p.made = max(0, nxt.outs - p.outs)
        p = pas[-1]
        walk_off = not top and inning >= 9 and p.home + p.runs > p.away
        p.made = 0 if walk_off else 3 - p.outs


def tally(s):
    """타석 목록에서 수비 이닝·역할·지명타자를 셉니다."""
    count_outs(s.halves)
    starters, in_field, order = {}, collections.defaultdict(set), collections.defaultdict(dict)
    pitched = collections.defaultdict(set)
    for half in sorted(s.halves, key=lambda k: (k[0], k[1], not k[2])):
        game, _, top = half
        home, away, _ = s.codes[game]
        for p in s.halves[half]:
            for pos, pid in enumerate(p.fielders, start=1):
                if pid:
                    s.field_outs[pid][pos] += p.made
                    s.position_outs[pos] += p.made
                    in_field[game].add(pid)
            role = "sp" if starters.setdefault((game, top), p.pitcher) == p.pitcher else "rp"
            acc = s.roles[p.pitcher].setdefault(role, [0, 0, 0, 0, 0])
            acc[0] += p.made
            acc[1] += p.result == "홈런"
            acc[2] += p.result in FREE_BASES or p.result in INTENTIONAL
            acc[3] += p.result in STRIKEOUTS
            if (game, role) not in pitched[p.pitcher]:
                pitched[p.pitcher].add((game, role))
                acc[4] += 1
            if p.result:
                b = s.batting[p.batter]
                b["pa"] += 1
                b["ibb"] += p.result in INTENTIONAL
                b["gdp"] += p.result == DOUBLE_PLAY
                s.faced[p.pitcher][home if top else away] += 1
                s.batted[p.batter][away if top else home] += 1
                order[game, top].setdefault(p.batter, 0)
                order[game, top][p.batter] += 1
    # 지명타자: 그 경기 첫 아홉 타자 가운데 수비에 한 번도 나오지 않은 타자입니다.
    for (game, _), batters in order.items():
        for pid in list(batters)[:9]:
            if pid not in in_field[game]:
                s.batting[pid]["dh"] += batters[pid]


def park_games(s, season, skip):
    """FIP 파크팩터에 쓰는 경기별 합입니다. 중간에 끊긴 경기(skip)는 뺍니다."""
    out = {}
    for (game, _, _), pas in s.halves.items():
        if game in skip:
            continue
        home, away, stadium = s.codes[game]
        g = out.setdefault(game, {"season": season, "home": home, "away": away,
                                  "park": park_full(home, stadium, season), "hr": 0, "bb": 0, "k": 0, "pa": 0})
        for p in pas:
            if p.result and p.result not in INTENTIONAL:
                g["pa"] += 1
                g["hr"] += p.result == "홈런"
                g["bb"] += p.result in FREE_BASES
                g["k"] += p.result in STRIKEOUTS
    return list(out.values())


def double_play_runs(halves, re24):
    """병살 하나의 값입니다: 주자 1루·2아웃 전의 병살타 평균 − 다른 인플레이 아웃 평균."""
    value = collections.defaultdict(list)
    for pas in halves.values():
        for i, p in enumerate(pas):
            if not p.end_base & 1 or p.end_outs >= 2:
                continue
            if p.result != DOUBLE_PLAY and p.result not in PLAIN_OUTS:
                continue
            after = re24[pas[i + 1].outs, pas[i + 1].base] if i + 1 < len(pas) else 0.0
            value[p.result == DOUBLE_PLAY].append(p.end_runs + after - re24[p.end_outs, p.end_base])
    return sum(value[True]) / len(value[True]) - sum(value[False]) / len(value[False])


def states_seen(halves, skip):
    """24개 상황(아웃 × 주자)이 모두 나왔는지 봅니다. 시즌 초에는 드문 상황이 아직 없습니다."""
    return len(we.run_distribution({k: v for k, v in halves.items() if k[0] not in skip})) == 24


def relief_leverage(s, season, skip):
    """{구원 투수: gmLI} 입니다. 득점 분포는 끝까지 기록된 경기로만 셉니다."""
    whole = {k: v for k, v in s.halves.items() if k[0] not in skip}
    model = we.WinModel(we.run_distribution(whole), we.last_inning(season))
    return we.game_li(s.halves, we.leverage(s.halves, model, we.transitions(whole)))


# ------------------------------------------------------------ 공식 기록

def rows_of(con, sql, args=()):
    cur = con.execute(sql, args)
    names = [d[0] for d in cur.description]
    return [dict(zip(names, r)) for r in cur]


def complete(rows, keys, label):
    """한 칸이라도 빈 줄은 분자와 분모에서 함께 빠지게 통째로 뺍니다."""
    good = [r for r in rows if all(r[k] is not None for k in keys)]
    if len(good) < len(rows):
        print("  %s: 빈 칸이 있어 뺀 줄 %d개" % (label, len(rows) - len(good)))
    return good


BAT_SQL = """
SELECT b.player_id id, b.plate_appearance pa, b.at_bat ab, b.single h, b.double d2, b.triple d3,
       b.home_run hr, b.base_on_balls bb, b.intentional_base_on_balls ibb, b.hit_by_pitch hbp,
       b.sacrifice_fly sf, b.ground_into_double_play gdp,
       COALESCE(x.sb, 0) sb, COALESCE(x.cs, 0) cs, COALESCE(x.gidpo, 0) gdp_chances,
       COALESCE(w.wpf_run, 1000.0) / 1000.0 pf
  FROM kbo_official_batter_stats b
  LEFT JOIN batter_season_extra x ON x.season = b.season AND x.player_id = b.player_id
  LEFT JOIN weighted_pf_by_batter_season w ON w.season = b.season AND w.batter_ID = b.player_id
 WHERE b.season = ? AND COALESCE(b.plate_appearance, 1) > 0"""

PIT_SQL = """
SELECT player_id id, innings_pitched ip, home_run hr, base_on_balls bb, hit_by_pitch hbp,
       strikeout so, COALESCE(games_started, 0) gs
  FROM kbo_official_pitcher_stats WHERE season = ?"""

WEIGHT_SQL = """
SELECT fg_wBB bb, fg_wHBP hbp, fg_w1B b1, fg_w2B d2, fg_w3B d3, fg_wHR hr, wOBA_scale scale
  FROM kbo_woba_weights_by_season WHERE season = ?"""

# 리그 득점은 타석이 없는 대주자의 득점까지 셉니다. 투수 실점의 합과 같습니다.
RUNS_SQL = "SELECT SUM(run) FROM kbo_official_batter_stats WHERE season = ?"

# 문자중계에 타석이 없는 선수의 소속입니다.
TEAM_SQL = "SELECT player_id, player_team FROM kbo_official_%s_stats WHERE season = ?"

GAMES_SQL = """
SELECT COUNT(*) FROM games
 WHERE season = ? AND game_type = '정규시즌' AND game_id NOT LIKE '6666%' AND home_score IS NOT NULL"""


def batters_of(con, season, s):
    rows = rows_of(con, BAT_SQL, (season,))
    for b in rows:
        seen = s.batting.get(b["id"], {})
        # 2017 타자 28명은 고의4구와 병살이 비어 있어 문자중계로 셉니다.
        for key in ("ibb", "gdp"):
            if b[key] is None:
                b[key] = seen.get(key, 0)
        b["field_outs"] = s.field_outs.get(b["id"], {})
        b["dh_pa"] = seen.get("dh", 0)
    return complete(rows, wf.WOBA_KEYS + ("pa",), "%d 타자" % season)


def official_pitchers(con, season):
    rows = complete(rows_of(con, PIT_SQL, (season,)), ("ip", "hr", "bb", "hbp", "so"), "%d 투수" % season)
    for p in rows:
        p["outs"] = innings_to_outs(p["ip"])
    return rows


def pitchers_of(official, s, team_pf, gmli):
    rows = []
    for p in official:
        if not p["outs"]:
            continue                                             # 아웃을 못 잡으면 9이닝당 값이 없습니다
        faced = s.faced.get(p["id"], {})
        total = sum(faced.values())
        p["pf"] = sum(team_pf.get(t, 1.0) * n for t, n in faced.items()) / total if total else 1.0
        p["roles"] = {r: tuple(v) for r, v in s.roles.get(p["id"], {}).items()}
        p["gmli"] = gmli.get(p["id"])
        rows.append(p)
    return rows


# ------------------------------------------------------------ 시즌 하나

def build_season(con, season, s, extra, parks):
    """한 시즌의 (타자 줄, 투수 줄, 상수) 입니다. extra 는 {"run_gdp", "gmli"} 입니다."""
    games = con.execute(GAMES_SQL, (season,)).fetchone()[0]
    batters = batters_of(con, season, s)
    official = official_pitchers(con, season)
    outs, runs = sum(p["outs"] for p in official), con.execute(RUNS_SQL, (season,)).fetchone()[0]
    lg_fip = wf.fip_league(official, runs, outs)
    team_pf = fpf.by_team(parks, lg_fip, season)
    slots = sum(b["pa"] for b in s.batting.values()) / (9.0 * 2 * len(s.codes))
    bat, c1 = wf.batter_war(batters, {
        "weights": rows_of(con, WEIGHT_SQL, (season,))[0], "runs": runs, "outs": outs, "games": games,
        "run_gdp": extra["run_gdp"], "pa_per_slot": slots})
    pit, c2 = wf.pitcher_war(pitchers_of(official, s, team_pf, extra["gmli"]), {
        "runs": runs, "outs": outs, "games": games, "const": lg_fip["const"]})
    const = dict(c1, **c2)
    const.update(games=games, fip_const=lg_fip["const"], run_gdp=extra["run_gdp"])
    for rows, kind, seen in ((bat, "batter", s.batted), (pit, "pitcher", s.faced)):
        team = dict(con.execute(TEAM_SQL % kind, (season,)).fetchall())
        for r in rows:
            r["teams"] = tw.shares(seen.get(r["id"]), team.get(r["id"]))
    return bat, pit, const


def check(season, bat, pit, const, position_outs):
    """저장 전 검사입니다(설계 6-1). 어긋난 것을 글로 돌려줍니다. 비어 있으면 통과입니다."""
    bad = []
    if not bat or not pit:
        return ["%d: 줄이 없습니다(타자 %d, 투수 %d)" % (season, len(bat), len(pit))]
    for name, rows, want in (("타자", bat, const["bat_wins"]), ("투수", pit, const["pit_wins"])):
        got = sum(r["war"] for r in rows)
        if not abs(got - want) <= MAX_SUM_GAP:
            bad.append("%d: %s 합계 %.2f 가 리그 몫 %.2f 와 다릅니다" % (season, name, got, want))
    outs = [position_outs[p] for p in range(1, 10)]
    if min(outs) < max(outs) * (1 - MAX_FIELD_GAP):
        bad.append("%d: 자리별 수비 아웃이 어긋납니다 %s" % (season, outs))
    if not abs(const["pit_corr"]) <= MAX_PIT_CORR:
        bad.append("%d: 투수 합계 보정이 이닝당 %.5f 입니다" % (season, const["pit_corr"]))
    return bad + tw.check(season, tw.rows(season, bat, pit), bat, pit)


def compute(con, seasons):
    """{시즌: (타자, 투수, 상수)} 와 검사에 걸린 글 목록입니다."""
    skip = {r[0] for r in con.execute("SELECT game_id FROM truncated_games")}
    ready = [y for y in seasons if con.execute(GAMES_SQL, (y,)).fetchone()[0]
             and rows_of(con, WEIGHT_SQL, (y,))]
    for y in sorted(set(seasons) - set(ready)):
        print("  %d: 끝난 경기나 wOBA 가중치가 없어 건너뜁니다" % y)
    tallies, extras, games = {}, {}, []
    for y in ready:
        s = read_plates(con, y)
        if not s.halves:
            print("  %d: 문자중계가 없어 건너뜁니다" % y)
            continue
        tally(s)
        # re24 의 base_state 는 1루 100, 2루 10, 3루 1 입니다.
        re24 = {(o, (b // 100) + 2 * (b // 10 % 10) + 4 * (b % 10)): v for o, b, v in con.execute(
            "SELECT outs_before, base_state, re_value FROM re24_matrix_by_season WHERE season = ?", (y,))}
        if len(re24) < 24 or not states_seen(s.halves, skip):
            print("  %d: 24개 상황이 아직 다 나오지 않아 건너뜁니다" % y)
            continue
        extras[y] = {"run_gdp": double_play_runs(s.halves, re24), "gmli": relief_leverage(s, y, skip)}
        games += park_games(s, y, skip)
        s.halves = None                                          # 합계만 남겨 메모리를 줄입니다
        tallies[y] = s
    out, bad = {}, []
    for y, s in tallies.items():
        parks = fpf.components(games, y, min(tallies), max(tallies))
        bat, pit, const = build_season(con, y, s, extras[y], parks)
        bad += check(y, bat, pit, const, s.position_outs)
        out[y] = (bat, pit, const)
    return out, bad


# ------------------------------------------------------------ 저장

def table_rows(result):
    def row(cols, season, r):
        vals = [season] + [r["id" if c == "player_id" else c] for c in cols[1:]]
        return tuple(round(v, 6 if c == "pit_corr" else 3) if isinstance(v, float) else v
                     for c, v in zip(cols, vals))
    bat = [row(BAT_COLS, y, r) for y, (b, _, _) in sorted(result.items()) for r in b]
    pit = [row(PIT_COLS, y, r) for y, (_, p, _) in sorted(result.items()) for r in p]
    const = [row(CONST_COLS, y, c) for y, (_, _, c) in sorted(result.items())]
    team = [t for y, (b, p, _) in sorted(result.items()) for t in tw.rows(y, b, p)]
    return bat, pit, const, team


def write(con, result):
    """네 표를 한 트랜잭션에서 바꿉니다."""
    bat, pit, const, team = table_rows(result)
    ins = lambda cols: "(%s) VALUES (%s)" % (", ".join(cols), ", ".join("?" * len(cols)))  # noqa: E731
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        for ddl in DDL:
            con.execute(ddl)
        con.execute("DELETE FROM batter_war_season")
        con.execute("DELETE FROM pitcher_war_season")
        con.execute("DELETE FROM war_constants")
        con.execute("DELETE FROM player_war_team_season")
        con.executemany("INSERT INTO batter_war_season " + ins(BAT_COLS), bat)
        con.executemany("INSERT INTO pitcher_war_season " + ins(PIT_COLS), pit)
        con.executemany("INSERT INTO war_constants " + ins(CONST_COLS), const)
        con.executemany("INSERT INTO player_war_team_season " + ins(tw.COLS), team)
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return len(bat), len(pit), len(const), len(team)


def main(argv):
    con = sqlite3.connect(DB)
    try:
        result, bad = compute(con, range(FIRST_SEASON, last_season() + 1))
        print("시즌 경기 RPW   RA9   병살   타자(명)   투수(명)   이닝당 보정")
        for y, (bat, pit, c) in sorted(result.items()):
            print("%d %4d %.2f %.2f %.3f %6.1f(%3d) %6.1f(%3d) %+.5f" % (
                y, c["games"], c["rpw"], c["lg_ra9"], c["run_gdp"], sum(r["war"] for r in bat), len(bat),
                sum(r["war"] for r in pit), len(pit), c["pit_corr"]))
        if bad or not result:
            print("\n검사를 통과하지 못해 쓰지 않습니다.")
            for line in bad or ["만들어진 시즌이 없습니다"]:
                print("  " + line)
            return 1
        if "--write" not in argv:
            print("\n[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            return 0
        print("\n반영 완료: 타자 %d줄, 투수 %d줄, 상수 %d줄, 팀별 %d줄" % write(con, result))
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
