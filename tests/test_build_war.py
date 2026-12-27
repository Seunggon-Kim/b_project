# -*- coding: utf-8 -*-
"""WAR 계산 스크립트(park_factors/build_war.py)입니다. 경기와 선수는 지어낸 것입니다."""
import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import build_war as bw  # noqa: E402

FIELDERS = {"초": [101, 102, 103, 104, 105, 106, 107, 108], "말": [201, 202, 203, 204, 205, 206, 207, 208]}


def row(pa, outs, result, batter, game="G1", inning=1, half="초", pitcher=11, runs=0, away=0, home=0, on1=0):
    """PBP_SQL 이 돌려주는 한 줄입니다. 초에는 홈(101~108)이, 말에는 원정(201~208)이 수비합니다."""
    return (game, inning, half, pa, outs, int(on1 > 0), 0, 0, away, home, runs, result, pitcher, batter,
            "LG", "KT", "잠실", *FIELDERS[half], pitcher)


class FakeCon:
    def __init__(self, rows):
        self.rows = rows

    def execute(self, sql, args=()):
        return iter(self.rows)


def season(rows):
    s = bw.read_plates(FakeCon(rows), 2026)
    bw.tally(s)
    return s


def test_이닝_글자를_아웃으로_바꿉니다():
    assert [bw.innings_to_outs(t) for t in ("123 2/3", "2/3", "7", None)] == [371, 2, 21, 0]


def test_삼진_아웃을_다음_타석의_아웃으로_셉니다():
    s = season([row(1, 0, "삼진", 1), row(2, 1, "안타", 2), row(3, 1, "삼진", 3, on1=2), row(4, 2, "필드 아웃", 4, on1=2)])
    assert [p.made for p in s.halves["G1", 1, True]] == [1, 0, 1, 1]
    assert s.roles[11]["sp"] == [3, 0, 0, 2, 1]
    assert s.field_outs[102][3] == 3                       # pos_3 은 1루수입니다


def test_끝내기_타석은_아웃을_세지_않습니다():
    s = season([row(1, 0, "필드 아웃", 1, inning=9, half="말", away=2, home=2),
                row(2, 1, "홈런", 2, inning=9, half="말", away=2, home=2, runs=1)])
    assert [p.made for p in s.halves["G1", 9, False]] == [1, 0]


def test_타석_안에서_상황이_바뀌면_첫_줄과_마지막_줄을_함께_둡니다():
    s = season([row(1, 0, "", 1, on1=9), row(1, 1, "안타", 1)])          # 타석 도중 도루 실패
    p = s.halves["G1", 1, True][0]
    assert (p.outs, p.base, p.end_outs, p.end_base) == (0, 1, 1, 0)
    assert s.batting[1]["pa"] == 1


def test_지명타자는_수비에_나오지_않은_첫_아홉_타자입니다():
    top = [row(i, 0, "안타", b) for i, b in enumerate([201, 202, 203, 204, 205, 206, 207, 208, 99], 1)]
    bottom = [row(1, 0, "안타", 101, half="말", pitcher=22)]
    s = season(top + bottom)
    assert s.batting[99]["dh"] == 1
    assert s.batting[201]["dh"] == 0


def test_두_번째_투수부터_구원입니다():
    s = season([row(1, 0, "삼진", 1), row(2, 1, "고의4구", 2, pitcher=12), row(3, 1, "병살타", 3, pitcher=12, on1=2)])
    assert set(s.roles[11]) == {"sp"} and set(s.roles[12]) == {"rp"}
    assert s.roles[12]["rp"] == [2, 0, 1, 0, 1]
    assert s.batting[2]["ibb"] == 1 and s.batting[3]["gdp"] == 1
    assert s.faced[12] == {"LG": 2}                          # 투수의 소속 팀으로 셉니다
    assert s.batted[2] == {"KT": 1}                          # 초에는 원정이 공격합니다


def test_병살_값은_다른_아웃과의_차이입니다():
    re24 = {(o, b): 1.0 if (o, b) == (0, 1) else 0.4 if (o, b) == (1, 1) else 0.1 for o in range(3) for b in range(8)}
    s = season([row(1, 0, "병살타", 1, on1=7), row(2, 2, "삼진", 2),
                row(1, 0, "포스 아웃", 1, inning=2, on1=7), row(2, 1, "삼진", 2, inning=2, on1=1), row(3, 2, "삼진", 3, inning=2)])
    assert bw.double_play_runs(s.halves, re24) == pytest.approx((0.1 - 1.0) - (0.4 - 1.0))


def test_상황이_24개가_아니면_아직_셀_수_없습니다():
    assert bw.states_seen(season([row(1, 0, "삼진", 1)]).halves, set()) is False


def test_한_칸이라도_빈_줄은_통째로_빼고_알립니다(capsys):
    rows = [{"ab": 10, "bb": 1}, {"ab": 20, "bb": None}]
    assert bw.complete(rows, ("ab", "bb"), "2017 타자") == rows[:1]
    assert "1개" in capsys.readouterr().out


def official(con, batters):
    con.execute("CREATE TABLE kbo_official_batter_stats (season, player_id, plate_appearance, at_bat, single, double,"
                " triple, home_run, base_on_balls, intentional_base_on_balls, hit_by_pitch, sacrifice_fly,"
                " ground_into_double_play, run)")
    con.execute("CREATE TABLE batter_season_extra (season, player_id, sb, cs, gidpo)")
    con.execute("CREATE TABLE weighted_pf_by_batter_season (season, batter_ID, wpf_run)")
    con.executemany("INSERT INTO kbo_official_batter_stats VALUES (%s)" % ",".join("?" * 14), batters)


def test_비어_있는_고의4구와_병살은_문자중계로_셉니다():
    con = sqlite3.connect(":memory:")
    official(con, [(2017, 1, 10, 9, 3, 0, 0, 0, 1, None, 0, 0, None, 1), (2017, 2, 10, 9, 3, 0, 0, 0, 1, 0, 0, 0, 2, 1),
                   (2017, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 5)])
    s = bw.Season()
    s.batting[1].update(ibb=1, gdp=2)
    s.batting[2].update(ibb=9, gdp=9)
    got = {b["id"]: b for b in bw.batters_of(con, 2017, s)}
    assert (got[1]["ibb"], got[1]["gdp"]) == (1, 2)
    assert (got[2]["ibb"], got[2]["gdp"]) == (0, 2)          # 공식 값이 있으면 그대로 씁니다
    assert set(got) == {1, 2}                                # 타석이 없는 대주자는 줄이 없고
    assert con.execute(bw.RUNS_SQL, (2017,)).fetchone()[0] == 7      # 득점만 리그 합에 들어갑니다


def test_순위결정전은_경기_수와_문자중계에서_뺍니다():
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE games (game_id, season, game_type, home_score)")
    con.executemany("INSERT INTO games VALUES (?, 2021, ?, 1)",
                    [("2021A", "정규시즌"), ("6666B", "정규시즌"), ("7777C", "한국시리즈")])
    assert con.execute(bw.GAMES_SQL, (2021,)).fetchone()[0] == 1
    assert "NOT LIKE '6666%'" in bw.PBP_SQL


CONST = {"games": 720, "rpw": 10.0, "lg_ra9": 5.0, "fip_const": 4.0, "run_cs": -0.4, "run_gdp": -0.5,
         "bat_wins": 1.0, "pit_wins": 1.0, "pit_corr": 0.0001}


def result(bat_war=1.0, **const):
    bat = [dict(id=1, pa=100, bat=1.23456, sb_runs=0.0, gdp_runs=0.0, pos=0.0, lg=0.0, rep=0.0, pf=1.0, war=bat_war,
                teams={"LG": 0.75, "KT": 0.25})]
    pit = [dict(id=2, ip_sp=10.0, ip_rp=0.0, fipr9=4.0, pf=1.0, gmli=None, war_sp=1.0, war_rp=0.0, war=1.0,
                teams={"LG": 1.0})]
    return bat, pit, dict(CONST, **const)


EVEN = {p: 1000 for p in range(1, 10)}


def test_검사는_어긋난_것을_모두_글로_돌려줍니다():
    assert bw.check(2026, *result(), EVEN) == []
    assert "타자 합계" in bw.check(2026, *result(bat_war=1.2), EVEN)[0]
    assert "수비" in bw.check(2026, *result(), {**EVEN, 4: 990})[0]
    assert "보정" in bw.check(2026, *result(pit_corr=0.004), EVEN)[0]
    assert "보정" in bw.check(2026, *result(pit_corr=float("nan")), EVEN)[0]
    assert "줄이 없습니다" in bw.check(2026, [], [], CONST, EVEN)[0]
    bat, pit, const = result()
    assert "팀별 WAR" in bw.check(2026, [dict(bat[0], teams={})], pit, const, EVEN)[0]


@pytest.fixture
def db(tmp_path, monkeypatch):
    path = tmp_path / "t.db"
    con = sqlite3.connect(str(path))
    bw.write(con, {2025: result()})
    con.close()
    monkeypatch.setattr(bw, "DB", str(path))
    return path


def seasons(path):
    con = sqlite3.connect(str(path))
    got = [[r[0] for r in con.execute("SELECT season FROM %s" % t)]
           for t in ("batter_war_season", "pitcher_war_season", "war_constants")]
    got.append([r[0] for r in con.execute("SELECT DISTINCT season FROM player_war_team_season")])
    con.close()
    return got


def test_검사에_걸리면_표를_바꾸지_않습니다(db, monkeypatch):
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, ["2026: 어긋남"]))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 4


def test_만들어진_시즌이_없으면_표를_비우지_않습니다(db, monkeypatch):
    monkeypatch.setattr(bw, "compute", lambda con, years: ({}, []))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 4


def test_미리보기는_쓰지_않고_write_는_네_표를_함께_바꿉니다(db, monkeypatch):
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, []))
    assert bw.main([]) == 0
    assert seasons(db) == [[2025]] * 4
    assert bw.main(["--write"]) == 0
    assert seasons(db) == [[2026]] * 4
    con = sqlite3.connect(str(db))
    assert con.execute("SELECT bat, war FROM batter_war_season").fetchone() == (1.235, 1.0)
    assert con.execute("SELECT * FROM player_war_team_season ORDER BY player_id, team_id").fetchall() == [
        (2026, 1, "KT", 0.25), (2026, 1, "LG", 0.75), (2026, 2, "LG", 1.0)]
    con.close()


def test_쓰다가_실패하면_모두_되돌립니다(db):
    bat, pit, const = result()
    con = sqlite3.connect(str(db))
    with pytest.raises(sqlite3.IntegrityError):
        bw.write(con, {2026: (bat + bat, pit, const)})       # 같은 선수가 두 번입니다
    con.close()
    assert seasons(db) == [[2025]] * 4


def test_시즌_계산이_타자는_타석으로_투수는_상대_타석으로_팀을_나눕니다():
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE games (game_id, season, game_type, home_score)")
    con.execute("INSERT INTO games VALUES ('G1', 2026, '정규시즌', 1)")
    official(con, [(2026, 1, 40, 36, 8, 2, 0, 1, 4, 0, 0, 0, 1, 5), (2026, 2, 20, 18, 3, 1, 0, 0, 2, 0, 0, 0, 0, 2)])
    con.executemany("INSERT INTO batter_season_extra VALUES (2026, ?, 1, 0, 5)", [(1,), (2,)])
    con.execute("ALTER TABLE kbo_official_batter_stats ADD COLUMN player_team")
    con.execute("UPDATE kbo_official_batter_stats SET player_team = CASE player_id WHEN 1 THEN '키움' ELSE 'SK' END")
    con.execute("CREATE TABLE kbo_official_pitcher_stats (season, player_id, innings_pitched, home_run,"
                " base_on_balls, hit_by_pitch, strikeout, games_started, player_team)")
    con.executemany("INSERT INTO kbo_official_pitcher_stats VALUES (2026, ?, ?, ?, ?, 0, ?, ?, ?)",
                    [(11, "10", 1, 3, 8, 2, "KT"), (12, "5 1/3", 0, 2, 4, 0, "넥센")])
    con.execute("CREATE TABLE kbo_woba_weights_by_season (season, fg_wBB, fg_wHBP, fg_w1B, fg_w2B, fg_w3B,"
                " fg_wHR, wOBA_scale)")
    con.execute("INSERT INTO kbo_woba_weights_by_season VALUES (2026, 0.7, 0.72, 0.9, 1.25, 1.6, 2.0, 1.2)")
    s = bw.Season()
    s.codes["G1"] = ("LG", "KT", "잠실")
    s.batting[1].update(pa=4)
    s.batted[1].update(HT=3, WO=1)          # 시즌 중에 옮긴 타자
    s.faced[11].update(LG=1, KT=4)          # 시즌 중에 옮긴 투수(비율이 다릅니다)

    bat, pit, _ = bw.build_season(con, 2026, s, {"run_gdp": -0.5, "gmli": {}}, {})

    assert {r["id"]: r["teams"] for r in bat} == {1: {"KIA": 0.75, "키움": 0.25}, 2: {"SSG": 1.0}}
    assert {r["id"]: r["teams"] for r in pit} == {11: {"LG": 0.2, "KT": 0.8}, 12: {"키움": 1.0}}
