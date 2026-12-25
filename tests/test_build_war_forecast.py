# -*- coding: utf-8 -*-
"""타석·WAR 예측 표 만들기입니다(2026-12-25). 읽기, 저장 전 검사, 저장을 봅니다. 자료는 지어낸 것입니다."""
import sqlite3

import pytest

from forecast import build_war_forecast as b
from forecast import war_forecast as w
from tests.test_war_forecast import league_war


@pytest.fixture
def db(tmp_path, monkeypatch):
    path = tmp_path / "kbo.db"
    con = sqlite3.connect(path)
    con.executescript("""
        CREATE TABLE players (player_id INTEGER, birthday INTEGER, career TEXT);
        CREATE TABLE wrc_plus_comparison (batter_ID INTEGER, season INTEGER, PA INTEGER, wRC_half REAL);
        CREATE TABLE kbo_official_batter_stats (player_id INTEGER, season INTEGER, plate_appearance INTEGER,
            at_bat INTEGER, single INTEGER, double INTEGER, triple INTEGER, home_run INTEGER, base_on_balls INTEGER,
            strikeout INTEGER, sacrifice_fly INTEGER);
        CREATE TABLE player_military (player_id INTEGER, status TEXT, out_from INTEGER, out_to INTEGER);
        CREATE TABLE player_moves (player_id INTEGER, to_team TEXT, season INTEGER);
        CREATE TABLE batter_war_season (season INTEGER, player_id INTEGER, pa INTEGER, sb_runs REAL, gdp_runs REAL,
            pos REAL, war REAL);
        CREATE TABLE games (game_id TEXT, season INTEGER, game_date TEXT, game_type TEXT);
        CREATE TABLE play_by_play (pbp_id INTEGER, gameID TEXT, inning INTEGER, inning_topbot TEXT, pa_number INTEGER,
            batter_ID INTEGER);""")
    d = league_war()
    con.executemany("INSERT INTO players VALUES (?,?,?)",
                    [(p, y * 10000 + 315, "미국 어느대" if p == 1 else "가나초-다라중-마바고") for p, y in d.born.items()])
    con.executemany("INSERT INTO wrc_plus_comparison VALUES (?,?,?,?)", [(p, y, x.pa, x.wrc) for (p, y), x in d.stats.items()])
    con.executemany("INSERT INTO kbo_official_batter_stats VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    [(p, y, x.pa, x.pa - 38, x.pa // 4, x.pa // 25, 1, x.pa // 40, 35, int(x.k * x.pa), 3)
                     for (p, y), x in d.stats.items()])
    con.executemany("INSERT INTO batter_war_season VALUES (?,?,?,?,?,?,?)",
                    [(y, p, x.pa, x.run, 0, x.pos, x.war) for (p, y), x in d.wars.items()])
    con.execute("INSERT INTO player_military VALUES (2, '완료', 2024, 2025)")
    con.commit()
    monkeypatch.setattr(b, "DB", str(path))
    # 가상 리그는 타석 수가 해마다 제멋대로라 실제 자료보다 오차가 큽니다.
    monkeypatch.setitem(b.MAX_RMSE, "vol", 200)
    yield con
    con.close()


def saved(con):
    return con.execute("SELECT * FROM batter_war_forecast ORDER BY season, player_id").fetchall()


def test_계산해서_저장합니다(db):
    assert b.main(["--write"], today="2026-12-25") == 0
    rows = saved(db)
    assert len(rows) == 129 * 3 and {r[0] for r in rows} == {2027, 2028, 2029} and {r[2] for r in rows} == {2026}
    assert 1 not in {r[1] for r in rows}, "외국인을 예측했습니다"
    assert [c[1] for c in db.execute("PRAGMA table_info(batter_war_forecast)")] == list(b.COLS)
    assert b.main(["--write"], today="2026-12-25") == 0
    assert saved(db) == rows, "같은 자료로 다시 돌리면 같은 표가 나와야 합니다"


def test_write_가_없으면_표를_만들지_않습니다(db):
    assert b.main([], today="2026-12-25") == 0
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name = 'batter_war_forecast'").fetchone()


def test_시즌_중에는_지난_시즌_예측이_그대로입니다(db):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    db.executemany("INSERT INTO wrc_plus_comparison VALUES (?,2027,400,180)", [(p,) for p in range(1, 131)])
    db.executemany("INSERT INTO batter_war_season VALUES (2027,?,400,0,0,0,9)", [(p,) for p in range(1, 131)])
    db.commit()
    assert b.main(["--write"], today="2027-09-30") == 0
    assert saved(db) == before


def test_은퇴한_선수는_예측하지_않습니다(db):
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027)")
    db.commit()
    b.main(["--write"], today="2026-12-25")
    assert 3 not in {r[1] for r in saved(db)}


def test_복무할_해도_저장합니다(db):
    """표에서 줄이 빠지면 표만 보고 병역을 알 수 있습니다. 비우는 일은 API 가 합니다."""
    db.execute("INSERT INTO player_military VALUES (4, '입대 예정', 2027, 2028)")
    db.commit()
    b.main(["--write"], today="2026-12-25")
    assert [r[0] for r in saved(db) if r[1] == 4] == [2027, 2028, 2029]


def test_검사에_걸리면_옛_표가_남습니다(db, monkeypatch):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    monkeypatch.setitem(b.MAX_RMSE, "war", 0.01)
    assert b.main(["--write"], today="2026-12-25") == 1
    assert saved(db) == before


def test_검사는_어긋난_값을_하나씩_잡습니다(monkeypatch):
    monkeypatch.setattr(b, "MIN_PLAYERS", 1)
    good = [w.Row(1, y, 500, 400, 600, 3.0, 1.0, 5.0, .9, 120) for y in (2027, 2028, 2029)]
    fine = {"vol": [120, 130, 140], "war": [1.2, 1.3, 1.4]}
    assert b.check(good, fine) == []
    for bad in (dict(vol_hi=700), dict(vol=390), dict(war=13, war_hi=14), dict(war_lo=3.5), dict(chance=1.2), dict(war=float("nan"))):
        assert b.check([good[0]._replace(**bad)] + good[1:], fine), bad
    assert b.check(good[:2], fine) and b.check(good, {"vol": [136], "war": [1.2]})
    monkeypatch.setattr(b, "MIN_PLAYERS", 2)
    assert b.check(good, fine)


def test_문자중계에서_선발과_마지막_3분의_1_타석을_셉니다(db):
    # 원정 AA 와 홈 BB 의 세 경기입니다. 셋째 경기가 마지막 3분의 1 입니다. 넷째는 시범경기라 세지 않습니다.
    plays, n = [], 0
    for g, kind in ((1, "정규시즌"), (2, "정규시즌"), (3, "정규시즌"), (4, "시범경기")):
        gid = "2026050%dAABB0" % g
        db.execute("INSERT INTO games VALUES (?,2026,?,?)", (gid, "2026-05-0%d" % g, kind))
        for side, first in (("초", 200), ("말", 300)):
            # 아홉 명이 차례로 서고, 열 번째 타자(대타)가 1번 자리에 나옵니다. 한 타석은 공 두 개입니다.
            for k, who in enumerate(list(range(first, first + 9)) + [first + 9]):
                for _ in range(2):
                    n += 1
                    plays.append((n, gid, 1 + k // 9, side, k, who))
    db.executemany("INSERT INTO play_by_play VALUES (?,?,?,?,?,?)", plays)
    got = b.usage(db, 2026)
    assert got[(200, 2026)] == w.Use(3, 1, 3) and got[(300, 2026)] == w.Use(3, 1, 3)
    assert got[(209, 2026)] == w.Use(0, 1, 3) and len(got) == 20
