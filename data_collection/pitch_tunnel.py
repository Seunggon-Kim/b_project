# -*- coding: utf-8 -*-
"""결정 시점까지의 궤적·비교 구종 오답률 표 세 개를 만듭니다(2026-12-30).

선수 분석 '궤적' 카드(GET /players/:id/tunnel)와 선수 통계 '구종 구분' 보기(GET /stats/pitch_tunnel)가
읽습니다. 계산은 pitch_tunnel_calc.py 입니다. 한 시즌 정규시즌 PBP 를 읽어 그 시즌 행을 한 트랜잭션에서 바꿉니다.

    py data_collection/pitch_tunnel.py --season 2026 --dry-run
    py data_collection/pitch_tunnel.py --current          # daily
    py data_collection/pitch_tunnel.py --from 2017 --to 2026 --pause 20
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import pitch_tunnel_calc as tc  # noqa: E402
from data_collection import pitch_value_calc as pv  # noqa: E402
from data_collection.pitch_arsenal_season import CODES, PD, SWING, WHIFF, outside_zone  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
FIRST_SEASON = 2017       # 2016 은 추적된 공이 절반뿐입니다.
READ_COLS = ("game_date", "pitcher_ID", "pitch_type", "stands", "throws", "speed", "pitch_result",
             "px", "pz", "sz_top", "sz_bot") + tc.TRACK
TYPE_COLS = ("season", "pitcher_ID", "side", "pitch_code", "n", "n_side", "speed", "fly_ms", "tc_ms",
             "zone_bot_cm", "zone_top_cm", "o_n", "o_sw", "sw", "wh", "dec_pos", "path")
PAIR_COLS = ("season", "pitcher_ID", "side", "code_a", "code_b", "n_a", "n_b", "err",
             "gap_dec_cm", "gap_home_cm", "late_ms")
SCORE_COLS = ("season", "pitcher_ID", "n", "score")
TABLES = (("pitch_tunnel_type", TYPE_COLS), ("pitch_tunnel_pair", PAIR_COLS), ("pitch_tunnel_score", SCORE_COLS))


def fetch_sql():
    reg = " AND ".join("gameID NOT LIKE '%s%%%%'" % p for p in NON_REGULAR)
    return ("SELECT /*+ MAX_EXECUTION_TIME(300000) */ " + ", ".join(READ_COLS) + " FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + reg)


def usable(r):
    """구종·투수·위치·스트라이크존·추적값이 모두 있는 공입니다(투수 ID 가 0 이하면 뺌, zone_run_value.py 와 같음)."""
    return (r["pitch_type"] in CODES and r["pitcher_ID"] is not None and int(r["pitcher_ID"]) > 0
            and r["px"] is not None and r["pz"] is not None
            and r["sz_top"] is not None and r["sz_bot"] is not None and r["sz_top"] > r["sz_bot"]
            and all(r[k] is not None for k in tc.TRACK))


def build(season, rows):
    """PBP 행 목록 → (구종 줄, 비교 줄, 점수 줄, 점검값)입니다."""
    rows = [r for r in rows if usable(r)]
    if not rows:
        return [], [], [], {"n": 0}
    T = np.array([[float(r[k]) for k in tc.TRACK] for r in rows])
    ok = tc.valid(T)
    rows, T = [r for r, k in zip(rows, ok) if k], T[ok]
    miss = np.abs(tc.at(T, tc.flight(T, tc.FRONT_FT))[:, 0] - np.array([float(r["px"]) for r in rows])) * tc.FT2CM
    out = [(r["pitch_result"] in PD and outside_zone(r), r["pitch_result"] in SWING, r["pitch_result"] in WHIFF) for r in rows]
    o, sw, wh = np.array(out, dtype=bool).T
    col = {"T": T, "code": np.array([CODES[r["pitch_type"]] for r in rows]),
           "date": np.array([int(r["game_date"]) for r in rows]),
           "speed": np.array([float(r["speed"]) if r["speed"] else np.nan for r in rows]),
           "top": np.array([float(r["sz_top"]) for r in rows]), "bot": np.array([float(r["sz_bot"]) for r in rows]),
           "o_n": o, "o_sw": o & sw, "sw": sw, "wh": wh}
    groups = {}
    for i, r in enumerate(rows):
        groups.setdefault(int(r["pitcher_ID"]), {}).setdefault(pv.bat_side(r["stands"], r["throws"]), []).append(i)
    types, pairs, scores = [], [], []
    for pid, sides in sorted(groups.items()):
        parts = []
        for side, ix in sorted(sides.items()):
            a, b, part = tc.pitcher_side(season, pid, side, {k: v[ix] for k, v in col.items()})
            types += a
            pairs += b
            parts.append(part)
        n = sum(len(ix) for ix in sides.values())
        s = tc.score_of(parts) if n >= tc.MIN_SCORE else None
        if s is not None:
            scores.append(dict(season=season, pitcher_ID=pid, n=n, score=s))
    return types, pairs, scores, {"n": len(rows), "miss_med": float(np.median(miss)), "miss_p99": float(np.quantile(miss, .99))}


def fetch(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    return [dict(zip(READ_COLS, r)) for r in cur.fetchall()]


def write_season(con, season, parts):
    cur = con.cursor()
    try:
        con.begin()
        for (table, cols), rows in zip(TABLES, parts):
            cur.execute("DELETE FROM %s WHERE season = %%s" % table, (season,))
            if rows:
                cur.executemany("INSERT INTO %s (%s) VALUES (%s)" % (table, ", ".join(cols), ", ".join(["%s"] * len(cols))),
                                [tuple(r[c] for c in cols) for r in rows])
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
    ap.add_argument("--pause", type=float, default=0.0, help="시즌 사이 쉬는 초(DB 부담을 나눔)")
    args = ap.parse_args(argv)
    seasons = seasons_from_args(args, datetime.datetime.now(KST).date())
    if min(seasons) < FIRST_SEASON:
        raise SystemExit("%d 년부터만 만듭니다" % FIRST_SEASON)

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for i, season in enumerate(seasons):
            if i and args.pause:
                time.sleep(args.pause)
            t = time.time()
            rows = fetch(con, season)
            *parts, info = build(season, rows)
            if not info["n"]:
                print("%d: 쓸 공이 없어 건너뜁니다" % season, flush=True)
                continue
            print("%d: PBP %d행 가운데 쓴 공 %d개(%.0f%%), 구종 줄 %d, 비교 줄 %d, 점수 %d명, 홈 위치 차이 중앙값 %.2fcm·상위 1%% %.2fcm, %.1f초"
                  % (season, len(rows), info["n"], 100 * info["n"] / len(rows), *map(len, parts), info["miss_med"], info["miss_p99"], time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, parts)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
