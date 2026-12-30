import json
import re

import pytest

from scripts.contracts import apply as ap
from scripts.contracts import entry

SRC = {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}
OLD = {"contract_id": 7, "player_id": 1, "player_name": "홍길동", "contract_type": "FA", "signed_team": "LG",
       "announced": "2023-12-01", "first_season": 2024, "last_season": 2027, "years": 4, "total_manwon": 380000,
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None,
       "salary_years": None, "guaranteed_manwon": None, "voided": 0,
       "note": "옛 계약", "source_title": "t", "source_url": "https://news.example/0", "source_date": "2023-12-01"}
MOVE = {"move_id": 3, "player_id": 2, "player_name": "김철수", "position": "포수", "from_team": "KT", "to_team": "LG",
        "move_type": "FA", "season": 2027, "announced": "2026-12-01", "note": None, "source_title": "t",
        "source_url": "https://news.example/2", "source_date": "2026-12-01"}
ENTRIES = [
    {"kind": "contract_update", "contract_id": 7, "name": "홍길동", "last_season": 2026, "note_add": "옵트아웃"},
    {"kind": "contract", "name": "홍길동", "team": "KT", "type": "FA", "announced": "2027-01-05", "first_season": 2027,
     "years": 2, "total": "18억", "evidence": "2년 18억원", "source": SRC},
    {"kind": "move", "name": "홍길동", "from": "LG", "to": "KT", "type": "FA", "season": 2027,
     "announced": "2027-01-05", "source": SRC}]


class FakeDB:
    """두 표를 메모리에 두고 entry.py 가 만드는 문장만 알아듣습니다."""

    def __init__(self, fail_at=None, corrupt=False):
        self.data = {"fa_contracts": [dict(OLD)], "player_moves": [dict(MOVE)]}
        self.saved, self.log, self.fail_at, self.corrupt = json.dumps(self.data), [], fail_at, corrupt
        self.rows, self.writes = [], 0

    def cursor(self):
        return self

    def begin(self):
        self.log.append("begin")

    def commit(self):
        self.log.append("commit")
        self.saved = json.dumps(self.data)

    def rollback(self):
        self.log.append("rollback")
        self.data = json.loads(self.saved)

    def fetchall(self):
        return self.rows

    @staticmethod
    def values(text):
        return [None if x == "NULL" else int(x) if x[0] != "'" else x[1:-1].replace("''", "'").replace("\\\\", "\\")
                for x in re.findall(r"NULL|-?\d+|'(?:[^']|'')*'", text)]

    def execute(self, sql):
        if sql.startswith("SELECT player_id"):
            self.rows = [(i, {1: "홍길동", 2: "김철수"}.get(i, "선수%d" % i), "LG", "투수") for i in range(1, 1200)]
            return len(self.rows)
        if sql.startswith("SELECT"):
            t = self.data[re.search(r"FROM `(\w+)`", sql).group(1)]
            cols = re.findall(r"`(\w+)`", sql.split(" FROM ")[0])
            self.rows = [tuple(r[c] for c in cols) for r in t]
            return len(self.rows)
        if "meta_table_counts" in sql:
            self.log.append("counts")
            return 1
        self.writes += 1
        if self.writes == self.fail_at:
            return 0
        if sql.startswith("INSERT"):
            head, body = sql.split(" VALUES\n")
            names = re.findall(r"`(\w+)`", head)
            row = dict(zip(names[1:], self.values(body)))
            if self.corrupt and names[0] == "fa_contracts":
                row["total_manwon"] //= 10
            self.data[names[0]].append(row)
            return 1
        sets, where = sql.split(" SET ")[1].split(" WHERE ")
        cid = int(re.search(r"`contract_id`=(\d+)", where).group(1))
        row = next(r for r in self.data["fa_contracts"] if r["contract_id"] == cid)
        row.update(zip(re.findall(r"`(\w+)`=", sets), self.values(re.sub(r"`\w+`=", "", sets))))
        return 1


def sql_for(db):
    return entry.render_sql(entry.make_plan(ENTRIES, ap.load_known(db)))


def test_확인만_하면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, ENTRIES, sql_for(db), False, tmp_path, tmp_path) is False
    assert db.writes == 0 and list(tmp_path.iterdir()) == []


def test_백업하고_넣고_사본을_새로_씁니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, ENTRIES, sql_for(db).replace("\n", "\r\n"), True, tmp_path, tmp_path) is True
    assert db.log[-1] == "commit" and "counts" in db.log
    known = json.loads((tmp_path / "known.json").read_text(encoding="utf-8"))
    assert [(c["contract_id"], c["last_season"]) for c in known["contracts"]] == [(7, 2026), (8, 2028)]
    assert known["moves"][-1]["to_team"] == "KT"
    backup = json.loads(next(tmp_path.glob("contracts_moves_before_*.json")).read_text(encoding="utf-8"))
    assert backup["contracts"] == [OLD] and backup["moves"] == [MOVE]


def test_SQL_파일이_다르면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    text = sql_for(db)
    db.data["fa_contracts"].append(dict(OLD, contract_id=8, player_id=2, player_name="김철수"))
    with pytest.raises(SystemExit, match="다릅니다"):
        ap.apply(db, ENTRIES, text, True, tmp_path, tmp_path)
    assert db.writes == 0


@pytest.mark.parametrize("kw", [{"fail_at": 1}, {"fail_at": 3}, {"corrupt": True}])
def test_중간에_어긋나면_모두_되돌리고_사본을_바꾸지_않습니다(tmp_path, kw):
    db = FakeDB(**kw)
    with pytest.raises(RuntimeError):
        ap.apply(db, ENTRIES, sql_for(db), True, tmp_path, tmp_path)
    assert "commit" not in db.log and db.log[-1] == "rollback"
    assert db.data == {"fa_contracts": [OLD], "player_moves": [MOVE]}
    assert not (tmp_path / "known.json").exists()


class FakeProxy:
    def __init__(self, dead=False):
        self.dead, self.stopped = dead, 0

    def __call__(self, *a, **k):
        return self

    def poll(self):
        return 1 if self.dead else None

    def terminate(self):
        self.stopped += 1

    def wait(self, n):
        pass


@pytest.fixture
def account(tmp_path, monkeypatch):
    f = tmp_path / "gcloud_account.txt"
    f.write_text("someone@example.com\n", encoding="utf-8")
    monkeypatch.setattr(ap, "ACCOUNT_FILE", f)


def test_실패해도_자기가_띄운_프록시를_끕니다(account):
    px, state = FakeProxy(), iter([False, True])
    with pytest.raises(ValueError):
        with ap.proxy(px, lambda: next(state), lambda s: None):
            raise ValueError("작업 실패")
    assert px.stopped == 1


def test_포트를_이미_쓰면_띄우지_않고_바로_꺼지면_알려_줍니다(account):
    px = FakeProxy(dead=True)
    with pytest.raises(SystemExit, match="다른 프로그램"):
        with ap.proxy(px, lambda: True):
            pass
    assert px.stopped == 0
    with pytest.raises(SystemExit, match="바로 꺼졌습니다"):
        with ap.proxy(px, lambda: False, lambda s: None):
            pass


def test_표가_너무_작으면_사본을_만들지_않습니다():
    db = FakeDB()
    db.data["player_moves"] = []
    with pytest.raises(SystemExit, match="너무 작습니다"):
        ap.load_known(db)


def test_추정_합계는_캐시가_새로_바뀐_뒤에만_비교합니다(tmp_path, capsys):
    (tmp_path / "cap_before.json").write_text(json.dumps({"applied": 1000, "totals": {"KT": 10000, "LG": 20000}}))
    after = {"KT": 15000, "LG": 20000}
    assert ap.cap_check(tmp_path, lambda: (after, 600), lambda: 1500) is None
    assert ap.cap_check(tmp_path, lambda: (after, 10), lambda: 1500) == {"KT": (10000, 15000)}
    assert "KT: 1억 -> 1.5억" in capsys.readouterr().out
