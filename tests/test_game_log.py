# -*- coding: utf-8 -*-
"""경기별 기록 표(data_collection/game_log.py) 계산 시험입니다."""
from data_collection import game_log as gl


def pit(pid, **o):
    return dict({"pcode": str(pid), "inn": "1", "hit": 1, "r": 0, "er": 0, "hr": 0, "bb": 0, "kk": 1, "w": 9, "l": 9, "s": 9}, **o)


def bat(pid, **o):
    return dict({"playerCode": str(pid), "ab": 0, "run": 0, "hit": 0, "hr": 0, "rbi": 0, "sb": None, "bb": 0, "kk": 0}, **o)


def box(away=(), home=(), bats=(), result=()):
    return {"gameInfo": {"gdate": 20240501, "hCode": "LG", "aCode": "HT"},
            "pitchersBoxscore": {"away": list(away), "home": list(home)},
            "battersBoxscore": {"away": list(bats), "home": []},
            "pitchingResult": [{"pCode": str(p), "wls": w} for p, w in result]}


GID = "20240501HTLG02024"


def rows(cols, got):
    return {r[0]: dict(zip(cols, r)) for r in got}


def test_innings_both_notations():
    assert [gl.outs_of(x) for x in ("6", "4 ⅓", "0 ⅔", "6.1", "3.0", "0.2")] == [18, 13, 2, 19, 9, 2]


def test_pitchers_use_result_not_season_totals():
    p, _ = gl.build(2024, [(GID, box([pit(1, inn="6 ⅓"), pit(2)], [pit(3), pit(4)], result=[(1, "W"), (2, "S"), (3, "L"), (4, "H")]))], {}, {})
    r = rows(gl.P_COLS, p)
    assert [(r[i]["w"], r[i]["l"], r[i]["sv"], r[i]["hld"], r[i]["gs"]) for i in (1, 2, 3, 4)] == [
        (1, 0, 0, 0, 1), (0, 0, 1, 0, 0), (0, 1, 0, 0, 1), (0, 0, 0, 1, 0)]
    assert (r[1]["outs"], r[1]["side"], r[3]["side"], r[1]["home"], r[1]["away"]) == (19, "A", "H", "LG", "HT")


def test_pitch_count_and_score():
    b = dict(box([pit(1, bf=91, pa=21)], [pit(2)]), scoreBoard={"rheb": {"home": {"r": 3}, "away": {"r": 7}}})
    r = rows(gl.P_COLS, gl.build(2024, [(GID, b)], {}, {})[0])
    assert [r[1][k] for k in ("np", "tbf", "home_r", "away_r")] == [91, 21, 3, 7]
    assert [r[2][k] for k in ("np", "tbf", "home_r")] == [None, None, 3]


def test_missing_pitcher_lines_keep_appearance_with_blank_stats():
    b = box(result=[(7, "W")])
    assert gl.missing_pitchers([(GID, b)]) == [GID]
    seqs = gl.appeared([(GID, "말", 8, 30), (GID, "초", 9, 20), (GID, "초", 7, 1), (GID, "초", -1, 2)])
    assert seqs == {(GID, "home"): [7, 9], (GID, "away"): [8]}
    r = rows(gl.P_COLS, gl.build(2022, [(GID, b)], {}, seqs)[0])
    assert (r[7]["gs"], r[7]["w"], r[7]["outs"], r[9]["gs"], r[8]["side"]) == (1, 1, None, 0, "A")
    assert (r[7]["np"], r[7]["home_r"]) == (None, None)
    assert gl.build(2011, [(GID, b)], {}, seqs)[0] == []


def test_batters_count_codes_and_fill_steals():
    b = box(bats=[bat(1, ab=3, hit=2, hr=1, inn1="좌2", inn2="중홈/4구", inn3="삼진", bb=1), bat(2, sb=2), bat(3, ab=4, hit=1)])
    r = rows(gl.B_COLS, gl.build(2024, [(GID, b)], {GID: {1: 1, 2: 5}}, {})[1])
    assert (r[1]["pa"], r[1]["b2"], r[1]["b3"], r[1]["hbp"], r[1]["sf"], r[1]["sb"]) == (4, 1, 0, 0, 0, 1)
    assert (r[2]["pa"], r[2]["sb"]) == (0, 2)             # 대주자, 박스에 도루가 있으면 그 값
    assert (r[3]["pa"], r[3]["b2"], r[3]["h"]) == (None, None, 1)   # 이닝 칸이 빈 경기


def test_steals_split_by_game():
    row = {"on_1b_id": 5, "on_2b_id": None, "on_3b_id": None, "description": "1루주자 홍길동 : 도루로 2루까지 진루"}
    assert gl.steals_by_game([dict(row, gameID="a"), dict(row, gameID="b"), dict(row, gameID="b")]) == {"a": {5: 1}, "b": {5: 2}}


def test_tiebreakers_left_out(tmp_path):
    import gzip
    import json
    d = tmp_path / "2024"
    d.mkdir()
    for g in (GID, "66661001SKKT02024"):
        with gzip.open(d / (g + ".json.gz"), "wt", encoding="utf-8") as f:
            json.dump(box(), f)
    assert [g for g, _ in gl.load_season(tmp_path, 2024)] == [GID]
