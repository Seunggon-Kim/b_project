# -*- coding: utf-8 -*-
"""'구종별 성적' 파일(data_collection/pitch_splits.py)의 묶기와, 저장된 파일끼리 맞는지 봅니다."""
import json
from collections import defaultdict

from data_collection import pitch_splits as ps
from data_collection.pitch_arsenal_season import CODES


def load(name):
    return json.loads((ps.OUT / name).read_text(encoding="utf-8"))


def test_뒤쪽_0은_떼고_가운데_0은_남깁니다():
    assert ps.trim([2026, "FF", 0, 3, 1.5, 0, 2.0, 0, 0]) == [2026, "FF", 0, 3, 1.5, 0, 2]
    assert ps.trim([0, 0]) == []


def test_같은_칸끼리_더합니다():
    rows = [((2026, "FF", "R", "L", 1), [3, 0.126]), ((2026, "FF", "L", "L", 1), [2, 0.126]), ((2025, "FF", "R", "L", 1), [1, 0])]
    assert ps.add_up(rows, (0, 1, 3, 4)) == [[2025, "FF", "L", 1, 1], [2026, "FF", "L", 1, 5, 0.25]]


def test_투수_파일은_주로_던진_손을_적고_구속이_없는_투수는_만들지_않습니다():
    def text(*rows):
        return json.dumps([list(r) for r in rows], ensure_ascii=False)
    zero = [0] * 12
    v = {7: text((2026, "FF", "좌", "R", 2, 9, 0.5, *zero), (2026, "FF", "우", "R", 2, 4, 0, *zero))}
    raw = {"v": v, "z": {}, "x": {}, "o": {7: text((2026, "FF", "좌", "R", 0, 9, 0.5, *zero, 1300.5)), 8: text((2026, "FF", "우", "R", 0, 1, 0, *zero, 140))},
           "m": {7: text((2026, "FF", "좌", "R", -10, 20, 9, 0.5, *zero))},
           "map": [("FF", 2026, "좌", "R", 10, 25, 9, 0.5, *zero)], "weights": [(2026, .7, .73, .9, 1.25, 1.6, 2.1)]}
    files = ps.build(raw)
    assert "p/8.json" not in files
    assert files["p/7.json"]["hand"] == "L" and files["p/7.json"]["v"] == [[2026, "FF", "R", 2, 13, 0.5]]
    assert files["p/7.json"]["o"] == [[2026, "FF", "R", 0, 9, 0.5, *zero, 1300.5]] and files["p/7.json"]["m"] == [[2026, "FF", "R", -10, 20, 9, 0.5]]
    assert "m" not in files["league.json"] and len(files["league.json"]["o"]) == 2
    assert files["league.json"]["v"] == [[2026, "FF", "L", "R", 2, 9, 0.5], [2026, "FF", "R", "R", 2, 4]]
    assert files["map_FF.json"] == [[2026, "L", "R", 10, 25, 9, 0.5]] and files["map_SI.json"] == []
    assert files["league.json"]["weights"]["2026"]["hr"] == 2.1


def test_질의는_읽기만_하고_정규시즌과_화면의_구종만_셉니다():
    for sql in [*(ps.cut_sql(c, 2026) for c in ps.CUTS), ps.order_sql(2026), ps.map_sql(2026), ps.player_map_sql(2026), ps.weights_sql(2026)]:
        up = sql.upper()
        assert up.startswith(("WITH", "SELECT")) and not any(w in up for w in ("INSERT ", "DELETE ", "CREATE ", "MERGE ", "UPDATE "))
    for pre in ps.NON_REGULAR:
        assert "'%s'" % pre in ps.where_regular(2026)
    assert set(ps.TYPES) <= set(CODES.values()) and "'직구' THEN 'FF'" in ps.code_sql() and "너클볼" not in ps.code_sql()


def test_구간_경계는_간격이_같고_저장된_파일과_같습니다():
    saved = load("league.json")["edges"]
    for t, cuts in ps.EDGES.items():
        assert {c: list(e) for c, e in cuts.items()} == saved[t]
        assert all(len({b - a for a, b in zip(e, list(e)[1:])}) == 1 for e in cuts.values())


def test_투수_파일의_합은_리그_파일과_같습니다():
    league, mine = load("league.json"), {c: defaultdict(int) for c in "vzxo"}
    unknown = 0
    for p in (ps.OUT / "p").glob("*.json"):
        d = json.loads(p.read_text(encoding="utf-8"))
        assert d["v"] and d["hand"] in ("L", "R", ""), p.name
        unknown += not d["hand"]
        for c in mine:
            for r in d.get(c, []):
                mine[c][r[0], r[1]] += r[4]
    assert unknown <= 1       # 원천에 던지는 손이 없는 투수(68207, 공 13개)입니다. 화면은 KBO 전체와 견줍니다.
    for c in mine:
        want = defaultdict(int)
        for r in league[c]:
            want[r[0], r[1]] += r[5]
        assert mine[c] == want, c


def test_투구_순서표와_투수_지도는_구간표와_같은_투구입니다():
    for p in (ps.OUT / "p").glob("*.json"):
        d = json.loads(p.read_text(encoding="utf-8"))
        n = {c: defaultdict(int) for c in ("v", "z", "o", "m")}
        for c, at in (("v", 4), ("z", 4), ("o", 4), ("m", 5)):
            for r in d.get(c, []):
                n[c][r[0], r[1], r[2]] += r[at]
        assert n["o"] == n["v"] and n["m"] == n["z"], p.name
        assert all(0 <= r[3] <= ps.LAST_STEP for r in d["o"]) and all(r[3] % ps.CELL == r[4] % ps.CELL == 0 for r in d.get("m", [])), p.name


def test_지도와_구간표는_같은_공입니다():
    league = load("league.json")
    for t in ps.TYPES:
        cells, bands = defaultdict(int), defaultdict(int)
        for r in load("map_%s.json" % t):
            cells[r[0]] += r[5]
        for r in league["z"]:
            if r[1] == t:
                bands[r[0]] += r[5]
        assert cells == bands, t
