# -*- coding: utf-8 -*-
"""측정 점검(누락, 구장 치우침, 투수 이탈) 계산입니다(2026-12-31). 투구는 지어낸 것입니다."""
import json
import sqlite3

import pytest

from data_collection import tracking_check as tr
from data_collection import tracking_check_calc as tc


def row(game, date, stadium, pitcher, type_="직구", n=60, v=145.0, x=-5.0, z=12.0, nt=None):
    return dict(game=game, date=date, stadium=stadium, pitcher=pitcher, type=type_, n=n,
                nt=n if nt is None else nt, v=v, x=x, z=z)


# ---- 구장과 기간 ----
def test_누락_표는_옛_구장과_새_구장을_도시로_묶습니다():
    assert [tc.missing_stadium(s) for s in ("한밭", "대전", "마산", "창원", "잠실")] == ["대전", "대전", "창원", "창원", "잠실"]


def test_치우침은_2025년_전의_대전과_한밭만_한_구장으로_봅니다():
    assert tc.bias_stadium("한밭", 2024) == tc.bias_stadium("대전", 2024) == "대전"
    assert tc.bias_stadium("대전", 2025) == "대전"
    assert tc.bias_stadium("한밭", 2025) == "한밭"      # 새 구장과 섞지 않습니다
    assert tc.bias_stadium("마산", 2018) == "창원"


def test_7월_16일_분리는_2026년에만_합니다():
    assert [tc.segment(d) for d in (20260715, 20260716)] == [0, 1]
    assert tc.segment(20250716) == 0
    assert [tc.period(d) for d in (20260715, 20260716, 20260731, 20260801, 20250720)] == [70, 71, 71, 80, 70]


# ---- 구장 치우침 ----
def league(shift, games=4, date=20250401, n=60):
    """투수 셋이 두 구장에서 같은 공을 던지고, 문학에서만 가로가 shift 만큼 더 찍힙니다."""
    out = []
    for g in range(games):
        for s in ("잠실", "문학"):
            for p in (1, 2, 3):
                out.append(row("%s%d" % (s, g), date + g, s, p, n=n, x=-5.0 * p + (shift if s == "문학" else 0)))
    return out


def test_투수_차이를_빼고_구장_차이만_남습니다():
    b = tc.stadium_bias(tc.game_residuals(league(3.0), "x"))
    assert b[("문학", 40)]["bias"] - b[("잠실", 40)]["bias"] == pytest.approx(3.0)
    assert b[("문학", 40)]["centered"] == pytest.approx(1.5)
    assert b[("문학", 40)]["games"] == 4


def test_그_달_평균은_경기_수로_가중해_0_으로_둡니다():
    games = [("a%d" % i, 20250401 + i, "잠실", 0.0, 100) for i in range(9)] + \
            [("b%d" % i, 20250401 + i, "문학", 4.0, 100) for i in range(3)]
    b = tc.stadium_bias(games)
    assert b[("잠실", 40)]["centered"] == pytest.approx(-1.0)
    assert b[("문학", 40)]["centered"] == pytest.approx(3.0)


def test_3경기_미만인_칸과_50구_미만인_경기는_세지_않습니다():
    ok = [("a%d" % i, 20250401 + i, "잠실", 1.0, 50) for i in range(3)]
    assert set(tc.stadium_bias(ok)) == {("잠실", 40)}
    assert tc.stadium_bias(ok[:2]) == {}
    assert tc.stadium_bias(ok[:2] + [("a9", 20250409, "잠실", 1.0, 49)]) == {}


def test_측정_기준이_바뀐_앞뒤는_따로_맞춥니다():
    """앞 구간에만 문학이 치우치면 뒤 구간의 문학은 0 이어야 합니다."""
    rows = league(4.0, date=20260701) + [dict(r, game="b" + r["game"]) for r in league(0.0, date=20260720)]
    b = tc.season_bias(rows, "x")
    assert b[("문학", 70)]["centered"] == pytest.approx(2.0)
    assert b[("문학", 71)]["centered"] == pytest.approx(0.0, abs=1e-9)


def test_무브먼트가_빈_투구는_구속_치우침에만_들어갑니다():
    rows = league(0.0) + [row("울산%d" % g, 20250401 + g, "울산", 1, v=147.0, x=None, z=None, nt=0) for g in range(3)]
    assert ("울산", 40) not in tc.season_bias(rows, "x")
    assert ("울산", 40) in tc.season_bias(rows, "v")


# ---- 투수 이탈 ----
def starts(vals, date=20250401, n=30, pitcher=7, type_="직구", key="v"):
    return [row("g%d" % (date + i), date + i, "잠실", pitcher, type_, n=n, **{key: v}) for i, v in enumerate(vals)]


def flat(season=2025):
    """보정값이 모두 0 인 치우침 표입니다."""
    per = [30, 40, 50, 60, 70, 71, 80, 90, 100]
    return {m: {(s, p): dict(games=9, bias=0.0, centered=0.0) for s in ("잠실", "문학") for p in per} for m in tc.METRICS}


BASE = [145.0, 145.2, 144.8, 145.1, 144.9]


def test_최근_3경기가_벗어난_투수를_표시합니다():
    got = tc.pitcher_shifts(starts(BASE + [147.0, 147.2, 146.8]), flat())
    assert len(got) == 1
    v = got[0]["metrics"]["v"]
    assert (v["base"], v["recent"], v["diff"]) == (pytest.approx(145.0), pytest.approx(147.0), pytest.approx(2.0))
    assert v["flag"] and not got[0]["metrics"]["x"]["flag"]
    assert (got[0]["games"], got[0]["last_date"], got[0]["type"]) == (8, 20250408, "직구")
    assert v["series"] == pytest.approx(BASE + [147.0, 147.2, 146.8])


def test_기준보다_작거나_경기마다_흔들리면_표시하지_않습니다():
    small = tc.pitcher_shifts(starts(BASE + [146.4] * 3), flat())[0]["metrics"]["v"]
    assert not small["flag"]
    noisy = tc.pitcher_shifts(starts([141.0, 149.0, 141.0, 149.0, 145.0] + [147.0] * 3), flat())[0]["metrics"]["v"]
    assert noisy["diff"] == pytest.approx(2.0) and not noisy["flag"]


def test_대상은_8경기와_앞_경기_100구_이상입니다():
    assert tc.pitcher_shifts(starts(BASE[1:] + [147.0] * 3), flat()) == []
    assert tc.pitcher_shifts(starts(BASE + [147.0] * 3, n=19), flat()) == []      # 앞 5경기 95구
    assert len(tc.pitcher_shifts(starts(BASE + [147.0] * 3, n=20), flat())) == 1
    short = starts(BASE + [147.0] * 3)
    short[0]["n"] = short[0]["nt"] = 9                                             # 10구 미만 경기는 빠집니다
    assert tc.pitcher_shifts(short, flat()) == []


def test_많이_던진_구종_하나만_봅니다():
    rows = starts(BASE + [147.0] * 3) + starts([140.0] * 8, type_="투심", n=20) + starts([130.0] * 8, type_="슬라이더", n=90)
    got = tc.pitcher_shifts(rows, flat())
    assert [g["type"] for g in got] == ["직구"]


def test_2026년은_마지막_측정_구간만_쓰고_투수마다_한_번만_나옵니다():
    before, after = starts(BASE + [147.0] * 3, date=20260601), starts([150.0] * 8, date=20260801)
    got = tc.pitcher_shifts(before + after, flat())
    assert len(got) == 1 and got[0]["metrics"]["v"]["base"] == pytest.approx(150.0)
    # 뒤 구간이 짧으면 앞 구간으로 대신하지 않습니다.
    assert tc.pitcher_shifts(before + after[:3], flat()) == []


def test_그_달_그_구장의_치우침을_먼저_뺍니다():
    b = flat()
    b["v"][("문학", 40)] = dict(games=5, bias=2.0, centered=1.0)
    rows = starts(BASE + [147.0] * 3)
    for r in rows[-3:]:
        r["stadium"] = "문학"
    v = tc.pitcher_shifts(rows, b)[0]["metrics"]["v"]
    assert v["diff"] == pytest.approx(0.0) and not v["flag"]
    del b["x"][("문학", 40)]            # 한 항목이라도 치우침을 모르면 그 경기는 뺍니다
    assert tc.pitcher_shifts(rows, b) == []


# ---- 질의와 표 ----
@pytest.fixture
def db():
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE play_by_play (gameID, game_date INT, stadium, away_alias, home_alias, pitcher_ID INT, "
                "pitch_type, pitch_result, speed REAL, px REAL, pfx_x REAL, pfx_z REAL)")
    good = ("g1", 20260401, "잠실", "LG", "두산", 1, "직구", "볼", 150.0, 0.1, -5.0, 12.0)
    rows = [good, good[:8] + (148.0, None, None, None), good[:6] + ("", "스트라이크", None, 0.1, -5.0, 12.0),
            good[:7] + ("고의 볼",) + good[8:], good[:7] + ("피치클락 투수위반 볼",) + good[8:],
            good[:7] + (None,) + good[8:], good[:7] + ("",) + good[8:], ("g0", 20251001) + good[2:]]
    con.executemany("INSERT INTO play_by_play VALUES (%s)" % ",".join("?" * 12), rows)
    return con


def run(con, sql, season):
    return [tuple(r) for r in con.execute(sql.replace("%%", "%").replace("%s", "?"), tr.date_range(season))]


def test_누락_질의는_실제로_던진_공만_셉니다(db):
    # 던진 공 3개, 위치 누락 1개, 구종 누락 1개, 구속 누락 1개
    assert run(db, tr.MISSING_SQL, 2026) == [("g1", 20260401, "잠실", "LG", "두산", 3, 1, 1, 1)]


def test_투구_묶음_질의는_구종과_구속이_있는_공만_평균_냅니다(db):
    assert run(db, tr.PITCH_SQL, 2026) == [("g1", 20260401, "잠실", 1, "직구", 2, 1, 149.0, -5.0, 12.0)]


def rec(part):
    return [dict(zip(part["cols"], r)) for r in part["rows"]]


def test_누락은_구장마다_더하고_경기는_비율이_높은_것부터_여섯을_고릅니다():
    game = lambda i, st, n, loc: ("g%d" % i, 20180400 + i, st, "LG", "NC", n, loc, 1, 0)  # noqa: E731
    raw = [game(1, "마산", 300, 3), game(2, "마산", 200, 4), game(3, "잠실", 300, 0)] + [game(i, "잠실", 300, 1) for i in range(4, 10)]
    miss = tr.missing_rows(2018, raw)
    assert miss == [[2018, "잠실", 7, 1, 2100, 6, 7, 0], [2018, "창원", 2, 0, 500, 7, 2, 0]]
    worst = tr.worst_games(raw)
    assert [g[0] for g in worst] == [20180402, 20180401, 20180404, 20180405, 20180406, 20180407]
    assert worst[0] == [20180402, "창원", "LG", "NC", 200, 4]


def test_파일은_화면이_읽는_모양입니다(monkeypatch):
    shifts = tc.pitcher_shifts(starts(BASE + [147.0] * 3), flat())
    monkeypatch.setattr(tc, "season_bias", lambda rows, m: flat()[m])
    monkeypatch.setattr(tc, "pitcher_shifts", lambda rows, bias: shifts)
    out = tr.build({2025: ([("g1", 20250401, "잠실", "LG", "NC", 300, 3, 0, 0)], [], [(7, "가나다", "LG")])})
    assert out["missing"]["rows"] == [[2025, "잠실", 1, 0, 300, 3, 0, 0]]
    y = out["seasons"]["2025"]
    assert y["change_date"] is None and len(y["bias"]["rows"]) == 3 * 18 and y["pitchers"]["eligible"] == 1
    p, = rec(y["pitchers"])                       # 벗어난 항목만 넣습니다
    assert (p["player_id"], p["name"], p["team"], p["metric"]) == (7, "가나다", "LG", "v")
    assert p["series"] == [145.0, 145.2, 144.8, 145.1, 144.9, 147.0, 147.0, 147.0]


def test_투수_이름이_없어도_파일을_만듭니다():
    shifts = tc.pitcher_shifts(starts(BASE + [147.0] * 3), flat())
    assert tr.pitcher_part(shifts, [])["rows"][0][:3] == [7, None, None]


def test_저장된_파일에는_열_시즌이_있고_2026년만_측정_기준이_바뀝니다():
    d = json.loads(tr.FILE.read_text(encoding="utf-8"))
    assert list(d["seasons"]) == [str(y) for y in range(2017, 2027)]
    assert [y for y, v in d["seasons"].items() if v["change_date"]] == ["2026"]
    r = [x for x in rec(d["missing"]) if x["season"] == 2026]
    assert (sum(x["no_loc"] for x in r), sum(x["n"] for x in r), sum(x["games"] for x in r)) == (87, 222758, 724)
    p = d["seasons"]["2026"]["pitchers"]
    assert (len({x["player_id"] for x in rec(p)}), p["eligible"]) == (12, 70)
