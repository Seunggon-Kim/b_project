# -*- coding: utf-8 -*-
"""지명·이적을 운영 DB 에 넣는 순서(scripts/draftmoves/apply.py)입니다. 메모리의 SQLite 로 대신합니다."""
import contextlib
import datetime as dt
import json
import re
import sqlite3
from pathlib import Path

import pytest

from scripts.contracts.entry import TEAMS
from scripts.draftmoves import apply as ap
from scripts.draftmoves import entry

SRC = {"title": "홍길동 '이적'", "url": "https://news.example/1", "date": "2023-11-20"}
FILES = {"t.json": {"deals": [{"kind": "트레이드", "season": 2024, "announced": "2023-11-20", "source": SRC, "items": [
    {"player": "선수1", "from": "KT", "to": "LG"}, {"money": "1억", "from": "LG", "to": "KT"}]}]}}


class FakeDB:
    """MySQL 접속처럼 execute 가 줄 수를, 날짜 칸이 날짜를 돌려줍니다."""

    def __init__(self, wrong=None):
        self.chunks = 0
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
        if self.wrong == "chunk" and "INSERT INTO `draft_picks`" in sql:
            self.chunks += 1
            if self.chunks == 2:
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


def drafts():
    """두 해의 지명(1차와 2차) 222명입니다. 마지막 한 명은 입단하지 않았습니다."""
    src = {"a": SRC, "b": dict(SRC, url="https://news.example/2")}
    base = {"position": "투수", "school": "가나고", "source": "a", "check": "b"}
    out = {}
    for year in (2021, 2022):
        picks = [dict(base, kind="1차", team=t, name="일차%d%s" % (year, t)) for t in TEAMS]
        picks += [dict(base, kind="2차", team=TEAMS[n % 10], name="신인%d_%d" % (year, n), round=n // 10 + 1, overall=n + 1)
                  for n in range(101)]
        out["%d.json" % year] = {"draft": year, "held_on": {"1차": "%d-08-23" % (year - 1), "2차": "%d-09-13" % (year - 1)},
                                 "sources": src, "picks": picks}
    out["2022.json"]["picks"][-1]["signed"] = False
    return out


def big():
    return dict(drafts(), **FILES)


def test_200명이_넘는_지명과_거래를_넣고_그대로_읽습니다(tmp_path):
    db = FakeDB()
    rows = entry.make_rows(big(), ap.load_known(db))
    sql = entry.render_sql(rows)
    assert len(rows["draft_picks"]) == 222 and sql.count("INSERT INTO `draft_picks`") == 2
    assert ap.apply(db, big(), sql, True, tmp_path) is True
    got = ap.read_tables(db)
    for t, cols in entry.TABLES.items():
        assert got[t] == [{c: r[c] for c in cols} for r in rows[t]]
    assert sum(r["round"] is None and r["overall"] is None for r in got["draft_picks"]) == 20
    assert [r["player_name"] for r in got["draft_picks"] if not r["signed"]] == ["신인2022_100"]
    assert db.deals() == [(1, 2024, "홍길동 '이적'")]


def test_둘째_묶음의_줄_수가_어긋나면_모두_되돌립니다(tmp_path):
    db = FakeDB("chunk")
    sql = entry.render_sql(entry.make_rows(big(), ap.load_known(db)))
    with pytest.raises(RuntimeError, match="22줄이 들어가야"):
        ap.apply(db, big(), sql, True, tmp_path)
    assert db.con.execute("SELECT COUNT(*) FROM draft_picks").fetchone() == (0,)
    assert db.con.execute("SELECT COUNT(*) FROM roster_deal_items").fetchone() == (0,)
    assert db.deals() == [(7, 2020, "옛 기사")] and "commit" not in db.log


class Lost(FakeDB):
    """COMMIT 답이나 ROLLBACK 이 끊깁니다."""

    def __init__(self, wrong=None, commit=False, rollback=False):
        super().__init__(wrong)
        self.lose_commit, self.lose_rollback = commit, rollback

    def commit(self):
        super().commit()
        if self.lose_commit:
            raise ConnectionError("commit 답이 없습니다")

    def rollback(self):
        super().rollback()
        if self.lose_rollback and "failed" in self.log:
            raise OSError("rollback 실패")

    def execute(self, sql):
        n = super().execute(sql)
        if sql.startswith("INSERT INTO `roster_deal_items`"):
            self.log.append("failed")
        return n


@pytest.mark.parametrize("kw,error", [
    ({"commit": True}, ConnectionError),
    ({"commit": True, "rollback": True}, ConnectionError),
    ({"wrong": "count", "rollback": True}, RuntimeError),
])
def test_접속이_끊기면_결과를_모른다고_알리고_처음_오류를_냅니다(tmp_path, capsys, kw, error):
    db = Lost(**kw)
    with pytest.raises(error):
        ap.apply(db, FILES, sql_for(db), True, tmp_path)
    out = capsys.readouterr().out
    assert "결과를 알 수 없습니다" in out and "--apply 없이" in out and "바뀐 것이 없습니다" not in out


def test_보통_실패는_되돌렸다고_알립니다(tmp_path, capsys):
    db = FakeDB("count")
    with pytest.raises(RuntimeError):
        ap.apply(db, FILES, sql_for(db), True, tmp_path)
    assert "되돌렸습니다. 바뀐 것이 없습니다" in capsys.readouterr().out


@pytest.fixture
def offline(monkeypatch):
    """프록시와 접속을 가짜로 바꿉니다. 열렸는지 적어 둡니다."""
    opened = []

    @contextlib.contextmanager
    def fake_proxy():
        opened.append("proxy")
        yield

    monkeypatch.setattr(ap, "proxy", fake_proxy)
    monkeypatch.setattr(ap, "connect", lambda: pytest.fail("접속하면 안 됩니다"))
    return opened


def test_입력_파일이_걸리면_프록시를_열지_않습니다(tmp_path, offline):
    (tmp_path / "o.sql").write_text("x", encoding="utf-8")
    (tmp_path / "data").mkdir()
    with pytest.raises(SystemExit, match="멈춤. 입력 파일이 없습니다"):
        ap.main([str(tmp_path / "o.sql"), "--data", str(tmp_path / "data")])
    assert offline == []


def test_SQL_파일이_없으면_프록시를_열지_않습니다(tmp_path, offline):
    (tmp_path / "t.json").write_text(json.dumps(FILES["t.json"]), encoding="utf-8")
    with pytest.raises(FileNotFoundError):
        ap.main([str(tmp_path / "none.sql"), "--data", str(tmp_path)])
    assert offline == []


def test_확인만_할_때_운영_표가_입력과_같은지_알립니다(tmp_path, capsys):
    db = FakeDB()
    sql = sql_for(db)
    ap.apply(db, FILES, sql, False, tmp_path)
    assert "운영 표가 입력과 다릅니다: roster_deals, roster_deal_items" in capsys.readouterr().out
    ap.apply(db, FILES, sql, True, tmp_path)
    capsys.readouterr()
    ap.apply(db, FILES, sql, False, tmp_path)
    assert "운영 표가 입력과 같습니다" in capsys.readouterr().out
    db.con.execute("UPDATE roster_deal_items SET amount_manwon = 1 WHERE item_no = 2")
    ap.apply(db, FILES, sql, False, tmp_path)
    assert "운영 표가 입력과 다릅니다: roster_deal_items" in capsys.readouterr().out


def test_결과를_모를_때는_같은지_알리는_줄을_보게_합니다(tmp_path, capsys):
    db = Lost(commit=True)
    with pytest.raises(ConnectionError):
        ap.apply(db, FILES, sql_for(db), True, tmp_path)
    out = capsys.readouterr().out
    assert "운영 표가 입력과 같습니다" in out and "줄 수를" not in out
