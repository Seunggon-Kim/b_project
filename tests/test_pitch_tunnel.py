# -*- coding: utf-8 -*-
"""궤적·비교 구종 오답률(pitch_tunnel_*, 2026-12-30)."""
import json
import re as regex
from pathlib import Path

import numpy as np
import pytest

from data_collection import pitch_tunnel as m
from data_collection import pitch_tunnel_calc as tc

ROOT = Path(__file__).resolve().parent.parent


def pitch(day, kind="직구", y0=50.0, **kw):
    """홈 한가운데 근처로 오는 공 하나입니다(추적값은 2026 최원태 포심과 비슷한 크기)."""
    r = dict(game_date=20260400 + day, pitcher_ID=1, pitch_type=kind, stands="우", throws="우", speed=145.0,
             pitch_result="볼", px=0.0, pz=2.5, sz_top=3.3, sz_bot=1.6,
             y0=y0, x0=-2.0, z0=5.8, vx0=5.0, vy0=-131.0, vz0=-5.0, ax=-8.0, ay=28.0, az=-15.0)
    r.update(kw)
    return r


def season_rows(n=120, seed=0, **curve):
    """포심과 다른 구종을 n 구씩, 20경기에 나눠 던진 시즌입니다."""
    g, out = np.random.default_rng(seed), []
    for i in range(n):
        for kind, kw in (("직구", {}), ("커브", curve)):
            r = pitch(i % 20 + 1, kind, **kw)
            for k, s in (("x0", .1), ("z0", .1), ("vx0", .8), ("vz0", .8), ("vy0", 1.0)):
                r[k] += float(g.normal() * s)
            out.append(r)
    return out


def test_비행시간과_위치는_등가속도_식과_같습니다():
    T = np.array([[pitch(1)[k] for k in tc.TRACK]], float)
    t = tc.flight(T, tc.FRONT_FT)
    assert tc.at(T, t)[0, 1] == pytest.approx(17 / 12)
    assert tc.at(T, tc.flight(T, 50.0))[0].tolist() == pytest.approx([-2.0, 50.0, 5.8])
    assert tc.flight(T, 55.0)[0] < 0 < t[0]     # 50ft 에서 잰 공은 55ft 를 그 전에 지났습니다.


def test_시작점을_55ft_로_다시_적어도_같은_공입니다():
    a = np.array([[pitch(1)[k] for k in tc.TRACK]], float)
    s = tc.flight(a, 55.0)
    p, b = tc.at(a, s)[0], a.copy()
    b[0, :3] = p[1], p[0], p[2]
    b[0, 3:6] = a[0, 3:6] + a[0, 6:9] * s[0]
    assert tc.angles(a, .25, False) == pytest.approx(tc.angles(b, .25, False))


def test_결정_시점은_포심_기준이고_모자라면_가장_빠른_구종입니다():
    code = np.array(["FF"] * 40 + ["CU"] * 50)
    fly = np.array([.40] * 40 + [.48] * 50)
    assert tc.decision_time(code, fly) == pytest.approx(.40 - .167)
    assert tc.decision_time(code[1:], fly[1:]) == pytest.approx(.48 - .167)
    assert tc.decision_time(code[:39], fly[:39]) is None


def test_같은_궤적은_50에_가깝고_다른_궤적은_0에_가깝습니다():
    same = m.build(2026, season_rows())[1]
    far = m.build(2026, season_rows(vz0=1.0, vy0=-110.0))[1]
    assert [(r["code_a"], r["code_b"], r["n_a"], r["n_b"]) for r in same] == [("FF", "CU", 120, 120)]
    assert 45 < same[0]["err"] < 52
    assert far[0]["err"] < 5
    assert far[0]["late_ms"] > 0       # 뒤 구종(커브)이 늦게 닿습니다.


def test_다시_돌리거나_줄_순서가_바뀌어도_값이_같습니다():
    rows = season_rows(vz0=-3.0)
    a, b = m.build(2026, rows), m.build(2026, list(rows))
    assert a == b


def test_60구_미만_구종과_1500구_미만_투수의_점수는_내지_않습니다():
    types, pairs, scores, _ = m.build(2026, season_rows(n=59))
    assert (types, pairs, scores) == ([], [], [])
    types, pairs, scores, _ = m.build(2026, season_rows(n=760))
    assert len(types) == 2 and len(pairs) == 1
    assert scores[0]["n"] == 1520 and 90 < scores[0]["score"] < 106     # 같은 궤적이면 100 근처


def test_구종_줄의_유인구와_궤적():
    rows = season_rows(n=60)
    for i, r in enumerate(rows):
        if i < 20:
            r.update(px=1.5, pitch_result="헛스윙" if i < 8 else "볼")   # 존 밖 20개(포심 10), 스윙 8개(포심 4)
    ff = m.build(2026, rows)[0][0]
    assert (ff["pitch_code"], ff["n"], ff["n_side"], ff["o_n"], ff["o_sw"], ff["sw"], ff["wh"]) == ("FF", 60, 120, 10, 4, 4, 4)
    path = json.loads(ff["path"])
    assert len(path) == 21 and path[0][1] == pytest.approx(16.76, abs=.01) and path[-1][1] == pytest.approx(.43, abs=.01)
    assert json.loads(ff["dec_pos"])[1] < path[0][1]


@pytest.mark.parametrize("kw", [{"y0": None}, {"px": None}, {"sz_top": 1.0}, {"pitch_type": "null"}, {"pitcher_ID": None}, {"pitcher_ID": 0}, {"pitcher_ID": -1}])
def test_값이_빠진_공은_뺍니다(kw):
    assert m.usable(pitch(1)) and not m.usable(pitch(1, **kw))


def test_2017년_전은_거절합니다():
    with pytest.raises(SystemExit):
        m.main(["--season", "2016", "--dry-run"])


def test_ddl_칸은_COLS_와_같습니다():
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    for table, cols in m.TABLES:
        for rel in ("migration/mysql/pitch_tunnel.sql", "migration/mysql/schema.sql"):
            ddl = (ROOT / rel).read_text(encoding="utf-8")
            body = ddl[ddl.index("CREATE TABLE `%s`" % table):].split(") ENGINE", 1)[0]
            assert set(regex.findall(r"^\s+`(\w+)`", body, regex.M)) == set(cols)
        assert {c[0] for c in types[table]["columns"]} == set(cols)
