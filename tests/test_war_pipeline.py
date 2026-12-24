# -*- coding: utf-8 -*-
"""WAR 표가 주간 작업에 바르게 이어졌는지 봅니다(2026-12-24)."""
import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "park_factors"))

import build_war as bw  # noqa: E402
from migration import sqlite_to_d1  # noqa: E402

TABLES = {"batter_war_season": bw.BAT_COLS, "pitcher_war_season": bw.PIT_COLS, "war_constants": bw.CONST_COLS}


def step(name):
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    return next(s for s in text.split("\n      - ") if s.startswith("name: " + name + "\n"))


@pytest.mark.parametrize("table,cols", TABLES.items())
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table, cols):
    ddl = (ROOT / "migration/mysql/war_season.sql").read_text(encoding="utf-8")
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = lambda text: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, text, re.S).group(1)  # noqa: E731
    assert body(ddl) == body(schema)
    assert tuple(re.findall(r"^  `(\w+)`", body(ddl), re.M)) == cols
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[table]["columns"]) == cols
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][table]["columns"]) == cols


def test_세_표를_올립니다():
    assert set(TABLES) <= set(sqlite_to_d1.DERIVED_TABLES)


def test_병살_기회_표를_내려받습니다():
    from migration.mysql import mysql_to_sqlite
    assert "batter_season_extra" in mysql_to_sqlite.PIPELINE_TABLES
    # WAR 표를 내려받으면, 계산이 실패한 주에 옛 값을 다시 올립니다. 내려받지 않으면 건너뜁니다.
    assert not set(TABLES) & set(mysql_to_sqlite.PIPELINE_TABLES)


def test_WAR_이_실패해도_앞_단계_결과는_올립니다():
    war, push = step("WAR 계산"), step("결과 표 적재")
    assert "steps.re24.outcome == 'success'" in war and "continue-on-error: true" in war
    assert "python park_factors/build_war.py --write" in war
    assert "if: steps.re24.outcome == 'success'" in push and "war" not in push


def test_WAR_이_실패하면_실행을_빨갛게_끝냅니다():
    judge = step("WAR 판정")
    assert "steps.war.outcome == 'failure'" in judge and "exit 1" in judge
