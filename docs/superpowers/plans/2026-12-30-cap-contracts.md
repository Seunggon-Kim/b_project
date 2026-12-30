# 2027 구단별 계약 화면 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 통계 '샐러리캡' 탭의 시즌 목록에 '2027 계약'을 더해, 구단마다 2027년에 걸린 계약과 연평균 합계를 상한액과 나란히 보여 줍니다.

**Architecture:** `fa_contracts`에 칸 두 개를 더하고, 새 주소 `GET /stats/cap_contracts`가 계약·이적·미계약 FA 표를 읽어 요청 때 셉니다. 화면 파일은 HTML 문자열만 만들고, 상태와 이벤트는 `page.js`가 맡습니다.

**Tech Stack:** Cloudflare Workers, Cloud SQL MySQL 8.4(Hyperdrive), Python 3.13, 프레임워크 없는 브라우저 JavaScript, node:test, pytest

설계: `docs/superpowers/specs/2026-12-30-cap-contracts-design.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/cap-2027-contracts`입니다. 명령은 worktree 루트에서 Git Bash로 돌리고 Python은 `py -X utf8`로 부릅니다.
- **push, Worker 배포, Pages 배포, 운영 DB 쓰기는 한 건마다 evan 허락을 받습니다.** 앞 단계의 성공을 확인한 뒤 다음을 시작합니다.
- **운영 DB에 칸을 더하기 전에는 Worker를 배포하지 않습니다.** 새 주소와 입력 도구가 새 칸을 읽습니다.
- `/stats/salary_cap`과 `/stats/pay_value`의 응답은 바꾸지 않습니다. 병역 표는 읽지 않습니다.
- 화면에 '상한까지 남은 금액'을 적지 않고, 하한선을 그리지 않습니다. 파일 내려받기는 만들지 않습니다.
- koreabaseball.com과 KBO 이미지 서버는 열지 않습니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 금액만 씁니다.
- 운영 DB를 읽을 때는 `SET SESSION max_execution_time=10000`과 읽기 전용 트랜잭션을 먼저 겁니다. 3307 포트를 다른 프로그램이 쓰고 있으면 끄지 말고 기다립니다. 직접 띄운 프로그램만 끕니다.
- 화면 글과 주석은 한국어 '~습니다'체이고 줄표를 쓰지 않습니다. 여백은 `--sp-*`만 쓰고 사이트 글꼴을 그대로 씁니다.
- 줄 끝(CRLF·LF)은 파일마다 그대로 둡니다. 저장소 파일에 `sed -i`와 `git stash`를 쓰지 않습니다.
- 커밋은 `git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit`이고, 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`을 붙입니다.

코드 블록의 `file=`은 새 파일 전체이고, `edit=`은 있는 파일의 `<<<<` 아래 글을 `====` 아래 글로 바꾸는 것입니다. `<<<<` 아래 글은 그 파일에 한 번만 나옵니다. 블록은 `py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-30-cap-contracts.md <작업 번호> tests|code`로 옮깁니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `migration/mysql/fa_contracts_average.sql` | 새 칸 두 개와 11건 |
| `migration/mysql/schema.sql`, `schema_types.json`, `database/column_descriptions.json` | (고침) 새 칸 등록과 설명 |
| `scripts/contracts/entry.py`, `apply.py` | (고침) 새 칸을 입력받고 검사함 |
| `src/routes/capcontracts.js` | 새 주소. 계산은 DB를 읽지 않는 함수로 나눔 |
| `src/index.js` | (고침) 주소 등록 |
| `dashboard_js/js/team-stats/capcontracts.js` | 자료 받기, 그림, 표, 구단 카드, 도움말 |
| `dashboard_js/js/team-stats/cap.js` | (고침) 카드 함수를 밖에서도 쓰게 하고 다음 시즌을 알려 줌 |
| `dashboard_js/js/team-stats/page.js`, `pages/team-stats.html`, `css/stats.css` | (고침) '2027 계약' 고르기, 주소, 스타일 |
| `dashboard_js/data/table_lineage.json` | (고침) `scripts/build_lineage.py`로 다시 만듦 |

## 설계에서 구체화한 것

1. **'2027 계약'이 목록에 나오는 조건:** `/stats/salary_cap`이 주는 합계의 가장 최근 시즌 다음 해에 상한액이 있으면 나옵니다. 계약 자료는 그 시즌을 고를 때 받습니다.
2. **받지 못하면** 2026년 화면을 보여 주고 알림에 까닭을 적습니다.
3. **2027 시즌이 시작한 뒤** 다른 탭에서 2027년을 보다가 샐러리캡 탭으로 오면 '2027 계약'이 나옵니다. 고른 시즌을 그대로 따릅니다. KBO 합계는 12월에 나옵니다.
4. **입력 도구는 '2+1년' 계약의 연봉 총액을 모르면 `salary_years`를 적게 합니다.** 비워 두면 옵션 연도의 돈까지 보장 기간으로 나누게 되기 때문입니다. 보장액을 적으면 필요 없습니다.
5. **막대 색:** 이어지는 계약은 파랑(`#3b82f6`), 새 계약은 주황(`#d97706`)입니다. 밝은 바탕과 어두운 바탕 모두 색각 검사를 통과했습니다.

---

### Task 1: 계약 표의 새 칸과 입력 도구

**Files:**
- Create: `migration/mysql/fa_contracts_average.sql`
- Modify: `migration/mysql/schema.sql`, `migration/mysql/schema_types.json`, `database/column_descriptions.json`, `scripts/contracts/entry.py`, `scripts/contracts/apply.py`
- Test: `tests/test_contract_average.py`(새 파일), `tests/test_contract_entry.py`, `tests/test_contract_apply.py`

**Interfaces:**
- Produces: `fa_contracts.salary_years TINYINT NULL`, `fa_contracts.guaranteed_manwon INT NULL`. 입력 JSON의 새 칸 `salary_years`(정수), `guaranteed`(금액 글자)

- [ ] **Step 1: 실패하는 테스트 쓰기**

```python file=tests/test_contract_average.py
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
```

```python edit=tests/test_contract_entry.py
<<<<
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None, "voided": 0,
====
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None,
       "salary_years": None, "guaranteed_manwon": None, "voided": 0,
>>>>
<<<<
    r = one(deal(plus_years=1, salary=..., evidence="18억, 계약금 3억, 옵션 3억"))
====
    r = one(deal(plus_years=1, salary=..., salary_years=3, evidence="18억, 계약금 3억, 옵션 3억"))
>>>>
```

```python edit=tests/test_contract_apply.py
<<<<
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None, "voided": 0,
====
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None,
       "salary_years": None, "guaranteed_manwon": None, "voided": 0,
>>>>
```

- [ ] **Step 2: 실패하는지 보기**

Run: `py -X utf8 -m pytest -q tests/test_contract_average.py tests/test_contract_entry.py tests/test_contract_apply.py`
Expected: `fa_contracts_average.sql`이 없어 실패

- [ ] **Step 3: 코드 쓰기**

```sql file=migration/mysql/fa_contracts_average.sql
-- fa_contracts 에 한 해 평균을 세는 칸 두 개를 더합니다(2026-12-30).
-- 샐러리캡 탭의 '다음 시즌 계약'(GET /stats/cap_contracts)과 계약 입력 도구(scripts/contracts)가 읽습니다.
--   salary_years: 연봉 총액(모르면 총액)이 걸친 기간입니다. NULL 이면 보장 기간(years)을 씁니다.
--     '2+1년' 계약에서 계약금 + 연봉 + 옵션이 +N년까지 넣은 총액과 같으면 연봉도 그 전체 기간의 금액으로 봅니다.
--     구창모(6+1년)는 연봉 88억 원이 6년의 보장액이라 비워 둡니다.
--   guaranteed_manwon: 계약금과 연봉의 구분 없이 발표된 보장액입니다. 보장 기간의 금액만 적습니다.
ALTER TABLE `fa_contracts`
  ADD COLUMN `salary_years` TINYINT AFTER `option_years`,
  ADD COLUMN `guaranteed_manwon` INT AFTER `salary_years`,
  ALGORITHM=INSTANT;

UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=5 AND `player_name` LIKE '양현종%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=15 AND `player_name` LIKE '주권%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=19 AND `player_name` LIKE '김강률%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=20 AND `player_name` LIKE '김진성%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=62 AND `player_name` LIKE '김태훈%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=90 AND `player_name` LIKE '문승원%';
UPDATE `fa_contracts` SET `salary_years`=4 WHERE `contract_id`=97 AND `player_name` LIKE '박상원%';
UPDATE `fa_contracts` SET `salary_years`=3 WHERE `contract_id`=98 AND `player_name` LIKE '김상수%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=440000 WHERE `contract_id`=53 AND `player_name` LIKE '김원중%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=400000 WHERE `contract_id`=57 AND `player_name` LIKE '전준우%';
UPDATE `fa_contracts` SET `guaranteed_manwon`=470000 WHERE `contract_id`=72 AND `player_name` LIKE '안치홍%';
```

```sql edit=migration/mysql/schema.sql
<<<<
  `option_years` TINYINT,
====
  `option_years` TINYINT,
  `salary_years` TINYINT,
  `guaranteed_manwon` INT,
>>>>
```

```json edit=migration/mysql/schema_types.json
<<<<
    "option_years",
    "int"
   ],
====
    "option_years",
    "int"
   ],
   [
    "salary_years",
    "int"
   ],
   [
    "guaranteed_manwon",
    "int"
   ],
>>>>
```

```json edit=database/column_descriptions.json
<<<<
        "option_years": "옵션 최대 금액이 걸친 기간(년), 옵션 연평균의 분모. 보장 기간(years)과 같으면 NULL",
====
        "option_years": "옵션 최대 금액이 걸친 기간(년), 옵션 연평균의 분모. 보장 기간(years)과 같으면 NULL",
        "salary_years": "연봉 총액(모르면 총액)이 걸친 기간(년), 다음 시즌 계약 화면에서 연봉 연평균의 분모. 보장 기간(years)과 같으면 NULL",
        "guaranteed_manwon": "계약금과 연봉의 구분 없이 발표된 보장액(만원). 연봉 총액을 알면 NULL",
>>>>
```

```python edit=scripts/contracts/entry.py
<<<<
MONEY_KEYS = (("total", "총액"), ("bonus", "계약금"), ("salary", "연봉"), ("option", "옵션"))
====
MONEY_KEYS = (("total", "총액"), ("bonus", "계약금"), ("salary", "연봉"), ("option", "옵션"), ("guaranteed", "보장액"))
>>>>
<<<<
                 "option_max_manwon", "option_years", "voided", "note", "source_title", "source_url", "source_date")
====
                 "option_max_manwon", "option_years", "salary_years", "guaranteed_manwon", "voided", "note",
                 "source_title", "source_url", "source_date")
>>>>
<<<<
                 "plus_years", "total", "bonus", "salary", "option", "computed", "evidence", "source", "note"},
====
                 "plus_years", "total", "bonus", "salary", "option", "guaranteed", "salary_years", "computed",
                 "evidence", "source", "note"},
>>>>
<<<<
def contract_row(e, known, cid):
====
def salary_years(e, years, plus, v):
    """연봉 총액이 걸친 기간입니다. +N년 총액이 세 금액의 합과 같으면 연봉도 전체 기간의 금액으로 봅니다(evan 2026-12-30)."""
    if e.get("salary_years") is not None:
        n = need_int(e, "salary_years", years, years + plus)
        return n if n != years else None
    if not plus or v["guaranteed"] is not None:
        return None
    if v["salary"] is None:
        raise Bad("연봉 총액을 모르는 %d+%d년 계약입니다. 총액이 걸친 기간을 salary_years 에 적습니다" % (years, plus))
    return years + plus if v["total"] == (v["bonus"] or 0) + v["salary"] + (v["option"] or 0) else None


def contract_row(e, known, cid):
>>>>
<<<<
    note = e.get("note") or ""
    if plus:
====
    if v["guaranteed"] is not None and (v["salary"] is not None or v["guaranteed"] + (v["option"] or 0) > v["total"]):
        raise Bad("보장액은 연봉 총액을 모를 때만 적고, 옵션을 더해 총액을 넘지 않아야 합니다")
    note = e.get("note") or ""
    if plus:
>>>>
<<<<
           "option_years": option_years(years, plus, v["total"], v["bonus"], v["salary"], v["option"]),
           "voided": 0, "note": need_note(note)}
====
           "option_years": option_years(years, plus, v["total"], v["bonus"], v["salary"], v["option"]),
           "salary_years": salary_years(e, years, plus, v), "guaranteed_manwon": v["guaranteed"],
           "voided": 0, "note": need_note(note)}
>>>>
<<<<
                    " (옵션 %d년으로 나눔)" % r["option_years"] if r["option_years"] else ""),
====
                    (" (옵션 %d년으로 나눔)" % r["option_years"] if r["option_years"] else "")
                    + (" (연봉 %d년으로 나눔)" % r["salary_years"] if r["salary_years"] else "")
                    + (" (보장액 %s)" % eok(r["guaranteed_manwon"]) if r["guaranteed_manwon"] is not None else "")),
>>>>
```

```python edit=scripts/contracts/apply.py
<<<<
            "bonus_manwon", "salary_manwon", "option_max_manwon", "option_years", "voided", "season"}
====
            "bonus_manwon", "salary_manwon", "option_max_manwon", "option_years", "salary_years", "guaranteed_manwon",
            "voided", "season"}
>>>>
```

- [ ] **Step 4: 통과하는지 보기**

Run: `py -X utf8 -m pytest -q tests/test_contract_average.py tests/test_contract_entry.py tests/test_contract_apply.py`
Expected: 모두 통과

- [ ] **Step 5: 커밋**

```bash
git add migration/mysql database/column_descriptions.json scripts/contracts tests/test_contract_average.py tests/test_contract_entry.py tests/test_contract_apply.py
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat(contracts): record how many years a contract's salary covers" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 2: 새 주소 `/stats/cap_contracts`

**Files:**
- Create: `src/routes/capcontracts.js`
- Modify: `src/index.js`
- Test: `test/capcontracts.test.js`

**Interfaces:**
- Consumes: Task 1의 `salary_years`, `guaranteed_manwon`. `contractsIn(contracts, season)`(`salaryCap.js`), `applyMove(player, moves, lastSeason)`와 `currentSeason(db)`(`players.js`)
- Produces: `averageOf(c) → { value, with_option }`, `capContracts({ caps, totals, contracts, moves, players, fa, last }) → 응답 객체`, `capContractsRoute(request, env)`. 응답 모양은 설계 4장입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js file=test/capcontracts.test.js
// GET /stats/cap_contracts (팀 통계 '샐러리캡' 탭의 다음 시즌 계약, 2026-12-30). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { averageOf, capContracts, capContractsRoute } from '../src/routes/capcontracts.js';

const C = (id, first, last, extra = {}) => ({
  contract_id: id, player_id: id, player_name: `선수${id}`, contract_type: 'FA', signed_team: 'LG', announced: '2025-12-01',
  first_season: first, last_season: last, years: last - first + 1, total_manwon: 400000, bonus_manwon: 100000,
  salary_manwon: 200000, option_max_manwon: 100000, option_years: null, salary_years: null, guaranteed_manwon: null,
  source_title: 't', source_date: '2025-12-01', source_url: 'https://news.test/1', ...extra,
});
const M = (id, to, announced = '2026-12-10', season = 2027) => ({ move_id: id, player_id: id, from_team: 'LG', to_team: to, move_type: '트레이드', season, announced });
const tables = () => ({
  caps: [{ season: 2026, cap_manwon: 1400000, floor_manwon: null, floor_estimated: 0 }, { season: 2027, cap_manwon: 1500000, floor_manwon: 600000, floor_estimated: 0 }],
  totals: [{ season: 2026, team_id: 'LG' }, { season: 2026, team_id: 'KT' }, { season: 2026, team_id: '두산' }],
  contracts: [], moves: [], players: [], fa: [], last: 2026,
});
const run = (extra) => capContracts({ ...tables(), ...extra });
const teamOf = (d, id) => (d.teams.find((t) => t.contracts.some((c) => c.contract_id === id)) || {}).team;

test('한 해 평균: 공개된 금액에 따라 세 가지로 셉니다', () => {
  const avg = (extra) => averageOf(C(1, 2027, 2028, extra));
  assert.deepEqual(avg({}), { value: 150000, with_option: false });
  assert.deepEqual(avg({ salary_years: 4 }), { value: 100000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null }), { value: 100000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, guaranteed_manwon: 300000 }), { value: 150000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, option_max_manwon: null }), { value: 200000, with_option: true });
  assert.deepEqual(avg({ salary_manwon: null, option_max_manwon: null, salary_years: 3 }), { value: 150000, with_option: true });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, total_manwon: null }), { value: null, with_option: false });
});

test('구단마다 이어지는 계약과 새 계약을 나눠 더하고 옵션은 따로 둡니다', () => {
  const d = run({ contracts: [C(1, 2025, 2028), C(2, 2027, 2028), C(3, 2028, 2030), C(4, 2024, 2026), C(5, 2027, 2028, { signed_team: 'KT', total_manwon: null, bonus_manwon: null, salary_manwon: null, option_max_manwon: null })] });
  assert.deepEqual([d.season, d.cap, d.floor, d.floor_estimated], [2027, 1500000, 600000, false]);
  assert.deepEqual(d.teams.map((t) => [t.team, t.count, t.carried, t.started, t.total, t.option_total]),
    [['LG', 2, 75000, 150000, 225000, 75000], ['두산', 0, 0, 0, 0, 0], ['KT', 1, 0, 0, 0, 0]].sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0], 'ko')));
  const lg = d.teams[0];
  assert.deepEqual(lg.contracts.map((c) => [c.contract_id, c.average, c.with_option, c.option_year, c.salary]), [[2, 150000, false, 50000, 200000], [1, 75000, false, 25000, 200000]]);
  assert.equal(d.teams.find((t) => t.team === 'KT').contracts[0].average, null);
});

test('구단: 계약 뒤의 이적, 새 계약의 구단, 선수 표 순으로 정합니다', () => {
  const players = [1, 2, 3, 4, 5].map((id) => ({ player_id: id, team_id: '두산' }));
  const d = run({
    players,
    contracts: [C(1, 2027, 2028, { announced: '2026-12-10' }), C(2, 2027, 2028, { announced: '2026-12-20' }), C(3, 2025, 2027), C(4, 2025, 2027), C(5, 2025, 2027),
      C(6, 2025, 2027), C(7, 2026, 2027, { player_id: null })],
    moves: [M(1, 'KT'), M(2, 'KT'), M(4, 'KT'), M(5, '은퇴', null)],
  });
  assert.equal(teamOf(d, 1), 'KT');          // 계약한 날 옮김
  assert.equal(teamOf(d, 2), 'LG');          // 옮긴 뒤 새로 계약함
  assert.equal(teamOf(d, 3), '두산');        // 이적 기록 없이 지금 구단이 다름
  assert.equal(teamOf(d, 4), 'KT');
  assert.equal(teamOf(d, 5), undefined);     // 은퇴
  assert.equal(teamOf(d, 6), 'LG');          // 선수 표에 없음
  assert.equal(teamOf(d, 7), 'LG');          // 선수 번호 없음
});

test('시즌이 시작된 뒤에는 지난 겨울의 이적보다 지금 구단을 씁니다', () => {
  const d = run({ last: 2027, players: [{ player_id: 1, team_id: '두산' }], contracts: [C(1, 2027, 2028)], moves: [M(1, 'KT')] });
  assert.equal(teamOf(d, 1), '두산');
});

test('미계약 FA 는 지난 구단에 이름만 두고, 계약하거나 옮기면 뺍니다', () => {
  const players = [1, 2, 3, 4].map((id) => ({ player_id: id, team_id: 'KT' }));
  const fa = [1, 2, 3].map((id) => ({ season: 2027, player_id: id, player_name: `선수${id}` })).concat([{ season: 2026, player_id: 4, player_name: '선수4' }]);
  const d = run({ players, fa, contracts: [C(2, 2027, 2028, { signed_team: 'KT' })], moves: [M(3, '두산')] });
  assert.deepEqual(d.teams.map((t) => [t.team, t.open_fa]).filter((x) => x[1].length), [['KT', ['선수1']]]);
});

test('다음 시즌 상한액이나 발표 합계가 없으면 빈 응답입니다', () => {
  assert.deepEqual(run({ caps: tables().caps.slice(0, 1) }), { season: null, teams: [] });
  assert.deepEqual(run({ totals: [] }), { season: null, teams: [] });
});

function db(t, seen = []) {
  return {
    prepare(sql) {
      seen.push(sql);
      const key = /FROM salary_cap_season/.test(sql) ? 'caps' : /FROM salary_cap_team/.test(sql) ? 'totals' : /FROM players/.test(sql) ? 'players'
        : /FROM fa_contracts/.test(sql) ? 'contracts' : /FROM player_moves/.test(sql) ? 'moves' : /FROM depth_roster/.test(sql) ? 'fa' : 'last';
      return {
        async all() { if (t[key] instanceof Error) throw t[key]; return { results: t[key] }; },
        async first() { return { s: t.last }; },
      };
    },
  };
}
const get = (t, seen) => capContractsRoute(new Request('https://x.test/stats/cap_contracts'), { MYSQL: db(t, seen) });

test('주소: 표를 읽어 답하고, 못 읽으면 오류이며 병역 표는 읽지 않습니다', async () => {
  const seen = [];
  const res = await get({ ...tables(), contracts: [C(1, 2027, 2028)] }, seen);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).teams[0].total, 150000);
  assert.match(seen.find((s) => /FROM fa_contracts WHERE/.test(s)), /salary_years, guaranteed_manwon/);
  assert.match(seen.find((s) => /FROM fa_contracts WHERE/.test(s)), /voided = 0/);
  assert.equal((await get({ ...tables(), contracts: new Error('no column') })).status >= 500, true);
  assert.doesNotMatch(readFileSync(new URL('../src/routes/capcontracts.js', import.meta.url), 'utf8'), /player_military/);
  assert.match(readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), /'\/stats\/cap_contracts', capContractsRoute/);
});
```

- [ ] **Step 2: 실패하는지 보기**

Run: `node --test test/capcontracts.test.js`
Expected: `src/routes/capcontracts.js`가 없어 실패

- [ ] **Step 3: 코드 쓰기**

```js file=src/routes/capcontracts.js
// 다음 시즌에 걸린 계약입니다(2026-12-30). 설계: docs/superpowers/specs/2026-12-30-cap-contracts-design.md
//
//     GET /stats/cap_contracts    팀 통계 화면 '샐러리캡' 탭의 '2027 계약'
//     → { season, cap, floor, floor_estimated,
//         teams: [{ team, count, total, carried, started, option_total, open_fa, contracts }] }
//
// season 은 KBO 합계가 발표된 가장 최근 시즌의 다음 해입니다. 금액은 모두 만원이고, 구단 합계를 예측하지 않습니다.
// 계약이 없는 선수는 들어 있지 않습니다. 병역 자료는 읽지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { applyMove, currentSeason } from './players.js';
import { contractsIn } from './salaryCap.js';

const SQL_CAPS = 'SELECT season, cap_manwon, floor_manwon, floor_estimated FROM salary_cap_season';
const SQL_TOTALS = 'SELECT season, team_id FROM salary_cap_team WHERE season = (SELECT MAX(season) FROM salary_cap_team)';
const SQL_CONTRACTS = `SELECT contract_id, player_id, player_name, contract_type, signed_team, announced, first_season, last_season, years,
  total_manwon, bonus_manwon, salary_manwon, option_max_manwon, option_years, salary_years, guaranteed_manwon,
  source_title, source_date, source_url FROM fa_contracts WHERE voided = 0`;
const SQL_MOVES = 'SELECT move_id, player_id, from_team, to_team, move_type, season, announced FROM player_moves';
const SQL_FA = "SELECT season, player_id, player_name FROM depth_roster WHERE kind = 'FA'";
const SQL_PLAYERS = `SELECT player_id, team_id FROM players WHERE player_id IN (SELECT player_id FROM fa_contracts)
  OR player_id IN (SELECT player_id FROM depth_roster)`;

const num = (v) => (v === null || v === undefined ? null : Number(v));
const sum = (rows, f) => rows.reduce((a, r) => a + (f(r) || 0), 0);
const day = (v) => String(v || '').slice(0, 10);

/**
 * 계약의 한 해 평균(만원, 반올림하지 않음)입니다. 계약금은 보장 기간으로, 연봉 총액은 옵션 연도까지 넣은 기간(salary_years)으로 나눕니다.
 * 총액만 공개된 계약은 옵션이 섞여 있어 with_option 이 참입니다. 아무 금액도 모르면 value 가 null 입니다.
 */
export function averageOf(c) {
  const years = Number(c.years), span = Number(c.salary_years) || years;
  const bonus = num(c.bonus_manwon) || 0, salary = num(c.salary_manwon), sure = num(c.guaranteed_manwon), total = num(c.total_manwon);
  if (salary !== null) return { value: bonus / years + salary / span, with_option: false };
  if (sure !== null) return { value: sure / years, with_option: false };
  if (total !== null) return { value: bonus / years + (total - bonus) / span, with_option: true };
  return { value: null, with_option: false };
}

/** 계약한 선수의 구단입니다. 은퇴하거나 해외로 갔으면 null 입니다. last 는 공식 기록이 있는 가장 최근 시즌입니다. */
function teamOf(c, home, moves, last) {
  const got = applyMove({ player_id: c.player_id ?? undefined }, moves, last);
  if (got.move && !got.is_active) return null;
  if (got.move && day(got.move.announced) >= day(c.announced)) return got.team_id;
  if (Number(c.first_season) > last) return c.signed_team;
  return home.get(Number(c.player_id)) || c.signed_team;
}

/** 구단별 계약입니다(순수 함수). 다음 시즌의 상한액이 없으면 빈 응답입니다. */
export function capContracts({ caps, totals, contracts, moves, players, fa, last }) {
  const season = totals.length ? Number(totals[0].season) + 1 : null;
  const cap = caps.find((c) => Number(c.season) === season);
  if (!cap) return { season: null, teams: [] };
  const home = new Map(players.map((p) => [Number(p.player_id), p.team_id]));
  const raw = new Map(contracts.map((c) => [Number(c.contract_id), c]));
  const byTeam = new Map(totals.map((t) => [t.team_id, []]));
  const live = contractsIn(contracts, season);
  for (const c of live) {
    const r = raw.get(c.contract_id), rows = byTeam.get(teamOf(r, home, moves, last));
    if (!rows) continue;
    const { value, with_option } = averageOf(r);
    rows.push({
      contract_id: c.contract_id, player_id: c.player_id, name: c.name, type: c.type, signed_team: c.signed_team,
      first: c.first, last: c.last, years: c.years, total: c.total, bonus: c.bonus, salary: num(r.salary_manwon),
      guaranteed: num(r.guaranteed_manwon), salary_years: num(r.salary_years), option_max: c.option_max,
      option_years: c.option_years, option_year: c.option_year,
      average: value === null ? null : Math.round(value), with_option, source: c.source, exact: value,
    });
  }
  const signed = new Set(live.map((c) => Number(c.player_id)));
  const open = fa.filter((f) => Number(f.season) === season && !signed.has(Number(f.player_id))
    && !applyMove({ player_id: f.player_id }, moves, last).move);
  const teams = [...byTeam].map(([team, rows]) => {
    rows.sort((a, b) => (b.average ?? -1) - (a.average ?? -1) || a.name.localeCompare(b.name, 'ko'));
    const carried = Math.round(sum(rows.filter((r) => r.first < season), (r) => r.exact));
    const started = Math.round(sum(rows.filter((r) => r.first === season), (r) => r.exact));
    return {
      team, count: rows.length, total: carried + started, carried, started, option_total: sum(rows, (r) => r.option_year),
      open_fa: open.filter((f) => home.get(Number(f.player_id)) === team).map((f) => f.player_name),
      contracts: rows.map(({ exact, ...r }) => r),
    };
  });
  teams.sort((a, b) => b.total - a.total || a.team.localeCompare(b.team, 'ko'));
  return {
    season, cap: Number(cap.cap_manwon), floor: num(cap.floor_manwon), floor_estimated: Number(cap.floor_estimated) === 1, teams,
  };
}

export async function capContractsRoute(request, env) {
  try {
    const db = env.MYSQL, all = async (sql) => (await db.prepare(sql).all()).results || [];
    const [caps, totals, contracts, moves, players, fa, last] = await Promise.all([
      all(SQL_CAPS), all(SQL_TOTALS), all(SQL_CONTRACTS), all(SQL_MOVES), all(SQL_PLAYERS), all(SQL_FA), currentSeason(db),
    ]);
    return json(capContracts({ caps, totals, contracts, moves, players, fa, last }));
  } catch (err) {
    return dbError(err);
  }
}
```

```js edit=src/index.js
<<<<
import { salaryCap } from './routes/salaryCap.js';
====
import { salaryCap } from './routes/salaryCap.js';
import { capContractsRoute } from './routes/capcontracts.js';
>>>>
<<<<
router.add('GET', '/stats/salary_cap', salaryCap);
====
router.add('GET', '/stats/salary_cap', salaryCap);
// 다음 시즌에 걸린 계약. 계약·이적·미계약 FA 표를 읽어 요청 때 구단별로 더합니다.
router.add('GET', '/stats/cap_contracts', capContractsRoute);
>>>>
```

- [ ] **Step 4: 통과하는지 보기**

Run: `node --test test/capcontracts.test.js test/salarycap.test.js test/payvalue.test.js`
Expected: 모두 통과

- [ ] **Step 5: 운영 자료로 견주기(읽기 전용)**

운영 표에는 아직 새 칸이 없으므로, 읽어 온 줄에 Task 1의 SQL 값을 채워 계산합니다. 도구는 저장소 밖 `C:/tmp/bstats35/real.py`(읽기)와 `C:/tmp/bstats35/real.mjs`(계산)입니다. 구단 10곳의 계약 수, 이어지는 계약, 새 계약, 합계, 옵션이 설계 6장의 표와 0.1억 원 단위까지 같아야 합니다. 다르면 멈추고 까닭을 찾습니다.

- [ ] **Step 6: 커밋**

`tests/test_lineage.py`는 아직 실패합니다. 화면이 부르지 않는 주소가 있기 때문이고, Task 3에서 고쳐집니다.

```bash
git add src/routes/capcontracts.js src/index.js test/capcontracts.test.js
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat(salary-cap): serve next season's contracts by team" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 3: '2027 계약' 화면

**Files:**
- Create: `dashboard_js/js/team-stats/capcontracts.js`
- Modify: `dashboard_js/js/team-stats/cap.js`, `dashboard_js/js/team-stats/page.js`, `dashboard_js/pages/team-stats.html`, `dashboard_js/css/stats.css`, `dashboard_js/data/table_lineage.json`
- Test: `test/capcontracts_view.test.js`, `test/salarycap_view.test.js`(그대로 통과해야 함)

**Interfaces:**
- Consumes: Task 2의 응답. `TeamStats.cap`의 `eok`, `eok1`, `card`, `kpi`, `noteList`, `TIPS`
- Produces: `TeamStats.cap.nextSeason(data) → 시즌 | null`, `TeamStats.capContracts = { load, html, chartSvg, narrowSvg, openCard, CAVEAT }`(도움말은 `TeamStats.cap.TIPS`에 더함)

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js file=test/capcontracts_view.test.js
// 팀 통계 '샐러리캡' 탭의 다음 시즌 계약 화면(dashboard_js/js/team-stats/capcontracts.js, 2026-12-30). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/cap.js', 'team-stats/capcontracts.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const F = ctx.TeamStats.capContracts, K = ctx.TeamStats.cap, page = ctx.TeamStats.page;
const deal = (extra) => ({
  contract_id: 1, player_id: '1', name: '가나', type: 'FA', signed_team: 'SSG', first: 2027, last: 2030, years: 4, total: 670000, bonus: 380000,
  salary: 200000, guaranteed: null, salary_years: null, option_max: 90000, option_years: 4, option_year: 22500, average: 145000, with_option: false,
  source: { title: 't', date: '2026-12-01', url: 'https://news.test/"1' }, ...extra,
});
const team = (name, carried, started, extra) => ({ team: name, count: 1, total: carried + started, carried, started, option_total: 22500, open_fa: [], contracts: [deal({ signed_team: name })], ...extra });
const DATA = {
  season: 2027, cap: 1511709, floor: 606538, floor_estimated: false,
  teams: [
    team('SSG', 525000, 575000, {
      count: 4, open_fa: ['<i>라</i>'],
      contracts: [deal(), deal({ name: '<b>나</b>', signed_team: 'KT', salary_years: 3, years: 2, option_max: null, option_year: null }),
        deal({ name: '다', with_option: true, bonus: null, salary: null, option_max: null, option_year: null }),
        deal({ name: '마', bonus: null, salary: null, guaranteed: 470000, average: 117500, source: null })],
    }),
    team('LG', 596000, 0), team('롯데', 0, 0, { count: 0, option_total: 0, contracts: [] }),
  ],
};

test('그림과 표: 합계를 적고, 남은 금액과 하한선은 두지 않습니다', () => {
  const h = F.html(DATA, '');
  assert.match(h, /2027 상한 151\.2억/);
  assert.match(h, /110\.0억/);
  assert.match(h, /<td>52억 5,000만<\/td><td>57억 5,000만<\/td><td><strong>110억<\/strong><\/td><td>2억 2,500만<\/td>/);
  assert.match(h, /계약이 없는 선수는 빠져 있고/);
  assert.match(h, /실제 연봉/);
  assert.match(h, /하한액은 60억 6,538만/);
  assert.doesNotMatch(h, /여유|상한까지|하한까지|하한 \d|undefined|NaN|—/);
  assert.equal((h.match(/data-open="/g) || []).length, 6);   // 넓은 화면 그림과 좁은 화면 그림
  const none = F.html({ ...DATA, floor: null }, '');
  assert.doesNotMatch(none, /하한액은/);
});

test('막대: 이어지는 계약과 새 계약을 나누고 0은 그리지 않습니다', () => {
  for (const f of [F.chartSvg, F.narrowSvg]) {
    const s = f(DATA, 'LG');
    assert.equal((s.match(/fill="#3b82f6"/g) || []).length, 2);
    assert.equal((s.match(/fill="#d97706"/g) || []).length, 1);
    assert.equal((s.match(/sc-row-on/g) || []).length, 1);
    assert.doesNotMatch(s, /width="-|undefined|NaN/);
  }
  assert.match(F.chartSvg(DATA, ''), /<title>SSG 이어지는 계약 52억 5,000만, 새 계약 57억 5,000만<\/title>/);
});

test('구단 카드: 계약마다 평균을 적고, 나눈 방법과 미계약 FA 를 알립니다', () => {
  const h = F.openCard(DATA, 'SSG');
  assert.match(h, /&lt;b&gt;나&lt;\/b&gt;.*KT에서 계약.*연봉 3년으로 나눔/);
  assert.match(h, />다 <span class="sc-tag">옵션 포함<\/span>/);
  assert.match(h, /보장액 47억/);
  assert.match(h, /11억 7,500만/);
  assert.match(h, /아직 계약하지 않은 FA: &lt;i&gt;라&lt;\/i&gt;/);
  assert.match(h, /이 구단에 남는다는 뜻은 아닙니다/);
  assert.doesNotMatch(h, /<b>나|"1"|data-ex=|undefined|null/);
  assert.equal(F.openCard(DATA, '없음'), '');
  const empty = F.openCard(DATA, '롯데');
  assert.match(empty, /2027년에 걸린 계약 자료가 없습니다/);
  assert.doesNotMatch(empty, /아직 계약하지 않은 FA/);
});

test('받기: 빈 응답과 오류는 ok 가 false 입니다', async () => {
  const res = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => body });
  assert.equal((await F.load('b', res(DATA))).data.season, 2027);
  assert.equal((await F.load('b', res({ season: null, teams: [] }))).ok, false);
  assert.deepEqual({ ...(await F.load('b', res({}, false))) }, { ok: false, error: 'HTTP 503' });
  assert.equal((await F.load('b', res({}))).ok, false);
  assert.equal((await F.load('b', async () => { throw new Error('끊김'); })).error, '끊김');
});

test('다음 시즌은 합계가 나온 시즌 다음 해에 상한액이 있을 때만 있습니다', () => {
  const caps = { seasons: [{ season: 2026 }, { season: 2027 }], teams: [{ season: 2026 }, { season: 2025 }] };
  assert.equal(K.nextSeason(caps), 2027);
  assert.equal(K.nextSeason({ ...caps, seasons: [{ season: 2026 }] }), null);
  assert.equal(K.nextSeason(undefined), null);
  const cap = { ok: true, data: caps };
  assert.equal(page.dataReady({ tab: 'cap', season: 2027 }, { cap, capContracts: null }), false);
  assert.equal(page.dataReady({ tab: 'cap', season: 2027 }, { cap, capContracts: { ok: false } }), true);
  assert.equal(page.dataReady({ tab: 'cap', season: 2026 }, { cap, capContracts: null }), true);
});

test('다음 시즌 주소는 샐러리캡 탭에서만 받습니다', () => {
  assert.equal(page.aheadCap({ tab: 'cap', season: 2027 }, 2026), true);
  assert.equal(page.aheadCap({ tab: 'bat', season: 2027 }, 2026), false);
  assert.equal(page.aheadCap({ tab: 'cap', season: 2028 }, 2026), false);
  assert.equal(page.toSearch({ tab: 'cap', season: 2027, team: 'SSG' }), '?tab=cap&season=2027&team=SSG');
});

test('도움말은 샐러리캡 탭에서 찾고, 파일은 cap.js 다음에 실립니다', () => {
  for (const [, key] of F.html(DATA, '').matchAll(/data-tip="(\w+)"/g)) assert.ok(K.TIPS[key].desc, key);
  const html = readFileSync('dashboard_js/pages/team-stats.html', 'utf8');
  const at = (f) => html.indexOf(`team-stats/${f}.js"`);
  assert.ok(at('cap') > 0 && at('cap') < at('capcontracts') && at('capcontracts') < at('page'));
});
```

- [ ] **Step 2: 실패하는지 보기**

Run: `node --test test/capcontracts_view.test.js`
Expected: `capcontracts.js`가 없어 실패

- [ ] **Step 3: 화면 코드 쓰기**

```js file=dashboard_js/js/team-stats/capcontracts.js
/*
 * 팀 통계 '샐러리캡' 탭의 다음 시즌 계약('2027 계약')입니다(2026-12-30). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. cap.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/cap_contracts 한 번입니다. 금액은 모두 만원입니다. 합계는 계약의 한 해 평균이라 KBO 가 세는 금액과
 * 다르므로 상한까지 남은 금액을 적지 않습니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const C = TS.cap, esc = s => TS.table.esc(s), eok = C.eok, eok1 = C.eok1;
  const OLD = '#3b82f6', NEW = '#d97706', CAP = '#dc2626';

  Object.assign(C.TIPS, {
    k_count: { label: '계약 수', desc: '이 시즌에 걸린 FA·다년 계약의 수입니다. 한 해 계약만 맺는 선수는 들어 있지 않습니다.' },
    k_old: { label: '이어지는 계약', desc: '이 시즌 전에 시작해 아직 끝나지 않은 계약의 한 해 평균을 더한 값입니다.' },
    k_new: { label: '새 계약', desc: '이 시즌에 시작하는 계약의 한 해 평균을 더한 값입니다.' },
    k_total: { label: '한 해 평균 합계', desc: '계약금은 보장 기간으로, 연봉 총액은 옵션 연도까지 넣은 기간으로 나눠 더합니다. 옵션은 넣지 않습니다. 옵션이 얼마인지 공개되지 않은 계약만 총액을 그대로 나눕니다.' },
    k_option: { label: '옵션(따로)', desc: '공개된 옵션 최대 금액을 해마다 똑같이 나눠 더한 값입니다. 왼쪽 합계에는 들어 있지 않습니다. 실제로 얼마를 받을지는 성적에 따라 달라집니다.' },
  });
  const term = (key, text) => `<span class="ts-term" data-tip="${key}" tabindex="0">${esc(text)}</span>`;

  /** 가로축 끝(만원)입니다. 20억 단위로 올립니다. */
  const axisMax = d => Math.ceil(Math.max(d.cap, ...d.teams.map(t => t.total)) / 200000) * 200000;

  /** 한 구단의 막대입니다. 0 인 쪽은 그리지 않고, 두 색 사이는 2만큼 띄웁니다. */
  function bars(t, X, y, h) {
    const x0 = X(0), x1 = X(t.carried), x2 = X(t.total), gap = t.carried && t.started ? 2 : 0;
    const rect = (x, w, col) => (w > 0 ? `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h}" rx="3" fill="${col}"/>` : '');
    return rect(x0, x1 - x0, OLD) + rect(x1 + gap, x2 - x1 - gap, NEW);
  }
  const rowTitle = t => `<title>${esc(t.team)} 이어지는 계약 ${eok(t.carried)}, 새 계약 ${eok(t.started)}</title>`;
  const rowOpen = (t, open) => `<g class="sc-row${open === t.team ? ' sc-row-on' : ''}" data-open="${esc(t.team)}">`;
  const label = d => `${d.season} 구단별 계약의 한 해 평균 합계`;

  function chartSvg(d, open) {
    const W = 1100, LEFT = 64, RIGHT = 120, TOP = 36, RH = 32, XMAX = axisMax(d);
    const pw = W - LEFT - RIGHT, H = TOP + RH * d.teams.length + 36, X = v => LEFT + v / XMAX * pw;
    const s = [`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label(d)}" class="sc-chart cc-wide">`];
    for (let g = 0; g <= XMAX; g += 200000) {
      s.push(`<line x1="${X(g).toFixed(1)}" y1="${TOP - 6}" x2="${X(g).toFixed(1)}" y2="${H - 30}" stroke="var(--plot-grid)"/>`);
      s.push(`<text x="${X(g).toFixed(1)}" y="${H - 12}" font-size="12" text-anchor="middle" fill="var(--plot-label)">${g / 10000}억</text>`);
    }
    d.teams.forEach(function (t, i) {
      const y = TOP + i * RH;
      s.push(`${rowOpen(t, open)}<rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent"/>${rowTitle(t)}`);
      s.push(`<text x="${LEFT - 10}" y="${y + 20}" font-size="13" font-weight="600" text-anchor="end" fill="var(--text-primary)">${esc(t.team)}</text>`);
      s.push(bars(t, X, y + 6, 20));
      s.push(`<text x="${LEFT + pw + 14}" y="${y + 20}" font-size="12.5" fill="var(--text-secondary)">${eok1(t.total)}</text></g>`);
    });
    s.push(`<line x1="${X(d.cap).toFixed(1)}" y1="${TOP - 10}" x2="${X(d.cap).toFixed(1)}" y2="${H - 30}" stroke="${CAP}" stroke-width="1.6"/>`);
    s.push(`<text x="${(X(d.cap) - 4).toFixed(1)}" y="${TOP - 16}" font-size="11.5" text-anchor="end" fill="${CAP}" font-weight="600">${d.season} 상한 ${eok1(d.cap)}</text></svg>`);
    return s.join('');
  }

  /** 좁은 화면의 그림입니다. 구단 이름과 금액을 막대 위에 적고, 상한선은 글을 가리지 않게 막대 자리에만 긋습니다. */
  function narrowSvg(d, open) {
    const W = 300, PAD = 12, TOP = 24, RH = 44, XMAX = axisMax(d), H = TOP + RH * d.teams.length + 22;
    const X = v => PAD + v / XMAX * (W - PAD * 2), cx = X(d.cap).toFixed(1);
    const s = [`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label(d)}" class="sc-chart cc-narrow">`];
    s.push(`<text x="${W - PAD}" y="14" font-size="11" text-anchor="end" fill="${CAP}" font-weight="600">${d.season} 상한 ${eok1(d.cap)}</text>`);
    d.teams.forEach(function (t, i) {
      const y = TOP + i * RH;
      s.push(`${rowOpen(t, open)}<rect x="0" y="${y}" width="${W}" height="${RH}" fill="transparent"/>${rowTitle(t)}`);
      s.push(`<text x="${PAD}" y="${y + 16}" font-size="13" font-weight="600" fill="var(--text-primary)">${esc(t.team)}<tspan font-size="12" font-weight="400" fill="var(--text-secondary)" dx="8">${eok1(t.total)}</tspan></text>`);
      s.push(`<line x1="${PAD}" y1="${y + 30}" x2="${W - PAD}" y2="${y + 30}" stroke="var(--plot-grid)"/>${bars(t, X, y + 24, 12)}`);
      s.push(`<line x1="${cx}" y1="${y + 21}" x2="${cx}" y2="${y + 39}" stroke="${CAP}" stroke-width="1.5"/></g>`);
    });
    for (let g = 0; g <= XMAX; g += 400000) s.push(`<text x="${X(g).toFixed(1)}" y="${H - 4}" font-size="11" text-anchor="${g ? (g === XMAX ? 'end' : 'middle') : 'start'}" fill="var(--plot-label)">${g / 10000}억</text>`);
    s.push('</svg>');
    return s.join('');
  }

  function legendHtml(d) {
    return `<div class="sc-legend"><span><i style="background:${OLD}"></i>이어지는 계약</span><span><i style="background:${NEW}"></i>${d.season}년에 시작하는 계약</span>`
      + `<span><i class="ln" style="border-color:${CAP}"></i>${d.season} 상한액</span></div>`;
  }

  function teamTable(d) {
    const cols = [['k_count', '계약 수'], ['k_old', '이어지는 계약'], ['k_new', '새 계약'], ['k_total', '한 해 평균 합계'], ['k_option', '옵션(따로)']];
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-table"><thead><tr><th class="ts-rank">#</th><th class="ts-team">팀</th>'
      + cols.map(([k, t]) => `<th>${term(k, t)}</th>`).join('') + '</tr></thead><tbody>';
    d.teams.forEach(function (t, i) {
      h += `<tr><td class="ts-rank">${i + 1}</td><td class="ts-team"><a href="#" data-team="${esc(t.team)}">${esc(t.team)}</a></td><td>${t.count}건</td>`
        + `<td>${eok(t.carried)}</td><td>${eok(t.started)}</td><td><strong>${eok(t.total)}</strong></td><td>${eok(t.option_total)}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 계약 표입니다. 나눈 방법이 다른 계약에는 이름 옆에 표시를 답니다. */
  function contractsTable(rows, team) {
    const money = v => (v === null ? '<span class="text-muted">미공개</span>' : eok(v));
    const tag = t => ` <span class="sc-tag">${t}</span>`;
    let h = '<div class="table-container ts-wrap"><table class="table ts-table sc-contracts cc-contracts"><thead><tr><th class="sc-left">선수</th><th>한 해 평균</th><th class="sc-left">유형</th><th class="sc-left">기간</th>'
      + '<th>총액</th><th>계약금</th><th>연봉 총액</th><th>옵션 최대</th><th class="sc-left">출처</th></tr></thead><tbody>';
    rows.forEach(function (c) {
      const tags = (c.signed_team !== team ? tag(`${esc(c.signed_team)}에서 계약`) : '')
        + (c.salary_years ? tag(`연봉 ${c.salary_years}년으로 나눔`) : '') + (c.with_option ? tag('옵션 포함') : '');
      const salary = c.salary === null && c.guaranteed !== null ? `<span class="text-muted">보장액 ${eok(c.guaranteed)}</span>` : money(c.salary);
      const src = c.source ? `<a href="${esc(c.source.url)}" target="_blank" rel="noopener">${esc(c.source.date || '기사')}</a>` : '-';
      h += `<tr><td class="sc-left sc-name">${esc(c.name)}${tags}</td><td><strong>${money(c.average)}</strong></td><td class="sc-left">${esc(c.type)}</td>`
        + `<td class="sc-left">${c.first}~${c.last} (${c.years}년)</td><td>${money(c.total)}</td><td>${money(c.bonus)}</td><td>${salary}</td><td>${money(c.option_max)}</td><td class="sc-left">${src}</td></tr>`;
    });
    return h + '</tbody></table></div>';
  }

  /** 펼친 구단 카드입니다. */
  function openCard(d, team) {
    const t = d.teams.find(x => x.team === team);
    if (!t) return '';
    let h = '<div class="sc-kpis">' + C.kpi('한 해 평균 합계', eok(t.total), `계약 ${t.count}건`) + C.kpi('이어지는 계약', eok(t.carried), `${d.season}년 전에 시작`)
      + C.kpi('새 계약', eok(t.started), `${d.season}년에 시작`) + C.kpi('옵션(따로)', eok(t.option_total), '합계에 넣지 않음') + '</div>';
    h += t.contracts.length ? contractsTable(t.contracts, team) : `<p class="text-muted" style="margin:0">${d.season}년에 걸린 계약 자료가 없습니다.</p>`;
    const notes = [];
    if (t.open_fa.length) notes.push(`아직 계약하지 않은 FA: ${t.open_fa.map(esc).join(', ')}. ${d.season - 1}년에 이 구단에서 뛴 선수이고, 이 구단에 남는다는 뜻은 아닙니다. 금액은 합계에 넣지 않았습니다.`);
    if (t.contracts.some(c => c.salary_years)) notes.push('\'연봉 3년으로 나눔\' 같은 표시는 연봉 총액에 옵션 연도의 연봉까지 들어 있어 그 기간으로 나눴다는 뜻입니다.');
    if (t.contracts.some(c => c.with_option)) notes.push('\'옵션 포함\'은 옵션이 얼마인지 공개되지 않아 총액을 그대로 나눈 계약입니다. 실제 보장 금액은 이보다 적습니다.');
    if (notes.length) h += C.noteList(notes);
    return C.card(`${esc(t.team)} ${d.season} 계약`, h, '', 'sc-open-card', '<a href="#" class="tabbtn sc-close" data-open="">닫기</a>');
  }

  function methodHtml(d) {
    return C.noteList([
      '한 해 평균은 계약금을 보장 기간으로, 연봉 총액을 옵션 연도까지 넣은 기간으로 나눠 더한 값입니다.',
      '옵션은 합계에 넣지 않고 따로 적습니다. 옵션이 얼마인지 공개되지 않은 계약만 총액을 그대로 나눕니다.',
      '\'연봉 효율\' 탭은 연봉 총액도 보장 기간으로 나누므로, 옵션 연도가 있는 선수는 두 탭의 금액이 다릅니다.',
      `KBO는 ${d.season}년에 실제로 받는 연봉에 계약금의 한 해 몫과 받은 옵션을 더하고, 상위 40명만 셉니다. 해마다의 연봉은 대개 공개되지 않아 여기서는 평균을 씁니다.`,
    ].concat(d.floor ? [`${d.season}년 하한액은 ${eok(d.floor)}${d.floor_estimated ? '(계산값)' : ''}입니다. 계약만 더한 이 합계로는 하한을 넘는지 알 수 없어 그림에 넣지 않았습니다.`] : []));
  }

  function html(d, open) {
    return C.card(label(d), legendHtml(d) + chartSvg(d, open) + narrowSvg(d, open),
      '이 합계에는 여러 해 계약을 맺은 선수만 있습니다. 계약이 없는 선수는 빠져 있고, KBO는 그해 실제 연봉으로 세므로 KBO가 발표할 금액과 다릅니다. 막대나 아래 표의 구단 이름을 누르면 계약을 볼 수 있습니다.')
      + (open ? openCard(d, open) : '')
      + C.card('구단별 합계', teamTable(d), '점선 밑줄 칸에 마우스를 올리면 뜻이 나옵니다.')
      + C.card('계산 방법', methodHtml(d));
  }

  const CAVEAT = '계약은 기사와 구단 발표를 사람이 확인해 옮긴 값입니다. 자동으로 모으지 않습니다.';

  /** GET /stats/cap_contracts 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/cap_contracts`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !data.season || !Array.isArray(data.teams)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, chartSvg, narrowSvg, openCard, CAVEAT };
  TS.capContracts = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```js edit=dashboard_js/js/team-stats/cap.js
<<<<
  /**
   * 옵션을 모두 받았을 때의 추정 합계입니다(2026-12-23). 옵션 최대 연평균(player.option)을 더한 금액으로 상위 선수를 다시
====
  /** 합계가 발표된 가장 최근 시즌의 다음 해입니다. 그해 상한액이 없으면 null 입니다. */
  function nextSeason(data) {
    const last = seasonsWithTotals(data || {})[0];
    return last && (data.seasons || []).some(s => s.season === last + 1) ? last + 1 : null;
  }

  /**
   * 옵션을 모두 받았을 때의 추정 합계입니다(2026-12-23). 옵션 최대 연평균(player.option)을 더한 금액으로 상위 선수를 다시
>>>>
<<<<
  const api = { eok, eok1, seasonsWithTotals, model, optionMax, allHtml, openCard, chartSvg, TIPS, CAVEAT, load };
====
  const api = { eok, eok1, seasonsWithTotals, nextSeason, model, optionMax, allHtml, openCard, chartSvg, TIPS, CAVEAT, load, card, kpi, noteList };
>>>>
```

```js edit=dashboard_js/js/team-stats/page.js
<<<<
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, pay: null, depth: null, draft: null,
====
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, capContracts: null, pay: null, depth: null, draft: null,
>>>>
<<<<
  /** 상태를 받은 시즌 목록에 맞춥니다. */
  function normalize() {
    const st = S.st;
    if (!st.season || !S.seasons.includes(st.season)) st.season = S.seasons[0];
====
  /** 샐러리캡 탭의 다음 시즌 계약 주소인지입니다. 그 시즌이 정말 있는지는 renderCap 이 봅니다. */
  function aheadCap(st, latest) { return st.tab === 'cap' && st.season === latest + 1; }

  /** 상태를 받은 시즌 목록에 맞춥니다. */
  function normalize() {
    const st = S.st;
    if (!st.season || !(S.seasons.includes(st.season) || aheadCap(st, S.seasons[0]))) st.season = S.seasons[0];
>>>>
<<<<
      if (!S.cap || !S.cap.ok) S.cap = await TS.cap.load(base);
      return;
====
      if (!S.cap || !S.cap.ok) S.cap = await TS.cap.load(base);
      if (capNeedsContracts(st, S.cap) && !(S.capContracts && S.capContracts.ok)) S.capContracts = await TS.capContracts.load(base);
      return;
>>>>
<<<<
  /** 지금 상태를 그리는 데 필요한 데이터가 다 왔는지 봅니다. */
  function dataReady(st, store) {
    if (st.tab === 'cap') return !!store.cap;
====
  /** 고른 시즌이 다음 시즌이라 계약 자료를 따로 받아야 하는지입니다. */
  function capNeedsContracts(st, cap) {
    const next = cap && cap.ok ? TS.cap.nextSeason(cap.data) : null;
    return next !== null && st.season === next;
  }

  /** 지금 상태를 그리는 데 필요한 데이터가 다 왔는지 봅니다. */
  function dataReady(st, store) {
    if (st.tab === 'cap') return !!store.cap && (!capNeedsContracts(st, store.cap) || !!store.capContracts);
>>>>
<<<<
  /**
   * 샐러리캡 탭을 그립니다. 시즌 목록은 구단 합계가 있는 시즌(2023~)으로 바꿔 끼우고,
   * 다른 탭으로 돌아가면 fillSeasons 가 원래 목록으로 되돌립니다.
   */
====
  /** 구단을 눌러 펼쳤으면 그 구단 카드 자리로 내려갑니다. */
  function scrollCap() {
    if (!S.capScroll) return;
    S.capScroll = false;
    const c = document.querySelector('#ts-cap .sc-open-card');
    if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /**
   * 샐러리캡 탭을 그립니다. 시즌 목록은 구단 합계가 있는 시즌(2023~)과 맨 위의 다음 시즌 계약으로 바꿔 끼우고,
   * 다른 탭으로 돌아가면 fillSeasons 가 원래 목록으로 되돌립니다.
   */
>>>>
<<<<
    if (!years.includes(st.season)) st.season = years[0];
    const sel = $('season-select');
    sel.innerHTML = years.map(y => `<option value="${y}">${y}</option>`).join('');
    sel.value = String(st.season);
    const m = K.model(c.data, st.season, st.ex);
====
    const next = K.nextSeason(c.data), ahead = next !== null && st.season === next, got = S.capContracts;
    if (ahead && !got.ok) alerts.push({ kind: 'warn', text: `${next} 계약을 받지 못해 ${years[0]} 시즌을 보여 줍니다 (${got.error}).` });
    if (!years.includes(st.season) && !(ahead && got.ok)) st.season = years[0];
    const sel = $('season-select');
    sel.innerHTML = (next !== null ? `<option value="${next}">${next} 계약</option>` : '') + years.map(y => `<option value="${y}">${y}</option>`).join('');
    sel.value = String(st.season);
    if (st.season === next) {
      fillTeams(got.data.teams.map(t => t.team));
      $('ts-cap').innerHTML = TS.capContracts.html(got.data, st.team);
      scrollCap();
      $('caveat-note').textContent = TS.capContracts.CAVEAT;
      renderAlerts(alerts);
      return;
    }
    const m = K.model(c.data, st.season, st.ex);
>>>>
<<<<
    if (S.capScroll) {
      S.capScroll = false;
      const c = document.querySelector('#ts-cap .sc-open-card');
      if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    if (m.est) {
====
    scrollCap();
    if (m.est) {
>>>>
<<<<
  const api = { parseState, toSearch, visibleKeys, defaultSort, pickSort, dataReady, rangeDefault };
====
  const api = { parseState, toSearch, visibleKeys, defaultSort, pickSort, dataReady, rangeDefault, aheadCap };
>>>>
```

```html edit=dashboard_js/pages/team-stats.html
<<<<
                    <select id="season-select" class="input" style="max-width:120px;">
====
                    <select id="season-select" class="input" style="width:auto; max-width:140px;">
>>>>
<<<<
    <script src="../js/team-stats/cap.js"></script>
====
    <script src="../js/team-stats/cap.js"></script>
    <script src="../js/team-stats/capcontracts.js"></script>
>>>>
```

```css edit=dashboard_js/css/stats.css
<<<<
.sc-open-card { scroll-margin-top: 96px; }
====
.cc-narrow { display: none; max-width: 460px; }
@media (max-width: 900px) { .cc-wide { display: none; } .cc-narrow { display: block; } }
.cc-contracts td, .cc-contracts th { white-space: nowrap; }
.sc-open-card { scroll-margin-top: 96px; }
>>>>
```

- [ ] **Step 4: 계보를 다시 만들고 통과하는지 보기**

Run: `py -X utf8 scripts/build_lineage.py && node --test test/capcontracts_view.test.js test/capcontracts.test.js test/salarycap_view.test.js test/spacing_rule.test.js && py -X utf8 -m pytest -q tests/test_lineage.py`
Expected: 모두 통과. `table_lineage.json`에 `/stats/cap_contracts`가 생깁니다.

- [ ] **Step 5: 커밋**

```bash
git add dashboard_js test/capcontracts_view.test.js
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat(salary-cap): add the next season's contracts view" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

---

### Task 4: 전체 확인과 미리보기

**Files:** 저장소 파일은 문구를 고칠 때만 바꿉니다. 도구는 `C:/tmp/bstats35/`에 둡니다.

- [ ] **Step 1: 전체 테스트**

node는 `node --test`, pytest는 `C:/tmp/bstats19/final/pt.sh`처럼 여섯 묶음으로 나눠 동시에 돌립니다. Expected: 실패 0

- [ ] **Step 2: 화면 확인**

`C:/tmp/bstats27/capshot.mjs`를 `C:/tmp/bstats35/`로 옮겨 `/stats/cap_contracts`에 Task 2 Step 5의 결과를 물립니다. 테스트와 동시에 돌리지 않습니다. 너비 1200, 768, 390, 360에서 밝은 모드를 모두 찍은 뒤 다크 모드를 찍습니다.
- 전체 화면, 구단 카드(한화, KT, 두산), 2026년 화면
- 페이지 넘침, 잘린 글, 콘솔 오류가 없는지
- 처음 열면 2026년인지, '2027 계약'을 고르면 주소가 `season=2027`인지, 막대를 누르면 카드가 열리는지, 도움말이 뜨는지, 다른 탭에 갔다 와도 멈추지 않는지, 자료를 못 받으면 2026년과 알림이 나오는지
- 바꾸기 전과 후의 2026년 화면이 같은지(시즌 고르기 칸은 빼고 봄)

- [ ] **Step 3: 문구 검사**

새 문구를 번호를 붙여 한 파일로 모아 humanize-korean으로 검사합니다. 조사 검사는 `py -X utf8 C:/tmp/bstats14/josa.py all`, `josa2.py`, `josa3.py`, `josa_json.py`입니다. 전후 표를 만들어 evan에게 먼저 보이고, 고친 뒤에는 사진을 다시 찍습니다.

- [ ] **Step 4: evan에게 보고**

미리보기 사진(바탕화면 폴더와 대화창), 문구 전후 표, 테스트 결과를 보여 줍니다. 여기서 멈추고 답을 기다립니다.

---

### Task 5: 운영 반영(단계마다 evan 허락)

- [ ] **Step 1: 배포 전 기록** `/stats/salary_cap`과 `/stats/pay_value`의 응답을 적어 둡니다(`C:/tmp/bstats27/capops/prod.mjs before`를 옮겨 씀).
- [ ] **Step 2: 운영 DB에 칸 두 개와 11건 넣기(허락)** `fa_contracts` 전체를 `~/.bstats/backups/`에 적어 둔 뒤 `migration/mysql/fa_contracts_average.sql`을 `mysql_proxy.json` 계정으로 돌립니다. `ALTER`는 되돌릴 수 없으므로 칸이 이미 있으면 멈춥니다. `UPDATE` 11개는 한 트랜잭션에서 돌리고, 한 문장이 1줄이 아니면 모두 되돌립니다. 다시 읽어 값이 같은지 보고, `py -X utf8 -m scripts.contracts.apply --snapshot`으로 사본을 새로 씁니다.
- [ ] **Step 3: 앞뒤 비교** `/stats/salary_cap`과 `/stats/pay_value`가 그대로인지 봅니다.
- [ ] **Step 4: push(허락)** `git fetch` 뒤 `git log origin/main..HEAD --oneline`을 다시 보고, 허락받은 sha만 올립니다.
- [ ] **Step 5: Worker 배포(허락)** 지금 버전 ID를 `~/.bstats/notes/kbo-api-rollback-version.txt`에 적고 `npx wrangler@4 deploy`를 돌립니다. 운영 `/stats/cap_contracts`가 미리 계산한 값과 같은지, 기존 두 응답이 그대로인지, CPU 시간을 확인합니다.
- [ ] **Step 6: Pages 배포(허락)** 배포한 뒤 운영 화면에서 '2027 계약'과 2026년 화면을 확인합니다.

되돌리기: Worker와 Pages는 직전 버전으로 돌립니다. 새 칸은 기존 주소가 읽지 않으므로 그대로 둡니다.
