# -*- coding: utf-8 -*-
"""뎁스차트 명단(외국인 계약과 미계약 FA)의 입력 파일을 봅니다(2026-12-26). SQLite 에 넣어 줄마다 검사합니다."""
import re
import sqlite3
from collections import Counter
from pathlib import Path

import pytest

from forecast.depth_usage import TEAMS

SQL = (Path(__file__).resolve().parent.parent / "migration/mysql/depth_roster.sql").read_text(encoding="utf-8")
LIMIT = {"외국인": 3, "아시아쿼터": 1}


@pytest.fixture(scope="module")
def rows():
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    cols = re.findall(r"^  (`\w+`)", SQL, re.M)
    con.execute("CREATE TABLE depth_roster (%s, UNIQUE (`roster_id`))" % ", ".join(cols))
    con.executescript(re.search(r"INSERT INTO.*?;\n", SQL, re.S).group(0))
    return con.execute("SELECT * FROM depth_roster").fetchall()


def test_구분은_외국인과_FA_둘입니다(rows):
    assert {r["kind"] for r in rows} == {"외국인", "FA"}


def test_외국인은_구단마다_정원_안입니다(rows):
    foreign = [r for r in rows if r["kind"] == "외국인"]
    assert {r["team_id"] for r in foreign} <= set(TEAMS.values())
    for (_, _, quota), n in Counter((r["season"], r["team_id"], r["quota"]) for r in foreign).items():
        assert n <= LIMIT[quota]


def test_신규는_번호가_없고_자리가_있으며_재계약은_번호가_있습니다(rows):
    for r in rows:
        if r["kind"] == "FA":
            assert r["player_id"] and (r["team_id"], r["quota"], r["is_new"], r["pos"]) == (None,) * 4, r["player_name"]
        elif r["is_new"]:
            assert r["player_id"] is None and r["pos"] in {"SP", "RP", *map(str, range(2, 11))}, r["player_name"]
        else:
            assert r["player_id"] and r["pos"] in {"SP", "RP", None}, r["player_name"]


def test_한_시즌에_같은_선수가_두_번_없습니다(rows):
    keys = Counter((r["season"], r["player_id"] or (r["player_name"], r["team_id"])) for r in rows)
    assert max(keys.values()) == 1


def test_출처는_기사입니다(rows):
    for r in rows:
        assert r["source_title"] and re.match(r"https?://", r["source_url"]) and "koreabaseball" not in r["source_url"]
        assert re.fullmatch(r"20\d\d-\d\d-\d\d", r["source_date"])
