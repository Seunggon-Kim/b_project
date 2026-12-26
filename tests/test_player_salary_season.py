# -*- coding: utf-8 -*-
"""시즌 연봉 표(player_salary_season)의 칸과 옮기는 문장을 봅니다(2026-12-26)."""
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COLS = ("season", "player_id", "team_id", "salary_manwon")
SQL = (ROOT / "migration/mysql/player_salary_season.sql").read_text(encoding="utf-8")


def body(text):
    return re.search(r"CREATE TABLE `player_salary_season` \((.*?)\n\) ENGINE", text, re.S).group(1)


def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다():
    assert body(SQL) == body((ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8"))
    assert tuple(re.findall(r"^  `(\w+)`", body(SQL), re.M)) == COLS
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types["player_salary_season"]["columns"]) == COLS
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"]["player_salary_season"]["columns"]) == COLS


def test_옮기는_문장은_소속이_있는_국내_선수만_만원으로_옮깁니다():
    insert = re.search(r"INSERT INTO `player_salary_season`.*?;", SQL, re.S).group(0)
    con = sqlite3.connect(":memory:")
    con.execute("CREATE TABLE player_salary_season (season, player_id, team_id, salary_manwon, PRIMARY KEY (season, player_id))")
    con.execute("CREATE TABLE players (player_id, team_id, salary)")
    con.executemany("INSERT INTO players VALUES (?, ?, ?)", [
        (1, "LG", 30000000), (2, "KT", 1250000000), (3, "KT", 900000), (6, "KT", 28000000), (4, None, 50000000), (5, "LG", None)])
    con.execute(insert)
    assert con.execute("SELECT * FROM player_salary_season ORDER BY player_id").fetchall() == [
        (2026, 1, "LG", 3000), (2026, 2, "KT", 125000)]
