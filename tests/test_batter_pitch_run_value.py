# -*- coding: utf-8 -*-
"""타자 쪽 구종 가치(batter_pitch_run_value·_zone, 2026-12-20)."""
import re as regex
from pathlib import Path

import pytest

from data_collection import batter_pitch_run_value as m
from data_collection import pitch_value_calc as pv
from tests.test_pitch_value_calc import at, row

ROOT = Path(__file__).resolve().parent.parent
RE = {(0, 0, 0, 0): 0.5, (0, 0, 1, 0): 0.6}


def halves():
    h = [at(dict(row(1, ptype="직구", throws="좌"), batter_ID=7), 0.0, 2.5),                 # 투수 −0.1 → 타자 +0.1, heart
         at(dict(row(2, balls=1, result="타격", ptype="커브", runs=1), batter_ID=7, pa_result="안타"), 1.9, 2.5)]  # +0.4, waste
    other = [dict(row(3, inning=2, ptype="직구"), batter_ID=None),       # 타자 모름
             dict(row(4, inning=2, ptype="직구"), batter_ID=-1)]         # 자리 채움 ID
    return [h, other]


def test_구종_x_상대_투수_손_타자_쪽_부호():
    v = pv.batter_pitch_values(halves(), dict(RE))
    assert v[(7, "직구", "L")] == [1, pytest.approx(0.1)]
    assert v[(7, "커브", "R")] == [1, pytest.approx(0.4)]
    assert set(k[0] for k in v) == {7}


def test_구종_합은_타자_시즌_가치와_같습니다():
    hs = halves()
    rows = hs[0] + hs[1]
    v = pv.batter_pitch_values(hs, dict(RE))
    b = pv.batter_values(rows, hs, dict(RE))
    assert sum(x[1] for k, x in v.items() if k[0] == 7) == pytest.approx(b[7]["rv"])
    assert sum(x[0] for k, x in v.items() if k[0] == 7) == b[7]["n"]


def test_존별은_위치_있는_공만():
    z = pv.batter_zone_values(halves(), dict(RE))
    assert z[(7, "heart")] == [1, pytest.approx(0.1)]
    assert z[(7, "waste")] == [1, pytest.approx(0.4)]
    assert len(z) == 2


def test_줄_모양과_존_순서():
    vals = {(7, "커브", "R"): [1, 0.41234567], (7, "직구", "L"): [2, 0.1]}
    assert m.value_rows(2024, vals) == [(2024, 7, "직구", "L", 2, 0.1), (2024, 7, "커브", "R", 1, 0.4123)]
    zr = m.zone_rows(2024, {(7, "waste"): [1, 0.4], (7, "heart"): [1, 0.1], (3, "chase"): [2, -0.2]})
    assert [r[1:3] for r in zr] == [(3, "chase"), (7, "heart"), (7, "waste")]


def test_ddl_두_표():
    ddl = (ROOT / "migration/mysql/batter_pitch_run_value.sql").read_text(encoding="utf-8")
    tables = regex.findall(r"CREATE TABLE `(\w+)`", ddl)
    assert tables == ["batter_pitch_run_value", "batter_pitch_run_value_zone"]
    for c in ("season", "batter_ID", "pitch_type", "throws", "zone", "n", "rv"):
        assert "`%s`" % c in ddl
