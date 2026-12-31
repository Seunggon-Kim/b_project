# -*- coding: utf-8 -*-
"""행 수 기록이 없거나 다른 표만 고르는지 봅니다."""
from data_collection import mysql_sink
from scripts.ops import refresh_table_counts as rc


class Cur:
    def __init__(self, tables, known):
        self.tables, self.known, self.out, self.sql = tables, known, [], []

    def execute(self, sql, params=None):
        self.sql.append(sql)
        if "information_schema" in sql:
            self.out = [(t,) for t in self.tables]
        elif "FROM meta_table_counts" in sql:
            self.out = list(self.known.items())
        elif sql.startswith("SELECT COUNT"):
            self.out = [(self.tables[sql.split("`")[1]],)]

    def fetchall(self):
        return self.out

    def fetchone(self):
        return self.out[0]


def test_다른_표만_고릅니다():
    cur = Cur({"games": 5, "swing_take": 9, "teams": 10, "play_by_play": 1, "meta_job_runs": 3},
              {"games": 5, "teams": 9})
    assert rc.plan(cur) == [("swing_take", None, 9), ("teams", 9, 10)]
    assert not any("`play_by_play`" in s or "`meta_" in s for s in cur.sql)


def test_행_수는_표마다_한_줄로_맞춥니다():
    cur = Cur({}, {})
    mysql_sink.refresh_counts(cur, ["a", "b"])
    assert len(cur.sql) == 2 and all("ON DUPLICATE KEY UPDATE" in s for s in cur.sql)
