# -*- coding: utf-8 -*-
"""GoodLOC% 배점과 집계입니다(2026-12-24). 공은 지어낸 것입니다."""
from pathlib import Path

import pytest

from data_collection import good_location_calc as gl
from data_collection import good_location_season as gs
from data_collection import pitch_value_calc as pv

ROOT = Path(__file__).resolve().parent.parent
# 존 중심 0, 존 끝 ±1 좌표의 대표 자리입니다.
SPOT = {"middle": (0, 0), "heart": (.5, 0), "in_side": (.8, 0), "in_top": (0, .8), "in_low": (0, -.8),
        "out_side": (1.2, 0), "out_low": (0, -1.2), "out_top": (0, 1.2), "ch_side": (1.7, 0),
        "ch_low": (0, -1.7), "ch_top": (0, 1.7), "ch_top_corner": (1.7, 1.7), "waste": (0, -2.5)}
WANT = {  # 원작 영상 그림의 1점·2점 자리입니다. 없는 자리는 0점입니다.
    ("fb", "even"): {"heart": 1, "out_top": 1, "ch_top": 1, "in_side": 2, "in_top": 2, "in_low": 2},
    ("fb", "behind"): {"middle": 1, "heart": 1, "in_side": 2, "in_top": 2, "in_low": 2},
    ("fb", "ahead"): {"in_side": 1, "in_top": 1, "in_low": 1, "out_side": 2, "out_low": 2, "out_top": 2, "ch_top": 2},
    ("sl", "even"): {"in_side": 1, "in_low": 1, "ch_side": 1, "ch_low": 1, "out_side": 2, "out_low": 2},
    ("sl", "behind"): {"heart": 1, "in_side": 2, "in_low": 2},
    ("sl", "ahead"): {"out_side": 1, "out_low": 1, "ch_side": 2, "ch_low": 2},
}


@pytest.mark.parametrize("group,count", list(WANT))
def test_score_map(group, count):
    got = {s: gl.score(group, count, *uv) for s, uv in SPOT.items()}
    assert {s: v for s, v in got.items() if v} == WANT[(group, count)]


def test_breaking_types_share_one_map():
    for c in gl.COUNTS:
        for uv in SPOT.values():
            assert len({gl.score(g, c, *uv) for g in ("sl", "cu", "ch", "fs", "ot")}) == 1


def test_counts_are_from_the_pitcher_side():
    want = {"ahead": [(0, 1), (0, 2), (1, 2)], "even": [(0, 0), (1, 1), (2, 2)],
            "behind": [(1, 0), (2, 0), (3, 0), (2, 1), (3, 1), (3, 2)]}
    for k, v in want.items():
        assert all(gl.count_of(*c) == k for c in v)
    assert gl.count_of(4, 0) is None and gl.count_of(0, 3) is None


def pitch(**kw):
    r = dict(pitcher_ID=1, pitch_type="직구", pitch_result="볼", balls=0, strikes=0, px=0.8 * pv.HALF_W, pz=2.5,
             sz_top=3.5, sz_bot=1.5)
    r.update(kw)
    return r


def test_counts_and_rate():
    got = gl.season_counts([pitch(), pitch(px=0.0), pitch(pitch_type="포크", px=0.0, pz=1.3),
                            pitch(px=None), pitch(pitch_type=None), pitch(pitcher_ID=None), pitch(sz_top=None)])
    assert got == {(1, "fb", "even"): [2, 0, 1], (1, "fs", "even"): [1, 0, 1]}
    assert gl.rate(got.values()) == pytest.approx(400 / 3)
    assert gl.rate([]) is None


def test_skipped_seasons_and_columns():
    assert set(gs.SKIP) == {2016}
    assert gs.date_range(2025) == (20250000, 20260000)
    assert gs.date_range(2026) == (20260000, 20270000)      # 시즌 전체를 셉니다
    ddl = "".join((ROOT / "migration/mysql" / f).read_text(encoding="utf-8")
                  for f in ("good_location_season.sql", "good_location_value.sql"))
    assert all("`%s`" % c in ddl for c in gs.COLS)
    assert gs.COLS[-1] == "loc_value"
    k = (1, "fb", "even")
    assert gs.table_rows(2025, {k: [2, 0, 1]}, {k: .12345678}) == [(2025,) + k + (2, 0, 1, .123457)]


def test_article_map_matches_score():
    """아티클 배점 그림(js/article/good-location.js)이 계산과 같은지 봅니다."""
    edges = [-2, -1.33, -1, -.67, -1 / 3, 1 / 3, .67, 1, 1.33, 2]
    mid = [(a + b) / 2 for a, b in zip(edges, edges[1:])]
    js = (ROOT / "dashboard_js/js/article/good-location.js").read_text(encoding="utf-8")
    for g in ("fb", "sl"):
        for c in gl.COUNTS:
            rows = ["".join(str(gl.score(g, c, u, v)) for u in mid) for v in reversed(mid)]
            assert "'%s_%s': [%s]" % (g, c, ", ".join("'%s'" % r for r in rows)) in js
