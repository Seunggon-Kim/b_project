# -*- coding: utf-8 -*-
"""타석·WAR 예측 표 만들기입니다(2026-12-25). 읽기, 저장 전 검사, 저장을 봅니다. 자료는 지어낸 것입니다."""
import json
import sqlite3

import pytest

from forecast import build_war_forecast as b
from forecast import war_forecast as w
from tests.test_war_forecast import league_arms, league_war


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
            batter_ID INTEGER, pitcher_ID INTEGER, pitch_type TEXT, speed REAL);
        CREATE TABLE pitcher_war_season (season INTEGER, player_id INTEGER, ip_sp REAL, ip_rp REAL, fipr9 REAL,
            pf REAL, gmli REAL, war REAL);
        CREATE TABLE war_constants (season INTEGER, lg_ra9 REAL);
        CREATE TABLE kbo_official_pitcher_stats (player_id INTEGER, season INTEGER, base_on_balls INTEGER,
            hit_by_pitch INTEGER, strikeout INTEGER, home_run INTEGER, games INTEGER);
        CREATE TABLE futures_season_stats (player_id INTEGER, season INTEGER, kind TEXT, team TEXT);""")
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
    # 투수 번호는 가상 리그의 번호에 1000 을 더한 것입니다. 1001 은 외국인입니다.
    a = league_arms()
    con.executemany("INSERT INTO players VALUES (?,?,?)",
                    [(p + 1000, y * 10000 + 315, "미국 어느대" if p == 1 else "가나초-다라중-마바고") for p, y in a.born.items()])
    con.executemany("INSERT INTO war_constants VALUES (?,5.0)", [(y,) for y in range(2008, 2028)])
    con.executemany("INSERT INTO pitcher_war_season VALUES (?,?,?,?,?,?,?,?)",
                    [(y, p + 1000, x.sp, x.rp, x.level / 20, 1.0, x.li, x.war) for (p, y), x in a.arms.items()])
    con.executemany("INSERT INTO kbo_official_pitcher_stats VALUES (?,?,?,?,?,?,?)",
                    [(p + 1000, y, z.bb - 1, 1, z.k, z.hr, z.games) for (p, y), z in a.lines.items()])
    con.commit()
    monkeypatch.setattr(b, "DB", str(path))
    # 가상 리그는 타석 수가 해마다 제멋대로라 실제 자료보다 오차가 큽니다.
    monkeypatch.setitem(b.MAX_RMSE["bat"]["타자"], "vol", 200)
    monkeypatch.setitem(b.MAX_RMSE["pit"], "SP", {"vol": 60, "war": 2})
    monkeypatch.setitem(b.MAX_RMSE["pit"], "RP", {"vol": 40, "war": 2})
    yield con
    con.close()


def saved(con, table="batter_war_forecast"):
    return con.execute("SELECT * FROM %s ORDER BY season, player_id" % table).fetchall()


def has(con, table):
    return bool(con.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (table,)).fetchone())


PIT = "pitcher_war_forecast"


def test_계산해서_저장합니다(db):
    assert b.main(["--write", "--kind", "bat"], today="2026-12-25") == 0
    rows = saved(db)
    assert len(rows) == 129 * 3 and {r[0] for r in rows} == {2027, 2028, 2029} and {r[2] for r in rows} == {2026}
    assert 1 not in {r[1] for r in rows}, "외국인을 예측했습니다"
    assert [c[1] for c in db.execute("PRAGMA table_info(batter_war_forecast)")] == list(b.KINDS["bat"].cols)
    comps = json.loads(rows[0][-1])
    assert len(comps) == 5 and all(p <= 130 and y <= 2025 for p, y in comps)
    assert b.main(["--write", "--kind", "bat"], today="2026-12-25") == 0
    assert saved(db) == rows, "같은 자료로 다시 돌리면 같은 표가 나와야 합니다"


def test_write_가_없으면_표를_만들지_않습니다(db):
    assert b.main(["--kind", "bat"], today="2026-12-25") == 0
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name = 'batter_war_forecast'").fetchone()


def test_시즌_중에는_지난_시즌_예측이_그대로입니다(db):
    b.main(["--write", "--kind", "bat"], today="2026-12-25")
    before = saved(db)
    db.executemany("INSERT INTO wrc_plus_comparison VALUES (?,2027,400,180)", [(p,) for p in range(1, 131)])
    db.executemany("INSERT INTO batter_war_season VALUES (2027,?,400,0,0,0,9)", [(p,) for p in range(1, 131)])
    db.commit()
    assert b.main(["--write", "--kind", "bat"], today="2027-09-30") == 0
    assert saved(db) == before


def test_은퇴한_선수는_예측하지_않습니다(db):
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027)")
    db.commit()
    b.main(["--write", "--kind", "bat"], today="2026-12-25")
    assert 3 not in {r[1] for r in saved(db)}


def test_복무할_해도_저장합니다(db):
    """표에서 줄이 빠지면 표만 보고 병역을 알 수 있습니다. 비우는 일은 API 가 합니다."""
    db.execute("INSERT INTO player_military VALUES (4, '입대 예정', 2027, 2028)")
    db.commit()
    b.main(["--write", "--kind", "bat"], today="2026-12-25")
    assert [r[0] for r in saved(db) if r[1] == 4] == [2027, 2028, 2029]


def test_검사에_걸리면_옛_표가_남습니다(db, monkeypatch):
    b.main(["--write", "--kind", "bat"], today="2026-12-25")
    before = saved(db)
    monkeypatch.setitem(b.MAX_RMSE["bat"]["타자"], "war", 0.01)
    assert b.main(["--write", "--kind", "bat"], today="2026-12-25") == 1
    assert saved(db) == before


def test_검사는_어긋난_값을_하나씩_잡습니다(monkeypatch):
    monkeypatch.setitem(b.MIN_PLAYERS, "bat", 1)
    good = [w.Row(1, y, 500, 400, 600, 3.0, 1.0, 5.0, .9, (120, [[p, 2015] for p in range(5)])) for y in (2027, 2028, 2029)]
    fine = {"타자": {"vol": [120, 130, 140], "war": [1.2, 1.3, 1.4]}}
    assert b.check("bat", good, fine) == []
    for bad in (dict(vol_hi=700), dict(vol=390), dict(war=13, war_hi=14), dict(war_lo=3.5), dict(chance=1.2), dict(war=float("nan")), dict(more=(120, [[2, 2015]]))):
        assert b.check("bat", [good[0]._replace(**bad)] + good[1:], fine), bad
    assert b.check("bat", good[:2], fine) and b.check("bat", good, {"타자": {"vol": [136], "war": [1.2]}})
    monkeypatch.setitem(b.MIN_PLAYERS, "bat", 2)
    assert b.check("bat", good, fine)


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
    db.executemany("INSERT INTO play_by_play (pbp_id, gameID, inning, inning_topbot, pa_number, batter_ID) "
                   "VALUES (?,?,?,?,?,?)", plays)
    got = b.usage(db, 2026)
    assert got[(200, 2026)] == w.Use(3, 1, 3) and got[(300, 2026)] == w.Use(3, 1, 3)
    assert got[(209, 2026)] == w.Use(0, 1, 3) and len(got) == 20


# --- 투수 ------------------------------------------------------------------

def test_투수를_계산해서_저장합니다(db):
    assert b.main(["--write", "--kind", "pit"], today="2026-12-25") == 0
    rows = saved(db, PIT)
    assert len(rows) == 119 * 3 and {r[0] for r in rows} == {2027, 2028, 2029} and {r[2] for r in rows} == {2026}
    assert 1001 not in {r[1] for r in rows}, "외국인을 예측했습니다"
    assert [c[1] for c in db.execute("PRAGMA table_info(pitcher_war_forecast)")] == list(b.KINDS["pit"].cols)
    assert {r[3] for r in rows if r[1] <= 1050} == {"SP"} and {r[3] for r in rows if r[1] > 1050} == {"RP"}
    comps = json.loads(rows[0][-1])
    assert len(comps) == 5 and all(p > 1000 and y <= 2025 for p, y in comps)
    assert not has(db, "batter_war_forecast"), "타자 표를 건드렸습니다"


def test_kind_가_없으면_둘_다_저장합니다(db):
    assert b.main(["--write"], today="2026-12-25") == 0
    assert len(saved(db)) == 129 * 3 and len(saved(db, PIT)) == 119 * 3


@pytest.mark.parametrize("broken, fine, group", [("pit", "batter_war_forecast", "SP"), ("bat", PIT, "타자")])
def test_한쪽이_검사에_걸려도_다른_쪽은_저장합니다(db, monkeypatch, broken, fine, group):
    monkeypatch.setitem(b.MAX_RMSE[broken][group], "war", 0.01)
    assert b.main(["--write"], today="2026-12-25") == 1
    assert has(db, fine) and not has(db, b.KINDS[broken].table)


def test_투수_자료를_못_읽어도_타자는_저장합니다(db):
    db.execute("DROP TABLE futures_season_stats")
    db.commit()
    assert b.main(["--write"], today="2026-12-25") == 1
    assert has(db, "batter_war_forecast") and not has(db, PIT)


def test_은퇴한_투수는_빼고_복무할_해는_저장합니다(db):
    db.execute("INSERT INTO player_moves VALUES (1003, '은퇴', 2027)")
    db.execute("INSERT INTO player_military VALUES (1004, '입대 예정', 2027, 2028)")
    db.commit()
    assert b.main(["--write", "--kind", "pit"], today="2026-12-25") == 0
    rows = saved(db, PIT)
    assert 1003 not in {r[1] for r in rows} and [r[0] for r in rows if r[1] == 1004] == [2027, 2028, 2029]


def test_복무_시즌은_2군_기록에서_찾고_저장하지_않습니다(db):
    db.executemany("INSERT INTO futures_season_stats VALUES (?,?,?,?)", [
        (1010, 2015, "pitcher", "상무"), (1010, 2016, "pitcher", "경찰"),
        (1011, 2015, "pitcher", "LG"), (1012, 2015, "batter", "상무"), (1010, 2027, "pitcher", "상무"),
        (1013, 2015, "pitcher", "상무")])
    db.execute("DELETE FROM pitcher_war_season WHERE player_id = 1010 AND season = 2015")
    db.execute("UPDATE pitcher_war_season SET ip_sp = 9.9 WHERE player_id = 1010 AND season = 2016")
    db.execute("UPDATE pitcher_war_season SET ip_sp = 10 WHERE player_id = 1013 AND season = 2015")
    db.commit()
    d, _ = b.load_pit(db, 2026)
    assert d.gaps == {(2, 2024), (2, 2025), (1010, 2015), (1010, 2016)}
    before = db.execute("SELECT * FROM player_military").fetchall()
    b.main(["--write", "--kind", "pit"], today="2026-12-25")
    assert db.execute("SELECT * FROM player_military").fetchall() == before


def test_구속은_정규시즌_직구와_투심만_셉니다(db):
    db.executemany("INSERT INTO games VALUES (?,2026,'2026-05-01',?)", [("G1", "정규시즌"), ("G2", "포스트시즌")])
    pitches = ([("G1", 1002, "직구", 150)] * 60 + [("G1", 1002, "투심", 150)] * 40 + [("G1", 1003, "직구", 140)] * 300
               + [("G1", 1004, "직구", 160)] * 99                       # 100구가 안 되어 빠짐
               + [("G1", 1002, "커브", 110), ("G1", 1002, "직구", 30), ("G2", 1002, "직구", 100), ("G1", None, "직구", 100)] * 50)
    db.executemany("INSERT INTO play_by_play (gameID, pitcher_ID, pitch_type, speed) VALUES (?,?,?,?)", pitches)
    # 리그 평균은 (150 × 100 + 140 × 300) ÷ 400 = 142.5 입니다.
    assert b.fastballs(db, 2026) == {(1002, 2026): pytest.approx(7.5), (1003, 2026): pytest.approx(-2.5)}


def test_투수_검사도_어긋난_값을_잡습니다(monkeypatch):
    monkeypatch.setitem(b.MIN_PLAYERS, "pit", 1)
    more = ("SP", 3.1, 2.9, [[n, 2015] for n in range(2, 7)])
    good = [w.Row(1, y, 150, 90, 200, 3.0, 1.0, 5.0, .9, more) for y in (2027, 2028, 2029)]
    fine = {"SP": {"vol": [39], "war": [1.1]}, "RP": {"vol": [21], "war": [.7]}}
    assert b.check("pit", good, fine) == []
    for bad in (dict(vol_hi=201), dict(vol_lo=29), dict(more=("XX", *more[1:])), dict(more=(*more[:3], more[3][:4]))):
        assert b.check("pit", [good[0]._replace(**bad)] + good[1:], fine), bad
    for role, name, value in (("SP", "vol", 45), ("SP", "war", 1.25), ("RP", "vol", 24), ("RP", "war", .8)):
        assert b.check("pit", good, {**fine, role: {**fine[role], name: [value]}}), (role, name)
