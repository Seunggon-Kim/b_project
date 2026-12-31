# -*- coding: utf-8 -*-
"""Swing/Take 표(swing_take)를 만듭니다(2026-12-20).

선수 통계 'Swing/Take' 묶음(Savant Swing/Take 순위표 모양)이 읽습니다. 공마다 매기는 구종 가치
(pitch_value_calc.pitch_deltas, pitch_run_value.py 와 같은 계산)를 공격 존(heart·shadow·chase·waste)과
스윙·테이크로 나눠, 시즌 × 역할 × 선수 × 구종 코드 × 존으로 더합니다. 기존 표는 건드리지 않습니다.

    py data_collection/swing_take.py --season 2024 --dry-run
    py data_collection/swing_take.py --current          # daily
    py data_collection/swing_take.py --from 2016 --to 2026

- 스윙: 공 결과가 타격·파울·헛스윙·번트파울·번트헛스윙(선수 통계·선수 분석 선구와 같은 분류). 그 밖은 테이크.
- 부호: 투수(P) 는 실점을 막으면 +, 타자(B) 는 득점을 만들면 +(같은 공의 값이 반대).
- 구종 코드는 pitch_arsenal_season 과 같습니다(FF·SI·FC·SL·ST·CU·CH·FS·KN·SV·OT).
- 위치 없는 공은 존이 없어 뺍니다(투수 Pitching Run Value 존별 표와 같음). 투수·타자 ID 가 없거나 0 이하면 그 쪽만 뺍니다.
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
from data_collection.pitch_arsenal_season import code_of  # noqa: E402
from data_collection.pitch_run_value import COLS as PBP_COLS, fetch_sql, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
COLS = ("season", "role", "player_id", "pitch_code", "zone", "n_sw", "rv_sw", "n_tk", "rv_tk")


def aggregate(season, halves, re):
    """(역할, 선수, 구종 코드, 존) → [스윙 수, 스윙 가치, 테이크 수, 테이크 가치] 를 줄로 냅니다."""
    acc = {}
    for r, delta in pv.pitch_deltas(halves, re):
        z = pv.zone_of(r)
        if z is None:
            continue
        swing = r.get("pitch_result") in pv.SWING
        code = code_of(r["pitch_type"])
        for role, key, sign in (("P", "pitcher_ID", -1.0), ("B", "batter_ID", 1.0)):
            pid = r.get(key)
            if pid is None or int(pid) <= 0:
                continue
            a = acc.setdefault((role, int(pid), code, z), [0, 0.0, 0, 0.0])
            if swing:
                a[0] += 1
                a[1] += sign * delta
            else:
                a[2] += 1
                a[3] += sign * delta
    order = {z: i for i, z in enumerate(pv.ZONES)}
    out = []
    for (role, pid, code, z), a in sorted(acc.items(), key=lambda kv: (kv[0][0], kv[0][1], kv[0][2], order[kv[0][3]])):
        out.append({"season": season, "role": role, "player_id": pid, "pitch_code": code, "zone": z,
                    "n_sw": a[0], "rv_sw": round(a[1], 4), "n_tk": a[2], "rv_tk": round(a[3], 4)})
    return out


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
        cur.execute("DELETE FROM swing_take WHERE season = %s", (season,))
        cur.executemany("INSERT INTO swing_take (%s) VALUES (%s)" % (", ".join(COLS), ", ".join(["%s"] * len(COLS))),
                        [tuple(r[c] for c in COLS) for r in out])
        refresh_counts(cur, ("swing_take",))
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
            print("%d: PBP %d행, 줄 %d, 투수 합 %+.1f점(스윙 %+.1f·테이크 %+.1f), %.1f초"
                  % (season, len(rows), len(out), sum(r["rv_sw"] + r["rv_tk"] for r in p),
                     sum(r["rv_sw"] for r in p), sum(r["rv_tk"] for r in p), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, out)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
