# -*- coding: utf-8 -*-
"""시즌 WAR 을 뛴 팀마다 나눕니다(park_factors/team_war.py). 선수는 지어낸 것입니다."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import team_war as tw  # noqa: E402


def row(pid, war, **teams):
    return {"id": pid, "war": war, "teams": teams}


def test_한_팀에서만_뛰면_시즌_WAR_그대로입니다():
    assert tw.shares({"SK": 300}, "SK") == {"SSG": 1.0}
    assert tw.rows(2020, [row(1, 2.5, SSG=1.0)], []) == [(2020, 1, "SSG", 2.5)]


def test_시즌_중에_옮기면_타석에_비례해_나눕니다():
    share = tw.shares({"HT": 300, "WO": 100}, "키움")
    assert share == {"KIA": 0.75, "키움": 0.25}
    assert tw.rows(2026, [row(1, -2.0, **share)], []) == [(2026, 1, "KIA", -1.5), (2026, 1, "키움", -0.5)]


def test_타자와_투수_기록이_모두_있으면_구단마다_더합니다():
    got = tw.rows(2026, [row(1, 1.0, LG=1.0)], [row(1, 0.4, LG=0.5, KT=0.5)])
    assert got == [(2026, 1, "KT", 0.2), (2026, 1, "LG", 1.2)]


@pytest.mark.parametrize("old,now", [("SK", "SSG"), ("우리", "키움"), ("히어로즈", "키움"), ("넥센", "키움"), ("한화", "한화")])
def test_문자중계가_없으면_공식_기록의_구단에_모두_넣습니다(old, now):
    assert tw.shares({}, old) == tw.shares(None, old) == {now: 1.0}


def test_소속을_모르면_검사에_걸립니다():
    bat = [row(7, 1.0, **tw.shares(None, None)), row(8, 1.0, LG=1.0)]
    assert "1명 [7]" in tw.check(2026, tw.rows(2026, bat, []), bat, [])[0]


def test_저장되는_시즌_WAR_과_합이_같습니다():
    bat = [row(1, 1.23456, **tw.shares({"LG": 1, "KT": 2, "NC": 4}, None))]
    team = tw.rows(2026, bat, [])
    assert sum(r[3] for r in team) == pytest.approx(1.235, abs=1e-8)
    assert tw.check(2026, team, bat, []) == []
    assert tw.check(2026, [r[:3] + (r[3] + 0.00001,) for r in team], bat, [])
