# -*- coding: utf-8 -*-
"""GoodLOC% 표(good_location_season)를 만듭니다. 계산은 good_location_calc.py 입니다.

선수 통계 투구 탭 '위치' 묶음(GET /stats/good_location)이 읽습니다. 한 시즌 정규시즌 PBP 를
MySQL 에서 읽어 세고, 그 시즌 줄을 한 트랜잭션에서 바꿉니다. 예약 작업은 없습니다.

    py data_collection/good_location_season.py --from 2017 --to 2026 --dry-run
    py data_collection/good_location_season.py --from 2017 --to 2026

- 2016 은 만들지 않습니다(SKIP). 위치가 있는 공이 절반뿐입니다.
- 2026 은 전반기(7월 9일)까지만 셉니다(END). 7월 16일 경기부터 원천의 공 높이(pz)가 0.5ft 남짓 높습니다. 한 값으로 빼도 자동 판정(ABS)
  결과와 맞지 않아(일치 98.5% → 91.6%) 고쳐 쓸 수 없습니다.
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import good_location_calc as gl  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
SKIP = {2016: "위치가 있는 공이 절반뿐입니다"}
END = {2026: 20260716}  # 이 날짜 앞 경기까지만 셉니다
READ_COLS = ("pitcher_ID", "pitch_type", "pitch_result", "balls", "strikes", "px", "pz", "sz_top", "sz_bot")
COLS = ("season", "pitcher_ID", "pitch_group", "count_state", "n", "n_good", "n_great")


def fetch_sql():
    reg = " AND ".join("gameID NOT LIKE '%s%%%%'" % p for p in NON_REGULAR)
    return ("SELECT " + ", ".join(READ_COLS) + " FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + reg +
            " AND pitch_result IS NOT NULL AND px IS NOT NULL")


def date_range(season):
    """셀 경기 날짜 [처음, 끝) 입니다."""
    return season * 10000, END.get(season, (season + 1) * 10000)


def table_rows(season, counts):
    return [(season,) + k + tuple(v) for k, v in sorted(counts.items())]


def write_season(con, season, rows):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM good_location_season WHERE season = %s", (season,))
        cur.executemany("INSERT INTO good_location_season (%s) VALUES (%s)"
                        % (", ".join(COLS), ", ".join(["%s"] * len(COLS))), rows)
        con.commit()
    except Exception:
        con.rollback()
        raise


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    ap.add_argument("--from", dest="from_", type=int)
    ap.add_argument("--to", type=int)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    seasons = seasons_from_args(args, datetime.datetime.now(KST).date())

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for season in seasons:
            if season in SKIP:
                print("%d: 건너뜁니다. %s" % (season, SKIP[season]), flush=True)
                continue
            t = time.time()
            cur = con.cursor()
            cur.execute(fetch_sql(), date_range(season))
            counts = gl.season_counts(dict(zip(READ_COLS, r)) for r in cur.fetchall())
            if not counts:
                print("%d: 셀 공이 없어 건너뜁니다" % season, flush=True)
                continue
            rows = table_rows(season, counts)
            print("%d: 공 %d개, 투수 %d명, 줄 %d, 리그 %.1f, %.1f초"
                  % (season, sum(v[0] for v in counts.values()), len({k[0] for k in counts}), len(rows),
                     gl.rate(counts.values()), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, rows)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
