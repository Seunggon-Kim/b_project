# 연봉 예상 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 통계 '연봉 효율' 탭에 '연봉 예상' 보기를 더해, 다년 계약이 없는 선수의 2027년 연봉을 범위로 보여 주고 발표된 연봉을 나란히 적습니다.

**Architecture:** 예상은 겨울에 한 번 Python으로 계산해 `salary_forecast` 표에 넣습니다. 새 주소 `GET /stats/salary_forecast`가 그 표에 이적, 다년 계약, 발표된 연봉을 붙여 보냅니다. 화면 파일은 HTML 문자열만 만들고, 상태와 이벤트는 `page.js`가 맡습니다.

**Tech Stack:** Python 3.13(numpy, pymysql), Cloudflare Workers, Cloud SQL MySQL 8.4(Hyperdrive), 프레임워크 없는 브라우저 JavaScript, node:test, pytest

설계: `docs/superpowers/specs/2026-12-31-salary-forecast-design.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/salary-forecast`입니다. 명령은 worktree 루트에서 Git Bash로 돌리고 Python은 `py -X utf8`로 부릅니다.
- **push, Worker 배포, Pages 배포, 운영 DB 쓰기는 한 건마다 evan 허락을 받습니다.** 앞 단계의 성공을 확인한 뒤 다음을 시작합니다.
- **운영 DB에 두 표를 만들기 전에는 Worker를 배포하지 않습니다.**
- **시험 기준은 결과를 보고 바꾸지 않습니다.** 오차 중앙값 12% 이하, 오차 20% 안에 든 선수 70% 이상, 범위에 든 비율 75~85%입니다. 하나라도 어기면 멈추고 evan에게 알립니다.
- 넣은 예상은 연봉이 발표된 뒤에도 고치지 않습니다.
- `/stats/salary_cap`, `/stats/pay_value`, `/stats/cap_contracts`의 응답은 바꾸지 않습니다.
- 병역은 '군 복무'인지만 내보냅니다. 까닭, 기간, 인원, 이름을 문서와 커밋 메시지에 적지 않습니다.
- 구단 합계와 파일 내려받기는 만들지 않습니다.
- 2025년 연봉과 방출 명단은 `~/.bstats/salary_forecast/`에만 둡니다. 저장소와 운영 DB에 올리지 않습니다.
- koreabaseball.com과 KBO 이미지 서버는 열지 않습니다. 기사는 robots.txt를 먼저 확인하고, 막은 곳은 열지 않습니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 금액만 씁니다.
- 운영 DB를 읽을 때는 `SET SESSION max_execution_time=10000`과 읽기 전용 트랜잭션을 먼저 겁니다. 3307 포트를 다른 프로그램이 쓰고 있으면 끄지 말고 기다립니다. 직접 띄운 프로그램만 끕니다.
- 화면 글과 주석은 한국어 '~습니다'체이고 줄표를 쓰지 않습니다. 여백은 `--sp-*`만 쓰고 사이트 글꼴을 그대로 씁니다.
- 줄 끝(CRLF·LF)은 파일마다 그대로 둡니다. 저장소 파일에 `sed -i`와 `git stash`를 쓰지 않습니다.
- 커밋은 `git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit`이고, 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`을 붙입니다.

코드 블록의 `file=`은 새 파일 전체이고, `edit=`은 있는 파일의 `<<<<` 아래 글을 `====` 아래 글로 바꾸는 것입니다. `<<<<` 아래 글은 그 파일에 한 번만 나옵니다. 블록은 `py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-31-salary-forecast.md <작업 번호> tests|code`로 옮깁니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `forecast/salary_forecast.py` | 예상하는 식, 범위, 시험. DB와 파일을 읽지 않음 |
| `forecast/build_salary_forecast.py` | 대상 고르기, 시험 기준 확인, 표에 넣기 |
| `migration/mysql/salary_forecast.sql` | 새 표 두 개와 발표된 연봉 세 줄 |
| `migration/mysql/schema.sql`, `schema_types.json`, `database/column_descriptions.json`, `lineage_writes.json` | (고침) 새 표 등록과 설명 |
| `src/routes/salaryforecast.js` | 새 주소. 응답은 DB를 읽지 않는 함수 `shape`가 만듦 |
| `src/index.js` | (고침) 주소 등록 |
| `dashboard_js/js/team-stats/payforecast.js` | 자료 받기, 표, 도움말 |
| `dashboard_js/js/team-stats/pay.js` | (고침) 표와 머리글 함수를 밖에서도 쓰게 함 |
| `dashboard_js/js/team-stats/page.js`, `pages/team-stats.html`, `css/stats.css` | (고침) 보기 단추, 주소, 자료 받기, 스타일 |
| `dashboard_js/data/table_lineage.json` | (고침) `scripts/build_lineage.py`로 다시 만듦 |

## 설계에서 구체화한 것

1. **단추 이름은 '연봉 예상'입니다.** 설계의 '2027 연봉 예상'은 HTML에 연도가 박혀 해마다 고쳐야 합니다. 연도는 카드 제목('2027년 연봉 예상')에 자료의 시즌으로 적습니다.
2. **방출된 선수는 파일로 가립니다.** `player_moves`에는 새 구단을 찾은 선수만 있습니다. 그래서 보류선수에서 빠진 30명을 `released_2027.json`에 두고, 이적 표에 새 구단이 없으면 뺍니다.
3. **2025년에 끝난 다년 계약 선수 4명도 배우는 자료에서 뺐습니다.** 운영 DB에는 2026년부터의 계약만 있어 설계 때의 371명에 섞여 있었습니다. 뺀 뒤 367명으로 시험합니다.
4. **금액은 백만 원 단위로 맞춥니다.**
5. **발표된 연봉은 세 명으로 시작합니다.** 곽빈 10억 원, 김도영 8억 원, 고종욱 1억 원입니다. 두 명은 예상 범위 안이고 곽빈은 범위보다 높습니다.
6. **기사 링크는 금액이 같을 때만 붙입니다.** 나중에 시즌 연봉 표의 금액이 기사와 다르면 표의 금액만 보여 줍니다.
7. **'연봉 예상'을 열 때는 그 자료만 받습니다.** 못 받으면 이 보기에만 안내가 나오고, 다시 고르면 다시 받습니다.
8. **검토 뒤 고친 것은 이 문서의 코드 블록에 없습니다.** 1억 원 이상을 반올림하지 않고, 예상한 시즌 뒤의 이적을 빼고, 받지 못한 자료를 다시 받는 규칙을 세 보기에 똑같이 적용하고, 도움말 문구를 다듬었습니다. 최종 코드는 커밋을 봅니다.
9. **휴대폰에서는 표를 옆으로 밀어야 발표된 연봉이 보입니다.** 예상은 밀지 않아도 보입니다.

---

### Task 1: 예상 계산과 대상 고르기

**Files:**
- Create: `forecast/salary_forecast.py`, `forecast/build_salary_forecast.py`
- Test: `tests/test_salary_forecast.py`

**Interfaces:**
- Consumes: `scripts.contracts.apply`의 `proxy()`, `connect()`. 입력 파일 `~/.bstats/salary_forecast/salary_2025.json`(`{선수 번호: 만원}`), `ended_2025.json`(`[{player_id}]`), `released_2027.json`(`{players: [{player_id}]}`)
- Produces: `build_salary_forecast.write(db, rows)`가 넣는 줄 `(season, player_id, base_season, salary_lo, salary_mid, salary_hi)`. 금액은 만원이고 정수입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```python file=tests/test_salary_forecast.py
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
```

- [ ] **Step 2: 실패하는지 보기**

Run: `py -X utf8 -m pytest -q tests/test_salary_forecast.py`
Expected: `ImportError`(아직 `forecast.salary_forecast`가 없음)

- [ ] **Step 3: 코드 쓰기**

```python file=forecast/salary_forecast.py
# -*- coding: utf-8 -*-
"""다음 시즌 연봉 예상 식입니다. DB 를 모르는 계산 함수만 둡니다.

설계: docs/superpowers/specs/2026-12-31-salary-forecast-design.md 3장

지난해 연봉, 최근 두 시즌의 WAR 과 출전량, 연차로 다음 해 연봉의 로그를 맞히는 릿지 회귀입니다.
금액은 만원입니다. 범위는 교차 검증에서 나온 '실제 ÷ 예상'의 10%·90% 자리입니다.

기록(rec)은 (타석, 타자 WAR, 이닝, 투수 WAR)이고, 1군 기록이 없으면 NONE 입니다.
"""
from collections import namedtuple

import numpy as np

NONE = (0, 0.0, 0.0, 0.0)
MAX_YEARS = 15
PENALTY = 2.0
FOLDS, REPEATS, SEED = 10, 20, 1
GROUPS = (5000, 10000)       # 범위 폭을 나누는 예상 금액(만원)
QUANTILES = (.1, .5, .9)     # 낮은 쪽, 가운데, 높은 쪽. 10명 중 8명이 드는 폭입니다

Model = namedtuple("Model", "mean sd beta")
Bands = namedtuple("Bands", "at log_ratio")   # at: 묶음의 자리(로그 금액), log_ratio: 묶음 × QUANTILES
Test = namedtuple("Test", "count median within20 covered")


def years_of(draft, first_season, season):
    """season 에 몇 년 차인지입니다. 지명 연도('19KIA')가 없으면 1군 첫 시즌으로 셉니다."""
    head = str(draft or "")[:2]
    if head.isdigit():
        start = int(head) + (1900 if int(head) > 50 else 2000)
    elif first_season:
        start = int(first_season)
    else:
        raise ValueError("지명 연도와 1군 첫 시즌을 모두 모릅니다")
    return min(max(season - start, 0), MAX_YEARS)


def features(salary, last, before, years):
    """회귀에 넣는 값 일곱 개입니다. last 는 지난 시즌, before 는 그 앞 시즌의 기록입니다."""
    log = np.log(salary)
    out = []
    for pa, bat, ip, pit in (last, before):
        out += [max(bat, 0) + max(pit, 0), min(pa / 600, 1.2) + min(ip / 150, 1.3)]
    return [log, *out, years, log * out[0], log * out[1]]


def fit(X, pay):
    """칸을 표준화한 릿지입니다. 절편에는 벌점을 주지 않습니다."""
    mean, sd = X.mean(0), X.std(0) + 1e-9
    Z = np.c_[np.ones(len(X)), (X - mean) / sd]
    R = np.eye(Z.shape[1]) * PENALTY
    R[0, 0] = 0
    return Model(mean, sd, np.linalg.solve(Z.T @ Z + R, Z.T @ np.log(pay)))


def predict(model, X, least):
    """예상 금액입니다. 최저 연봉(least) 아래로 내려가지 않습니다."""
    Z = np.c_[np.ones(len(X)), (X - model.mean) / model.sd]
    return np.maximum(np.exp(Z @ model.beta), least)


def cross_predict(X, pay, least):
    """자기를 빼고 배운 식으로 맞힌 값입니다. 나누는 방법을 바꿔 가며 평균합니다."""
    rng, out = np.random.default_rng(SEED), np.zeros(len(X))
    for _ in range(REPEATS):
        fold = rng.permutation(len(X)) % FOLDS
        for g in range(FOLDS):
            out[fold == g] += predict(fit(X[fold != g], pay[fold != g]), X[fold == g], least) / REPEATS
    return out


def bands(guess, pay):
    """예상 금액 묶음마다 '실제 ÷ 예상'의 10%·50%·90% 자리를 구합니다."""
    group = np.digitize(guess, GROUPS)
    ratio = np.log(pay / guess)
    picks = [group == g for g in range(len(GROUPS) + 1)]
    return Bands(np.array([np.median(np.log(guess[p])) for p in picks]),
                 np.array([np.quantile(ratio[p], QUANTILES) for p in picks]))


def spread(b, guess, least):
    """(낮은 쪽, 가운데, 높은 쪽) 금액입니다. 묶음 사이는 이어지게 해서 경계에서 값이 튀지 않습니다."""
    at = np.log(guess)
    cols = [np.maximum(guess * np.exp(np.interp(at, b.at, b.log_ratio[:, k])), least) for k in range(len(QUANTILES))]
    return np.array(cols).T


def test(guess, pay, least):
    """만들지 말지 가르는 세 값입니다. 범위에 든 비율은 다른 선수로 정한 폭으로 셉니다."""
    off = np.abs(guess - pay) / pay
    rng, inside = np.random.default_rng(SEED), []
    for _ in range(REPEATS):
        fold = rng.permutation(len(pay)) % FOLDS
        for g in range(FOLDS):
            t = fold == g
            s = spread(bands(guess[~t], pay[~t]), guess[t], least)
            inside += list((s[:, 0] <= pay[t]) & (pay[t] <= s[:, 2]))
    return Test(len(pay), float(np.median(off)), float(np.mean(off <= .2)), float(np.mean(inside)))
```

```python file=forecast/build_salary_forecast.py
# -*- coding: utf-8 -*-
"""다음 시즌 연봉 예상 표(salary_forecast)를 만듭니다. 겨울에 한 번 손으로 돌립니다.

    py -X utf8 -m forecast.build_salary_forecast            # 시험하고 미리 봅니다(운영 DB 는 읽기만 함)
    py -X utf8 -m forecast.build_salary_forecast --write    # 넣기(evan 허락을 받은 뒤)

식은 forecast/salary_forecast.py, 설계는 docs/superpowers/specs/2026-12-31-salary-forecast-design.md 입니다.
배우는 데 쓰는 지난해 연봉은 운영 DB 에 없어 ~/.bstats/salary_forecast/ 의 파일에서 읽습니다(저장소에 올리지 않음).
시험 기준을 지키지 못하면 쓰지 않습니다. 이미 넣은 시즌은 다시 쓰지 않습니다. 발표를 보고 예상을 고치지 않기 위해서입니다.
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

import numpy as np

from forecast import salary_forecast as sf

HOME = Path.home() / ".bstats" / "salary_forecast"
OUT_TEAMS = ("은퇴", "해외")
UNIT = 100   # 금액은 백만 원 단위로 맞춥니다

# 만들지 말지 가르는 기준입니다(설계 3-3). 결과를 보고 바꾸지 않습니다.
MAX_MEDIAN, MIN_WITHIN20, COVERED = .12, .70, (.75, .85)

SQL = {
    "pay": "SELECT player_id, salary_manwon FROM player_salary_season WHERE season = %d",
    "bat": "SELECT player_id, season, pa, war FROM batter_war_season WHERE season >= %d - 2",
    "pit": "SELECT player_id, season, ip_sp + ip_rp, war FROM pitcher_war_season WHERE season >= %d - 2",
    "first": "SELECT player_id, MIN(season) FROM (SELECT player_id, season FROM batter_war_season "
             "UNION ALL SELECT player_id, season FROM pitcher_war_season) t GROUP BY player_id",
    "people": "SELECT player_id, player_name, draft_year FROM players",
    "contracts": "SELECT player_id, first_season, last_season FROM fa_contracts WHERE voided = 0 AND player_id IS NOT NULL",
    "fa": "SELECT player_id FROM depth_roster WHERE kind = 'FA' AND player_id IS NOT NULL AND season = %d + 1",
    "moves": "SELECT player_id, to_team FROM player_moves WHERE player_id IS NOT NULL AND season > %d ORDER BY announced, move_id",
}


def least_pay(season):
    """최저 연봉(만원)입니다. src/routes/payvalue.js 의 minSalary 와 같습니다."""
    return 3300 if season >= 2027 else 3000


def under_contract(contracts, *seasons):
    """그 시즌들 가운데 하나라도 다년 계약이 걸린 선수입니다."""
    return {p for p, a, b in contracts if any(a <= s <= b for s in seasons)}


def records(d):
    """{(선수, 시즌): (타석, 타자 WAR, 이닝, 투수 WAR)}"""
    out = {}
    for p, s, pa, war in d["bat"]:
        out[p, s] = (pa or 0, war or 0, 0, 0)
    for p, s, ip, war in d["pit"]:
        out[p, s] = out.get((p, s), sf.NONE)[:2] + (ip or 0, war or 0)
    return out


def sort_out(d, base, released):
    """(예상할 선수, {까닭: 뺀 선수})입니다. 선수는 이름이 아니라 번호로 맞춥니다."""
    rec, last_move = records(d), dict(d["moves"])
    gone = {p for p, to in last_move.items() if to in OUT_TEAMS}
    free = {p for p in released if last_move.get(p, OUT_TEAMS[0]) in OUT_TEAMS}
    rules = (("다년 계약", under_contract(d["contracts"], base, base + 1)), ("미계약 FA", {p for p, in d["fa"]}),
             ("은퇴·해외", gone), ("방출 뒤 새 구단 없음", free),
             ("1군 기록 없음", {p for p, _ in d["pay"] if (p, base) not in rec}))
    keep, out = [], {why: [] for why, _ in rules}
    for p, _ in sorted(d["pay"]):
        why = next((w for w, group in rules if p in group), None)
        (out[why] if why else keep).append(p)
    return keep, out


def table(d, pay, players, base):
    """식에 넣는 값입니다. pay 는 base 시즌 연봉이고, base 와 그 앞 시즌 기록을 씁니다."""
    rec, first, draft = records(d), dict(d["first"]), {p: y for p, _, y in d["people"]}
    return np.array([sf.features(pay[p], rec.get((p, base), sf.NONE), rec.get((p, base - 1), sf.NONE),
                                 sf.years_of(draft.get(p), first.get(p), base + 1)) for p in players])


def build(d, base, old_pay, ended, released):
    """(시험 결과, 저장할 줄, 뺀 선수)입니다. old_pay 는 base 앞 시즌의 연봉, ended 는 그 시즌에 끝난 다년 계약 선수입니다."""
    now, known = dict(d["pay"]), {p for p, _, _ in d["people"]}
    learn = sorted((set(old_pay) & set(now) & known) - under_contract(d["contracts"], base - 1, base) - set(ended))
    X, y = table(d, old_pay, learn, base - 1), np.array([float(now[p]) for p in learn])
    guess = sf.cross_predict(X, y, least_pay(base))
    result = sf.test(guess, y, least_pay(base))
    keep, out = sort_out(d, base, released)
    least = least_pay(base + 1)
    money = sf.spread(sf.bands(guess, y), sf.predict(sf.fit(X, y), table(d, now, keep, base), least), least)
    money = (np.round(money / UNIT) * UNIT).astype(int)
    return result, [(base + 1, p, base, *map(int, m)) for p, m in zip(keep, money)], out


def failed(t):
    """지키지 못한 기준입니다. 모두 지켰으면 빈 목록입니다."""
    bad = []
    if t.median > MAX_MEDIAN:
        bad.append("오차 중앙값 %.1f%% (%.0f%% 이하여야 함)" % (t.median * 100, MAX_MEDIAN * 100))
    if t.within20 < MIN_WITHIN20:
        bad.append("오차 20%% 안 %.1f%% (%.0f%% 이상이어야 함)" % (t.within20 * 100, MIN_WITHIN20 * 100))
    if not COVERED[0] <= t.covered <= COVERED[1]:
        bad.append("범위에 든 비율 %.1f%% (%.0f~%.0f%% 여야 함)" % (t.covered * 100, COVERED[0] * 100, COVERED[1] * 100))
    return bad


def fetch(cur, base):
    out = {}
    for key, q in SQL.items():
        cur.execute(q % base if "%d" in q else q)
        out[key] = [tuple(float(v) if key in ("bat", "pit") and i > 1 and v is not None else v for i, v in enumerate(r))
                    for r in cur.fetchall()]
    return out


def write(db, rows):
    """한 트랜잭션에서 넣고 다시 읽어 견줍니다. 그 시즌이 이미 있으면 멈춥니다."""
    cur, season = db.cursor(), rows[0][0]
    db.rollback()
    db.begin()
    try:
        cur.execute("SELECT COUNT(*) FROM salary_forecast WHERE season = %d" % season)
        if cur.fetchone()[0]:
            raise SystemExit("%d년 예상이 이미 있습니다. 넣은 예상은 고치지 않습니다" % season)
        cur.executemany("INSERT INTO salary_forecast (season, player_id, base_season, salary_lo, salary_mid, salary_hi) "
                        "VALUES (%s, %s, %s, %s, %s, %s)", rows)
        cur.execute("SELECT season, player_id, base_season, salary_lo, salary_mid, salary_hi FROM salary_forecast "
                    "WHERE season = %d ORDER BY player_id" % season)
        if [tuple(map(int, r)) for r in cur.fetchall()] != sorted(rows):
            raise RuntimeError("넣은 뒤 다시 읽은 값이 다릅니다")
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) SELECT 'salary_forecast', COUNT(*), '%s' FROM salary_forecast "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)"
                    % dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S"))
        db.commit()
    except BaseException:
        db.rollback()
        raise


def main(argv=None):
    from scripts.contracts import apply as link
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", type=int, default=2026, help="마지막으로 끝난 시즌")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    read = lambda name: json.loads((HOME / name).read_text(encoding="utf-8"))
    old = {int(p): v for p, v in read("salary_%d.json" % (a.base - 1)).items()}
    ended = {c["player_id"] for c in read("ended_%d.json" % (a.base - 1))}
    released = {p["player_id"] for p in read("released_%d.json" % (a.base + 1))["players"]}
    with link.proxy():
        db = link.connect()
        try:
            cur = db.cursor()
            cur.execute("SET SESSION max_execution_time=10000")
            d = fetch(cur, a.base)
            t, rows, out = build(d, a.base, old, ended, released)
            print("시험 %d명: 오차 중앙값 %.1f%%, 20%% 안 %.1f%%, 범위에 든 비율 %.1f%%"
                  % (t.count, t.median * 100, t.within20 * 100, t.covered * 100))
            print("예상 %d명, 뺀 선수 %s" % (len(rows), {k: len(v) for k, v in out.items()}))
            names, pay = {p: n for p, n, _ in d["people"]}, dict(d["pay"])
            for r in sorted(rows, key=lambda r: -pay[r[1]])[:10]:
                print("  %s %d -> %d ~ %d (가운데 %d)" % (names[r[1]], pay[r[1]], r[3], r[5], r[4]))
            bad = failed(t)
            if bad:
                print("기준을 지키지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad))
                return 1
            if a.write:
                write(db, rows)
                print("넣었습니다: %d줄" % len(rows))
            else:
                print("확인만 했습니다. 넣으려면 --write 를 붙입니다")
        finally:
            db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 4: 통과하는지 보기**

Run: `py -X utf8 -m pytest -q tests/test_salary_forecast.py`
Expected: 7개 통과, `test_표_칸이_DDL_과_등록_파일에서_모두_같습니다` 2개 실패(표 파일은 Task 2에서 만듦)

- [ ] **Step 5: 운영 자료로 시험하기(읽기 전용)**

Run: `py -X utf8 -m forecast.build_salary_forecast`
Expected: `시험 367명: 오차 중앙값 10.9%, 20% 안 74.1%, 범위에 든 비율 78.9%`와 `예상 413명`, 마지막 줄 `확인만 했습니다`. 그사이 계약이 더 들어갔으면 인원은 달라집니다. '기준을 지키지 못해'가 나오면 멈추고 evan에게 알립니다.

- [ ] **Step 6: 커밋**

```bash
git add forecast/salary_forecast.py forecast/build_salary_forecast.py tests/test_salary_forecast.py
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: predict next season salaries as a range" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: 표 두 개와 등록

**Files:**
- Create: `migration/mysql/salary_forecast.sql`
- Modify: `migration/mysql/schema.sql`, `migration/mysql/schema_types.json`, `database/column_descriptions.json`, `database/lineage_writes.json`, `dashboard_js/data/table_lineage.json`
- Test: Task 1의 `tests/test_salary_forecast.py`(표 칸 비교 2개), `tests/test_lineage.py`

**Interfaces:**
- Produces: 표 `salary_forecast(season, player_id, base_season, salary_lo, salary_mid, salary_hi)`, `player_salary_news(season, player_id, team_id, salary_manwon, source_title, source_url, source_date)`

- [ ] **Step 1: 실패하는지 보기**

Run: `py -X utf8 -m pytest -q tests/test_salary_forecast.py`
Expected: 2개 실패(`salary_forecast.sql`이 없음)

- [ ] **Step 2: 표와 등록 쓰기**

```sql file=migration/mysql/salary_forecast.sql
-- 다음 시즌 연봉 예상과, 기사로 먼저 알려진 다음 시즌 연봉입니다(2026-12-31).
-- 설계: docs/superpowers/specs/2026-12-31-salary-forecast-design.md
-- Worker GET /stats/salary_forecast(src/routes/salaryforecast.js)가 읽고, 팀 통계 화면 '연봉 효율' 탭의 '연봉 예상'이 그립니다.
-- 예상은 forecast/build_salary_forecast.py --write 가 겨울에 한 번 넣습니다. 금액은 모두 만원입니다.
CREATE TABLE `salary_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `salary_lo` INT NOT NULL,
  `salary_mid` INT NOT NULL,
  `salary_hi` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 기사를 열어 금액과 시즌을 확인한 뒤 한 줄씩 더합니다. 다년 계약은 fa_contracts 에 넣습니다.
-- player_salary_season 에 몇 명만 넣으면 연봉 효율이 그 시즌으로 넘어갈 수 있어 표를 나눴습니다.
CREATE TABLE `player_salary_news` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `player_salary_news` (`season`, `player_id`, `team_id`, `salary_manwon`, `source_title`, `source_url`, `source_date`) VALUES
(2027, 68220, '두산', 100000, '“연봉 10억” 곽빈, 두산 역대 비FA 최고 대우', 'https://sports.khan.co.kr/article/202612241151003/', '2026-12-24'),
(2027, 52605, 'KIA', 80000, 'KIA 김도영 2027시즌 연봉 8억원…이정후 넘고 KBO리그 역대 6년차 연봉 최고액 경신[오피셜]', 'https://www.mydaily.co.kr/page/view/2026121314440057874', '2026-12-13'),
(2027, 61353, '키움', 10000, 'KIA 방출→친정 복귀! 고종욱, 키움이 손 내밀었다…"히어로즈 돌아와 기뻐" [오피셜]', 'https://www.xportsnews.com/article/2224766', '2026-12-01');

-- 되돌리기(화면과 Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `salary_forecast`;
-- DROP TABLE `player_salary_news`;
```

```sql edit=migration/mysql/schema.sql
<<<<
-- FA·비FA 다년 계약(2026-12-21, migration/mysql/fa_contracts.sql).
====
-- 다음 시즌 연봉 예상과 기사로 알려진 연봉(2026-12-31, migration/mysql/salary_forecast.sql).
CREATE TABLE `salary_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `salary_lo` INT NOT NULL,
  `salary_mid` INT NOT NULL,
  `salary_hi` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `player_salary_news` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- FA·비FA 다년 계약(2026-12-21, migration/mysql/fa_contracts.sql).
>>>>
```

```json edit=migration/mysql/schema_types.json
<<<<
 "fa_contracts": {
====
 "salary_forecast": {
  "columns": [
   [
    "season",
    "int"
   ],
   [
    "player_id",
    "int"
   ],
   [
    "base_season",
    "int"
   ],
   [
    "salary_lo",
    "int"
   ],
   [
    "salary_mid",
    "int"
   ],
   [
    "salary_hi",
    "int"
   ]
  ],
  "renumber": null
 },
 "player_salary_news": {
  "columns": [
   [
    "season",
    "int"
   ],
   [
    "player_id",
    "int"
   ],
   [
    "team_id",
    "text"
   ],
   [
    "salary_manwon",
    "int"
   ],
   [
    "source_title",
    "text"
   ],
   [
    "source_url",
    "text"
   ],
   [
    "source_date",
    "text"
   ]
  ],
  "renumber": null
 },
 "fa_contracts": {
>>>>
```

```json edit=database/column_descriptions.json
<<<<
        "player_salary_season",
====
        "player_salary_season",
        "salary_forecast",
        "player_salary_news",
>>>>
<<<<
    "fa_contracts": {
====
    "salary_forecast": {
      "category": "공식 통계",
      "table_desc": "다년 계약이 없는 국내 선수의 다음 시즌 연봉 예상(만원)입니다. 지난 연봉과 최근 두 시즌 기록으로 bstats가 계산한 값이며 구단 발표가 아닙니다. 겨울에 한 번 넣고, 연봉이 발표돼도 고치지 않습니다. 팀 통계 '연봉 효율' 탭의 '연봉 예상'이 씁니다.",
      "update_freq": "수동(시즌이 끝난 뒤 한 번)",
      "columns": {
        "season": "예상한 시즌(PK)",
        "player_id": "선수 고유 ID(PK)",
        "base_season": "계산에 쓴 마지막 시즌",
        "salary_lo": "예상 범위의 낮은 쪽(만원)",
        "salary_mid": "예상 범위의 가운데 값(만원)",
        "salary_hi": "예상 범위의 높은 쪽(만원)"
      }
    },
    "player_salary_news": {
      "category": "공식 통계",
      "table_desc": "기사나 구단 발표로 먼저 알려진 다음 시즌 연봉(만원)과 출처입니다. 사람이 기사를 확인해 한 줄씩 넣으며 자동 수집은 없습니다. 다년 계약은 fa_contracts에 있습니다.",
      "update_freq": "수동(연봉 발표 때)",
      "columns": {
        "season": "연봉이 걸린 시즌(PK)",
        "player_id": "선수 고유 ID(PK)",
        "team_id": "계약한 구단(예: 두산, 키움)",
        "salary_manwon": "발표된 연봉(만원)",
        "source_title": "출처 기사 제목",
        "source_url": "출처 주소",
        "source_date": "출처 날짜"
      }
    },
    "fa_contracts": {
>>>>
```

```json edit=database/lineage_writes.json
<<<<
  "manual_tables": {
====
  "manual_tables": {
    "salary_forecast": "다음 시즌 연봉 예상입니다. forecast/build_salary_forecast.py를 겨울에 한 번 손으로 돌려 넣습니다. 이미 넣은 시즌은 다시 쓰지 않고, 정기 작업은 없습니다.",
    "player_salary_news": "기사나 구단 발표로 알려진 다음 시즌 연봉입니다. 기사를 사람이 확인해 migration/mysql/salary_forecast.sql로 세 명을 넣었습니다. 새 연봉이 발표되면 같은 방식으로 한 줄씩 더합니다.",
>>>>
```

- [ ] **Step 3: 계보를 다시 만들고 통과하는지 보기**

Run: `py -X utf8 scripts/build_lineage.py && py -X utf8 -m pytest -q tests/test_salary_forecast.py tests/test_lineage.py`
Expected: 실패 0

- [ ] **Step 4: 커밋**

```bash
git add migration/mysql/salary_forecast.sql migration/mysql/schema.sql migration/mysql/schema_types.json database/column_descriptions.json database/lineage_writes.json dashboard_js/data/table_lineage.json
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: add salary forecast and announced salary tables" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: 새 주소 `/stats/salary_forecast`

**Files:**
- Create: `src/routes/salaryforecast.js`
- Modify: `src/index.js`, `dashboard_js/data/table_lineage.json`
- Test: `test/salaryforecast.test.js`(새 파일), `test/forecast.test.js`

**Interfaces:**
- Consumes: Task 2의 두 표. `payvalue.js`의 `minSalary(season)`, `forecast.js`의 `AWAY`와 `isAway(row)`, `players.js`의 `applyMove(player, moves, lastSeason)`과 `loadMoves(db, ids)`
- Produces: `shape({ season, base, rows, war, contracts, official, news, moves })`와 응답 `{ season, base_season, min_salary, known: { count, inside }, players: [{ player_id, name, team, kind, pay, war, lo, mid, hi, why, actual, source: { title, date, url } | null }] }`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js file=test/salaryforecast.test.js
// GET /stats/salary_forecast (팀 통계 '연봉 효율' 탭의 '연봉 예상', 2026-12-31). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { salaryForecast, shape } from '../src/routes/salaryforecast.js';

const R = (id, pay, lo, mid, hi, extra = {}) => ({
  player_id: id, player_name: `선수${id}`, position: '내야수', team_id: 'LG', pay, lo, mid, hi, out_from: null, out_to: null, ...extra,
});
const N = (id, salary, extra = {}) => ({ player_id: id, salary_manwon: salary, source_title: '제목', source_url: 'https://news.test/1', source_date: '2026-12-24T00:00:00.000Z', ...extra });
const T = {
  cur: { season: 2027, base_season: 2026 },
  rows: [R(1, 5000, 6000, 7000, 8000), R(2, 30000, 40000, 50000, 60000, { position: '투수' }), R(3, 4000, 3300, 4000, 5000, { position: null })],
  war: [{ player_id: 1, war: 1.234, kind: 'bat' }, { player_id: 2, war: 3, kind: 'pit' }, { player_id: 3, war: 0.5, kind: 'bat' }, { player_id: 3, war: 0.25, kind: 'pit' }],
  contracts: [], official: [], news: [], moves: [],
};
const make = (x = {}) => shape({ ...T, season: 2027, base: 2026, ...x });
const by = (r) => Object.fromEntries(r.players.map((p) => [p.player_id, p]));

test('올해 연봉이 높은 순서이고, WAR 은 타자와 투수를 더합니다', () => {
  const r = make();
  assert.deepEqual([r.season, r.base_season, r.min_salary], [2027, 2026, 3300]);
  assert.deepEqual(r.players.map((p) => p.player_id), [2, 1, 3]);
  assert.deepEqual(r.players.map((p) => p.kind), ['pit', 'bat', 'pit']);
  assert.deepEqual(r.players.map((p) => p.war), [3, 1.23, 0.75]);
  assert.deepEqual(Object.keys(r.players[0]), ['player_id', 'name', 'team', 'kind', 'pay', 'war', 'lo', 'mid', 'hi', 'why', 'actual', 'source']);
  assert.deepEqual(r.known, { count: 0, inside: 0 });
});

test('군 복무면 금액을 비우고, 발표된 수에도 세지 않습니다', () => {
  const rows = [R(1, 5000, 6000, 7000, 8000, { out_from: 2027, out_to: 2028 }), R(2, 3000, 3300, 3500, 4000, { out_from: 2024, out_to: 2025 })];
  const r = make({ rows, news: [N(1, 7000)] }), p = by(r);
  assert.deepEqual([p[1].lo, p[1].mid, p[1].hi, p[1].why], [null, null, null, '군 복무']);
  assert.deepEqual([p[2].mid, p[2].why], [3500, null]);
  assert.deepEqual(r.known, { count: 0, inside: 0 });
  assert.doesNotMatch(JSON.stringify(r), /out_from|out_to/);
});

test('발표된 연봉: 시즌 표가 먼저이고, 기사는 금액이 같을 때만 붙입니다', () => {
  const p = by(make({ news: [N(1, 8000), N(2, 70000), N(3, 4000)], official: [{ player_id: 2, salary_manwon: 60001 }, { player_id: 3, salary_manwon: 4000 }] }));
  assert.deepEqual([p[1].actual, p[2].actual, p[3].actual], [8000, 60001, 4000]);
  assert.deepEqual(p[1].source, { title: '제목', date: '2026-12-24', url: 'https://news.test/1' });
  assert.equal(p[2].source, null);
  assert.ok(p[3].source);
});

test('범위의 양 끝은 범위 안으로 셉니다', () => {
  const r = make({ news: [N(1, 8000), N(2, 60001), N(3, 3300)] });
  assert.deepEqual(r.known, { count: 3, inside: 2 });
});

test('뒤늦게 다년 계약을 맺은 선수와 은퇴·해외는 빠지고, 옮긴 선수는 새 구단으로 나옵니다', () => {
  const move = (id, to, season = 2027) => ({ move_id: id, player_id: id, season, from_team: 'LG', to_team: to, announced: '2027-01-05' });
  const r = make({ contracts: [{ player_id: 1 }], moves: [move(2, '은퇴'), move(3, 'NC')] });
  assert.deepEqual(r.players.map((p) => [p.player_id, p.team]), [[3, 'NC']]);
  assert.equal(by(make({ moves: [move(1, 'KT', 2026)] }))[1].team, 'LG');
});

function db(t, seen = []) {
  return {
    prepare(sql) {
      const key = /ORDER BY season DESC/.test(sql) ? 'cur' : /FROM salary_forecast/.test(sql) ? 'rows' : /FROM player_salary_season/.test(sql) ? 'official'
        : /FROM player_salary_news/.test(sql) ? 'news' : /FROM fa_contracts/.test(sql) ? 'contracts' : /_war_season/.test(sql) ? 'war' : 'moves';
      const go = () => { if (t[key] instanceof Error) throw t[key]; return t[key]; };
      return {
        bind(...args) { seen.push([key, args.length]); assert.equal(args.length, (sql.match(/\?/g) || []).length, key); return this; },
        async all() { return { results: go() || [] }; }, async first() { return go() || null; },
      };
    },
  };
}
const get = (t) => salaryForecast(new Request('https://x.test/stats/salary_forecast'), { MYSQL: db(t) });

test('응답: 표를 읽어 그대로 보냅니다', async () => {
  const b = await (await get({ ...T, news: [N(1, 7000)] })).json();
  assert.equal(b.players.length, 3);
  assert.deepEqual(b.known, { count: 1, inside: 1 });
});

test('예상 표가 비었으면 빈 응답이고, 표를 못 읽으면 오류입니다', async () => {
  assert.deepEqual(await (await get({ ...T, cur: null })).json(), { season: null, base_season: null, min_salary: null, known: { count: 0, inside: 0 }, players: [] });
  for (const k of ['cur', 'rows', 'war', 'contracts', 'official', 'news']) assert.ok((await get({ ...T, [k]: new Error('x') })).status >= 500, k);
});
```

```js edit=test/forecast.test.js
<<<<
test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 네 개와 연봉 효율, 뎁스차트뿐입니다', () => {
====
test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 네 개와 연봉 효율, 연봉 예상, 뎁스차트뿐입니다', () => {
>>>>
<<<<
'/stats/forecast', '/stats/pay_value', '/stats/war-forecast']);
====
'/stats/forecast', '/stats/pay_value', '/stats/salary_forecast', '/stats/war-forecast']);
>>>>
```

- [ ] **Step 2: 실패하는지 보기**

Run: `node --test test/salaryforecast.test.js test/forecast.test.js`
Expected: FAIL(`src/routes/salaryforecast.js`가 없음, 병역 표를 읽는 주소 목록이 다름)

- [ ] **Step 3: 코드 쓰기**

```js file=src/routes/salaryforecast.js
// 다음 시즌 연봉 예상입니다(2026-12-31). 설계: docs/superpowers/specs/2026-12-31-salary-forecast-design.md
//
//     GET /stats/salary_forecast    팀 통계 화면 '연봉 효율' 탭의 '연봉 예상'
//     → { season, base_season, min_salary, known: { count, inside }, players }
//
// 예상은 salary_forecast 표에 미리 넣어 둔 값이고, 금액은 모두 만원입니다. 발표가 나와도 예상은 바꾸지 않습니다.
// 예상을 넣은 뒤 다년 계약을 맺었거나 은퇴한 선수는 여기서 뺍니다. 병역은 '군 복무'인지만 내보냅니다.
import { json, dbError } from '../lib/respond.js';
import { AWAY, isAway } from './forecast.js';
import { minSalary } from './payvalue.js';
import { applyMove, loadMoves } from './players.js';

const SQL_CUR = 'SELECT season, base_season FROM salary_forecast ORDER BY season DESC LIMIT 1';
const SQL_ROWS = `SELECT f.player_id, f.salary_lo AS lo, f.salary_mid AS mid, f.salary_hi AS hi, p.player_name, p.position,
    s.team_id, s.salary_manwon AS pay, m.out_from, m.out_to
  FROM salary_forecast f JOIN players p ON p.player_id = f.player_id
    JOIN player_salary_season s ON s.player_id = f.player_id AND s.season = f.base_season
    LEFT JOIN player_military m ON m.player_id = f.player_id
  WHERE f.season = ?`;
const SQL_WAR = `SELECT player_id, war, 'bat' AS kind FROM batter_war_season WHERE season = ?
  UNION ALL SELECT player_id, war, 'pit' AS kind FROM pitcher_war_season WHERE season = ?`;
const SQL_CONTRACTS = `SELECT player_id FROM fa_contracts
  WHERE voided = 0 AND player_id IS NOT NULL AND first_season <= ? AND last_season >= ?`;
const SQL_OFFICIAL = 'SELECT player_id, salary_manwon FROM player_salary_season WHERE season = ?';
const SQL_NEWS = 'SELECT player_id, salary_manwon, source_title, source_url, source_date FROM player_salary_news WHERE season = ?';

const byId = (rows) => new Map(rows.map((r) => [Number(r.player_id), r]));

/** 표에서 읽은 줄로 응답을 만듭니다(순수 함수). */
export function shape({ season, base, rows, war, contracts, official, news, moves }) {
  const wars = new Map(), signed = byId(contracts), paid = byId(official), told = byId(news);
  for (const r of war) {
    const id = Number(r.player_id);
    wars.set(id, { war: (wars.get(id)?.war || 0) + Number(r.war || 0), kind: r.kind });
  }
  const players = [];
  for (const r of rows) {
    const id = Number(r.player_id), got = applyMove({ player_id: id }, moves, base);
    if (signed.has(id) || (got.move && !got.is_active)) continue;
    const away = isAway({ ...r, season }), article = told.get(id), found = paid.get(id) || article;
    const actual = found ? Number(found.salary_manwon) : null;
    players.push({
      player_id: id, name: r.player_name, team: got.team_id || r.team_id,
      kind: r.position ? (r.position === '투수' ? 'pit' : 'bat') : wars.get(id)?.kind ?? null,
      pay: Number(r.pay), war: Math.round((wars.get(id)?.war || 0) * 100) / 100,
      lo: away ? null : Number(r.lo), mid: away ? null : Number(r.mid), hi: away ? null : Number(r.hi), why: away ? AWAY : null,
      actual,
      source: article && Number(article.salary_manwon) === actual
        ? { title: article.source_title, date: String(article.source_date).slice(0, 10), url: article.source_url } : null,
    });
  }
  players.sort((a, b) => b.pay - a.pay || a.name.localeCompare(b.name, 'ko'));
  const known = players.filter((p) => p.actual !== null && !p.why);
  return {
    season, base_season: base, min_salary: minSalary(season),
    known: { count: known.length, inside: known.filter((p) => p.lo <= p.actual && p.actual <= p.hi).length },
    players,
  };
}

export async function salaryForecast(request, env) {
  try {
    const db = env.MYSQL;
    const cur = await db.prepare(SQL_CUR).first();
    if (!cur) return json({ season: null, base_season: null, min_salary: null, known: { count: 0, inside: 0 }, players: [] });
    const season = Number(cur.season), base = Number(cur.base_season);
    const all = async (sql, ...args) => (await db.prepare(sql).bind(...args).all()).results || [];
    const [rows, war, contracts, official, news] = await Promise.all([
      all(SQL_ROWS, season), all(SQL_WAR, base, base), all(SQL_CONTRACTS, season, season), all(SQL_OFFICIAL, season), all(SQL_NEWS, season),
    ]);
    const moves = await loadMoves(db, rows.map((r) => r.player_id));
    return json(shape({ season, base, rows, war, contracts, official, news, moves }));
  } catch (err) {
    return dbError(err);
  }
}
```

```js edit=src/index.js
<<<<
import { payValue } from './routes/payvalue.js';
====
import { payValue } from './routes/payvalue.js';
import { salaryForecast } from './routes/salaryforecast.js';
>>>>
<<<<
router.add('GET', '/stats/pay_value', payValue);
====
router.add('GET', '/stats/pay_value', payValue);
// 다음 시즌 연봉 예상. 미리 넣어 둔 예상 표에 발표된 연봉과 이적을 붙입니다.
router.add('GET', '/stats/salary_forecast', salaryForecast);
>>>>
```

- [ ] **Step 4: 계보를 다시 만들고 통과하는지 보기**

Run: `py -X utf8 scripts/build_lineage.py && node --test test/salaryforecast.test.js test/forecast.test.js test/payvalue.test.js`
Expected: 실패 0

- [ ] **Step 5: 커밋**

```bash
git add src/routes/salaryforecast.js src/index.js test/salaryforecast.test.js test/forecast.test.js dashboard_js/data/table_lineage.json
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: serve the salary forecast" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: '연봉 예상' 화면

**Files:**
- Create: `dashboard_js/js/team-stats/payforecast.js`
- Modify: `dashboard_js/js/team-stats/pay.js`, `dashboard_js/js/team-stats/page.js`, `dashboard_js/pages/team-stats.html`, `dashboard_js/css/stats.css`, `dashboard_js/data/table_lineage.json`
- Test: `test/payforecast_view.test.js`

**Interfaces:**
- Consumes: Task 3의 응답
- Produces: `TS.pay.kit = { head, small, pick, table, card }`, `TS.payForecast = { load(base, fetchImpl), html(data, st), money(v), CAVEAT }`. 주소의 보기 이름은 `view=expect`, 자료는 `S.payForecast`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```js file=test/payforecast_view.test.js
// 팀 통계 '연봉 효율' 탭의 '연봉 예상' 화면 조립(dashboard_js/js/team-stats/payforecast.js, 2026-12-31). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/cap.js', 'team-stats/pay.js', 'team-stats/payforecast.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const V = ctx.TeamStats.payForecast;
const page = ctx.TeamStats.page;

const pl = (id, name, team, kind, pay, lo, mid, hi, extra = {}) => ({ player_id: id, name, team, kind, pay, war: 1.25, lo, mid, hi, why: null, actual: null, source: null, ...extra });
const src = { title: '제목 "따옴표"', date: '2026-12-24', url: 'https://news.test/1?a=1&b=2' };
const DATA = {
  season: 2027, base_season: 2026, min_salary: 3300, known: { count: 3, inside: 1 },
  players: [
    pl(1, '<b>가</b>', 'KT', 'pit', 30500, 45300, 59400, 91000, { actual: 100000, source: src }),
    pl(2, '나', 'LG', 'bat', 9700, 9900, 12000, 15000, { actual: 9000 }),
    pl(3, '다', 'LG', 'bat', 4200, null, null, null, { why: '군 복무' }),
    pl(4, '라', 'KT', 'bat', 3000, 3300, 3300, 4200, { actual: 3300 }),
  ],
};
const st = (x = {}) => ({ view: 'expect', team: '', kind: '', term: '', sort: '', dir: '', all: false, ...x });
const body = (h) => h.slice(h.indexOf('<tbody>'));
const names = (h) => [...body(h).matchAll(/player-analytics\?id=(\d+)/g)].map((m) => Number(m[1]));

test('금액: 1억 미만은 만 단위, 그 이상은 억 단위', () => {
  assert.deepEqual([3300, 9999, 10000, 59400, 100000, null].map(V.money), ['3,300만', '9,999만', '1억', '5.9억', '10억', '-']);
});

test('처음에는 올해 연봉이 높은 순서이고, 예상으로 정렬하면 빈 값이 맨 아래입니다', () => {
  assert.deepEqual(names(V.html(DATA, st())), [1, 2, 3, 4]);
  assert.match(V.html(DATA, st()), /2027년 연봉 예상/);
  assert.deepEqual(names(V.html(DATA, st({ sort: 'diff', dir: 'asc' }))), [4, 2, 1, 3]);
  assert.deepEqual(names(V.html(DATA, st({ team: 'LG', kind: 'bat' }))), [2, 3]);
  // 다른 보기에서 고른 '다년 계약·그 밖'은 이 보기에 쓰지 않습니다.
  assert.equal(names(V.html(DATA, st({ term: 'multi' }))).length, 4);
  assert.doesNotMatch(V.html(DATA, st({ term: 'multi' })), /pv-part/);
});

test('예상 칸: 범위, 가운데 값, 군 복무', () => {
  const h = body(V.html(DATA, st()));
  assert.match(h, /<b>4\.5억~9\.1억<\/b><small class="pv-sub">가운데 5\.9억<\/small>/);
  assert.match(h, /9,900만~1\.5억/);
  assert.match(h, /-<small class="pv-sub">군 복무<\/small>/);
  assert.match(h, /&lt;b&gt;가&lt;\/b&gt;/);
  assert.doesNotMatch(h, /null|undefined|NaN/);
});

test('발표된 연봉: 범위 밖이면 알리고, 기사가 있으면 링크를 겁니다', () => {
  const h = body(V.html(DATA, st()));
  assert.equal((h.match(/예상보다 높음/g) || []).length, 1);
  assert.equal((h.match(/예상보다 낮음/g) || []).length, 1);
  assert.match(h, /href="https:\/\/news\.test\/1\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer" title="제목 &quot;따옴표&quot;">12월 24일 기사</);
});

test('표 위의 글: 발표된 선수가 없으면 그 줄을 뺍니다', () => {
  assert.match(V.html(DATA, st()), /발표된 선수는 3명이고, 그중 1명이 예상 범위에 들었습니다/);
  assert.doesNotMatch(V.html({ ...DATA, known: { count: 0, inside: 0 } }, st()), /발표된 선수는/);
});

test('휴대폰용 예상 칸이 구단 바로 다음에 하나 더 있습니다', () => {
  const h = V.html(DATA, st());
  const heads = [...h.slice(h.indexOf('<thead>'), h.indexOf('</thead>')).matchAll(/<th class="([^"]*)"/g)].map((m) => m[1]);
  assert.match(heads[heads.findIndex((c) => c.includes('ts-pteam')) + 1], /pv-phone/);
  assert.equal((body(h).match(/<td class="pv-phone/g) || []).length, 4);
  assert.equal((body(h).match(/<td class="pv-wide-col/g) || []).length, 4);
});

test('도움말: 머리글의 도움말이 모두 있고, 여섯 가지를 적습니다', () => {
  const h = V.html(DATA, st()), T = ctx.TeamStats.pay.TIPS;
  for (const [, k] of h.matchAll(/data-tip="(\w+)"/g)) assert.ok(T[k], k);
  assert.match(h, /class="fc-help" data-tip="xhelp"/);
  assert.equal((T.xhelp.html.match(/<li>/g) || []).length, 6);
  for (const w of ['WAR', '10명 중 8명', '한 번', '낮게', '미계약 FA', '고치지']) assert.ok(T.xhelp.html.includes(w), w);
});

test('주소와 자료: 이 보기는 자기 자료만 있으면 그립니다', () => {
  const q = '?tab=pay&team=KT&view=expect&kind=bat&sort=diff&dir=asc&all=1';
  assert.equal(page.toSearch(page.parseState(q)), q);
  assert.equal(page.dataReady({ tab: 'pay', view: 'expect' }, { pay: { ok: true }, payForecast: null }), false);
  assert.equal(page.dataReady({ tab: 'pay', view: 'expect' }, { pay: null, payForecast: { ok: false } }), true);
  assert.equal(page.dataReady({ tab: 'pay', view: 'next' }, { pay: null, payForecast: { ok: true } }), false);
});

test('자료 받기: 응답 모양이 다르거나 실패하면 까닭을 줍니다', async () => {
  const f = (status, b) => async (u) => ({ ok: status === 200 && u === 'b/stats/salary_forecast', status, json: async () => b });
  assert.equal((await V.load('b', f(200, DATA))).ok, true);
  assert.equal((await V.load('b', f(500, {}))).error, 'HTTP 500');
  assert.equal((await V.load('b', f(200, {}))).ok, false);
});
```

- [ ] **Step 2: 실패하는지 보기**

Run: `node --test test/payforecast_view.test.js`
Expected: FAIL(`payforecast.js`가 없음)

- [ ] **Step 3: 화면 코드 쓰기**

```js file=dashboard_js/js/team-stats/payforecast.js
/*
 * 팀 통계 '연봉 효율' 탭의 '연봉 예상'입니다(2026-12-31). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 상태·이벤트는 page.js 가 맡습니다. 표와 머리글은 pay.js 의 것을 같이 쓰므로 pay.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/salary_forecast 한 번입니다. 금액은 모두 만원입니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const { head, small, pick, table, card } = TS.pay.kit;
  const esc = s => TS.table.esc(s);

  /** 만원 → '4,200만', '5.9억', '10억'. 억으로만 적으면 3,300만과 3,400만을 가릴 수 없습니다. */
  function money(v) {
    if (v === null || v === undefined) return '-';
    if (v < 10000) return `${String(v).replace(/\B(?=(\d{3})+$)/g, ',')}만`;
    return `${(v / 10000).toFixed(1).replace(/\.0$/, '')}억`;
  }
  const range = (a, b) => (money(a) === money(b) ? money(a) : `${money(a)}~${money(b)}`);

  const HELP = [
    '지난해 연봉, 최근 두 시즌의 WAR과 출전량, 연차로 예상합니다. 연차는 신인지명 연도부터 셉니다.',
    '범위는 시험에서 10명 중 8명쯤이 든 폭입니다. 나머지 2명쯤은 범위를 벗어납니다.',
    '2025년에서 2026년으로 넘어가는 겨울 한 번의 연봉만 보고 만든 식입니다. 다른 해에도 맞는지는 아직 모릅니다.',
    '연봉이 크게 오르는 선수와 1년 뒤 FA가 되는 선수는 실제보다 낮게 나올 수 있습니다.',
    '다년 계약 선수, 미계약 FA, 외국인 선수, 지난 시즌 1군 기록이 없는 선수는 빠져 있습니다.',
    '발표된 연봉은 사람이 기사를 확인해 넣습니다. 연봉이 발표돼도 예상은 고치지 않습니다.',
  ];
  const TIPS = {
    xhelp: { html: `<b>연봉을 예상하는 방법</b><ul class="pv-help">${HELP.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` },
    xpay: { label: '지난 연봉', desc: '예상에 쓴 시즌의 연봉입니다. 계약금과 옵션은 들어 있지 않습니다.' },
    xmid: { label: '예상', desc: '다음 시즌 연봉이 들 만한 범위입니다. 작은 글씨는 범위의 가운데 값이고, 이 칸으로 정렬하면 가운데 값을 씁니다.' },
    xactual: { label: '발표된 연봉', desc: '기사나 구단 발표로 알려진 금액입니다. 예상 범위를 벗어나면 함께 적습니다.' },
  };
  // 도움말은 page.js 가 탭 이름으로 찾으므로 연봉 효율 탭의 도움말에 더합니다.
  Object.assign(TS.pay.TIPS, TIPS);
  const CAVEAT = '예상은 bstats가 계산한 값이며, 구단이나 선수가 밝힌 금액이 아닙니다. 지난 연봉은 선수 표의 연봉 칸(네이버 스포츠 선수 정보)에서 가져옵니다. WAR에는 수비가 들어 있지 않습니다.';

  function expectCell(p, cls) {
    return `<td class="${cls}">${p.why ? `-${small(p.why)}` : `<b>${range(p.lo, p.hi)}</b>${small(`가운데 ${money(p.mid)}`)}`}</td>`;
  }
  function actualCell(p) {
    if (p.actual === null) return '<td>-</td>';
    const off = p.why ? '' : p.actual > p.hi ? '예상보다 높음' : p.actual < p.lo ? '예상보다 낮음' : '';
    const s = p.source, day = s ? s.date.split('-').map(Number) : null;
    const link = s ? `<small class="pv-sub"><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">${day[1]}월 ${day[2]}일 기사</a></small>` : '';
    return `<td class="pv-one">${money(p.actual)}${off ? small(off) : ''}${link}</td>`;
  }

  function html(d, st) {
    const k = d.known;
    const lead = `<p class="ts-lead">다년 계약이 없는 선수의 ${d.season}년 연봉을 ${d.base_season}년 연봉과 최근 두 시즌 기록으로 예상한 범위입니다.`
      + `${k.count ? ` 연봉이 발표된 선수는 ${k.count}명이고, 그중 ${k.inside}명이 예상 범위에 들었습니다.` : ''}</p>`;
    // 휴대폰에서는 예상을 이름 바로 다음에 둡니다. 두 칸 가운데 하나만 보입니다(stats.css).
    const expectHead = cls => head(st, 'diff', `${d.season} 예상`, 'xmid', cls);
    const heads = `${expectHead('pv-phone')}${head(st, 'pay', `${d.base_season} 연봉`, 'xpay')}${head(st, 'war', `${d.base_season} WAR`, 'war')}`
      + `${expectHead('pv-wide-col')}<th><span class="ts-term" data-tip="xactual">발표된 연봉</span></th>`;
    return card(`${d.season}년 연봉 예상`, lead + table(pick(d.players, st), st, heads, p =>
      `${expectCell(p, 'pv-phone')}<td>${money(p.pay)}</td><td>${p.war.toFixed(1)}</td>${expectCell(p, 'pv-wide-col')}${actualCell(p)}`),
    'xhelp', '연봉을 예상하는 방법');
  }

  /** GET /stats/salary_forecast 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/salary_forecast`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || !Array.isArray(data.players) || !data.known) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, money, CAVEAT };
  TS.payForecast = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```js edit=dashboard_js/js/team-stats/pay.js
<<<<
  /** 정렬 칸입니다. 지난 시즌 평가와 계약의 앞날이 같은 이름(pay·war·diff)을 씁니다. */
  const FIELD = { last: { pay: 'pay', war: 'war', diff: 'diff' }, next: { pay: 'pay_year', war: 'war', diff: 'diff' } };
  function sortOf(st) {
    return Object.prototype.hasOwnProperty.call(FIELD.last, st.sort) ? { key: st.sort, dir: st.dir || 'desc' } : { key: 'diff', dir: 'desc' };
  }
====
  /** 정렬 칸입니다. 세 보기가 같은 이름(pay·war·diff)을 씁니다. 연봉 예상(expect, payforecast.js)의 diff 는 예상의 가운데 값입니다. */
  const FIELD = { last: { pay: 'pay', war: 'war', diff: 'diff' }, next: { pay: 'pay_year', war: 'war', diff: 'diff' }, expect: { pay: 'pay', war: 'war', diff: 'mid' } };
  function sortOf(st) {
    return Object.prototype.hasOwnProperty.call(FIELD.last, st.sort) ? { key: st.sort, dir: st.dir || 'desc' } : { key: st.view === 'expect' ? 'pay' : 'diff', dir: 'desc' };
  }
>>>>
<<<<
        && (st.view === 'next' || !st.term || r.multi === (st.term === 'multi')));
====
        && (st.view !== 'last' || !st.term || r.multi === (st.term === 'multi')));
>>>>
<<<<
part = st.team || st.kind || (st.view !== 'next' && st.term);
====
part = st.team || st.kind || (st.view === 'last' && st.term);
>>>>
<<<<
  function card(title, body) {
====
  function card(title, body, tip = 'help', label = '연봉 효율을 계산하는 방법') {
>>>>
<<<<
      + `<button type="button" class="fc-help" data-tip="help" aria-label="연봉 효율을 계산하는 방법">?</button></div></div><div class="card-body">${body}</div></div>`;
====
      + `<button type="button" class="fc-help" data-tip="${tip}" aria-label="${label}">?</button></div></div><div class="card-body">${body}</div></div>`;
>>>>
<<<<
  const api = { load, html, dotSvg, sortOf, TIPS, CAVEAT };
====
  const api = { load, html, dotSvg, sortOf, TIPS, CAVEAT, kit: { head, small, pick, table, card } };
>>>>
```

```js edit=dashboard_js/js/team-stats/page.js
<<<<
샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js, 뎁스차트 탭은 depth.js,
====
샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js(연봉 예상은 payforecast.js), 뎁스차트 탭은 depth.js,
>>>>
<<<<
      view: g('view') === 'next' ? 'next' : 'last',
====
      view: oneOf(g('view'), ['next', 'expect']) || 'last',
>>>>
<<<<
      if (s.view === 'next') p.set('view', 'next');
====
      if (s.view !== 'last') p.set('view', s.view);
>>>>
<<<<
capContracts: null, pay: null, depth: null, draft: null,
====
capContracts: null, pay: null, payForecast: null, depth: null, draft: null,
>>>>
<<<<
    if (st.tab === 'pay') {
      if (!S.pay || !S.pay.ok) S.pay = await TS.pay.load(base);
      return;
    }
====
    if (st.tab === 'pay') {
      if (st.view === 'expect') {
        if (!S.payForecast || !S.payForecast.ok) S.payForecast = await TS.payForecast.load(base);
      } else if (!S.pay || !S.pay.ok) S.pay = await TS.pay.load(base);
      return;
    }
>>>>
<<<<
    $('ts-pay-term').hidden = !pay || st.view === 'next';
====
    $('ts-pay-term').hidden = !pay || st.view !== 'last';
>>>>
<<<<
    if (st.tab === 'pay') return !!store.pay;
====
    if (st.tab === 'pay') return st.view === 'expect' ? !!store.payForecast : !!store.pay;
>>>>
<<<<
  /** 연봉 효율 탭을 그립니다. 시즌은 연봉과 WAR 이 모두 있는 가장 최근 시즌 하나입니다. */
  function renderPay() {
    const st = S.st, c = S.pay, box = $('ts-pay');
    syncTabs();
    $('caveat-note').textContent = TS.pay.CAVEAT;
    renderAlerts(c.ok ? [] : [{ kind: 'warn', text: `연봉 효율 자료를 받지 못했습니다 (${c.error}).` }]);
    if (!c.ok || !c.data.players.length) {
      box.innerHTML = c.ok ? createEmptyState('연봉 효율 자료가 없습니다.') : createErrorMessage('연봉 효율 자료를 불러오지 못했습니다.');
      return;
    }
    fillTeams(c.data.teams.map(t => t.team));
    // 표를 옆으로 민 자리는 다시 그려도 그대로 둡니다(휴대폰에서 정렬할 때).
    const old = box.querySelector('.ts-wrap'), left = old ? old.scrollLeft : 0;
    box.innerHTML = TS.pay.html(c.data, st);
====
  /** 연봉 효율 탭을 그립니다. 시즌은 고르지 않습니다. '연봉 예상'은 자료를 따로 받아, 못 받아도 다른 두 보기는 그대로입니다. */
  function renderPay() {
    const st = S.st, box = $('ts-pay'), expect = st.view === 'expect';
    const c = expect ? S.payForecast : S.pay, V = expect ? TS.payForecast : TS.pay, name = expect ? '연봉 예상' : '연봉 효율';
    syncTabs();
    $('caveat-note').textContent = V.CAVEAT;
    renderAlerts(c.ok ? [] : [{ kind: 'warn', text: `${name} 자료를 받지 못했습니다 (${c.error}).` }]);
    if (!c.ok || !c.data.players.length) {
      box.innerHTML = c.ok ? createEmptyState(`${name} 자료가 없습니다.`) : createErrorMessage(`${name} 자료를 불러오지 못했습니다.`);
      return;
    }
    fillTeams(c.data.players.map(p => p.team));
    // 표를 옆으로 민 자리는 다시 그려도 그대로 둡니다(휴대폰에서 정렬할 때).
    const old = box.querySelector('.ts-wrap'), left = old ? old.scrollLeft : 0;
    box.innerHTML = V.html(c.data, st);
>>>>
<<<<
    // 연봉 효율 탭: 보기 단추, 고르기, 구단 점, 정렬, 모두 보기입니다. 모두 받은 자료로 다시 그리기만 합니다.
    function payChange(change) {
      Object.assign(S.st, change);
      writeUrl();
====
    // 연봉 효율 탭: 보기 단추, 고르기, 구단 점, 정렬, 모두 보기입니다. 받은 자료로 다시 그리고, 고른 보기의 자료가 없으면 받습니다.
    function payChange(change) {
      Object.assign(S.st, change);
      const st = S.st, failed = st.tab === 'pay' && st.view === 'expect' && S.payForecast && !S.payForecast.ok;
      if (failed || !dataReady(st, S)) { refresh(); return; }
      writeUrl();
>>>>
```

```html edit=dashboard_js/pages/team-stats.html
<<<<
            <button type="button" class="tabbtn" data-view="next">계약의 앞날</button>
====
            <button type="button" class="tabbtn" data-view="next">계약의 앞날</button>
            <button type="button" class="tabbtn" data-view="expect">연봉 예상</button>
>>>>
<<<<
    <script src="../js/team-stats/pay.js"></script>
====
    <script src="../js/team-stats/pay.js"></script>
    <script src="../js/team-stats/payforecast.js"></script>
>>>>
```

```css edit=dashboard_js/css/stats.css
<<<<
.pv-table .pv-team, .pv-table .pv-phone { display: none; }
====
.pv-sub a { color: inherit; text-decoration: underline; }
.pv-table .pv-team, .pv-table .pv-phone { display: none; }
>>>>
<<<<
    .pv-table .pv-sub { white-space: normal; word-break: keep-all; }
====
    .pv-table .pv-sub { white-space: normal; word-break: keep-all; }
    .pv-table .pv-one .pv-sub { white-space: nowrap; }
>>>>
```

- [ ] **Step 4: 계보를 다시 만들고 통과하는지 보기**

Run: `py -X utf8 scripts/build_lineage.py && node --test test/payforecast_view.test.js test/payvalue_view.test.js test/draftmoves_page.test.js test/capcontracts_view.test.js test/salarycap_view.test.js test/depth_view.test.js`
Expected: 실패 0

- [ ] **Step 5: 커밋**

```bash
git add dashboard_js/js/team-stats/payforecast.js dashboard_js/js/team-stats/pay.js dashboard_js/js/team-stats/page.js dashboard_js/pages/team-stats.html dashboard_js/css/stats.css dashboard_js/data/table_lineage.json test/payforecast_view.test.js
git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit -m "feat: show the salary forecast on the team stats page" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: 전체 확인과 미리보기

**Files:** 저장소 파일은 문구를 고칠 때만 바꿉니다. 도구는 `C:/tmp/bstats40/`에 둡니다.

- [ ] **Step 1: 전체 테스트**

node는 `node --test`, pytest는 `C:/tmp/bstats19/final/pt.sh`처럼 여섯 묶음으로 나눠 동시에 돌립니다. Expected: 실패 0

- [ ] **Step 2: 운영 자료로 응답 만들기(읽기 전용)**

Task 1 Step 5의 예상과 운영 표에서 읽은 값을 `shape`에 넣어 응답을 만듭니다. 선수 수, 범위의 순서(낮음 ≤ 가운데 ≤ 높음), 최저 3,300만 원, 다년 계약 선수가 섞이지 않았는지 봅니다. 결과에 병역 기간이 없는지도 봅니다.

- [ ] **Step 3: 화면 확인**

`REPO=C:/tmp/b_project_weekly node C:/tmp/bstats40/shot/prev40.mjs 밝음`과 `다크`를 돌립니다. 테스트와 동시에 돌리지 않습니다. 너비는 1200, 768, 390, 360입니다.
- 페이지 넘침과 콘솔 오류가 없는지. 휴대폰에서는 표만 옆으로 밀립니다.
- 보기 단추 세 개, 정렬, 구단 고르기, 도움말, 주소가 맞는지
- 새 주소가 실패하면 이 보기에만 안내가 나오고 다른 두 보기는 그대로인지, 다시 고르면 다시 받는지
- '지난 시즌 평가'와 '계약의 앞날'이 바꾸기 전과 같은지

- [ ] **Step 4: 문구 검사**

새 문구를 번호를 붙여 한 파일로 모아 humanize-korean으로 검사합니다. 조사 검사는 `py -X utf8 C:/tmp/bstats14/josa.py all`, `josa2.py`, `josa3.py`, `josa_json.py`입니다. 고친 뒤에는 테스트와 사진을 다시 돌립니다.

- [ ] **Step 5: evan에게 보고**

미리보기 사진(바탕화면 폴더와 대화창), 문구 전후 표, 테스트 결과를 보여 줍니다. 여기서 멈추고 답을 기다립니다.

---

### Task 6: 운영 반영(단계마다 evan 허락)

- [ ] **Step 1: 배포 전 기록** `/stats/pay_value`, `/stats/salary_cap`, `/stats/cap_contracts`의 응답을 적어 둡니다. 다른 세션이 배포 중인지 ListAgents와 origin/main으로 확인합니다.
- [ ] **Step 2: 표 두 개 만들기(허락)** 두 표가 이미 있으면 멈춥니다. `migration/mysql/salary_forecast.sql`을 `mysql_proxy.json` 계정으로 돌리고 세 줄을 다시 읽어 견줍니다.
- [ ] **Step 3: 예상 넣기(허락)** 먼저 `py -X utf8 -m forecast.build_salary_forecast`로 기준과 인원을 다시 보고, 같은 명령에 `--write`를 붙입니다. 넣은 시즌은 다시 쓰지 않으므로, 그 전에 새로 발표된 다년 계약이 운영 DB에 있는지 확인합니다.
- [ ] **Step 4: push(허락)** `git fetch` 뒤 `git log origin/main..HEAD --oneline`을 다시 보고, 허락받은 커밋만 올립니다.
- [ ] **Step 5: Worker 배포(허락)** 지금 버전 ID를 `~/.bstats/notes/kbo-api-rollback-version.txt`에 적고 `npx wrangler@4 deploy`를 돌립니다. `/stats/salary_forecast`가 Task 5 Step 2의 값과 같은지, Step 1의 세 응답이 그대로인지, CPU 시간을 확인합니다.
- [ ] **Step 6: Pages 배포(허락)** 배포한 뒤 운영 화면에서 연봉 효율의 세 보기를 PC와 휴대폰 너비로 확인합니다.

되돌리기: Pages, Worker 순으로 직전 버전으로 돌린 뒤 두 표를 지웁니다. 다른 화면은 이 표를 읽지 않습니다.
