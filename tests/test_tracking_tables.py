# -*- coding: utf-8 -*-
"""측정 점검 표 세 개와 퓨처스 연결 표가 등록 파일에 바르게 이어졌는지 봅니다(2026-12-31)."""
import json
import re
from pathlib import Path

import pytest

from data_collection import futures_link, tracking_check
from migration import sqlite_to_d1
from migration.mysql import mysql_to_sqlite

ROOT = Path(__file__).resolve().parent.parent
TABLES = dict({t: ("tracking_check.sql", c) for t, c in tracking_check.TABLES.items()},
              **{futures_link.TABLE: ("futures_link.sql", futures_link.COLS)})


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


@pytest.mark.parametrize("table", TABLES)
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table):
    file, cols = TABLES[table]
    body = lambda p: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table,  # noqa: E731
                               (ROOT / "migration/mysql" / p).read_text(encoding="utf-8"), re.S).group(1)
    assert body(file) == body("schema.sql")
    assert tuple(re.findall(r"^  `(\w+)`", body(file), re.M)) == cols
    kind = {"VARCHAR": "text", "DOUBLE": "double"}
    want = [[c, kind.get(t, "int")] for c, t in re.findall(r"^  `(\w+)` (\w+)", body(file), re.M)]
    assert load("migration/mysql/schema_types.json")[table]["columns"] == want
    desc = load("database/column_descriptions.json")
    assert tuple(desc["tables"][table]["columns"]) == cols
    assert [c["label"] for c in desc["categories"] if table in c["tables"]] == [desc["tables"][table]["category"]]


@pytest.mark.parametrize("table", TABLES)
def test_예약_작업이_아니라_손으로_채우는_표입니다(table):
    text = load("database/lineage_writes.json")["manual_tables"][table]
    assert TABLES[table][0].replace(".sql", ".py") in text and "예약 작업은 없습니다" in text
    assert table not in sqlite_to_d1.DERIVED_TABLES and table not in mysql_to_sqlite.PIPELINE_TABLES


def test_경기별_값은_칸_길이를_넘지_않습니다():
    ddl = (ROOT / "migration/mysql/tracking_check.sql").read_text(encoding="utf-8")
    room = int(re.search(r"`series` VARCHAR\((\d+)\)", ddl).group(1))
    assert room >= len(json.dumps([-100.25] * tracking_check.tc.SERIES, separators=(",", ":")))
