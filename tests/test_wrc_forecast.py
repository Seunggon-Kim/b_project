# -*- coding: utf-8 -*-
"""타자 wRC+ 예측 식입니다(2026-12-25). 선수와 기록은 지어낸 것이고, 답은 손으로 계산했습니다."""
import numpy as np
import pytest

from forecast import wrc_forecast as wf


def bat(pa=500, wrc=100, k=.2, bb=.1, iso=.15, babip=.3):
    return wf.Bat(pa, wrc, k, bb, iso, babip)


def league(last=2026, n=130, seed=1):
    """2008년부터 해마다 뛰는 가상 리그입니다."""
    rng = np.random.default_rng(seed)
    stats, born = {}, {}
    for p in range(1, n + 1):
        born[p], talent = 1975 + p % 25, rng.normal(100, 20)
        for y in range(2008, last + 1):
            stats[(p, y)] = bat(int(rng.integers(110, 600)), talent + rng.normal(0, 20), rng.uniform(.1, .3),
                                rng.uniform(.05, .15), rng.uniform(.05, .25), rng.uniform(.25, .38))
    return stats, born


def test_7월_이후_생일은_한_살_어리게_셉니다():
    assert [wf.born_year(b) for b in (19950630, 19950701, "20031002")] == [1995, 1996, 2004]


def test_최근_성적은_가중_평균을_100_쪽으로_당깁니다():
    stats = {(1, 2026): bat(600, 150), (1, 2025): bat(300, 120)}
    # (5×600×150 + 4×300×120 + 1200×100) ÷ (3000 + 1200 + 1200) = 714000 ÷ 5400
    m, wpa = wf.recent(stats, set(), 1, 2026)
    assert (m, wpa) == (pytest.approx(714000 / 5400), 4200)


def test_복무로_빠진_시즌만_건너뜁니다():
    stats = {(1, 2026): bat(100, 100), (1, 2023): bat(500, 140)}
    # 복무 2024~2025: 2023 은 두 번째 시즌이라 가중치 4 입니다.
    assert wf.recent(stats, {(1, 2024), (1, 2025)}, 1, 2026)[1] == 5 * 100 + 4 * 500
    # 부상이나 2군으로 빈 해는 자리를 차지합니다. 2023 은 네 번째라 가중치 2 입니다.
    assert wf.recent(stats, set(), 1, 2026)[1] == 5 * 100 + 2 * 500


def test_나이_계수():
    assert wf.age_factor([24, 29, 34]) == pytest.approx([1.03, 1, .985])


def test_릿지_손계산():
    # 표준화하면 Z = -1, 1 이고 기울기는 2 ÷ (2 + 벌점 2) = 0.5 입니다. 새 값 4 는 Z = 3 이라 1 + 1.5 입니다.
    X, y = np.array([[0.], [2.]]), np.array([0., 2.])
    assert wf.ridge(X, y, np.ones(2), np.array([[4.]]), penalty=2) == pytest.approx([2.5])


def test_릿지_가중치는_같은_줄을_여러_번_넣은_것과_같습니다():
    rng = np.random.default_rng(3)
    X, y, new = rng.normal(size=(20, 3)), rng.normal(size=20), rng.normal(size=(4, 3))
    X = (X - X.mean(0)) / X.std(0)
    w = np.array([1., 2.] * 10)
    again = np.repeat(np.arange(20), w.astype(int))
    mean, sd = X[again].mean(0), X[again].std(0)
    A, Z = (X[again] - mean), (new - mean)
    beta = np.linalg.solve(A.T @ A + 20 * np.eye(3), A.T @ (y[again] - y[again].mean()))
    assert sd.min() > 0
    assert wf.ridge(X, y, w, new) == pytest.approx(y[again].mean() + Z @ beta)


def test_비슷한_선수는_가까울수록_크게_셉니다():
    # 한 칸짜리(최근 성적, 두 배)입니다. 표준편차 1 이라 거리는 0 과 4 입니다.
    S, change = np.array([[100.], [102.]]), np.array([10., -10.])
    moved, near = wf.similar(S, change, np.array([[100.]]))
    a, b = 1 / .3, 1 / 4.3
    assert moved == pytest.approx([(10 * a - 10 * b) / (a + b)])
    assert list(near[0]) == [0, 1]


def test_학습_줄은_결과_시즌이_마지막_시즌을_넘지_않습니다():
    stats, born = league(last=2016, n=12)
    for h in wf.HORIZONS:
        rows = wf.training(stats, born, 2014, h)
        assert max(y + h for _, y in rows) == 2014 and min(y for _, y in rows) == 2008


def test_뒤_시즌_기록은_과거_예측을_바꾸지_않습니다():
    stats, born = league(last=2020, n=40)
    before = wf.backtest({k: v for k, v in stats.items() if k[1] <= 2018}, born, set(), 2018, 1)
    after = wf.backtest(stats, born, set(), 2018, 1)
    assert before[0] == pytest.approx(after[0])


def test_100타석_미만은_대상도_학습_자료도_아닙니다():
    stats = {(1, 2025): bat(99), (1, 2026): bat(500), (2, 2025): bat(100), (2, 2026): bat(100),
             (3, 2025): bat(500), (3, 2026): bat(99)}
    assert wf.pairs(stats, {1: 1995, 2: 1995, 3: 1995}, 2025, 1) == [(2, 2025)]
    assert wf.players_of(stats, {1: 1995}, 2026) == [1]


def test_먼_해의_폭은_앞_해보다_좁지_않습니다():
    def tests(widths):
        return (np.array([float(w) for w in widths for _ in range(10)]), np.repeat([1000, 3000, 6000], 10))
    got = wf.half_widths([tests((36, 31, 28)), tests((34, 31, 30)), tests((35, 33, 29))])
    assert got == [[36, 31, 28], [36, 31, 30], [36, 33, 30]]


def test_비슷했던_타자는_본인을_빼고_한_번씩만_다섯_명입니다():
    train = [(1, 2010), (2, 2010), (2, 2011), (3, 2012), (4, 2013), (5, 2014), (6, 2015), (7, 2016)]
    assert wf.comps_of(train, range(8), 1) == [[2, 2010], [3, 2012], [4, 2013], [5, 2014], [6, 2015]]


def test_예측은_세_방법의_평균이고_선수마다_세_줄입니다():
    stats, born = league()
    rows, rmse = wf.forecast(stats, born, set(), 2026, skip={7})
    assert len(rows) == 129 * 3 and 7 not in {r.player_id for r in rows}
    assert {r.season for r in rows} == {2027, 2028, 2029}
    for r in rows:
        assert r.wrc_plus == pytest.approx((r.m_marcel + r.m_similar + r.m_ridge) / 3, abs=.11)
        assert r.hi - r.wrc_plus == pytest.approx(r.wrc_plus - r.lo, abs=.11)
        assert len(r.comps) == 5 and r.player_id not in [p for p, _ in r.comps]
    assert len(rmse) == 3 and all(10 < x < 40 for x in rmse)
