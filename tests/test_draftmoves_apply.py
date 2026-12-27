# -*- coding: utf-8 -*-
"""지명·이적을 운영 DB 에 넣는 순서(scripts/draftmoves/apply.py)입니다. 메모리의 SQLite 로 대신합니다."""
import datetime as dt
import json
import re
import sqlite3
from pathlib import Path

import pytest

from scripts.draftmoves import apply as ap
from scripts.draftmoves import entry

SRC = {"title": "홍길동 '이적'", "url": "https://news.example/1", "date": "2023-11-20"}
FILES = {"t.json": {"deals": [{"kind": "트레이드", "season": 2024, "announced": "2023-11-20", "source": SRC, "items": [
    {"player": "선수1", "from": "KT", "to": "LG"}, {"money": "1억", "from": "LG", "to": "KT"}]}]}}


class FakeDB:
    """MySQL 접속처럼 execute 가 줄 수를, 날짜 칸이 날짜를 돌려줍니다."""

    def __init__(self, wrong=None):
        self.con, self.wrong, self.log, self.rows = sqlite3.connect(":memory:", isolation_level=None), wrong, [], []
        ddl = (Path(entry.__file__).resolve().parents[2] / "migration/mysql/draft_moves.sql").read_text(encoding="utf-8")
        for body in re.findall(r"CREATE TABLE.*?\n\)", ddl, re.S):
            self.con.execute(body)
        self.con.executescript("""
            CREATE TABLE players (player_id, player_name, team_id, position, career, draft_year, draft_order);
            CREATE TABLE player_moves (move_id, player_name, from_team, to_team, move_type, season, announced);
            CREATE TABLE meta_table_counts (name PRIMARY KEY, n, updated_at);
            INSERT INTO player_moves VALUES (1, '선수9', 'KT', 'LG', '방출후계약', 2024, '2023-11-20');
            INSERT INTO roster_deals VALUES (7, '트레이드', 2020, '2020-01-01', NULL, '옛 기사', 'https://old', '2020-01-01');""")
        self.con.executemany("INSERT INTO players VALUES (?, ?, 'KT', '투수', '가나고', NULL, NULL)", [(i, "선수%d" % i) for i in range(1, 1201)])
        self.con.executemany("INSERT INTO player_war_team_season VALUES (2023, ?, 'KT', 0.1)", [(i,) for i in range(1, 1201)])

    def cursor(self):
        return self

    def begin(self):
        self.con.execute("BEGIN")

    def commit(self):
        self.log.append("commit")
        self.con.execute("COMMIT")

    def rollback(self):
        self.log.append("rollback")
        if self.con.in_transaction:
            self.con.execute("ROLLBACK")

    def execute(self, sql):
        if "meta_table_counts" in sql:
            self.log.append("counts")
            return 1
        cur = self.con.execute(sql)
        if sql.startswith("SELECT"):
            dates = [i for i, c in enumerate(cur.description) if c[0] in ap.TEXT]
            self.rows = [tuple(dt.date.fromisoformat(v) if i in dates and v else v for i, v in enumerate(r)) for r in cur]
            return len(self.rows)
        if self.wrong == "count" and "INSERT INTO `roster_deal_items`" in sql:
            return 1
        if self.wrong == "value" and "INSERT INTO `roster_deals`" in sql:
            self.con.execute("UPDATE roster_deals SET season = 2023")
        return cur.rowcount

    def fetchall(self):
        return self.rows

    def deals(self):
        return self.con.execute("SELECT deal_id, season, source_title FROM roster_deals").fetchall()


def sql_for(db):
    return entry.render_sql(entry.make_rows(FILES, ap.load_known(db)))


def test_확인만_하면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, FILES, sql_for(db), False, tmp_path) is False
    assert db.deals() == [(7, 2020, "옛 기사")] and list(tmp_path.iterdir()) == []


def test_백업하고_세_표를_통째로_바꿉니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, FILES, sql_for(db).replace("\n", "\r\n"), True, tmp_path) is True
    assert db.deals() == [(1, 2024, "홍길동 '이적'")]
    assert db.log == ["rollback", "counts", "counts", "counts", "commit"]
    backup = json.loads(next(tmp_path.glob("draft_moves_before_*.json")).read_text(encoding="utf-8"))
    assert backup["roster_deals"][0]["deal_id"] == 7


def test_SQL_파일이_다르면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    with pytest.raises(SystemExit, match="다릅니다"):
        ap.apply(db, FILES, sql_for(db) + "-- 손으로 고침\n", True, tmp_path)
    assert db.deals() == [(7, 2020, "옛 기사")]


@pytest.mark.parametrize("wrong", ["count", "value"])
def test_중간에_어긋나면_모두_되돌립니다(tmp_path, wrong):
    db = FakeDB(wrong)
    with pytest.raises(RuntimeError):
        ap.apply(db, FILES, sql_for(db), True, tmp_path)
    assert db.deals() == [(7, 2020, "옛 기사")] and "commit" not in db.log


def test_팀별_WAR_이_비었으면_멈춥니다():
    db = FakeDB()
    db.con.execute("DELETE FROM player_war_team_season")
    with pytest.raises(SystemExit, match="비었거나"):
        ap.load_known(db)
