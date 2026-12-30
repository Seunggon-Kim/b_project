# -*- coding: utf-8 -*-
"""타석·이닝·WAR 3년 예측 표(타자 batter_war_forecast, 투수 pitcher_war_forecast)를 만듭니다.

주간 작업에서 WAR 과 wRC+ 예측 다음에 돕니다. 식은 forecast/war_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-25-war-forecast-design.md

    py forecast/build_war_forecast.py                       # 미리보기
    py forecast/build_war_forecast.py --write               # 반영
    py forecast/build_war_forecast.py --write --kind pit    # 투수만(타자만은 bat)

타자와 투수는 따로 저장합니다. 계산이 실패하거나 검사(check)를 통과하지 못한 쪽은 아무것도 쓰지 않고,
하나라도 그러면 1 로 끝냅니다.
병역은 저장하지 않습니다. 복무할 해도 값을 그대로 두고, 비우는 일은 API(src/routes/warforecast.js)가 합니다.
"""
import argparse
import json
import sqlite3
import sys
import traceback
from collections import namedtuple
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
for _p in (ROOT, ROOT / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

import player_flags  # noqa: E402
from forecast import build_wrc_forecast as wrc_build  # noqa: E402
from forecast import war_forecast as w  # noqa: E402
from forecast import wrc_forecast as wf  # noqa: E402

DB = wrc_build.DB

# 저장 전 검사 기준입니다(설계 6장). 오차는 1년 뒤 값이고, 투수는 역할마다 봅니다.
MIN_PLAYERS = {"bat": 100, "pit": 80}
WAR_LOW, WAR_HIGH = -3, 12
MAX_RMSE = {"bat": {"타자": {"vol": 135, "war": 1.4}},
            "pit": {"SP": {"vol": 45, "war": 1.25}, "RP": {"vol": 24, "war": 0.8}}}

FASTBALLS = ("직구", "투심")
MIN_FASTBALLS = 100          # 직구와 투심을 이만큼 던진 시즌만 구속을 씁니다
SERVICE_TEAMS = ("상무", "경찰")
SERVICE_IP = 10              # 군 팀에 있으면서 1군에서 이만큼 던진 해는 복무로 보지 않습니다

PA_SQL = """SELECT p.gameID, p.inning_topbot, p.batter_ID, MIN(p.pbp_id) AS first, g.season, g.game_date
  FROM play_by_play p JOIN games g ON g.game_id = p.gameID
  WHERE g.game_type = '정규시즌' AND g.season BETWEEN ? AND ? AND p.batter_ID IS NOT NULL
  GROUP BY p.gameID, p.inning, p.inning_topbot, p.pa_number, p.batter_ID"""


def usage(con, base):
    """{(선수, 시즌): Use} 입니다. 문자중계에서 선발 출전 경기와 팀 일정 마지막 3분의 1 기간의 타석을 셉니다."""
    p = pd.read_sql(PA_SQL, con, params=(w.FIRST_BASE, base))
    p["away"] = p.inning_topbot == "초"
    # 경기 번호 9~10번째 글자가 원정, 11~12번째 글자가 홈 팀입니다.
    p["team"] = p.gameID.str[8:10].where(p.away, p.gameID.str[10:12])
    p = p.sort_values(["gameID", "away", "first"])
    # 한 팀에서 먼저 타석에 선 아홉 명이 선발 타자입니다.
    first = p.drop_duplicates(["gameID", "away", "batter_ID"]).copy()
    first["starter"] = first.groupby(["gameID", "away"]).cumcount() < 9
    games = p[["season", "team", "gameID", "game_date"]].drop_duplicates().sort_values(["season", "team", "game_date", "gameID"])
    side = games.groupby(["season", "team"])
    games["late"] = side.cumcount() * 3 // side.gameID.transform("size") == 2
    p = p.merge(games[["team", "gameID", "late"]], on=["team", "gameID"])
    got = p.groupby(["batter_ID", "season"]).agg(late=("late", "sum"), pa=("late", "size"))
    got["starts"] = first.groupby(["batter_ID", "season"]).starter.sum()
    return {(int(b), int(y)): w.Use(int(r.starts), int(r.late), int(r.pa)) for (b, y), r in got.iterrows()}


def foreigners(con):
    return {int(p) for p, career in con.execute("SELECT player_id, career FROM players")
            if player_flags.classify_player(p, career)[1]}


def load_bat(con, base):
    """(Bats, 뺄 선수)를 읽습니다. base 뒤 시즌의 기록은 읽지 않습니다."""
    stats, born, gaps, gone = wrc_build.load(con, base)
    wars = {(int(p), int(y)): w.War(int(pa), float(war), float(pos), float(run)) for p, y, pa, war, pos, run in con.execute(
        "SELECT player_id, season, pa, war, pos, sb_runs + gdp_runs FROM batter_war_season "
        "WHERE season BETWEEN ? AND ? AND pa > 0", (wf.FIRST_SEASON, base))}
    return w.Bats(stats, born, gaps, wars, usage(con, base), foreigners(con)), gone


def fastballs(con, base):
    """{(선수, 시즌): 직구 구속 − 그해 리그 평균} 입니다. 정규시즌의 직구와 투심을 셉니다."""
    p = pd.read_sql(
        "SELECT p.pitcher_ID AS player, g.season, COUNT(*) AS n, AVG(p.speed) AS speed "
        "FROM play_by_play p JOIN games g ON g.game_id = p.gameID "
        "WHERE g.game_type = '정규시즌' AND g.season BETWEEN ? AND ? AND p.pitcher_ID IS NOT NULL "
        "AND p.pitch_type IN (?, ?) AND p.speed BETWEEN 100 AND 170 GROUP BY 1, 2 HAVING COUNT(*) >= ?",
        con, params=(wf.FIRST_SEASON, base, *FASTBALLS, MIN_FASTBALLS))
    season = p.assign(total=p.n * p.speed).groupby("season")[["total", "n"]].transform("sum")
    return dict(zip(zip(p.player.astype(int), p.season.astype(int)), (p.speed - season.total / season.n).astype(float)))


def service_seasons(con, base, arms):
    """2군 기록에서 찾은 투수의 복무 시즌입니다. 병역 표에 없는 은퇴 투수까지 봅니다. 계산에만 쓰고 저장하지 않습니다."""
    rows = {(int(p), int(y)) for p, y in con.execute(
        "SELECT player_id, season FROM futures_season_stats WHERE kind = 'pitcher' AND team IN (?, ?) AND season <= ?",
        (*SERVICE_TEAMS, base))}
    return {k for k in rows if k not in arms or arms[k].sp + arms[k].rp < SERVICE_IP}


def load_pit(con, base):
    """(Arms, 뺄 선수)를 읽습니다. base 뒤 시즌의 기록은 읽지 않습니다."""
    born, gaps, gone = wrc_build.people(con, base)
    span = (wf.FIRST_SEASON, base)
    arms = {}
    for p, y, sp, rp, fipr9, pf, li, war, league in con.execute(
            "SELECT w.player_id, w.season, w.ip_sp, w.ip_rp, w.fipr9, w.pf, w.gmli, w.war, c.lg_ra9 "
            "FROM pitcher_war_season w JOIN war_constants c ON c.season = w.season WHERE w.season BETWEEN ? AND ?", span):
        arms[(int(p), int(y))] = w.Arm(float(sp or 0), float(rp or 0), w.run_level(fipr9 or 0, league, pf or 0), float(li or 0),
                                       float(war or 0))
    lines = {(int(p), int(y)): w.Line(*(int(x or 0) for x in r)) for p, y, *r in con.execute(
        "SELECT player_id, season, strikeout, COALESCE(base_on_balls, 0) + COALESCE(hit_by_pitch, 0), home_run, games "
        "FROM kbo_official_pitcher_stats WHERE season BETWEEN ? AND ?", span)}
    return w.Arms(arms, lines, born, gaps | service_seasons(con, base, arms), fastballs(con, base), foreigners(con)), gone


def forecast_bat(data, base, gone):
    rows, rmse = w.forecast_bat(data, base, gone)
    return rows, {"타자": rmse}


# cols 는 저장하는 칸, line 은 예측 줄(Row)을 그 칸 순서로 바꾸는 함수입니다.
Kind = namedtuple("Kind", "name unit table cols ddl load forecast line limits")
VALUES = ("war", "war_lo", "war_hi", "chance")
KINDS = {
    "bat": Kind(
        "타자", "타석", "batter_war_forecast",
        ("season", "player_id", "base_season", "pa", "pa_lo", "pa_hi", *VALUES, "wrc_plus", "comps"),
        """CREATE TABLE IF NOT EXISTS batter_war_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL,
    pa REAL NOT NULL, pa_lo REAL NOT NULL, pa_hi REAL NOT NULL,
    war REAL NOT NULL, war_lo REAL NOT NULL, war_hi REAL NOT NULL,
    chance REAL NOT NULL, wrc_plus REAL NOT NULL, comps TEXT NOT NULL, PRIMARY KEY (season, player_id))""",
        load_bat, forecast_bat, lambda r, base: (r.season, r.player_id, base, *r[2:9], r.more[0], json.dumps(r.more[1])), w.BAT_LIMITS),
    "pit": Kind(
        "투수", "이닝", "pitcher_war_forecast",
        ("season", "player_id", "base_season", "role", "ip", "ip_lo", "ip_hi", *VALUES, "m_ridge", "m_similar", "comps"),
        """CREATE TABLE IF NOT EXISTS pitcher_war_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL, role TEXT NOT NULL,
    ip REAL NOT NULL, ip_lo REAL NOT NULL, ip_hi REAL NOT NULL,
    war REAL NOT NULL, war_lo REAL NOT NULL, war_hi REAL NOT NULL, chance REAL NOT NULL,
    m_ridge REAL NOT NULL, m_similar REAL NOT NULL, comps TEXT NOT NULL, PRIMARY KEY (season, player_id))""",
        load_pit, w.forecast_pit,
        lambda r, base: (r.season, r.player_id, base, r.more[0], *r[2:9], r.more[1], r.more[2], json.dumps(r.more[3])),
        w.PIT_LIMITS),
}


def check(kind, rows, rmse):
    """저장해도 되는지 봅니다. 문제가 없으면 빈 목록입니다. rmse 는 {묶음: {"vol": [...], "war": [...]}} 입니다."""
    bad, (lo, hi) = [], KINDS[kind].limits
    players = {r.player_id for r in rows}
    if len(players) < MIN_PLAYERS[kind]:
        bad.append("예측한 선수가 %d명입니다(%d명 이상이어야 함)" % (len(players), MIN_PLAYERS[kind]))
    if len({(r.player_id, r.season) for r in rows}) != len(rows) or len(rows) != len(players) * len(wf.HORIZONS):
        bad.append("줄 수 %d 이 선수 %d명 × %d 과 다릅니다" % (len(rows), len(players), len(wf.HORIZONS)))
    for r in rows:
        if not (lo <= r.vol_lo <= r.vol <= r.vol_hi <= hi and WAR_LOW <= r.war <= WAR_HIGH
                and r.war_lo <= r.war <= r.war_hi and 0 <= r.chance <= 1):
            bad.append("값이 이상합니다: %s" % (tuple(r),))
        if kind == "pit" and not (r.more[0] in ("SP", "RP") and len(r.more[3]) == wf.COMPS):
            bad.append("역할이나 비슷했던 투수가 이상합니다: %s" % (tuple(r),))
        if kind == "bat" and len(r.more[1]) != wf.COMPS:
            bad.append("비슷했던 타자가 다섯 명이 아닙니다: %s" % (tuple(r),))
    for group, limit in MAX_RMSE[kind].items():
        for name, unit in (("vol", KINDS[kind].unit), ("war", "WAR")):
            if not rmse[group][name][0] < limit[name]:
                bad.append("%s 1년 뒤 %s 오차가 %.2f 입니다(%s 아래여야 함)" % (group, unit, rmse[group][name][0], limit[name]))
    return bad


def write(con, kind, rows, base):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    k = KINDS[kind]
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(k.ddl)
        con.execute("DELETE FROM %s" % k.table)
        con.executemany("INSERT INTO %s (%s) VALUES (%s)" % (k.table, ", ".join(k.cols), ", ".join("?" * len(k.cols))),
                        [k.line(r, base) for r in rows])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return len(rows)


def run(con, kind, base, save):
    """한 종류를 계산하고 검사한 뒤 저장합니다. 검사를 통과했는지 돌려줍니다."""
    k = KINDS[kind]
    data, gone = k.load(con, base)
    rows, rmse = k.forecast(data, base, gone)
    print("\n[%s] 마지막 시즌 %d, 예측 %d줄, 은퇴·해외 %d명 제외" % (k.name, base, len(rows), len(gone)))
    for group, err in rmse.items():
        for h, vol, war in zip(wf.HORIZONS, err["vol"], err["war"]):
            print("과거 예측 오차 %s %d년 뒤 %.1f%s, WAR %.2f" % (group, h, vol, k.unit, war))
    for r in sorted((r for r in rows if r.season == base + 1), key=lambda r: -r.war)[:5]:
        print("  %d %.0f%s WAR %.1f (%.1f~%.1f) 가능성 %.0f%%"
              % (r.player_id, r.vol, k.unit, r.war, r.war_lo, r.war_hi, r.chance * 100))
    bad = check(kind, rows, rmse)
    if bad:
        print("검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
    elif save:
        print("반영 완료: %d줄" % write(con, kind, rows, base))
    else:
        print("[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
    return not bad


def main(argv, today=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--kind", choices=list(KINDS))
    args = ap.parse_args(argv)
    con = sqlite3.connect(DB)
    try:
        base, failed = wrc_build.base_season(con, today), []
        for kind in [args.kind] if args.kind else KINDS:
            try:
                ok = run(con, kind, base, args.write)
            except Exception:  # 한쪽이 실패해도 다른 쪽은 이어서 합니다.
                traceback.print_exc()
                ok = False
            if not ok:
                failed.append(KINDS[kind].name)
        if failed:
            print("\n실패: %s" % ", ".join(failed))
        return 1 if failed else 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
