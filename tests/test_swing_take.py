# -*- coding: utf-8 -*-
"""Swing/Take 표(swing_take, 2026-12-20)."""
import re as regex
from pathlib import Path

import pytest

from data_collection import pitch_value_calc as pv
from data_collection import swing_take as m
from tests.test_pitch_value_calc import at, row

ROOT = Path(__file__).resolve().parent.parent
RE = {(0, 0, 0, 0): 0.5, (0, 0, 1, 0): 0.6}


def halves():
    h = [at(dict(row(1, ptype="직구", result="볼"), batter_ID=7), 0.0, 2.5),                       # heart 테이크, 타자 +0.1
         at(dict(row(2, balls=1, result="타격", ptype="커브", runs=1), batter_ID=7, pa_result="안타"), 1.9, 2.5),  # waste 스윙 +0.4
         dict(row(3, inning=2, ptype="직구"), batter_ID=7)]                                         # 위치 없음 → 뺌
    return [h[:2], h[2:]]


def by_key(out):
    return {(r["role"], r["player_id"], r["pitch_code"], r["zone"]): r for r in out}


def test_스윙_테이크_존_구종_역할별_합():
    out = by_key(m.aggregate(2024, halves(), dict(RE)))
    b = out[("B", 7, "FF", "heart")]
    assert b["n_tk"] == 1 and b["n_sw"] == 0 and b["rv_tk"] == pytest.approx(0.1)
    b2 = out[("B", 7, "CU", "waste")]
    assert b2["n_sw"] == 1 and b2["rv_sw"] == pytest.approx(0.4)
    # 같은 공의 투수 쪽은 부호가 반대입니다.
    assert out[("P", 1, "FF", "heart")]["rv_tk"] == pytest.approx(-0.1)
    assert out[("P", 1, "CU", "waste")]["rv_sw"] == pytest.approx(-0.4)
    assert len(out) == 4  # 위치 없는 공은 뺌


def test_투수_합은_존별_투수_가치와_같습니다():
    hs = halves()
    out = m.aggregate(2024, hs, dict(RE))
    z = pv.zone_values(hs, dict(RE))
    for (pid, zone), (n, rv) in z.items():
        rows = [r for r in out if r["role"] == "P" and r["player_id"] == pid and r["zone"] == zone]
        assert sum(r["n_sw"] + r["n_tk"] for r in rows) == n
        assert sum(r["rv_sw"] + r["rv_tk"] for r in rows) == pytest.approx(rv)


def test_ddl_칸은_COLS_와_같습니다():
    ddl = (ROOT / "migration/mysql/swing_take.sql").read_text(encoding="utf-8")
    assert tuple(regex.findall(r"^\s+`(\w+)`", ddl, regex.M)) == m.COLS
