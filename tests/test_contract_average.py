# -*- coding: utf-8 -*-
"""계약의 한 해 평균을 세는 두 칸(salary_years, guaranteed_manwon)을 봅니다(2026-12-30). 이름과 금액은 지어낸 것입니다."""
import json
import re
from pathlib import Path

import pytest

from scripts.contracts import entry
from scripts.contracts.entry import Bad
from tests.test_contract_entry import deal, one

ROOT = Path(__file__).resolve().parent.parent
SQL = (ROOT / "migration/mysql/fa_contracts_average.sql").read_text(encoding="utf-8")


def test_새_칸이_등록_파일에_모두_있습니다():
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = re.search(r"CREATE TABLE `fa_contracts` \((.*?)\n\) ENGINE", schema, re.S).group(1)
    cols = re.findall(r"^  `(\w+)`", body, re.M)
    assert cols[cols.index("option_years") + 1:cols.index("voided")] == ["salary_years", "guaranteed_manwon"]
    assert tuple(cols) == entry.CONTRACT_COLS
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert [c for c, _ in types["fa_contracts"]["columns"]] == cols
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert list(desc["tables"]["fa_contracts"]["columns"]) == cols


def test_SQL은_칸_두_개를_더하고_11건을_채웁니다():
    assert re.findall(r"ADD COLUMN `(\w+)`", SQL) == ["salary_years", "guaranteed_manwon"]
    sets = re.findall(r"^UPDATE `fa_contracts` SET `(\w+)`=(\d+) WHERE `contract_id`=(\d+) AND `player_name` LIKE '[^%']+%';$", SQL, re.M)
    assert len(sets) == 11 and len({cid for _, _, cid in sets}) == 11
    assert [c for c, _, _ in sets].count("salary_years") == 8


def test_옵션_연도까지_넣은_총액이면_연봉_기간을_채웁니다():
    assert one(deal(plus_years=1))["salary_years"] == 3
    assert one(deal())["salary_years"] is None
    # 옵션을 몰라도 계약금 + 연봉이 총액과 같으면 채웁니다.
    r = one(deal(plus_years=1, total="15억", option=..., evidence="15억, 계약금 3억, 연봉 12억"))
    assert (r["salary_years"], r["option_years"]) == (3, None)
    # 뒤쪽 연도의 돈이 따로면 연봉은 보장 기간의 금액입니다.
    assert one(deal(plus_years=1, total="25억", option=..., evidence="25억, 계약금 3억, 연봉 12억"))["salary_years"] is None


def test_연봉_총액을_모르는_옵션_연도_계약은_기간을_적어야_합니다():
    e = dict(plus_years=1, salary=..., evidence="18억, 계약금 3억, 옵션 3억")
    with pytest.raises(Bad, match="salary_years"):
        one(deal(**e))
    assert one(deal(salary_years=3, **e))["salary_years"] == 3
    with pytest.raises(Bad, match="salary_years"):
        one(deal(salary_years=4, **e))


def test_보장액은_구분을_모를_때만_받습니다():
    e = dict(total="18억", bonus=..., salary=..., option="3억", guaranteed="15억", evidence="18억, 보장 15억, 옵션 3억")
    r = one(deal(**e))
    assert (r["guaranteed_manwon"], r["salary_manwon"], r["salary_years"]) == (150000, None, None)
    assert one(deal(plus_years=1, **e))["guaranteed_manwon"] == 150000
    with pytest.raises(Bad, match="보장액"):
        one(deal(guaranteed="15억", evidence="18억, 계약금 3억, 연봉 12억, 옵션 3억, 보장 15억"))
    with pytest.raises(Bad, match="보장액"):
        one(deal(**dict(e, guaranteed="16억", evidence="18억, 보장 16억, 옵션 3억")))
    with pytest.raises(Bad, match="근거 문장에 없습니다"):
        one(deal(**dict(e, evidence="18억, 옵션 3억")))
