# -*- coding: utf-8 -*-
"""존 칸별 Run Value 표(zone_run_value)를 만듭니다(2026-12-30).

선수 분석 '존별 성적' 카드(Savant Zone Charts 모양)의 Run Value 그림 네 개가 읽습니다. 공마다 매기는
구종 가치(pitch_value_calc.pitch_deltas, swing_take.py 와 같은 공·같은 값)를 존 13칸과 상대 손으로 나눠,
시즌 × 역할 × 선수 × 상대 손 × 존 칸으로 더합니다. 기존 표는 건드리지 않습니다.

    py data_collection/zone_run_value.py --season 2024 --dry-run
    py data_collection/zone_run_value.py --current          # daily
    py data_collection/zone_run_value.py --from 2016 --to 2026

- 존 칸: 1~9 는 존 안 3x3, 11~14 는 존 밖 네 귀퉁이(pitch_value_calc.game_zone, src/routes/zoneStats.js 와 같음).
- 상대 손: 투수(P) 줄은 타자 손, 타자(B) 줄은 투수 손(L·R). 양타는 투수 손의 반대이고, 모르면 빈 글자입니다
  (src/routes/pitchTrend.js BAT_SIDE·PIT_SIDE 와 같은 규칙. 기본 키라 NULL 을 쓰지 않습니다).
- 스윙(sw)·테이크(tk) 분류와 부호는 swing_take.py 와 같습니다. 컨택(ct)은 스윙 가운데 타격·파울·번트파울입니다.
- 위치나 구종이 없는 공은 뺍니다. 투수·타자 ID 가 없거나 0 이하면 그 쪽만 뺍니다.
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
from data_collection.pitch_run_value import COLS as PBP_COLS, fetch_sql, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
COLS = ("season", "role", "player_id", "side", "zone", "n_sw", "rv_sw", "n_tk", "rv_tk", "n_ct", "rv_ct")
HAND = {"좌": "L", "우": "R"}


def side_of(role, r):
    """상대 손(L·R)입니다. 모르면 빈 글자."""
    pit = HAND.get(r.get("throws"), "")
    if role == "B":
        return pit
    if r.get("stands") == "양":
        return {"R": "L", "L": "R"}.get(pit, "")
    return HAND.get(r.get("stands"), "")


def aggregate(season, halves, re):
    """(역할, 선수, 상대 손, 존 칸) → 스윙·테이크·컨택의 수와 가치를 줄로 냅니다."""
    acc = {}
    for r, delta in pv.pitch_deltas(halves, re):
        z = pv.game_zone(r)
        if z is None:
            continue
        res = r.get("pitch_result")
        for role, key, sign in (("P", "pitcher_ID", -1.0), ("B", "batter_ID", 1.0)):
            pid = r.get(key)
            if pid is None or int(pid) <= 0:
                continue
            a = acc.setdefault((role, int(pid), side_of(role, r), z), [0, 0.0, 0, 0.0, 0, 0.0])
            i = 0 if res in pv.SWING else 2
            a[i] += 1
            a[i + 1] += sign * delta
            if res in pv.CONTACT:
                a[4] += 1
                a[5] += sign * delta
    return [dict(zip(COLS, (season,) + key + (a[0], round(a[1], 4), a[2], round(a[3], 4), a[4], round(a[5], 4))))
            for key, a in sorted(acc.items())]


def compute(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    rows = [dict(zip(PBP_COLS, r)) for r in cur.fetchall()]
    halves = pv.split_halves(rows)
    re, _ = pv.expectancy_table(halves)
    return rows, aggregate(season, halves, re)


def write_season(con, season, out):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM zone_run_value WHERE season = %s", (season,))
        cur.executemany("INSERT INTO zone_run_value (%s) VALUES (%s)" % (", ".join(COLS), ", ".join(["%s"] * len(COLS))),
                        [tuple(r[c] for c in COLS) for r in out])
        refresh_counts(cur, ("zone_run_value",))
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

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for i, season in enumerate(seasons):
            if i and args.pause:
                time.sleep(args.pause)
            t = time.time()
            rows, out = compute(con, season)
            if not rows:
                print("%d: 정규시즌 PBP 가 없어 건너뜁니다" % season, flush=True)
                continue
            p = [r for r in out if r["role"] == "P"]
            print("%d: PBP %d행, 줄 %d, 투수 공 %d개, 투수 합 %+.1f점(스윙 %+.1f·테이크 %+.1f·컨택 %+.1f), %.1f초"
                  % (season, len(rows), len(out), sum(r["n_sw"] + r["n_tk"] for r in p),
                     sum(r["rv_sw"] + r["rv_tk"] for r in p), sum(r["rv_sw"] for r in p),
                     sum(r["rv_tk"] for r in p), sum(r["rv_ct"] for r in p), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, out)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
