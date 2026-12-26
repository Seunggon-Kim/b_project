# -*- coding: utf-8 -*-
"""뎁스차트 표 두 개를 만들고 저장합니다(2026-12-26). 자료는 지어낸 것입니다."""
import datetime as dt

import numpy as np
import pytest

from forecast import build_depth as b
from forecast import build_war_forecast as war_build
from forecast import foreign_forecast as f
from tests.test_build_war_forecast import db  # noqa: F401
from tests.test_war_forecast import league_arms, league_war

TODAY = dt.date(2026, 12, 26)
USAGE_ROWS = [(2026, "한화", 1, 3, 5000, 1)]


def bats(foreign):
    return league_war()._replace(foreign=set(foreign))


def test_국내로_학습한_값은_사이트_식에_외국인_줄만_더한_값입니다():
    data = bats(range(1, 40))
    rows = f.forecast("bat", data, 2026)
    assert rows and {r.player_id for r in rows} <= data.foreign and {r.role for r in rows} == {"BAT"}
    # 외국인의 기록을 바꿔도 다른 외국인의 dom 은 그대로이고 mix 는 바뀝니다.
    who = rows[0].player_id
    wars = {k: (x._replace(war=x.war + 5) if k[0] in data.foreign - {who} else x) for k, x in data.wars.items()}
    again = next(r for r in f.forecast("bat", data._replace(wars=wars), 2026) if r.player_id == who)
    assert again.vol_dom == rows[0].vol_dom
    assert again.war_mix != rows[0].war_mix


def test_mix_는_식과_평균의_가운데입니다(monkeypatch):
    monkeypatch.setattr(f, "average", lambda *a: 3.0)
    low = {r.player_id: r.war_mix for r in f.forecast("bat", bats(range(1, 40)), 2026)}
    monkeypatch.setattr(f, "average", lambda *a: 5.0)
    high = {r.player_id: r.war_mix for r in f.forecast("bat", bats(range(1, 40)), 2026)}
    assert low and all(high[p] - low[p] == pytest.approx(1, abs=.011) for p in low)


def test_사례가_적으면_mix_를_비웁니다():
    rows = f.forecast("bat", bats([1]), 2026)
    assert all(r.vol_mix is None and r.war_mix is None and r.war_dom is not None for r in rows)
    assert f.forecast("bat", bats([]), 2026) == []


def test_평균은_다음_해에도_뛴_외국인만_셉니다():
    n = 20
    t = f.w.Table([(1, 2020)] * n, np.ones(n, int), np.full(n, 2021), None, np.array([300.0] * 15 + [0.0] * 5),
                  np.array([2.0] * 15 + [0.0] * 5))
    every = np.ones(n, bool)
    assert f.average(t, 2026, every, every) == 2.0
    assert f.average(t, 2020, every, every) is None        # 아직 오지 않은 해는 쓰지 않습니다


def test_투수는_역할마다_나눕니다():
    rows = f.forecast("pit", league_arms()._replace(foreign=set(range(1, 120, 3))), 2026)
    assert {r.role for r in rows} == {"SP", "RP"}


def fake(monkeypatch, usage=None, foreign=None):
    monkeypatch.setattr(b, "DB", war_build.DB)
    monkeypatch.setattr(b, "usage", usage or (lambda con, base: (USAGE_ROWS, [])))
    monkeypatch.setattr(b, "foreign", foreign or (lambda con, base: ([(2027, 1, 2026, "BAT", None, None, 400.0, 1.5)], [])))


def has(con, table):
    return bool(con.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (table,)).fetchone())


def test_저장은_write_를_줄_때만_하고_옛_줄을_모두_바꿉니다(db, monkeypatch):  # noqa: F811
    fake(monkeypatch)
    assert b.main([], TODAY) == 0 and not has(db, b.USAGE)
    assert b.main(["--write"], TODAY) == 0 and b.main(["--write"], TODAY) == 0
    assert db.execute("SELECT * FROM depth_usage_season").fetchall() == USAGE_ROWS
    for t in (b.USAGE, b.FOREIGN):
        assert tuple(c[1] for c in db.execute("PRAGMA table_info(%s)" % t)) == b.COLS[t]


def test_한_표가_실패해도_다른_표는_저장하고_1_로_끝냅니다(db, monkeypatch):  # noqa: F811
    def boom(con, base):
        raise ValueError("x")
    fake(monkeypatch, usage=boom)
    assert b.main(["--write"], TODAY) == 1
    assert not has(db, b.USAGE) and has(db, b.FOREIGN)
    fake(monkeypatch, foreign=lambda con, base: ([], ["문제"]))
    assert b.main(["--write"], TODAY) == 1
    assert has(db, b.USAGE) and db.execute("SELECT COUNT(*) FROM foreign_war_forecast").fetchone() == (1,)


def test_외국인_검사는_인원과_범위를_봅니다():
    ok = [f.Row(i, "BAT", 400.0, 3.0, 400.0, 2.0) for i in range(6)]
    assert b.check_foreign("bat", ok) == []
    assert "외국인이 2명" in b.check_foreign("bat", ok[:2])[0]
    assert "이상합니다" in b.check_foreign("bat", ok + [f.Row(9, "BAT", 400.0, 30.0, 400.0, 2.0)])[0]
    assert b.check_foreign("bat", ok + [f.Row(9, "BAT", None, None, 400.0, 2.0)]) == []


def test_실제_읽기와_이어집니다(db):  # noqa: F811
    rows, bad = b.foreign(db, 2026)
    assert {r[1] for r in rows} <= {1, 1001} and any("외국인이" in x for x in bad)
