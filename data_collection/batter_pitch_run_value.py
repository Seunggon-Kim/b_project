# -*- coding: utf-8 -*-
"""타자 쪽 구종 가치 표(batter_pitch_run_value·batter_pitch_run_value_zone)를 만듭니다(2026-12-20).

선수 분석 타자 화면의 '구종별 Run Value'·'Batting Run Value (존별)'(Savant 타자 페이지의
Run Values by Pitch Type·Swing/Take)가 읽습니다. 공마다 매기는 가치는 pitch_run_value.py 와
같은 계산(pitch_value_calc.py)이고, 타자 x 구종 x 상대 투수 손, 타자 x 공격 존으로 묶어
타자 쪽 부호(득점을 만들면 +)로 저장합니다. 기존 표(pitch_run_value 등)는 건드리지 않습니다.

    py data_collection/batter_pitch_run_value.py --season 2024 --dry-run
    py data_collection/batter_pitch_run_value.py --current          # daily
    py data_collection/batter_pitch_run_value.py --from 2016 --to 2026

한 타자의 구종·손 합은 batter_run_value.rv(Percentile 카드 Batting Run Value)와 같아야 합니다.
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import pitch_value_calc as pv  # noqa: E402
from data_collection.mysql_sink import refresh_counts  # noqa: E402
from data_collection.pitch_run_value import COLS, fetch_sql, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))


def value_rows(season, vals):
    return [(season, k[0], k[1], k[2], v[0], round(v[1], 4)) for k, v in sorted(vals.items())]


def zone_rows(season, zvals):
    order = {z: i for i, z in enumerate(pv.ZONES)}
    return [(season, k[0], k[1], v[0], round(v[1], 4))
            for k, v in sorted(zvals.items(), key=lambda kv: (kv[0][0], order[kv[0][1]]))]


def write_season(con, season, value_list, zone_list):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM batter_pitch_run_value WHERE season = %s", (season,))
        cur.execute("DELETE FROM batter_pitch_run_value_zone WHERE season = %s", (season,))
        cur.executemany("INSERT INTO batter_pitch_run_value (season, batter_ID, pitch_type, throws, n, rv) "
                        "VALUES (%s, %s, %s, %s, %s, %s)", value_list)
        cur.executemany("INSERT INTO batter_pitch_run_value_zone (season, batter_ID, zone, n, rv) "
                        "VALUES (%s, %s, %s, %s, %s)", zone_list)
        refresh_counts(cur, ("batter_pitch_run_value", "batter_pitch_run_value_zone"))
        con.commit()
    except Exception:
        con.rollback()
        raise


def compute(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    rows = [dict(zip(COLS, r)) for r in cur.fetchall()]
    halves = pv.split_halves(rows)
    re, _ = pv.expectancy_table(halves)
    return rows, pv.batter_pitch_values(halves, re), pv.batter_zone_values(halves, re)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    ap.add_argument("--from", dest="from_", type=int)
    ap.add_argument("--to", type=int)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--pause", type=float, default=0.0, help="시즌 사이 쉬는 초(DB 부담을 나눔)")
    args = ap.parse_args(argv)
    seasons = seasons_from_args(args, datetime.datetime.now(KST).date())

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for i, season in enumerate(seasons):
            if i and args.pause:
                time.sleep(args.pause)
            t = time.time()
            rows, vals, zvals = compute(con, season)
            if not rows:
                print("%d: 정규시즌 PBP 가 없어 건너뜁니다" % season, flush=True)
                continue
            print("%d: PBP %d행, 타자 %d명, 구종 줄 %d, 존 줄 %d, 타자 합 %+.1f점, %.1f초"
                  % (season, len(rows), len({k[0] for k in vals}), len(vals), len(zvals),
                     sum(v[1] for v in vals.values()), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, value_rows(season, vals), zone_rows(season, zvals))
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
