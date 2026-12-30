# -*- coding: utf-8 -*-
"""타석·WAR 예측 식입니다(2026-12-25). 선수와 기록은 지어낸 것입니다."""
import numpy as np
import pytest

from forecast import war_forecast as w
from forecast import wrc_forecast as wf
from tests.test_wrc_forecast import bat, league


def league_war(last=2026, n=130, seed=1):
    """wRC+ 가 높을수록 WAR 이 높은 가상 리그입니다. 1번은 외국인, 2번은 2024~2025년에 복무했습니다."""
    stats, born = league(last, n, seed)
    rng = np.random.default_rng(seed + 1)
    # 해마다 20% 는 100타석을 못 채워 '못 뛴 해'가 됩니다.
    for k in list(stats):
        if rng.random() < .2 and k[1] != last:
            stats[k] = stats[k]._replace(pa=40)
    wars = {k: w.War(b.pa, b.pa / 600 * (b.wrc - 70) / 15 + rng.normal(0, .3), rng.normal(0, 4), rng.normal(0, 1))
            for k, b in stats.items()}
    use = {k: w.Use(b.pa // 4, b.pa // 3, b.pa) for k, b in stats.items()}
    return w.Bats(stats, born, {(2, 2024), (2, 2025)}, wars, use, {1})


def test_로지스틱_회귀는_벌점을_넣은_우도의_꼭대기에_있습니다():
    rng = np.random.default_rng(5)
    X = rng.normal(3, 2, (60, 3))
    y = (rng.random(60) < 1 / (1 + np.exp(-(X[:, 0] - 3)))).astype(float)
    Z = (X - X.mean(0)) / X.std(0)
    # 예측값에서 계수를 되찾아, 우도의 기울기에서 벌점을 뺀 값이 0 인지 봅니다. 절편에는 벌점이 없습니다.
    p = w.logistic(X, y, X)
    beta = np.linalg.lstsq(np.c_[np.ones(60), Z], np.log(p / (1 - p)), rcond=None)[0]
    slope = np.c_[np.ones(60), Z].T @ (y - p) - 5 * np.r_[0, beta[1:]]
    assert slope == pytest.approx(np.zeros(4), abs=1e-6)


def test_로지스틱_회귀는_값이_모두_같은_칸이_있어도_풉니다():
    X = np.c_[np.arange(10.), np.ones(10)]
    p = w.logistic(X, (np.arange(10) > 4).astype(float), X)
    assert np.isfinite(p).all() and p[0] < .5 < p[9]


def test_세_해를_한_식으로_쌓습니다():
    X = np.array([[10., 2.], [20., 3.]])
    got = w.stack([(1, X), (3, X)], steps=[0])
    # 칸: 재료 두 개, 2년 뒤인지, 3년 뒤인지, (햇수 − 1) × 첫 재료
    assert got.tolist() == [[10, 2, 0, 0, 0], [20, 3, 0, 0, 0], [10, 2, 0, 1, 20], [20, 3, 0, 1, 40]]


def test_범위는_예측_크기_묶음별_10퍼센트와_90퍼센트_지점입니다():
    err = np.r_[np.arange(-5., 6.), np.arange(-50., 60., 10.)]
    pred = np.r_[np.full(11, 1.), np.full(11, 9.)]
    assert w.bands(err, pred, (5,)) == [pytest.approx((-4, 4)), pytest.approx((-40, 40))]


def test_줄이_모자란_묶음은_전체_오차로_범위를_구합니다():
    err = np.arange(-10., 11.)
    assert w.bands(err, np.full(21, 1.), (5,)) == [pytest.approx((-8, 8))] * 2


def test_먼_해의_범위는_앞_해보다_좁아지지_않습니다():
    widths = [[(-4., 4.)], [(-3., 6.)], [(-5., 5.)]]
    assert w.spread(widths, (), [10., 10., 10.]) == [(6, 14), (6, 16), (5, 16)]


def test_최근_세_시즌은_복무만_건너뜁니다():
    d = league_war()
    assert w.seasons3(d.gaps, 2, 2026) == [2026, 2023, 2022]
    assert w.seasons3(d.gaps, 3, 2026) == [2026, 2025, 2024]


def test_경기_수가_적던_해는_144경기로_바꿔_셉니다():
    d = w.Bats({(1, 2010): bat(500)}, {1: 1985}, set(), {(1, 2010): w.War(500, 2.0, 0, 0)}, {}, set())
    assert w.volume(d.wars, 1, 2010) == pytest.approx(500 * 144 / 133)
    assert w.value(d.wars, 1, 2010) == pytest.approx(2 * 144 / 133)
    assert w.volume(d.wars, 1, 2011) == 0 == w.value(d.wars, 1, 2011)


def test_학습_줄에_외국인과_복무한_결과_해가_없습니다():
    t = w.bat_table(league_war(), 2026)
    assert 1 not in {p for p, _ in t.keys}
    ends = {(p, s + h) for (p, s), h in zip(t.keys, t.h)}
    assert (2, 2024) not in ends and (2, 2025) not in ends and (2, 2023) in ends
    assert min(s for _, s in t.keys) == 2010 and (3, 2026) in t.keys


def test_뒤_시즌_기록은_과거_예측을_바꾸지_않습니다():
    full = league_war(last=2018)
    cut = full._replace(stats={k: v for k, v in full.stats.items() if k[1] <= 2016},
                        wars={k: v for k, v in full.wars.items() if k[1] <= 2016},
                        use={k: v for k, v in full.use.items() if k[1] <= 2016})
    a = w.backtest_bat(full, w.bat_table(full, 2018), last=2016)
    b = w.backtest_bat(cut, w.bat_table(cut, 2016), last=2016)
    for x, y in zip(a, b):
        assert x[~np.isnan(x)] == pytest.approx(y[~np.isnan(y)])
    assert (~np.isnan(a.vol)).sum() == (~np.isnan(b.vol)).sum() > 100


def test_선수마다_세_줄이고_값이_범위_안에_있습니다():
    d = league_war()
    rows, rmse = w.forecast_bat(d, 2026, skip={7})
    people = {r.player_id for r in rows}
    assert len(rows) == len(people) * 3 and not people & {1, 7} and len(people) == 128
    assert {r.season for r in rows} == {2027, 2028, 2029}
    for r in rows:
        assert 100 <= r.vol_lo <= r.vol <= r.vol_hi <= 650 and r.war_lo <= r.war <= r.war_hi and 0 < r.chance < 1
    by = {(r.player_id, r.season): r for r in rows}
    for p in people:
        a, b, c = (by[(p, y)] for y in (2027, 2028, 2029))
        assert a.war_hi - a.war <= b.war_hi - b.war + .011 <= c.war_hi - c.war + .022
    assert [len(rmse[k]) for k in ("vol", "war")] == [3, 3]


def test_WAR_은_wRC_예측과_타석_예측에서_나옵니다():
    d = league_war()
    rows, _ = w.forecast_bat(d, 2026)
    wrc = {(r.player_id, r.season): r.wrc_plus for r in wf.forecast(d.stats, d.born, d.gaps, 2026)[0]}
    assert all(r.more[0] == wrc[(r.player_id, r.season)] for r in rows)
    c0, c1, c2 = w.bat_rate(d, 2026)
    r = rows[0]
    extra = w.extra_runs(d, r.player_id, 2026)
    assert r.war == pytest.approx((c0 + c1 * r.more[0] + c2 * extra) * r.vol, abs=.02)


def test_비슷했던_타자는_다섯_명이고_이듬해에도_100타석을_넘긴_국내_타자입니다():
    d = league_war()
    rows, _ = w.forecast_bat(d, 2026, skip={7})
    for r in rows:
        comps = r.more[1]
        who = [p for p, _ in comps]
        assert len(set(who)) == 5 and not {1, r.player_id} & set(who)
        assert all(s <= 2025 and w.volume(d.wars, p, s + 1) >= 100 for p, s in comps)
    # 한 선수의 세 해는 같은 다섯 명입니다.
    assert all(len({str(r.more[1]) for r in rows if r.player_id == p}) == 1 for p in {r.player_id for r in rows})


def test_비슷했던_타자는_출전량도_봅니다():
    """다른 칸이 모두 같으면 타석이 가까운 시즌이 먼저 나옵니다."""
    rng = np.random.default_rng(0)
    keys = [(p, 2015) for p in range(1, 41)] + [(99, 2026)]
    near = np.c_[rng.normal(0, 1, (41, 2)), np.r_[np.linspace(100, 600, 40), 600]]
    near[[0, 39, 40], :2] = 0
    n = len(keys)
    table = w.Table(keys, np.ones(n, int), np.array([s + 1 for _, s in keys]), None, np.full(n, 300.0), None)
    got = [p for p, _ in w.comps_of(w.BatNear(table, np.ones(n, bool), near), 2026, 40, 100)]
    assert got[0] == 40 and 1 not in got


# --- 투수 ------------------------------------------------------------------

def league_arms(last=2026, n=120, seed=3):
    """실점 수준이 낮을수록 WAR 이 높은 가상 리그입니다. 1~50번은 선발, 나머지는 구원입니다.

    1번은 외국인이고, 2번은 2024~2025년에 복무했습니다.
    """
    rng = np.random.default_rng(seed)
    arms, lines, born, velo = {}, {}, {}, {}
    for p in range(1, n + 1):
        born[p], talent, start = 1975 + p % 25, rng.normal(100, 15), p <= 50
        for y in range(2008, last + 1):
            ip = float(rng.integers(80, 180) if start else rng.integers(35, 75))
            # 해마다 25% 는 30이닝을 못 채워 '못 던진 해'가 됩니다.
            if rng.random() < .25 and y != last:
                ip = 12.0
            level = talent + rng.normal(0, 12)
            arms[(p, y)] = w.Arm(ip if start else 0.0, 0.0 if start else ip, level, 1.0,
                                 ip / 150 * (130 - level) / 12 + rng.normal(0, .2))
            lines[(p, y)] = w.Line(int(ip * rng.uniform(.6, 1.1)), int(ip * .4), int(ip * .1), 28 if start else 55)
            velo[(p, y)] = rng.normal(0, 2)
    return w.Arms(arms, lines, born, {(2, 2024), (2, 2025)}, velo, {1})


def test_실점_수준은_리그와_구장으로_나누고_250_에서_자릅니다():
    assert w.run_level(4.0, 5.0, 1.0) == pytest.approx(80)
    assert w.run_level(4.0, 5.0, 1.25) == pytest.approx(64)
    assert w.run_level(4.0, 5.0, 0.1) == pytest.approx(160), "구장 값은 0.5 보다 작게 쓰지 않습니다"
    assert w.run_level(40.0, 5.0, 1.0) == 250


def test_투수_재료를_손으로_계산한_값과_견줍니다():
    arms = {(1, 2026): w.Arm(100, 20, 90, 1.2, 3.0), (1, 2023): w.Arm(0, 60, 120, .8, 1.0)}
    d = w.Arms(arms, {(1, 2026): w.Line(120, 48, 12, 25)}, {1: 1992}, {(1, 2024), (1, 2025)}, {}, set())
    # 복무 두 해를 건너뛰어 2023 이 작년 자리(가중치 4)에 옵니다. 나이는 2028 − 1992 = 36 입니다.
    level = (5 * 120 * 90 + 4 * 60 * 120 + 400 * 100) / (5 * 120 + 4 * 60 + 400)
    assert w.pit_inputs(d, 1, 2026, 2) == pytest.approx([
        120, 60, 0, 36, 36 * 36 / 30, level, 100 / 120, 100, 1.2, 3.0, 1.0, 0,
        9, 3.6, .9, 25, 3, level * 120 / 100, (200 - level) * 60 / 100, 2])


def test_비슷했던_투수는_칸의_상관을_감안한_거리로_가중_평균합니다():
    rng = np.random.default_rng(2)
    S = rng.normal(0, 1, (80, 2)) @ np.array([[1, .8], [0, .6]])
    change, new = rng.normal(0, 1, 80), np.array([[.3, -.2]])
    inv = np.linalg.inv(np.cov(S.T))
    dist = np.array([np.sqrt((s - new[0]) @ inv @ (s - new[0])) for s in S])
    near = np.argsort(dist)[:50]
    want = sum(change[i] / (dist[i] + .3) for i in near) / sum(1 / (dist[i] + .3) for i in near)
    assert w.similar_arms(S, change, new) == pytest.approx([want])


def test_투수_학습_줄에_외국인과_복무한_결과_해가_없습니다():
    t = w.pit_table(league_arms(), 2026).table
    ends = {(p, s + h) for (p, s), h in zip(t.keys, t.h)}
    assert 1 not in {p for p, _ in t.keys}
    assert (2, 2024) not in ends and (2, 2025) not in ends and min(s for _, s in t.keys) == 2010


def test_선발과_구원은_따로_학습합니다():
    d = league_arms()
    other = d._replace(arms={k: x._replace(war=x.war * 3, li=2.0) if x.rp else x for k, x in d.arms.items()})
    a, b = (w.forecast_pit(x, 2026) for x in (d, other))
    pick = lambda got, role: [r for r in got[0] if r.more[0] == role]  # noqa: E731
    assert pick(a, "SP") == pick(b, "SP") and a[1]["SP"] == b[1]["SP"]
    assert pick(a, "RP") != pick(b, "RP")


def test_투수도_뒤_시즌_기록은_과거_예측을_바꾸지_않습니다():
    full = league_arms(last=2018)
    old = lambda x: {k: v for k, v in x.items() if k[1] <= 2016}  # noqa: E731
    cut = full._replace(arms=old(full.arms), lines=old(full.lines), velo=old(full.velo))
    a = w.backtest_pit(w.pit_table(full, 2018), last=2016)
    b = w.backtest_pit(w.pit_table(cut, 2016), last=2016)
    for x, y in zip(a, b):
        assert x[~np.isnan(x)] == pytest.approx(y[~np.isnan(y)])
    assert (~np.isnan(a.vol)).sum() == (~np.isnan(b.vol)).sum() > 100


def test_투수마다_세_줄이고_비슷했던_투수가_다섯_명입니다():
    d = league_arms()
    rows, rmse = w.forecast_pit(d, 2026, skip={7})
    people = {r.player_id for r in rows}
    assert len(rows) == len(people) * 3 and len(people) == 118 and not people & {1, 7}
    assert [(r.player_id, r.season) for r in rows] == sorted((r.player_id, r.season) for r in rows)
    for r in rows:
        role, ridge, similar, comps = r.more
        assert role == ("SP" if r.player_id <= 50 else "RP")
        assert 30 <= r.vol_lo <= r.vol <= r.vol_hi <= 200 and r.war_lo <= r.war <= r.war_hi and 0 < r.chance < 1
        assert r.war == pytest.approx((ridge + similar) / 2, abs=.011)
        who = [p for p, _ in comps]
        assert len(set(who)) == 5 and r.player_id not in who
        assert all((p <= 50) == (role == "SP") and y <= 2025 for p, y in comps)
    assert {role: [len(rmse[role][k]) for k in ("vol", "war")] for role in rmse} == {"SP": [3, 3], "RP": [3, 3]}
