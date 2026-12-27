# -*- coding: utf-8 -*-
"""지명·이적 표와 팀별 WAR 이 등록 파일과 주간 작업에 바르게 이어졌는지 봅니다(2026-12-27)."""
import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "park_factors"))

import team_war as tw  # noqa: E402
from migration import sqlite_to_d1  # noqa: E402
from migration.mysql import mysql_to_sqlite  # noqa: E402
from scripts.contracts.entry import TEAMS  # noqa: E402
from scripts.draftmoves import entry  # noqa: E402

TABLES = dict(entry.TABLES, player_war_team_season=tw.COLS)


@pytest.mark.parametrize("table", TABLES)
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table):
    ddl = (ROOT / "migration/mysql/draft_moves.sql").read_text(encoding="utf-8")
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = lambda text: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, text, re.S).group(1)  # noqa: E731
    assert body(ddl) == body(schema)
    assert tuple(re.findall(r"^  `(\w+)`", body(ddl), re.M)) == TABLES[table]
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[table]["columns"]) == TABLES[table]
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][table]["columns"]) == TABLES[table]
    assert [c["label"] for c in desc["categories"] if table in c["tables"]] == [desc["tables"][table]["category"]]


def test_팀별_WAR_만_주간_작업이_올립니다():
    assert set(TABLES) & set(sqlite_to_d1.DERIVED_TABLES) == {"player_war_team_season"}
    # 내려받으면 계산이 실패한 주에 옛 값을 다시 올립니다.
    assert not set(TABLES) & set(mysql_to_sqlite.PIPELINE_TABLES)


def test_구단_이름은_어디서나_같습니다():
    assert set(tw.CODES.values()) == set(TEAMS)
