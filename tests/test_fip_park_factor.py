# -*- coding: utf-8 -*-
"""구장별 FIP 파크팩터(park_factors/fip_park_factor.py)와 공통 규칙(park_rules.py)입니다."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import fip_park_factor as f  # noqa: E402
import park_rules as pr  # noqa: E402

LG = {"hr": 1.2, "bb": 1.3, "k": -1.7, "const": 3.7}


def g(season, home, away, park, hr=2, bb=8, k=14, pa=80):
    return dict(season=season, home=home, away=away, park=park, hr=hr, bb=bb, k=k, pa=pa)


def test_세_시즌_창():
    assert pr.window(2026, 2008, 2026) == [2024, 2025, 2026]
    assert pr.window(2008, 2008, 2026) == [2008, 2009, 2010]
    assert pr.window(2008, 2008, 2008) == [2008]


def test_파크팩터_식():
    assert pr.ratio(2.0, 1.0) == pytest.approx(20 / 11)
    assert pr.ratio(1.0, 1.0) == 1.0
    assert pr.ratio(0, 0) is None


def test_홈런이_두_배인_구장():
    sajik = pr.team_park("LT", 2026)
    games = [g(2026, "LT", "NC", sajik, hr=4), g(2026, "NC", "LT", pr.team_park("NC", 2026), hr=2)]
    c = f.components(games, 2026, 2008, 2026)[sajik]
    assert c["hr"] == pytest.approx(20 / 11)
    assert c["bb"] == c["k"] == 1.0


def test_새_구장은_있는_해만_봅니다():
    new, old = pr.team_park("HH", 2025), pr.team_park("HH", 2024)
    assert new != old
    games = [g(2024, "HH", "LT", old, hr=9), g(2024, "LT", "HH", pr.team_park("LT", 2024), hr=9),
             g(2025, "HH", "LT", new, hr=2), g(2025, "LT", "HH", pr.team_park("LT", 2025), hr=2)]
    out = f.components(games, 2025, 2008, 2026)
    assert out[new]["hr"] == pytest.approx(1.0)         # 2024 원정 홈런 9개는 들어가지 않습니다
    assert old not in out                                # 그해 쓰지 않은 구장은 없습니다


def test_보조_구장은_주_구장으로_치지_않습니다():
    assert pr.park_full("LT", "울산", 2026) is None
    assert pr.park_full("LT", "사직", 2026) == pr.team_park("LT", 2026)


def test_FIP_파크팩터는_절반만_반영합니다():
    assert f.fip_pf({"hr": 1.0, "bb": 1.0, "k": 1.0}, LG) == pytest.approx(1.0)
    ra9 = sum(LG.values())
    assert f.fip_pf({"hr": 1.5, "bb": 1.0, "k": 1.0}, LG) == pytest.approx(1 + 1.2 * 0.5 / ra9 / 2)


def test_삼진이_많은_구장은_투수에게_유리합니다():
    assert f.fip_pf({"hr": 1.0, "bb": 1.0, "k": 1.1}, LG) < 1
