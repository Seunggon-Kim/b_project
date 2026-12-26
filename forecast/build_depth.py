# -*- coding: utf-8 -*-
"""뎁스차트가 읽는 표 두 개(자리별 기용 depth_usage_season, 외국인 예측 foreign_war_forecast)를 만듭니다.

주간 작업에서 타석·WAR 예측 다음에 돕니다. 계산은 forecast/depth_usage.py 와 forecast/foreign_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md

    py forecast/build_depth.py            # 미리보기
    py forecast/build_depth.py --write    # 반영

두 표는 따로 저장합니다. 계산이 실패하거나 검사를 통과하지 못한 표는 쓰지 않고, 하나라도 그러면 1 로 끝냅니다.
"""
import argparse
import sqlite3
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for _p in (ROOT, ROOT / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from forecast import build_war_forecast as war_build  # noqa: E402
from forecast import build_wrc_forecast as wrc_build  # noqa: E402
from forecast import depth_usage, foreign_forecast  # noqa: E402

DB = wrc_build.DB
MIN_FOREIGN = {"bat": 5, "pit": 10}      # 외국인이 이보다 적으면 자료가 빠진 것입니다

USAGE, FOREIGN = "depth_usage_season", "foreign_war_forecast"
COLS = {USAGE: ("season", "team_id", "player_id", "pos", "n", "is_foreign"),
        FOREIGN: ("season", "player_id", "base_season", "role", "vol_mix", "war_mix", "vol_dom", "war_dom")}
DDL = {USAGE: """CREATE TABLE IF NOT EXISTS depth_usage_season (
    season INTEGER NOT NULL, team_id TEXT NOT NULL, player_id INTEGER NOT NULL, pos INTEGER NOT NULL,
    n INTEGER NOT NULL, is_foreign INTEGER NOT NULL, PRIMARY KEY (season, team_id, player_id, pos))""",
       FOREIGN: """CREATE TABLE IF NOT EXISTS foreign_war_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL, role TEXT NOT NULL,
    vol_mix REAL, war_mix REAL, vol_dom REAL NOT NULL, war_dom REAL NOT NULL, PRIMARY KEY (season, player_id))"""}


def usage(con, base):
    """(줄, 문제)입니다."""
    rows = depth_usage.rows(con, base, war_build.foreigners(con))
    return rows, depth_usage.check(rows)


def check_foreign(kind, rows):
    bad, (lo, hi) = [], war_build.KINDS[kind].limits
    if len(rows) < MIN_FOREIGN[kind]:
        bad.append("%s 외국인이 %d명입니다(%d명 이상이어야 함)" % (war_build.KINDS[kind].name, len(rows), MIN_FOREIGN[kind]))
    for r in rows:
        for vol, war in ((r.vol_mix, r.war_mix), (r.vol_dom, r.war_dom)):
            if vol is not None and not (lo <= vol <= hi and war_build.WAR_LOW <= war <= war_build.WAR_HIGH):
                bad.append("값이 이상합니다: %s" % (tuple(r),))
    return bad


def foreign(con, base):
    """(줄, 문제)입니다. 타자와 투수를 한 표에 담습니다."""
    rows, bad = [], []
    for kind, load in (("bat", war_build.load_bat), ("pit", war_build.load_pit)):
        data, gone = load(con, base)
        got = foreign_forecast.forecast(kind, data, base, gone)
        bad += check_foreign(kind, got)
        rows += [(base + 1, r.player_id, base, *r[1:]) for r in got]
    return rows, bad


def write(con, table, rows):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(DDL[table])
        con.execute("DELETE FROM %s" % table)
        con.executemany("INSERT INTO %s VALUES (%s)" % (table, ", ".join("?" * len(COLS[table]))), rows)
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise


def main(argv, today=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args(argv)
    con, failed = sqlite3.connect(DB), []
    try:
        base = wrc_build.base_season(con, today)
        for table, make in ((USAGE, usage), (FOREIGN, foreign)):
            try:
                rows, bad = make(con, base)
                print("\n[%s] 시즌 %d, %d줄" % (table, base, len(rows)))
                if bad:
                    print("검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
                elif args.write:
                    write(con, table, rows)
                    print("반영 완료")
                else:
                    print("[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            except Exception:  # 한 표가 실패해도 다른 표는 이어서 합니다.
                traceback.print_exc()
                bad = ["오류"]
            if bad:
                failed.append(table)
        if failed:
            print("\n실패: %s" % ", ".join(failed))
        return 1 if failed else 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
