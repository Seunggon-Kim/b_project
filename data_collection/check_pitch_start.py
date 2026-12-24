# -*- coding: utf-8 -*-
"""새로 쌓인 투구의 위치가 맞는지 자동 판정(ABS)으로 봅니다(읽기만, 2026-12-24).

    py data_collection/check_pitch_start.py --days 7
    py data_collection/check_pitch_start.py --from 20260701 --to 20260731

네이버가 추적값의 시작점을 예고 없이 바꾸면 px·pz 가 조용히 틀립니다(2026-07-16 에 50 → 55ft).
볼·스트라이크 판정은 기계가 하므로, 저장된 위치로 판정을 다시 해 보면 거의 맞아야 합니다.

- 2026 정규시즌 720경기를 재 보니 한 경기 일치율이 시작점이 맞으면 95.7% 이상, 5ft 틀리면 90.3%
  이하였습니다. 하루로 묶으면 2ft 만 틀려도 158일 가운데 157일 이상이 95% 를 밑돕니다. 그래서
  95% 를 밑돌면 알립니다.
- 밑돌면 어느 시작점에서 가장 잘 맞는지도 보여 줍니다. 그 값으로 crawler/game_parse.py 의
  START_Y 에 날짜와 거리를 한 줄 더하고, 이미 쌓인 줄을 고칩니다.
- 판정 존이 바뀌는 해에는 ZONE 을 다시 맞춰야 합니다. ABS 를 쓰지 않은 2023년까지는 맞지 않습니다.

기준을 밑돈 날이 있으면 종료 코드가 1 입니다. 예약 작업에는 아직 넣지 않았습니다.
"""
import argparse
import datetime
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for p in (ROOT, ROOT / "crawler"):
    if str(p) not in sys.path:
        sys.path.insert(0, str(p))

from game_parse import pitch_location_break  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
TRACK = ("x0", "z0", "vx0", "vy0", "vz0", "ax", "ay", "az")
COLS = ("game_date", "pitch_result", "px", "pz", "sz_top", "sz_bot", "y0") + TRACK
CALLS = ("볼", "스트라이크")
# 2026 전반기 판정에 가장 잘 맞는 존입니다: 좌우 끝, 아래 끝에서 더할 값, 위 끝에서 더할 값(ft).
# 공의 지름만큼 넓고, 위쪽은 원천의 sz_top 보다 조금 높습니다.
ZONE = (0.88, 0.0, 0.2)
MIN_AGREE = 0.95
MIN_CALLS = 100
GRID = [40.5 + 0.5 * i for i in range(50)]     # 40.5 ~ 65ft


def locate(y0, r):
    return pitch_location_break(y0, **{k: r[k] for k in TRACK})[:2]


def in_zone(xz, r):
    return abs(xz[0]) <= ZONE[0] and r["sz_bot"] + ZONE[1] <= xz[1] <= r["sz_top"] + ZONE[2]


def agree(rows, where):
    return sum(in_zone(where(r), r) == (r["pitch_result"] == "스트라이크") for r in rows) / len(rows)


def check_day(rows):
    """하루치의 판정 수·일치율입니다. ok 는 판정이 모자라면 None 입니다."""
    rows = [r for r in rows if r["pitch_result"] in CALLS and all(r[k] is not None for k in COLS)]
    out = {"calls": len(rows), "agree": None, "best_y": None, "ok": None}
    if len(rows) < MIN_CALLS:
        return out
    out["agree"] = agree(rows, lambda r: (r["px"], r["pz"]))
    out["ok"] = out["agree"] >= MIN_AGREE
    if not out["ok"]:
        out["best_y"] = max(GRID, key=lambda y: agree(rows, lambda r: locate(y, r)))
    return out


def report(rows):
    """날마다 한 줄씩 찍고, 밑돈 날이 있으면 1 을 돌려줍니다."""
    days = defaultdict(list)
    for r in rows:
        days[r["game_date"]].append(r)
    failed = 0
    for d in sorted(days):
        c = check_day(days[d])
        if c["ok"] is None:
            print("%d: 판정 %d개로 모자라 보지 않았습니다" % (d, c["calls"]), flush=True)
            continue
        used = sorted({r["y0"] for r in days[d] if r["y0"] is not None})
        print("%d: 판정 %d개, 일치 %.1f%%%s" % (d, c["calls"], 100 * c["agree"], "" if c["ok"] else
              " ← 낮습니다. 저장한 시작점 %s ft, 가장 잘 맞는 시작점 %.1f ft" % (used, c["best_y"])), flush=True)
        failed += not c["ok"]
    return 1 if failed else 0


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=7)
    ap.add_argument("--from", dest="from_", type=int)
    ap.add_argument("--to", type=int)
    args = ap.parse_args(argv)
    today = datetime.datetime.now(KST).date()
    first = args.from_ or int((today - datetime.timedelta(days=args.days)).strftime("%Y%m%d"))
    last = args.to or int(today.strftime("%Y%m%d"))

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        cur = con.cursor()
        cur.execute("SELECT " + ", ".join(COLS) + " FROM play_by_play WHERE game_date BETWEEN %s AND %s "
                    "AND px IS NOT NULL AND pitch_result IN ('볼', '스트라이크')", (first, last))
        rows = [dict(zip(COLS, r)) for r in cur.fetchall()]
    finally:
        con.close()
    if not rows:
        print("%d~%d 에 볼 공이 없습니다" % (first, last))
        return 0
    return report(rows)


if __name__ == "__main__":
    sys.exit(main())
