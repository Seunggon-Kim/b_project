# -*- coding: utf-8 -*-
"""측정 점검(누락, 구장 치우침, 경기별 치우침) 계산입니다(2026-12-31). 투구는 지어낸 것입니다."""
import json
import sqlite3

import pytest

from data_collection import tracking_check as tr
from data_collection import tracking_check_calc as tc
from data_collection import tracking_games_calc as tg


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


# ---- 경기별 치우침 ----
def season(shift, games=20, start=20250401):
    """투수 여덟 가운데 여섯이 잠실과 문학에서 번갈아 던집니다. shift(구장, 순번)은 그 경기에만 더해지는 값(인치)입니다."""
    out = []
    for i in range(games):
        for k, s in enumerate(("잠실", "문학")):
            for p in range(6):
                who = (i + k + p) % 8
                out.append(row("%s%02d" % (s, i), start + i, s, who, x=-5.0 * who + shift(s, i), z=2.0 * who, n=10 + p))
    return out


def test_경기_값은_투수_차이를_빼고_경기_차이만_남깁니다():
    got = tg.game_values(season(lambda s, i: 4.0 if s == "문학" else 0.0), "x")
    assert got["문학03"][0] - got["잠실03"][0] == pytest.approx(4.0, abs=1e-3)
    assert got["문학03"][0] - got["문학11"][0] == pytest.approx(0.0, abs=1e-3)
    assert sorted(v for v, _ in got.values())[19] <= 0 <= sorted(v for v, _ in got.values())[20]      # 중앙값이 0
    assert len(got["잠실00"][1]) == 6


def test_값이_바뀐_날을_찾습니다():
    cm = 1 / tg.CM
    assert tg.cuts([0.0] * 10 + [5 * cm] * 10) == [0, 10, 20]
    assert tg.cuts([0.0] * 10 + [3.7 * cm] * 10) == [0, 20]             # 3.8cm 보다 작습니다
    assert tg.cuts([0.0] * 10 + [9 * cm] * 3 + [0.0] * 10) == [0, 23]    # 4경기를 잇지 못했습니다
    assert tg.cuts([0.0] * 10 + [9 * cm] * 4 + [0.0] * 10) == [0, 10, 14, 24]
    assert tg.cuts([0.0] * 7) == [0, 7]


def test_한_경기만_다른_경기는_앞뒤와_평소_값에서_모두_벗어나야_합니다():
    cm = 1 / tg.CM
    v = [0.0] * 6 + [6 * cm] + [0.0] * 6
    same = [[x] * 10 for x in v]
    assert tg.alone(v, same, [0.0] * 13) == [6]
    assert tg.alone(v, same, [4 * cm] * 13) == []                         # 평소 값과는 2cm 차이입니다
    half = same[:6] + [[6 * cm] * 8 + [-1.0] * 2] + same[7:]
    assert tg.alone(v, half, [0.0] * 13) == []                            # 투수 80% 만 같은 쪽입니다
    assert tg.alone(v[4:], same[4:], [0.0] * 9) == []                     # 앞에 2경기뿐입니다


def test_달_중간에_바뀐_구장은_바뀐_날_하나로_나옵니다():
    """달 평균을 빼는 방식은 바뀐 뒤의 정상 경기를 벗어난 경기로 잡았습니다(문학 2026-07-29)."""
    games, levels, single = tg.season_games(season(lambda s, i: 5.0 if s == "문학" and i < 14 else 0.0))
    mine = [lv for lv in levels if lv[:2] == ["x", "문학"]]
    assert [(games[a]["date"], games[b]["date"]) for _m, _s, a, b, _v in mine] == [(20250401, 20250414), (20250415, 20250420)]
    assert mine[0][4] - mine[1][4] == pytest.approx(5.0, abs=0.02)
    assert single == [] and len([lv for lv in levels if lv[1] == "잠실"]) == 2      # 항목마다 하나


def test_투수가_적은_경기와_경기가_적은_구장은_뺍니다():
    rows = season(lambda s, i: 0.0, games=8)
    assert len(tg.season_games(rows)[0]) == 16
    few = [r for r in rows if r["game"] != "잠실00" or r["pitcher"] > 0]       # 잠실00 은 투수 5명
    assert {g["stadium"] for g in tg.season_games(few)[0]} == {"문학"}         # 잠실은 7경기만 남습니다


def test_측정_기준이_바뀐_앞뒤는_따로_맞추고_이어_붙이지_않습니다():
    a = season(lambda s, i: 0.0, games=10, start=20260701)
    b = [dict(r, game="b" + r["game"]) for r in season(lambda s, i: 6.0 if s == "문학" else 0.0, games=10, start=20260716)]
    games, levels, _ = tg.season_games(a + b)
    mine = [lv for lv in levels if lv[:2] == ["x", "문학"]]
    assert [games[lv[2]]["date"] for lv in mine] == [20260701, 20260716]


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


def test_파일은_화면이_읽는_모양입니다():
    rows = [tuple(r[c] for c in tr.PITCH_COLS) for r in league(3.0)]
    out = tr.build({2025: ([("g1", 20250401, "잠실", "LG", "NC", 300, 3, 0, 0)], rows)})
    assert out["missing"]["rows"] == [[2025, "잠실", 1, 0, 300, 3, 0, 0]]
    y = out["seasons"]["2025"]
    assert list(y) == ["change_date", "games", "bias", "flow"] and y["change_date"] is None
    assert {(b["metric"], b["stadium"]): b["value"] for b in rec(y["bias"]) if b["metric"] == "x"} == \
        {("x", "문학"): pytest.approx(1.5), ("x", "잠실"): pytest.approx(-1.5)}


def test_저장된_파일에는_열_시즌이_있고_2026년만_측정_기준이_바뀝니다():
    d = json.loads(tr.FILE.read_text(encoding="utf-8"))
    assert list(d["seasons"]) == [str(y) for y in range(2017, 2027)]
    assert [y for y, v in d["seasons"].items() if v["change_date"]] == ["2026"]
    r = [x for x in rec(d["missing"]) if x["season"] == 2026]
    assert (sum(x["no_loc"] for x in r), sum(x["n"] for x in r), sum(x["games"] for x in r)) == (87, 222758, 724)
    # 경기별 값: 구간이 경기 줄을 빠짐없이 덮고, 이웃 구간은 화면 값으로 3.8cm 이상 다릅니다.
    changed = {}
    for year, v in d["seasons"].items():
        games, levels, single = (rec(v["flow"][k]) for k in ("games", "levels", "alone"))
        for m in tg.METRICS:
            mine = [lv for lv in levels if lv["metric"] == m]
            assert sorted(i for lv in mine for i in range(lv["first"], lv["last"] + 1)) == list(range(len(games)))
            for a, b in zip(mine, mine[1:]):
                if a["stadium"] == b["stadium"] and tc.segment(games[a["first"]]["date"]) == tc.segment(games[b["first"]]["date"]):
                    assert round(abs(tg.shown(b["value"]) - tg.shown(a["value"])), 1) >= tg.LIMIT
                    changed.setdefault(year, []).append((games[b["first"]]["date"], m, b["stadium"]))
            for s in (s for s in single if s["metric"] == m):
                usual, = [lv["value"] for lv in mine if lv["first"] <= s["at"] <= lv["last"]]
                assert round(abs(tg.shown(games[s["at"]][m]) - tg.shown(usual)), 1) >= tg.LIMIT
    assert (20260729, "x", "문학") in changed["2026"] and "2022" not in changed
