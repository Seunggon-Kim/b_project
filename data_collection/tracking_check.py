# -*- coding: utf-8 -*-
"""측정 점검 표 세 개를 만듭니다. 계산은 tracking_check_calc.py 입니다.

데이터 관리 화면의 '측정 점검' 탭(GET /stats/tracking_check)이 읽습니다. 한 시즌의 투구를 MySQL 에서
(경기, 투수, 구종)으로 묶어 읽고, 그 시즌 줄을 한 트랜잭션에서 바꿉니다. 예약 작업은 없습니다.

    py data_collection/tracking_check.py --from 2017 --to 2026 --dry-run
    py data_collection/tracking_check.py --from 2017 --to 2026
"""
import argparse
import datetime
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import tracking_check_calc as tc  # noqa: E402
from data_collection.pitch_run_value import seasons_from_args  # noqa: E402

FIRST_SEASON = 2017        # 2016 은 위치가 있는 공이 절반뿐입니다.
KST = datetime.timezone(datetime.timedelta(hours=9))
TABLES = {
    "tracking_missing_game": ("season", "game_id", "game_date", "stadium", "away", "home", "n", "n_no_loc",
                              "n_no_type", "n_no_speed"),
    "tracking_stadium_bias": ("season", "metric", "stadium", "period", "games", "bias", "bias_centered"),
    "tracking_pitcher_shift": ("season", "pitcher_ID", "metric", "pitch_type", "games", "last_date", "base_avg",
                               "recent_avg", "diff", "base_sd", "flagged", "series"),
}
# 고의 볼과 피치클락 위반은 실제로 던진 공이 아닙니다.
_WHERE = ("FROM play_by_play WHERE game_date >= %s AND game_date < %s AND pitch_result <> '' "
          "AND pitch_result <> '고의 볼' AND pitch_result NOT LIKE '피치클락%%' ")
_NO_SPEED = "speed IS NULL OR speed <= 0"
MISSING_SQL = ("SELECT gameID, MIN(game_date), MIN(stadium), MIN(away_alias), MIN(home_alias), COUNT(*), "
               "SUM(CASE WHEN px IS NULL THEN 1 ELSE 0 END), "
               "SUM(CASE WHEN pitch_type IS NULL OR pitch_type = '' THEN 1 ELSE 0 END), "
               "SUM(CASE WHEN " + _NO_SPEED + " THEN 1 ELSE 0 END) " + _WHERE + "GROUP BY gameID")
PITCH_COLS = ("game", "date", "stadium", "pitcher", "type", "n", "nt", "v", "x", "z")
PITCH_SQL = ("SELECT gameID, MIN(game_date), MIN(stadium), pitcher_ID, pitch_type, COUNT(*), COUNT(pfx_x), "
             "AVG(speed), AVG(pfx_x), AVG(pfx_z) " + _WHERE +
             "AND speed > 0 AND pitch_type <> '' AND pitcher_ID > 0 GROUP BY gameID, pitcher_ID, pitch_type")


def date_range(season):
    """셀 경기 날짜 [처음, 끝) 입니다."""
    return season * 10000, (season + 1) * 10000


def pitch_rows(raw):
    return [dict(zip(PITCH_COLS, r)) for r in raw]


def missing_rows(season, raw):
    return [(season, str(g), int(d), tc.missing_stadium(s), a, h) + tuple(int(v) for v in rest)
            for g, d, s, a, h, *rest in raw]


def bias_rows(season, bias):
    return [(season, m, s, p, c["games"], round(c["bias"], 6), round(c["centered"], 6))
            for m in tc.METRICS for (s, p), c in sorted(bias[m].items())]


def shift_rows(season, shifts):
    out = []
    for s in shifts:
        for m in tc.METRICS:
            v = s["metrics"][m]
            series = json.dumps([round(x, 2) for x in v["series"]], separators=(",", ":"))
            out.append((season, s["pitcher"], m, s["type"], s["games"], s["last_date"])
                       + tuple(round(v[c], 6) for c in ("base", "recent", "diff", "sd")) + (int(v["flag"]), series))
    return out


def season_tables(season, missing_raw, pitch_raw):
    """시즌 하나의 {표: 줄 목록} 입니다."""
    rows = pitch_rows(pitch_raw)
    bias = {m: tc.season_bias(rows, m) for m in tc.METRICS}
    return {"tracking_missing_game": missing_rows(season, missing_raw),
            "tracking_stadium_bias": bias_rows(season, bias),
            "tracking_pitcher_shift": shift_rows(season, tc.pitcher_shifts(rows, bias))}


def summary(tables):
    miss, bias, shift = (tables[t] for t in TABLES)
    n, loc = sum(r[6] for r in miss), sum(r[7] for r in miss)
    return ("경기 %d, 투구 %d, 위치 누락 %d, 치우침 칸 %d, 대상 투수 %d명, 이탈 %d명"
            % (len(miss), n, loc, len(bias), len({r[1] for r in shift}), len({r[1] for r in shift if r[10]})))


def write_season(con, season, tables):
    cur = con.cursor()
    try:
        con.begin()
        for table, rows in tables.items():
            cols = TABLES[table]
            cur.execute("DELETE FROM %s WHERE season = %%s" % table, (season,))
            cur.executemany("INSERT INTO %s (%s) VALUES (%s)"
                            % (table, ", ".join(cols), ", ".join(["%s"] * len(cols))), rows)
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
    if min(seasons) < FIRST_SEASON:
        raise SystemExit("%d 년부터만 만듭니다" % FIRST_SEASON)

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for season in seasons:
            t = time.time()
            cur = con.cursor()
            cur.execute(MISSING_SQL, date_range(season))
            missing = cur.fetchall()
            cur.execute(PITCH_SQL, date_range(season))
            tables = season_tables(season, missing, cur.fetchall())
            print("%d: %s, %.1f초" % (season, summary(tables), time.time() - t), flush=True)
            if not args.dry_run and missing:
                write_season(con, season, tables)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
