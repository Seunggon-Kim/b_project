# -*- coding: utf-8 -*-
"""다음 시즌 연봉 예상(2026-12-31)의 계산, 대상, 표를 봅니다. 이름과 금액은 지어낸 것입니다."""
import json
import re
from pathlib import Path

import numpy as np
import pytest

from forecast import build_salary_forecast as b
from forecast import salary_forecast as sf

ROOT = Path(__file__).resolve().parent.parent
TABLES = {
    "salary_forecast": ("season", "player_id", "base_season", "salary_lo", "salary_mid", "salary_hi"),
    "player_salary_news": ("season", "player_id", "team_id", "salary_manwon", "source_title", "source_url", "source_date"),
}


def test_연차는_지명_연도로_세고_없으면_1군_첫_시즌으로_셉니다():
    assert sf.years_of("19가", 2021, 2027) == 8
    assert sf.years_of(None, 2021, 2027) == 6
    assert sf.years_of("99가", None, 2027) == sf.MAX_YEARS
    with pytest.raises(ValueError):
        sf.years_of("", None, 2027)


def test_마이너스_WAR_은_0_으로_봅니다():
    assert sf.features(5000, (600, -1.0, 0, 0), sf.NONE, 3)[1] == 0
    assert sf.features(5000, (0, 0, 150, 2.0), sf.NONE, 3)[1:3] == [2.0, 1.0]


def made(n=300):
    """WAR 이 높을수록 많이 오르는 지어낸 선수들입니다."""
    rng = np.random.default_rng(7)
    pay, war, years = np.exp(rng.uniform(np.log(3000), np.log(50000), n)), rng.uniform(0, 5, n), rng.integers(1, 15, n)
    X = np.array([sf.features(p, (w * 100, w, 0, 0), sf.NONE, y) for p, w, y in zip(pay, war, years)])
    return X, np.maximum(pay * np.exp(.12 * war - .1 + rng.normal(0, .12, n)), 3000)


def test_범위는_순서대로이고_최저_연봉_아래로_내려가지_않습니다():
    X, y = made()
    guess = sf.cross_predict(X, y, 3000)
    s = sf.spread(sf.bands(guess, y), sf.predict(sf.fit(X, y), X, 3300), 3300)
    assert (s[:, 0] <= s[:, 1]).all() and (s[:, 1] <= s[:, 2]).all() and s.min() >= 3300
    t = sf.test(guess, y, 3000)
    assert t.count == 300 and t.median < .12 and .72 < t.covered < .88


def test_묶음_경계에서_값이_튀지_않습니다():
    X, y = made()
    s = sf.spread(sf.bands(sf.cross_predict(X, y, 3000), y), np.array([9999., 10001., 4999., 5001.]), 3300)
    assert np.abs(s[1] / s[0] - 1).max() < .005 and np.abs(s[3] / s[2] - 1).max() < .005


BASE = 2026


def data():
    """1 은 남고, 2~7 은 까닭마다 한 명씩 빠집니다. 8 은 방출 뒤 새 구단을 찾았습니다."""
    return {
        "pay": [(p, 5000) for p in range(1, 10)],
        "bat": [(p, 2026, 300., 1.) for p in (1, 2, 3, 4, 5, 6, 8)] + [(7, 2025, 300., 1.)],
        "pit": [(9, 2026, 50., .5)],
        "first": [], "people": [(p, "선수%d" % p, "20가") for p in range(1, 10)],
        "contracts": [(2, 2024, 2026), (3, 2027, 2028), (1, 2020, 2023)],
        "fa": [(4,)], "moves": [(5, "은퇴"), (8, "나")],
    }


def test_대상에서_빼는_까닭():
    keep, out = b.sort_out(data(), BASE, {6, 8})
    assert keep == [1, 8, 9]
    assert out == {"다년 계약": [2, 3], "미계약 FA": [4], "은퇴·해외": [5], "방출 뒤 새 구단 없음": [6], "1군 기록 없음": [7]}


def test_기준은_하나라도_어기면_걸립니다():
    good = sf.Test(300, .11, .74, .79)
    assert b.failed(good) == []
    assert len(b.failed(good._replace(median=.121))) == 1
    assert len(b.failed(good._replace(within20=.69))) == 1
    assert len(b.failed(good._replace(covered=.86))) == 1 and len(b.failed(good._replace(covered=.74))) == 1


class Cursor:
    def __init__(self, have):
        self.have, self.rows, self.last = have, [], ""

    def execute(self, q):
        self.last = q

    def executemany(self, q, rows):
        self.rows = list(rows)

    def fetchone(self):
        return (self.have,)

    def fetchall(self):
        return self.rows


class Db:
    def __init__(self, have=0):
        self.cur, self.done = Cursor(have), []

    def cursor(self):
        return self.cur

    def begin(self):
        self.done.append("begin")

    def commit(self):
        self.done.append("commit")

    def rollback(self):
        self.done.append("rollback")


def test_이미_넣은_시즌은_다시_쓰지_않습니다():
    rows = [(2027, 1, 2026, 3300, 3500, 4000)]
    db = Db()
    b.write(db, rows)
    assert db.cur.rows == rows and db.done[-1] == "commit"
    db = Db(have=1)
    with pytest.raises(SystemExit):
        b.write(db, rows)
    assert db.cur.rows == [] and db.done[-1] == "rollback"


@pytest.mark.parametrize("name", TABLES)
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(name):
    def body(path):
        text = (ROOT / path).read_text(encoding="utf-8")
        return re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % name, text, re.S).group(1)
    ddl = body("migration/mysql/salary_forecast.sql")
    assert ddl == body("migration/mysql/schema.sql")
    assert tuple(re.findall(r"^  `(\w+)`", ddl, re.M)) == TABLES[name]
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[name]["columns"]) == TABLES[name]
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][name]["columns"]) == TABLES[name]
