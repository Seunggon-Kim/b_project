# -*- coding: utf-8 -*-
"""승리 확률과 LI(park_factors/win_expectancy.py)를 지어낸 이닝으로 봅니다."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import win_expectancy as we  # noqa: E402

PA = we.PA


def flat(p_zero=0.5):
    """어느 상황이든 0점 아니면 1점인 분포입니다."""
    return {(o, b): [p_zero, 1 - p_zero] + [0.0] * 9 for o in range(3) for b in range(8)}


def test_마지막_이닝은_시즌마다_다릅니다():
    assert [we.last_inning(y) for y in (2008, 2009, 2024, 2025, 2027)] == [18, 12, 12, 11, 11]


def test_득점_분포는_이닝_끝까지_낸_점수입니다():
    halves = {("g", 1, True): [PA(0, 0, 0, 0, 1, 9), PA(0, 0, 1, 0, 0, 9), PA(1, 0, 1, 0, 0, 9)]}
    d = we.run_distribution(halves)
    assert d[0, 0][:2] == [0.5, 0.5]     # 첫 타석 뒤 1점, 둘째 타석 뒤 0점
    assert d[1, 0][0] == 1.0


def test_9회_이후_말_공격은_분포에서_뺍니다():
    halves = {("g", 9, False): [PA(0, 0, 0, 0, 1, 9)], ("g", 9, True): [PA(0, 0, 0, 0, 0, 8)]}
    assert we.run_distribution(halves)[0, 0][0] == 1.0


def test_끝_조건():
    m = we.WinModel(flat(), 12)
    assert m.state(9, False, 0, 0, 1) == 1.0             # 9회말은 홈이 앞서면 끝
    assert m.after(9, False, (0, 0), 1) == 1.0           # 끝내기
    assert m.after(12, False, None, 0) == 0.5            # 마지막 이닝 무승부
    assert m.after(9, False, None, -1) == 0.0            # 뒤진 채 9회말이 끝남
    assert m.after(11, False, None, 0) == m.state(12, True, 0, 0, 0)   # 동점이면 다음 이닝


def test_마지막_이닝_말의_손계산():
    m = we.WinModel(flat(0.75), 12)
    assert m.state(12, False, 0, 0, 0) == pytest.approx(0.75 * 0.5 + 0.25 * 1.0)
    assert m.state(12, False, 0, 0, -1) == pytest.approx(0.25 * 0.5)


def test_앞설수록_승률이_높습니다():
    m = we.WinModel(flat(), 11)
    p = [m.state(5, True, 0, 0, d) for d in range(-3, 4)]
    assert p == sorted(p) and p[0] < 0.5 < p[-1]


def game():
    """두 팀이 1회에 세 타석씩 치고 구원 투수가 2회에 들어오는 경기입니다."""
    half = lambda pid, d: [PA(0, 0, 0, d, 1, pid), PA(1, 0, 1, d, 0, pid), PA(2, 0, 1, d, 0, pid)]
    return {("g", 1, True): half(10, 0), ("g", 1, False): half(20, 0),
            ("g", 9, True): half(11, 0), ("g", 9, False): half(20, 0)}


def test_LI_의_평균은_1_입니다():
    h = game()
    li = we.leverage(h, we.WinModel(flat(), 12), we.transitions(h))
    vals = [x for v in li.values() for x in v]
    assert sum(vals) / len(vals) == pytest.approx(1.0)
    assert li["g", 9, True][0] > li["g", 1, True][0]     # 접전 9회가 1회보다 중요합니다


def test_gmLI_는_구원_투수가_들어온_순간만_셉니다():
    h = game()
    li = {k: [float(i + 1) for i in range(len(v))] for k, v in h.items()}
    assert we.game_li(h, li) == {11: 1.0}                # 선발 10·20 은 없습니다
