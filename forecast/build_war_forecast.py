# -*- coding: utf-8 -*-
"""타석·WAR 3년 예측 표(batter_war_forecast)를 만듭니다.

주간 작업에서 WAR 과 wRC+ 예측 다음에 돕니다. 식은 forecast/war_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-25-war-forecast-design.md

    py forecast/build_war_forecast.py            # 미리보기
    py forecast/build_war_forecast.py --write    # 반영

계산이 실패하거나 검사(check)를 통과하지 못하면 아무것도 쓰지 않고 1 로 끝냅니다.
병역은 저장하지 않습니다. 복무할 해도 값을 그대로 두고, 비우는 일은 API(src/routes/warforecast.js)가 합니다.
"""
import sqlite3
import sys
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
TABLE = "batter_war_forecast"
COLS = ("season", "player_id", "base_season", "pa", "pa_lo", "pa_hi", "war", "war_lo", "war_hi", "chance", "wrc_plus")
DDL = """CREATE TABLE IF NOT EXISTS batter_war_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL,
    pa REAL NOT NULL, pa_lo REAL NOT NULL, pa_hi REAL NOT NULL,
    war REAL NOT NULL, war_lo REAL NOT NULL, war_hi REAL NOT NULL,
    chance REAL NOT NULL, wrc_plus REAL NOT NULL, PRIMARY KEY (season, player_id))"""

# 저장 전 검사 기준입니다(설계 6장).
MIN_PLAYERS = 100
WAR_LOW, WAR_HIGH = -3, 12
MAX_RMSE = {"vol": 135, "war": 1.4}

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


def load(con, base):
    """(Bats, 뺄 선수)를 읽습니다. base 뒤 시즌의 기록은 읽지 않습니다."""
    stats, born, gaps, gone = wrc_build.load(con, base)
    wars = {(int(p), int(y)): w.War(int(pa), float(war), float(pos), float(run)) for p, y, pa, war, pos, run in con.execute(
        "SELECT player_id, season, pa, war, pos, sb_runs + gdp_runs FROM batter_war_season "
        "WHERE season BETWEEN ? AND ? AND pa > 0", (wf.FIRST_SEASON, base))}
    foreign = {int(p) for p, career in con.execute("SELECT player_id, career FROM players")
               if player_flags.classify_player(p, career)[1]}
    return w.Bats(stats, born, gaps, wars, usage(con, base), foreign), gone


def check(rows, rmse):
    """저장해도 되는지 봅니다. 문제가 없으면 빈 목록입니다."""
    bad = []
    players = {r.player_id for r in rows}
    if len(players) < MIN_PLAYERS:
        bad.append("예측한 선수가 %d명입니다(%d명 이상이어야 함)" % (len(players), MIN_PLAYERS))
    if len({(r.player_id, r.season) for r in rows}) != len(rows) or len(rows) != len(players) * len(wf.HORIZONS):
        bad.append("줄 수 %d 이 선수 %d명 × %d 과 다릅니다" % (len(rows), len(players), len(wf.HORIZONS)))
    for r in rows:
        lo, hi = w.BAT_LIMITS
        if not (lo <= r.vol_lo <= r.vol <= r.vol_hi <= hi and WAR_LOW <= r.war <= WAR_HIGH
                and r.war_lo <= r.war <= r.war_hi and 0 <= r.chance <= 1):
            bad.append("값이 이상합니다: %s" % (tuple(r),))
    for name, unit in (("vol", "타석"), ("war", "WAR")):
        if not rmse[name][0] < MAX_RMSE[name]:
            bad.append("1년 뒤 %s 오차가 %.2f 입니다(%s 아래여야 함)" % (unit, rmse[name][0], MAX_RMSE[name]))
    return bad


def write(con, rows, base):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(DDL)
        con.execute("DELETE FROM batter_war_forecast")
        con.executemany("INSERT INTO batter_war_forecast (%s) VALUES (%s)" % (", ".join(COLS), ", ".join("?" * len(COLS))),
                        [(r.season, r.player_id, base, *r[2:]) for r in rows])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return len(rows)


def main(argv, today=None):
    con = sqlite3.connect(DB)
    try:
        base = wrc_build.base_season(con, today)
        data, gone = load(con, base)
        rows, rmse = w.forecast_bat(data, base, gone)
        print("마지막 시즌 %d, 타자 예측 %d줄, 은퇴·해외 %d명 제외" % (base, len(rows), len(gone)))
        for h, vol, war in zip(wf.HORIZONS, rmse["vol"], rmse["war"]):
            print("과거 예측 오차 %d년 뒤 %.1f타석, WAR %.2f" % (h, vol, war))
        for r in sorted((r for r in rows if r.season == base + 1), key=lambda r: -r.war)[:5]:
            print("  %d %.0f타석 WAR %.1f (%.1f~%.1f) 가능성 %.0f%%"
                  % (r.player_id, r.vol, r.war, r.war_lo, r.war_hi, r.chance * 100))
        bad = check(rows, rmse)
        if bad:
            print("\n검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
            return 1
        if "--write" not in argv:
            print("\n[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            return 0
        print("\n반영 완료: %d줄" % write(con, rows, base))
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
