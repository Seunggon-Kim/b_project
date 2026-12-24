# -*- coding: utf-8 -*-
"""WAR 식(park_factors/war_formula.py)을 손으로 계산한 답과 견줍니다. 기록은 지어낸 것입니다."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import war_formula as wf  # noqa: E402

WEIGHTS = {"b1": 0.9, "d2": 1.2, "d3": 1.6, "hr": 2.0, "bb": 0.7, "hbp": 0.7, "scale": 1.25}


def batter(pid, **kw):
    row = dict(id=pid, pa=100, ab=90, h=30, d2=5, d3=1, hr=4, bb=8, ibb=0, hbp=1, sf=1,
               gdp=2, sb=0, cs=0, gdp_chances=20, pf=1.0, field_outs={}, dh_pa=0)
    row.update(kw)
    return row


def league(**kw):
    return dict(dict(weights=WEIGHTS, runs=900, outs=5400, games=720, run_gdp=-0.5, pa_per_slot=4.5), **kw)


def by_id(rows):
    return {r["id"]: r for r in rows}


def test_승당_득점과_리그_몫():
    assert wf.runs_per_win(900, 5400) == pytest.approx(9 * (900 / 1800) * 1.5 + 3)
    assert wf.war_pools(720) == pytest.approx((171.0, 129.0))


def test_1루타는_전체_안타에서_장타를_뺍니다():
    num, den = wf.woba_parts(batter(1), WEIGHTS)
    assert num == pytest.approx(0.7 * 8 + 0.7 * 1 + 0.9 * (30 - 5 - 1 - 4) + 1.2 * 5 + 1.6 * 1 + 2.0 * 4)
    assert den == 90 + 8 + 1 + 1


def test_고의4구는_wOBA_에서_뺍니다():
    a, b = wf.woba_parts(batter(1), WEIGHTS), wf.woba_parts(batter(1, bb=11, ibb=3), WEIGHTS)
    assert a == b


def test_구장_보정은_타석당_리그_득점으로_셉니다():
    rows, _ = wf.batter_war([batter(1, pf=1.1), batter(2, pf=1.0)], league())
    r = by_id(rows)
    assert r[1]["bat"] - r[2]["bat"] == pytest.approx(-0.1 * (900 / 200) * 100)


def test_도루와_병살은_리그_평균과의_차이입니다():
    rows, c = wf.batter_war([batter(1, sb=10, cs=2), batter(2)], league())
    assert c["run_cs"] == pytest.approx(-(2 * 900 / 5400 + 0.075))
    r, made = by_id(rows), 10 * 0.2 + 2 * c["run_cs"]
    assert r[1]["sb_runs"] == pytest.approx(made / 2)        # 기회가 같아 반씩 나뉩니다
    assert r[2]["sb_runs"] == pytest.approx(-made / 2)
    rows, _ = wf.batter_war([batter(1, gdp=6), batter(2, gdp=2)], league())
    assert by_id(rows)[1]["gdp_runs"] == pytest.approx((6 - 20 * 8 / 40) * -0.5)


def test_포지션_값은_수비_이닝과_지명타자_타석으로_나눕니다():
    assert wf.position_runs({6: 27 * 162}, 0, 4.5) == pytest.approx(7.5)
    assert wf.position_runs({2: 27 * 81, 3: 27 * 81}, 0, 4.5) == pytest.approx(0.0)
    assert wf.position_runs({}, 4.5 * 162, 4.5) == pytest.approx(-17.5)
    assert wf.position_runs({1: 999}, 0, 4.5) == 0.0


def test_타자_합계는_리그_몫과_같습니다():
    rows, c = wf.batter_war([batter(1, h=45, pf=1.05), batter(2, sb=9), batter(3, pa=300, dh_pa=50)], league())
    assert sum(r["war"] for r in rows) == pytest.approx(c["bat_wins"])
    assert sum(r["bat"] + r["sb_runs"] + r["gdp_runs"] + r["pos"] + r["lg"] for r in rows) == pytest.approx(0)


def pitcher(pid, roles, **kw):
    row = dict(id=pid, outs=540, hr=15, bb=50, hbp=5, so=150, gs=1, pf=1.0, gmli=None, roles=roles)
    row.update(kw)
    return row


def test_역할로_나눈_합계는_공식_기록과_같습니다():
    p = pitcher(1, {"sp": (300, 10, 30, 80, 20), "rp": (200, 0, 20, 60, 15)})
    got = wf.split_roles(p)
    assert [sum(got[r][i] for r in got) for i in range(4)] == pytest.approx([540, 15, 55, 150])
    assert got["sp"][0] == pytest.approx(540 * 0.6)
    assert got["sp"][4] == 20


def test_아웃을_못_잡은_역할의_기록은_다른_역할에_붙입니다():
    got = wf.split_roles(pitcher(1, {"sp": (0, 1, 2, 0, 1), "rp": (100, 3, 9, 30, 40)}))
    assert set(got) == {"rp"} and got["rp"][:4] == (540, 15, 55, 150)


def test_문자중계에_없는_투수는_공식_선발_수로_정합니다():
    assert set(wf.split_roles(pitcher(1, {}, gs=3))) == {"sp"}
    assert set(wf.split_roles(pitcher(1, {}, gs=0))) == {"rp"}


def test_리그_FIP_항목의_합은_리그_RA9_입니다():
    lg = wf.fip_league([pitcher(1, {}), pitcher(2, {}, hr=30)], 180, 1080)
    assert sum(lg.values()) == pytest.approx(180 * 27 / 1080)


def test_투수_WAR_손계산():
    p = pitcher(1, {"sp": (540, 15, 55, 150, 30)})
    lg = {"runs": 90, "outs": 540, "games": 0, "const": 3.0}
    rows, c = wf.pitcher_war([p], lg)
    fipr9 = (13 * 15 + 3 * 55 - 2 * 150) / 180 + 3.0
    rpw = (((18 - 6) * 4.5 + 6 * fipr9) / 18 + 2) * 1.5
    want = ((4.5 - fipr9) / rpw + 0.12) * 180 / 9
    assert rows[0]["fipr9"] == pytest.approx(fipr9)
    assert rows[0]["war"] - c["pit_corr"] * 180 == pytest.approx(want)


def test_구원은_등판_상황_가중치를_곱합니다():
    lg = {"runs": 90, "outs": 540, "games": 0, "const": 3.0}
    raw = lambda g: (lambda r, c: r[0]["war"] - c["pit_corr"] * 180)(*wf.pitcher_war(  # noqa: E731
        [pitcher(1, {"rp": (540, 15, 55, 150, 60)}, gmli=g)], lg))
    assert raw(2.0) == pytest.approx(raw(None) * 1.5)


def test_투수_합계는_리그_몫과_같습니다():
    rows, c = wf.pitcher_war([pitcher(1, {"sp": (540, 15, 55, 150, 30)}), pitcher(2, {}, gs=0)],
                             {"runs": 200, "outs": 1080, "games": 144, "const": 3.1})
    assert sum(r["war"] for r in rows) == pytest.approx(c["pit_wins"])
