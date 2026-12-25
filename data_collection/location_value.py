# -*- coding: utf-8 -*-
"""위치 가치(공을 던진 자리의 득점 가치) 계산입니다.

GoodLOC% 의 느낌 배점을 실제 득점 가치로 바꾼 지표입니다. 구종 2묶음 x 카운트 3묶음 x 구역 11개마다
공 하나의 평균 득점 가치를 배점으로 쓰고, 같은 시즌·구종·카운트의 리그 평균을 뺍니다. 실점을 막는 쪽이 + 입니다.
설계와 시험 결과: docs/superpowers/specs/2026-12-25-location-value-design.md

배점표(location_value_table.json)는 손으로 고치지 않습니다. 시즌끼리 견줄 수 있게 한 번 만들어 고정했습니다.
다시 만들면 모든 시즌의 값이 바뀌므로 good_location_season.py 로 10시즌을 모두 다시 채워야 합니다.

    py data_collection/location_value.py --from 2017 --to 2026           # 보기만
    py data_collection/location_value.py --from 2017 --to 2026 --write   # 배점표 파일을 바꿈(DB 는 읽기만)
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import good_location_calc as gl  # noqa: E402
from data_collection import pitch_value_calc as pv  # noqa: E402

TABLE_PATH = Path(__file__).resolve().parent / "location_value_table.json"
N_REGIONS = 11
CELL_KEYS = tuple("%s|%s" % (g, c) for g in ("fb", "bb") for c in ("ahead", "even", "behind"))


def region_of(u, v):
    """구역 번호입니다. 0 한가운데, 1 존 안쪽, 2·3 존 안 가장자리(3 은 위쪽), 4·5·6 존 바로 아래·옆·위,
    7·8·9 멀리 아래·옆·위, 10 크게 벗어남. 좌표는 존 중심이 0, 존 끝이 ±1 입니다."""
    r = max(abs(u), abs(v))
    if r < 1 / 3:
        return 0
    if r < 0.67:
        return 1
    if r <= 1:
        return 3 if v >= 0.67 else 2
    if r >= 2:
        return 10
    return (4 if r < 1.33 else 7) + (0 if v < -1 else 2 if v > 1 else 1)


def cell_key(group, count):
    return "%s|%s" % ("fb" if group == "fb" else "bb", count)


def load_table():
    return json.loads(TABLE_PATH.read_text(encoding="utf-8"))


def season_values(rows, table=None):
    """{(투수 ID, 구종 묶음, 카운트): 위치 가치 합(득점)} 입니다. 한 시즌의 공을 모두 넣어야 합니다.

    세는 공과 키는 good_location_calc.season_counts 와 같습니다."""
    cells = (table or load_table())["cells"]
    mine, league = {}, {}
    for r in rows:
        k = gl.classify(r)
        if k is None:
            continue
        g, c = k[:2]
        x = cells[cell_key(g, c)][region_of(*gl._uv(r))]
        for d, key in ((mine, (r["pitcher_ID"], g, c)), (league, (g, c))):
            a = d.setdefault(key, [0, 0.0])
            a[0] += 1
            a[1] += x
    return {k: s - n * league[k[1:]][1] / league[k[1:]][0] for k, (n, s) in mine.items()}


# ---- 배점표 만들기 ----

def new_cells():
    return {k: [[0, 0.0] for _ in range(N_REGIONS)] for k in CELL_KEYS}


def add_cells(acc, rows):
    """한 시즌의 정규시즌 행(pitch_run_value 의 읽기 순서)을 칸마다 더합니다. 기대 득점은 그 시즌 것을 씁니다."""
    halves = pv.split_halves(rows)
    re, _ = pv.expectancy_table(halves)
    for r, delta in pv.pitch_deltas(halves, re):
        k = gl.classify(r)
        if k is None:
            continue
        a = acc[cell_key(*k[:2])][region_of(*gl._uv(r))]
        a[0] += 1
        a[1] -= delta


def make_table(acc, seasons):
    return {"seasons": [min(seasons), max(seasons)],
            "pitches": sum(n for v in acc.values() for n, _ in v),
            "cells": {k: [round(s / n, 6) if n else 0.0 for n, s in v] for k, v in acc.items()},
            "counts": {k: [n for n, _ in v] for k, v in acc.items()}}


def main(argv=None):
    from data_collection import pitch_run_value as prv
    from migration.mysql import conn as myconn
    ap = argparse.ArgumentParser()
    ap.add_argument("--from", dest="from_", type=int, required=True)
    ap.add_argument("--to", type=int, required=True)
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args(argv)
    seasons = range(args.from_, args.to + 1)
    acc, con = new_cells(), myconn.connect()
    try:
        for y in seasons:
            cur = con.cursor()
            cur.execute(prv.fetch_sql(), (y * 10000, (y + 1) * 10000))
            add_cells(acc, [dict(zip(prv.COLS, r)) for r in cur.fetchall()])
            print("%d: 더했습니다" % y, flush=True)
    finally:
        con.close()
    table = make_table(acc, seasons)
    print("공 %d개, 가장 작은 칸 %d개" % (table["pitches"], min(map(min, table["counts"].values()))))
    for k, v in table["cells"].items():
        print("%-10s" % k, " ".join("%6.1f" % (100 * x) for x in v))
    if args.write:
        TABLE_PATH.write_text(json.dumps(table, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print("썼습니다: %s" % TABLE_PATH)


if __name__ == "__main__":
    main()
