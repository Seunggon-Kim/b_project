# -*- coding: utf-8 -*-
"""위치 가치(공 100개당 득점) 계산입니다(2026-12-25). 공은 지어낸 것입니다."""
import json
from pathlib import Path

import pytest

from data_collection import good_location_calc as gl
from data_collection import location_value as lv
from data_collection import pitch_value_calc as pv

ROOT = Path(__file__).resolve().parent.parent


@pytest.mark.parametrize("u,v,want", [
    (0, 0, 0), (.33, 0, 0), (1 / 3, 0, 1), (0, .66, 1), (.67, 0, 2), (0, -.8, 2), (1, 0, 2),
    (0, .67, 3), (1, 1, 3), (0, -1.01, 4), (1.2, -1.2, 4), (1.01, 0, 5), (-1.2, .9, 5), (0, 1.01, 6), (1.2, 1.2, 6),
    (0, -1.33, 7), (1.9, -1.1, 7), (1.33, 0, 8), (-1.9, -1, 8), (0, 1.33, 9), (1.9, 1.9, 9), (2, 0, 10), (0, -2.5, 10)])
def test_regions(u, v, want):
    assert lv.region_of(u, v) == want


def pitch(u=0.0, v=0.0, **kw):
    r = dict(pitcher_ID=1, pitch_type="직구", pitch_result="볼", balls=0, strikes=0,
             px=u * pv.HALF_W, pz=2.5 + v, sz_top=3.5, sz_bot=1.5)
    r.update(kw)
    return r


def flat(**cells):
    t = {k: [0.0] * lv.N_REGIONS for k in lv.CELL_KEYS}
    t.update(cells)
    return {"cells": t}


def test_value_is_relative_to_the_same_type_and_count():
    t = flat(**{"fb|even": [.02, .04] + [0] * 9, "bb|even": [.10] + [0] * 10})
    rows = [pitch(), pitch(.5), pitch(.5, pitcher_ID=2), pitch(pitch_type="커브"), pitch(pitch_type="포크", pitcher_ID=2),
            pitch(px=None), pitch(pitch_type=None)]
    got = lv.season_values(rows, t)
    mean = (.02 + .04 + .04) / 3
    assert got[(1, "fb", "even")] == pytest.approx(.06 - 2 * mean)
    assert got[(2, "fb", "even")] == pytest.approx(.04 - mean)
    # 변화구끼리도 구종이 다르면 따로 견줍니다.
    assert got[(1, "cu", "even")] == pytest.approx(0) and got[(2, "fs", "even")] == pytest.approx(0)
    assert sum(got.values()) == pytest.approx(0)
    assert set(got) == set(gl.season_counts(rows))


def half(*rows):
    base = dict(gameID="20250401AABB02025", inning=1, inning_topbot="초", outs=0, on_1b=0, on_2b=0, on_3b=0,
                runs_scored=0, stands="우", throws="우", batter_ID=9, pa_result=None)
    return [dict(base, pbp_id=i, **r) for i, r in enumerate(rows)]


def test_table_is_the_mean_run_value_for_the_pitcher():
    rows = half(pitch(), pitch(1.5, strikes=1, runs_scored=0), pitch(balls=1, strikes=1, runs_scored=1, pitch_result="타격"))
    acc = lv.new_cells()
    lv.add_cells(acc, rows)
    halves = pv.split_halves(rows)
    re, _ = pv.expectancy_table(halves)
    d = [-x for _, x in pv.pitch_deltas(halves, re)]
    t = lv.make_table(acc, [2025])
    assert t["cells"]["fb|even"][0] == pytest.approx((d[0] + d[2]) / 2, abs=1e-6)
    assert t["cells"]["fb|ahead"][8] == pytest.approx(d[1], abs=1e-6)
    assert t["counts"]["fb|even"][0] == 2 and t["pitches"] == 3 and t["seasons"] == [2025, 2025]
    assert t["cells"]["bb|ahead"][0] == 0.0      # 공이 없는 칸


def test_stored_table():
    t = json.loads((ROOT / "data_collection/location_value_table.json").read_text(encoding="utf-8"))
    assert t["seasons"] == [2017, 2026]
    assert set(t["cells"]) == set(t["counts"]) == set(lv.CELL_KEYS) and len(lv.CELL_KEYS) == 6
    assert all(len(v) == lv.N_REGIONS == 11 for d in (t["cells"], t["counts"]) for v in d.values())
    assert sum(map(sum, t["counts"].values())) == t["pitches"] > 2_100_000
    assert min(map(min, t["counts"].values())) > 5000
    # 뒤진 카운트에 크게 벗어난 빠른 공이 가장 손해이고, 존 안 가장자리는 늘 이득입니다.
    assert min(map(min, t["cells"].values())) == t["cells"]["fb|behind"][10]
    assert all(v[2] > 0 and v[10] < 0 for v in t["cells"].values())
