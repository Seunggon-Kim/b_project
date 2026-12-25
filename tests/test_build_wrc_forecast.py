# -*- coding: utf-8 -*-
"""예측 표 만들기입니다(2026-12-25). 읽기, 마지막 시즌, 저장 전 검사, 저장을 봅니다. 자료는 지어낸 것입니다."""
import json
import re
import sqlite3
from pathlib import Path

import pytest

from forecast import build_wrc_forecast as b
from tests.test_wrc_forecast import league

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def db(tmp_path, monkeypatch):
    path = tmp_path / "kbo.db"
    con = sqlite3.connect(path)
    con.executescript("""
        CREATE TABLE players (player_id INTEGER, birthday INTEGER);
        CREATE TABLE wrc_plus_comparison (batter_ID INTEGER, season INTEGER, PA INTEGER, wRC_half REAL, wRC_weighted REAL);
        CREATE TABLE kbo_official_batter_stats (player_id INTEGER, season INTEGER, plate_appearance INTEGER,
            at_bat INTEGER, single INTEGER, double INTEGER, triple INTEGER, home_run INTEGER, base_on_balls INTEGER,
            strikeout INTEGER, sacrifice_fly INTEGER);
        CREATE TABLE player_military (player_id INTEGER, status TEXT, out_from INTEGER, out_to INTEGER);
        CREATE TABLE player_moves (player_id INTEGER, to_team TEXT, season INTEGER);""")
    stats, born = league()
    con.executemany("INSERT INTO players VALUES (?,?)", [(p, y * 10000 + 315) for p, y in born.items()])
    con.executemany("INSERT INTO wrc_plus_comparison VALUES (?,?,?,?,-1)", [(p, y, x.pa, x.wrc) for (p, y), x in stats.items()])
    con.executemany("INSERT INTO kbo_official_batter_stats VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    [(p, y, x.pa, x.pa - 40, x.pa // 4, x.pa // 25, 1, x.pa // 40, 35, int(x.k * x.pa), 3)
                     for (p, y), x in stats.items()])
    con.commit()
    monkeypatch.setattr(b, "DB", str(path))
    yield con
    con.close()


def saved(con):
    return con.execute("SELECT season, player_id, base_season, wrc_plus, lo, hi, comps FROM batter_wrc_forecast "
                       "ORDER BY season, player_id").fetchall()


def test_계산해서_저장합니다(db):
    assert b.main(["--write"], today="2026-12-25") == 0
    rows = saved(db)
    assert len(rows) == 130 * 3 and {r[0] for r in rows} == {2027, 2028, 2029} and {r[2] for r in rows} == {2026}
    comps = json.loads(rows[0][6])
    assert len(comps) == 5 and all(len(c) == 2 for c in comps)
    assert b.main(["--write"], today="2026-12-25") == 0
    assert saved(db) == rows, "같은 자료로 다시 돌리면 같은 표가 나와야 합니다"


def test_write_가_없으면_표를_만들지_않습니다(db):
    assert b.main([], today="2026-12-25") == 0
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name = 'batter_wrc_forecast'").fetchone()


def test_시즌_중에는_지난_시즌_예측이_그대로입니다(db):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    # 2027 시즌이 한창이라 기록이 쌓여도 마지막 시즌은 2026 입니다.
    db.executemany("INSERT INTO wrc_plus_comparison VALUES (?,2027,400,180,180)", [(p,) for p in range(1, 131)])
    db.commit()
    assert b.main(["--write"], today="2027-10-31") == 0
    assert saved(db) == before
    assert b.base_season(db, "2027-11-01") == 2027


def test_수집이_멈춘_해는_마지막_시즌이_되지_않습니다(db):
    db.execute("INSERT INTO wrc_plus_comparison VALUES (1, 2027, 120, 100, 100)")
    assert b.base_season(db, "2027-12-01") == 2026


def test_읽기_화면과_같은_wRC_와_복무_시즌을_씁니다(db):
    db.execute("INSERT INTO player_military VALUES (1, '완료', 2019, 2020), (2, '미필', NULL, NULL)")
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027), (4, '해외', 2027), (5, 'LG', 2027), (6, '은퇴', 2026), (NULL, '은퇴', 2027)")
    stats, born, gaps, gone = b.load(db, 2026)
    assert min(x.wrc for x in stats.values()) > 0, "wRC_weighted(-1)를 읽었습니다"
    assert gaps == {(1, 2019), (1, 2020)} and gone == {3, 4}
    pa = stats[(1, 2026)].pa
    x = stats[(1, 2026)]
    assert x.bb == pytest.approx(35 / pa)
    assert x.iso == pytest.approx((pa // 25 + 2 + 3 * (pa // 40)) / (pa - 40))
    assert max(y for _, y in b.load(db, 2025)[0]) == 2025


def test_은퇴한_선수는_예측하지_않습니다(db):
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027)")
    db.commit()
    assert b.main(["--write"], today="2026-12-25") == 0
    assert 3 not in {r[1] for r in saved(db)} and len(saved(db)) == 129 * 3


@pytest.mark.parametrize("name,value,word", [("MIN_PLAYERS", 1000, "선수가"), ("MAX_RMSE", 1, "오차"), ("HIGH", 60, "이상합니다")])
def test_검사에_걸리면_옛_표가_남습니다(db, monkeypatch, capsys, name, value, word):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    db.execute("UPDATE wrc_plus_comparison SET wRC_half = wRC_half + 5")
    db.commit()
    monkeypatch.setattr(b, name, value)
    assert b.main(["--write"], today="2026-12-25") == 1
    assert word in capsys.readouterr().out and saved(db) == before


def test_검사는_빠진_줄과_빈_값을_잡습니다():
    stats, born = league()
    rows, rmse = b.wf.forecast(stats, born, set(), 2026)
    assert b.check(rows, rmse) == []
    assert "줄 수" in b.check(rows[1:], rmse)[0]
    nan = float("nan")
    assert "이상합니다" in b.check([rows[0]._replace(wrc_plus=nan)] + rows[1:], rmse)[0]
    assert "오차" in b.check(rows, [nan, 20, 20])[0]


def test_마지막_시즌을_코드에_박지_않습니다():
    for name in ("wrc_forecast.py", "build_wrc_forecast.py"):
        src = (ROOT / "forecast" / name).read_text(encoding="utf-8")
        code = "\n".join(x.split("#", 1)[0] for x in src.splitlines())
        assert not re.search(r"\b202[6-9]\b", re.sub(r'""".*?"""', "", code, flags=re.S)), name
