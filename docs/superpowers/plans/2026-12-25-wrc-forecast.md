# 타자 wRC+ 3년 예측 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2026년 100타석 이상 타자의 2027~2029년 wRC+ 를 80% 예측 구간과 함께 주간 작업에서 계산해 저장하고, 선수 통계와 선수 분석 화면에 보입니다.

**Architecture:** DB 를 모르는 계산 함수(`forecast/wrc_forecast.py`)를 `forecast/build_wrc_forecast.py` 가 불러 표 하나를 만듭니다. 주간 워크플로가 WAR 다음에 돌리고 기존 적재 단계가 MySQL 에 올립니다. 병역은 손으로 입력하는 표에 따로 두고, API 가 예측과 합쳐 '군 복무'와 '미필' 두 표시만 내보냅니다.

**Tech Stack:** Python 3.11(러너)·3.13(evan PC), numpy, SQLite, Cloud SQL MySQL 8.4, Cloudflare Workers, 브라우저 JS, pytest, node --test

**설계:** `docs/superpowers/specs/2026-12-25-wrc-forecast-design.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/wrc-forecast`(`docs/wrc-forecast-design` 에서 만듦)입니다. 명령은 worktree 루트에서 Git Bash 로 돌리고 Python 에는 `PYTHONUTF8=1` 을 줍니다.
- 식은 설계 3장대로이고 다시 정하지 않습니다. 예측하는 값은 화면과 같은 `wRC_half` 입니다.
- 저장 전 검사: 선수 100명 이상, 줄 수 = 선수 × 3, 값 20~220 이고 `lo < 값 < hi`, 1년 뒤 오차 26 아래. 하나라도 어긋나면 표를 바꾸지 않습니다.
- **병역:** 면제 사유와 복무 형태는 어디에도 적지 않습니다. 선수 이름이 들어간 입력 파일과 SQL 은 `~/.bstats/military/` 에만 둡니다. 저장소, 커밋 메시지, 이 문서에 선수 이름과 병역을 함께 적지 않습니다.
- **운영 DDL, 운영 DB 입력, push, 주간 워크플로 실행, Worker 배포, Pages 배포는 한 건마다 evan 허락을 받습니다.** push 직전에 origin/main 을 다시 확인하고 이 작업의 커밋만 올립니다.
- 앞 단계가 성공한 것을 확인한 뒤 다음 단계를 시작합니다. 파이프를 쓸 때는 `set -o pipefail` 을 씁니다.
- koreabaseball.com 은 코드·손 실행·웹 조사 어디서도 열지 않습니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 기록만 씁니다.
- 코드 주석과 화면 글은 한국어 '~습니다' 체이고 줄표를 쓰지 않습니다. 화면에서는 '100타석 이상 들어섰을 때'라고 적습니다('뛰었을 때'로 적지 않음). 여백은 `--sp-*` 변수만 씁니다.
- 줄 끝은 파일마다 그대로 둡니다(작업 폴더 CRLF, 저장소 LF). `sed -i` 를 쓰지 않습니다.
- 커밋 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` 을 붙입니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `forecast/wrc_forecast.py` | 설계 3장의 식 |
| `forecast/build_wrc_forecast.py` | 표 읽기, 검사, 저장 |
| `scripts/military/entry.py` | 병역 입력 검사와 SQL 만들기 |
| `migration/mysql/wrc_forecast.sql` | 표 두 개의 DDL 과 되돌리기 |
| `.github/workflows/weekly.yml` | (고침) 'wRC+ 예측 계산' 단계와 '예측 판정' |
| `src/routes/forecast.js` | `GET /stats/forecast`, `GET /players/:id/forecast` |
| `dashboard_js/js/stats/forecast.js` | 선수 통계 '예측' 보기의 칸과 문구 |
| `dashboard_js/js/player-analytics/forecast.js` | 예측 카드의 그래프와 문구 |

## 미리 확인한 것

이 계획의 코드는 2026-12-25 에 저장소 밖 사본에서 먼저 돌려 봤습니다. 작업마다 커밋을 나눠 쌓으면서 그 단계의 테스트가 통과하는지 봤고, 마지막에 전체 테스트(JS 658개, Python 1,164개 통과·2개 건너뜀)가 통과했습니다.

- 실제 자료로 155명 465줄이 나왔습니다. 계산은 1초가 안 걸리고, 시험 때의 계산과 가장 큰 차이는 0.05점(반올림)입니다.
- 80% 예측 구간은 앞선 해의 오차로 폭을 정해 다음 해에 대 보니 79~81%가 들었습니다.
- 화면은 운영 API 를 읽는 미리보기로 밝은 화면, 다크 화면, 휴대폰 폭을 봤습니다. 화면 오류와 가로 넘침은 없었습니다. evan 이 미리보기를 보고 고쳐 달라고 한 것(여백, 비슷했던 타자의 링크와 wRC+, 긴 설명을 도움말로)도 들어 있습니다.
- 병역 표는 공개되는 길이 없습니다. 주간 작업은 표를 첨부 파일로 올리지 않고, 데이터 탐색과 빅쿼리 복사에서 뺐습니다.

아직 돌려 보지 않은 것은 운영 DDL, 병역 입력(`military.py` 의 검사와 `--apply`), 주간 워크플로, Worker·Pages 배포, `after.py` 입니다.

---

### Task 0: 브랜치

- [ ] **Step 1: 확인하고 브랜치 만들기**

```bash
git fetch origin && git status --short && git log --oneline origin/main..HEAD
git switch -c feat/wrc-forecast
```

Expected: `status` 는 비어 있고 앞선 커밋은 모두 `docs(forecast)` 입니다. origin/main 이 `50f4508` 이 아니면 새 커밋이 이 계획의 파일을 바꿨는지 먼저 봅니다.

### Task 1: 식(DB 를 모르는 계산)

**Files:**
- Create: `forecast/wrc_forecast.py`
- Test: `tests/test_wrc_forecast.py`

**Interfaces:**
- Produces: `Bat(pa, wrc, k, bb, iso, babip)`, `Row(player_id, season, wrc_plus, lo, hi, m_marcel, m_similar, m_ridge, wpa, comps)`, `born_year(생일) -> int`, `forecast(stats, born, gaps, base, skip=()) -> (Row 목록, [1·2·3년 뒤 RMSE])`. `stats` 는 `{(선수, 시즌): Bat}`, `gaps` 는 `{(선수, 시즌)}` 입니다.

설계 3장의 식입니다. 표를 읽지 않으므로 테스트가 손계산과 바로 견줍니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`tests/test_wrc_forecast.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""타자 wRC+ 예측 식입니다(2026-12-25). 선수와 기록은 지어낸 것이고, 답은 손으로 계산했습니다."""
import numpy as np
import pytest

from forecast import wrc_forecast as wf


def bat(pa=500, wrc=100, k=.2, bb=.1, iso=.15, babip=.3):
    return wf.Bat(pa, wrc, k, bb, iso, babip)


def league(last=2026, n=130, seed=1):
    """2008년부터 해마다 뛰는 가상 리그입니다."""
    rng = np.random.default_rng(seed)
    stats, born = {}, {}
    for p in range(1, n + 1):
        born[p], talent = 1975 + p % 25, rng.normal(100, 20)
        for y in range(2008, last + 1):
            stats[(p, y)] = bat(int(rng.integers(110, 600)), talent + rng.normal(0, 20), rng.uniform(.1, .3),
                                rng.uniform(.05, .15), rng.uniform(.05, .25), rng.uniform(.25, .38))
    return stats, born


def test_7월_이후_생일은_한_살_어리게_셉니다():
    assert [wf.born_year(b) for b in (19950630, 19950701, "20031002")] == [1995, 1996, 2004]


def test_최근_성적은_가중_평균을_100_쪽으로_당깁니다():
    stats = {(1, 2026): bat(600, 150), (1, 2025): bat(300, 120)}
    # (5×600×150 + 4×300×120 + 1200×100) ÷ (3000 + 1200 + 1200) = 714000 ÷ 5400
    m, wpa = wf.recent(stats, set(), 1, 2026)
    assert (m, wpa) == (pytest.approx(714000 / 5400), 4200)


def test_복무로_빠진_시즌만_건너뜁니다():
    stats = {(1, 2026): bat(100, 100), (1, 2023): bat(500, 140)}
    # 복무 2024~2025: 2023 은 두 번째 시즌이라 가중치 4 입니다.
    assert wf.recent(stats, {(1, 2024), (1, 2025)}, 1, 2026)[1] == 5 * 100 + 4 * 500
    # 부상이나 2군으로 빈 해는 자리를 차지합니다. 2023 은 네 번째라 가중치 2 입니다.
    assert wf.recent(stats, set(), 1, 2026)[1] == 5 * 100 + 2 * 500


def test_나이_계수():
    assert wf.age_factor([24, 29, 34]) == pytest.approx([1.03, 1, .985])


def test_릿지_손계산():
    # 표준화하면 Z = -1, 1 이고 기울기는 2 ÷ (2 + 벌점 2) = 0.5 입니다. 새 값 4 는 Z = 3 이라 1 + 1.5 입니다.
    X, y = np.array([[0.], [2.]]), np.array([0., 2.])
    assert wf.ridge(X, y, np.ones(2), np.array([[4.]]), penalty=2) == pytest.approx([2.5])


def test_릿지_가중치는_같은_줄을_여러_번_넣은_것과_같습니다():
    rng = np.random.default_rng(3)
    X, y, new = rng.normal(size=(20, 3)), rng.normal(size=20), rng.normal(size=(4, 3))
    X = (X - X.mean(0)) / X.std(0)
    w = np.array([1., 2.] * 10)
    again = np.repeat(np.arange(20), w.astype(int))
    mean, sd = X[again].mean(0), X[again].std(0)
    A, Z = (X[again] - mean), (new - mean)
    beta = np.linalg.solve(A.T @ A + 20 * np.eye(3), A.T @ (y[again] - y[again].mean()))
    assert sd.min() > 0
    assert wf.ridge(X, y, w, new) == pytest.approx(y[again].mean() + Z @ beta)


def test_비슷한_선수는_가까울수록_크게_셉니다():
    # 한 칸짜리(최근 성적, 두 배)입니다. 표준편차 1 이라 거리는 0 과 4 입니다.
    S, change = np.array([[100.], [102.]]), np.array([10., -10.])
    moved, near = wf.similar(S, change, np.array([[100.]]))
    a, b = 1 / .3, 1 / 4.3
    assert moved == pytest.approx([(10 * a - 10 * b) / (a + b)])
    assert list(near[0]) == [0, 1]


def test_학습_줄은_결과_시즌이_마지막_시즌을_넘지_않습니다():
    stats, born = league(last=2016, n=12)
    for h in wf.HORIZONS:
        rows = wf.training(stats, born, 2014, h)
        assert max(y + h for _, y in rows) == 2014 and min(y for _, y in rows) == 2008


def test_뒤_시즌_기록은_과거_예측을_바꾸지_않습니다():
    stats, born = league(last=2020, n=40)
    before = wf.backtest({k: v for k, v in stats.items() if k[1] <= 2018}, born, set(), 2018, 1)
    after = wf.backtest(stats, born, set(), 2018, 1)
    assert before[0] == pytest.approx(after[0])


def test_100타석_미만은_대상도_학습_자료도_아닙니다():
    stats = {(1, 2025): bat(99), (1, 2026): bat(500), (2, 2025): bat(100), (2, 2026): bat(100),
             (3, 2025): bat(500), (3, 2026): bat(99)}
    assert wf.pairs(stats, {1: 1995, 2: 1995, 3: 1995}, 2025, 1) == [(2, 2025)]
    assert wf.players_of(stats, {1: 1995}, 2026) == [1]


def test_먼_해의_폭은_앞_해보다_좁지_않습니다():
    def tests(widths):
        return (np.array([float(w) for w in widths for _ in range(10)]), np.repeat([1000, 3000, 6000], 10))
    got = wf.half_widths([tests((36, 31, 28)), tests((34, 31, 30)), tests((35, 33, 29))])
    assert got == [[36, 31, 28], [36, 31, 30], [36, 33, 30]]


def test_비슷했던_타자는_본인을_빼고_한_번씩만_다섯_명입니다():
    train = [(1, 2010), (2, 2010), (2, 2011), (3, 2012), (4, 2013), (5, 2014), (6, 2015), (7, 2016)]
    assert wf.comps_of(train, range(8), 1) == [[2, 2010], [3, 2012], [4, 2013], [5, 2014], [6, 2015]]


def test_예측은_세_방법의_평균이고_선수마다_세_줄입니다():
    stats, born = league()
    rows, rmse = wf.forecast(stats, born, set(), 2026, skip={7})
    assert len(rows) == 129 * 3 and 7 not in {r.player_id for r in rows}
    assert {r.season for r in rows} == {2027, 2028, 2029}
    for r in rows:
        assert r.wrc_plus == pytest.approx((r.m_marcel + r.m_similar + r.m_ridge) / 3, abs=.11)
        assert r.hi - r.wrc_plus == pytest.approx(r.wrc_plus - r.lo, abs=.11)
        assert len(r.comps) == 5 and r.player_id not in [p for p, _ in r.comps]
    assert len(rmse) == 3 and all(10 < x < 40 for x in rmse)
````

- [ ] **Step 2: 실패하는지 보기**

Run: `py -m pytest -q tests/test_wrc_forecast.py`
Expected: FAIL. ModuleNotFoundError: No module named 'forecast'

- [ ] **Step 3: 구현**

`forecast/wrc_forecast.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""타자 wRC+ 1~3년 뒤 예측 식입니다. DB 를 모르는 계산 함수만 둡니다.

설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md 3장

예측은 세 방법의 평균입니다. 세 방법 모두 최근 5년 성적 평균(recent)에서 출발합니다.
  Marcel      나이 계수를 곱합니다.
  비슷한 선수  나이·삼진율·볼넷율·순장타율·최근 성적이 비슷한 과거 시즌 30개가 h년 뒤
              얼마나 달라졌는지 평균해 더합니다.
  나이 회귀    릿지 회귀입니다. 주간 작업에 scikit-learn 이 없어 numpy 로 풉니다.

자료 모양
  stats  {(선수, 시즌): Bat}            한 시즌 기록
  born   {선수: 야구 나이의 태어난 해}   7월 이후 생일이면 태어난 해 + 1
  gaps   {(선수, 시즌)}                 군 복무로 빠진 시즌. 최근 성적을 셀 때 건너뜁니다
"""
from collections import namedtuple

import numpy as np

Bat = namedtuple("Bat", "pa wrc k bb iso babip")
Row = namedtuple("Row", "player_id season wrc_plus lo hi m_marcel m_similar m_ridge wpa comps")

FIRST_SEASON = 2008   # 학습에 쓰는 첫 시즌(문자중계 시작)
FIRST_TEST = 2014     # 과거를 예측해 오차를 재는 첫 시즌
MIN_PA = 100
HORIZONS = (1, 2, 3)

WEIGHTS = (5, 4, 3, 2, 1)
REGRESS_PA = 1200     # 리그 평균(100)으로 당기는 힘
LOOKBACK = 9          # 빈 시즌을 건너뛰며 거슬러 보는 최대 햇수
PEAK_AGE = 29
NEIGHBORS = 30
RIDGE = 20.0
COMPS = 5

TIER_EDGES = (2500, 5000)   # 범위 폭을 나누는 가중 타석
COVER = 0.8                 # 10번 중 8번


def born_year(birthday):
    """19950702 → 1996. 한 시즌의 나이는 시즌 − 이 값입니다."""
    s = str(birthday)
    return int(s[:4]) + (int(s[4:6]) >= 7)


def recent_seasons(gaps, player, season):
    """최근 5년으로 셀 시즌입니다. 복무로 빠진 시즌만 건너뜁니다."""
    years = [y for y in range(season, season - LOOKBACK, -1) if (player, y) not in gaps]
    return years[:len(WEIGHTS)]


def recent(stats, gaps, player, season):
    """(최근 성적 평균 m, 가중 타석)입니다. 기록이 없는 시즌은 0 타석으로 셉니다."""
    total = weight = 0.0
    for w, y in zip(WEIGHTS, recent_seasons(gaps, player, season)):
        b = stats.get((player, y))
        if b:
            total += w * b.pa * b.wrc
            weight += w * b.pa
    return (total + REGRESS_PA * 100) / (weight + REGRESS_PA), weight


def age_factor(age):
    age = np.asarray(age, float)
    return np.where(age < PEAK_AGE, 1 + .006 * (PEAK_AGE - age), 1 + .003 * (PEAK_AGE - age))


def ridge(X, y, w, X_new, penalty=RIDGE):
    """칸을 표준화한 뒤 푸는 가중 릿지입니다. 절편에는 벌점을 주지 않습니다."""
    mean, sd = X.mean(0), X.std(0)
    sd = np.where(sd == 0, 1, sd)
    Z, Z_new = (X - mean) / sd, (X_new - mean) / sd
    center, y_mean = np.average(Z, axis=0, weights=w), np.average(y, weights=w)
    A = Z - center
    beta = np.linalg.solve(A.T @ (A * w[:, None]) + penalty * np.eye(X.shape[1]), A.T @ (w * (y - y_mean)))
    return y_mean + (Z_new - center) @ beta


def similar(S, change, S_new):
    """비슷한 과거 시즌의 (평균 변화, 가까운 순서의 줄 번호)입니다. 마지막 칸(최근 성적)은 두 배로 셉니다."""
    sd = S.std(0)
    sd = np.where(sd == 0, 1, sd)
    scale = np.ones(S.shape[1])
    scale[-1] = 2
    moved, near = [], []
    for s in S_new:
        d = np.sqrt((((S - s) / sd * scale) ** 2).sum(1))
        order = np.argsort(d, kind="stable")[:NEIGHBORS]
        moved.append(np.average(change[order], weights=1 / (d[order] + .3)))
        near.append(order)
    return np.array(moved), near


def players_of(stats, born, season):
    """그 시즌 100타석 이상이고 생일을 아는 선수입니다. 순서를 고정해 결과가 늘 같습니다."""
    return sorted(p for p, y in stats if y == season and stats[(p, y)].pa >= MIN_PA and p in born)


def pairs(stats, born, season, h):
    """season 과 h년 뒤에 모두 100타석 이상인 (선수, 시즌)입니다."""
    return [(p, season) for p in players_of(stats, born, season)
            if (p, season + h) in stats and stats[(p, season + h)].pa >= MIN_PA]


def training(stats, born, last, h):
    """last 시즌까지의 자료만으로 만든 학습 줄입니다. 결과 시즌(+h)도 last 를 넘지 않습니다."""
    return [k for y in range(FIRST_SEASON, last - h + 1) for k in pairs(stats, born, y, h)]


def predict(stats, born, gaps, train, targets, h):
    """targets 마다 h년 뒤를 예측합니다. (Marcel, 비슷한 선수, 회귀, 비슷한 줄 번호)를 돌려줍니다."""
    def inputs(rows):
        m = np.array([recent(stats, gaps, p, y)[0] for p, y in rows])
        age = np.array([y + h - born[p] for p, y in rows], float)
        b = [stats[k] for k in rows]
        shape = np.array([[x.k, x.bb, x.iso] for x in b])
        rest = np.array([[x.babip, x.wrc, x.pa] for x in b])
        return m, age, np.c_[age, shape, m], np.c_[m, age, age * age, shape, rest]

    m, _, S, X = inputs(train)
    m_new, age_new, S_new, X_new = inputs(targets)
    y = np.array([stats[(p, s + h)].wrc for p, s in train])
    w = np.array([stats[(p, s + h)].pa for p, s in train], float)
    moved, near = similar(S, y - m, S_new)
    return m_new * age_factor(age_new), m_new + moved, ridge(X, y, w, X_new), near


def backtest(stats, born, gaps, base, h):
    """해마다 그 전 자료만으로 예측한 (오차, 가중 타석)입니다."""
    err, wpa = [], []
    for year in range(FIRST_TEST, base + 1):
        targets = pairs(stats, born, year - h, h)
        train = training(stats, born, year - 1, h)
        if not targets or not train:
            continue
        a, b, c, _ = predict(stats, born, gaps, train, targets, h)
        err.extend((a + b + c) / 3 - np.array([stats[(p, year)].wrc for p, _ in targets]))
        wpa.extend(recent(stats, gaps, p, y)[1] for p, y in targets)
    return np.array(err), np.array(wpa)


def tier(wpa):
    return np.digitize(wpa, TIER_EDGES)


def half_widths(tests):
    """[h별 (오차, 가중 타석)] → [h별 [묶음별 폭]]. 먼 해의 폭이 앞 해보다 좁으면 앞 해의 폭을 씁니다."""
    out = []
    for err, wpa in tests:
        group = tier(wpa)
        now = [float(np.quantile(np.abs(err[group == g]), COVER)) for g in range(len(TIER_EDGES) + 1)]
        out.append([max(a, b) for a, b in zip(now, out[-1])] if out else now)
    return out


def comps_of(train, near, player):
    """가장 비슷했던 다른 타자 다섯 명의 [선수, 시즌]입니다. 같은 선수는 가장 가까운 시즌만 씁니다."""
    out, seen = [], {player}
    for i in near:
        p, y = train[i]
        if p not in seen:
            seen.add(p)
            out.append([p, y])
    return out[:COMPS]


def forecast(stats, born, gaps, base, skip=()):
    """base 시즌 100타석 이상 타자의 1~3년 뒤 예측입니다. (줄 목록, h별 오차 RMSE)를 돌려줍니다."""
    targets = [(p, base) for p in players_of(stats, born, base) if p not in skip]
    tests = [backtest(stats, born, gaps, base, h) for h in HORIZONS]
    widths = half_widths(tests)
    wpa = [recent(stats, gaps, p, base)[1] for p, _ in targets]
    rows, comps = [], {}
    for h, width in zip(HORIZONS, widths):
        train = training(stats, born, base, h)
        a, b, c, near = predict(stats, born, gaps, train, targets, h)
        for i, (p, _) in enumerate(targets):
            if h == HORIZONS[0]:
                comps[p] = comps_of(train, near[i], p)
            v, half = (a[i] + b[i] + c[i]) / 3, width[tier(wpa[i])]
            rows.append(Row(p, base + h, *(round(float(x), 1) for x in (v, v - half, v + half, a[i], b[i], c[i])),
                            int(wpa[i]), comps[p]))
    return rows, [float(np.sqrt(np.mean(e ** 2))) for e, _ in tests]
````

- [ ] **Step 4: 통과하는지 보기**

Run: `py -m pytest -q tests/test_wrc_forecast.py`
Expected: 13 passed

- [ ] **Step 5: Commit**

```bash
git add forecast/wrc_forecast.py tests/test_wrc_forecast.py
git commit -m "feat(forecast): wRC+ forecast formulas" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: 읽기, 검사, 저장

**Files:**
- Create: `forecast/build_wrc_forecast.py`
- Test: `tests/test_build_wrc_forecast.py`

**Interfaces:**
- Consumes: Task 1 의 `Bat`, `Row`, `born_year`, `forecast`.
- Produces: `build_wrc_forecast.COLS`, `base_season(con, today=None)`, `check(rows, rmse) -> 문제 목록`, `main(argv, today=None) -> 0|1`, SQLite 표 `batter_wrc_forecast`.

마지막 시즌은 11월부터 그해로 넘어갑니다. 검사에 걸리면 표를 바꾸지 않고 1 로 끝냅니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`tests/test_build_wrc_forecast.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""예측 표 만들기입니다(2026-12-25). 읽기, 마지막 시즌, 저장 전 검사, 저장을 봅니다. 자료는 지어낸 것입니다."""
import json
import re
import sqlite3
from pathlib import Path

import pytest

from forecast import build_wrc_forecast as b
from tests.test_wrc_forecast import league

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def db(tmp_path, monkeypatch):
    path = tmp_path / "kbo.db"
    con = sqlite3.connect(path)
    con.executescript("""
        CREATE TABLE players (player_id INTEGER, birthday INTEGER);
        CREATE TABLE wrc_plus_comparison (batter_ID INTEGER, season INTEGER, PA INTEGER, wRC_half REAL, wRC_weighted REAL);
        CREATE TABLE kbo_official_batter_stats (player_id INTEGER, season INTEGER, plate_appearance INTEGER,
            at_bat INTEGER, single INTEGER, double INTEGER, triple INTEGER, home_run INTEGER, base_on_balls INTEGER,
            strikeout INTEGER, sacrifice_fly INTEGER);
        CREATE TABLE player_military (player_id INTEGER, status TEXT, out_from INTEGER, out_to INTEGER);
        CREATE TABLE player_moves (player_id INTEGER, to_team TEXT, season INTEGER);""")
    stats, born = league()
    con.executemany("INSERT INTO players VALUES (?,?)", [(p, y * 10000 + 315) for p, y in born.items()])
    con.executemany("INSERT INTO wrc_plus_comparison VALUES (?,?,?,?,-1)", [(p, y, x.pa, x.wrc) for (p, y), x in stats.items()])
    con.executemany("INSERT INTO kbo_official_batter_stats VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    [(p, y, x.pa, x.pa - 40, x.pa // 4, x.pa // 25, 1, x.pa // 40, 35, int(x.k * x.pa), 3)
                     for (p, y), x in stats.items()])
    con.commit()
    monkeypatch.setattr(b, "DB", str(path))
    yield con
    con.close()


def saved(con):
    return con.execute("SELECT season, player_id, base_season, wrc_plus, lo, hi, comps FROM batter_wrc_forecast "
                       "ORDER BY season, player_id").fetchall()


def test_계산해서_저장합니다(db):
    assert b.main(["--write"], today="2026-12-25") == 0
    rows = saved(db)
    assert len(rows) == 130 * 3 and {r[0] for r in rows} == {2027, 2028, 2029} and {r[2] for r in rows} == {2026}
    comps = json.loads(rows[0][6])
    assert len(comps) == 5 and all(len(c) == 2 for c in comps)
    assert b.main(["--write"], today="2026-12-25") == 0
    assert saved(db) == rows, "같은 자료로 다시 돌리면 같은 표가 나와야 합니다"


def test_write_가_없으면_표를_만들지_않습니다(db):
    assert b.main([], today="2026-12-25") == 0
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name = 'batter_wrc_forecast'").fetchone()


def test_시즌_중에는_지난_시즌_예측이_그대로입니다(db):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    # 2027 시즌이 한창이라 기록이 쌓여도 마지막 시즌은 2026 입니다.
    db.executemany("INSERT INTO wrc_plus_comparison VALUES (?,2027,400,180,180)", [(p,) for p in range(1, 131)])
    db.commit()
    assert b.main(["--write"], today="2027-10-31") == 0
    assert saved(db) == before
    assert b.base_season(db, "2027-11-01") == 2027


def test_수집이_멈춘_해는_마지막_시즌이_되지_않습니다(db):
    db.execute("INSERT INTO wrc_plus_comparison VALUES (1, 2027, 120, 100, 100)")
    assert b.base_season(db, "2027-12-01") == 2026


def test_읽기_화면과_같은_wRC_와_복무_시즌을_씁니다(db):
    db.execute("INSERT INTO player_military VALUES (1, '완료', 2019, 2020), (2, '미필', NULL, NULL)")
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027), (4, '해외', 2027), (5, 'LG', 2027), (6, '은퇴', 2026), (NULL, '은퇴', 2027)")
    stats, born, gaps, gone = b.load(db, 2026)
    assert min(x.wrc for x in stats.values()) > 0, "wRC_weighted(-1)를 읽었습니다"
    assert gaps == {(1, 2019), (1, 2020)} and gone == {3, 4}
    pa = stats[(1, 2026)].pa
    x = stats[(1, 2026)]
    assert x.bb == pytest.approx(35 / pa)
    assert x.iso == pytest.approx((pa // 25 + 2 + 3 * (pa // 40)) / (pa - 40))
    assert max(y for _, y in b.load(db, 2025)[0]) == 2025


def test_은퇴한_선수는_예측하지_않습니다(db):
    db.execute("INSERT INTO player_moves VALUES (3, '은퇴', 2027)")
    db.commit()
    assert b.main(["--write"], today="2026-12-25") == 0
    assert 3 not in {r[1] for r in saved(db)} and len(saved(db)) == 129 * 3


@pytest.mark.parametrize("name,value,word", [("MIN_PLAYERS", 1000, "선수가"), ("MAX_RMSE", 1, "오차"), ("HIGH", 60, "이상합니다")])
def test_검사에_걸리면_옛_표가_남습니다(db, monkeypatch, capsys, name, value, word):
    b.main(["--write"], today="2026-12-25")
    before = saved(db)
    db.execute("UPDATE wrc_plus_comparison SET wRC_half = wRC_half + 5")
    db.commit()
    monkeypatch.setattr(b, name, value)
    assert b.main(["--write"], today="2026-12-25") == 1
    assert word in capsys.readouterr().out and saved(db) == before


def test_검사는_빠진_줄과_빈_값을_잡습니다():
    stats, born = league()
    rows, rmse = b.wf.forecast(stats, born, set(), 2026)
    assert b.check(rows, rmse) == []
    assert "줄 수" in b.check(rows[1:], rmse)[0]
    nan = float("nan")
    assert "이상합니다" in b.check([rows[0]._replace(wrc_plus=nan)] + rows[1:], rmse)[0]
    assert "오차" in b.check(rows, [nan, 20, 20])[0]


def test_마지막_시즌을_코드에_박지_않습니다():
    for name in ("wrc_forecast.py", "build_wrc_forecast.py"):
        src = (ROOT / "forecast" / name).read_text(encoding="utf-8")
        code = "\n".join(x.split("#", 1)[0] for x in src.splitlines())
        assert not re.search(r"\b202[6-9]\b", re.sub(r'""".*?"""', "", code, flags=re.S)), name
````

- [ ] **Step 2: 실패하는지 보기**

Run: `py -m pytest -q tests/test_wrc_forecast.py tests/test_build_wrc_forecast.py`
Expected: FAIL. `build_wrc_forecast` 를 불러오지 못해 실패

- [ ] **Step 3: 구현**

`forecast/build_wrc_forecast.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""타자 wRC+ 3년 예측 표(batter_wrc_forecast)를 만듭니다.

주간 작업에서 wRC+ 다음에 돕니다. 식은 forecast/wrc_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md

    py forecast/build_wrc_forecast.py            # 미리보기
    py forecast/build_wrc_forecast.py --write    # 반영

계산이 실패하거나 검사(check)를 통과하지 못하면 아무것도 쓰지 않고 1 로 끝냅니다.
"""
import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for _p in (ROOT, ROOT / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from forecast import wrc_forecast as wf  # noqa: E402
from kbo_season import _as_date  # noqa: E402

DB = os.environ.get("KBO_DB") or str(ROOT / "database" / "kbo_stats.db")

# 정규시즌은 가장 늦어도 10월 31일에 끝났습니다(2020·2021). 11월부터 그해를 끝난 시즌으로 봅니다.
SEASON_OVER_MONTH = 11
# 수집이 멈춘 해를 마지막 시즌으로 쓰지 않으려고, 리그 타석이 앞 시즌의 90% 는 있어야 합니다.
MIN_SEASON_SHARE = 0.9

# 저장 전 검사 기준입니다(설계 6장).
MIN_PLAYERS = 100
LOW, HIGH = 20, 220
MAX_RMSE = 26

COLS = ("season", "player_id", "base_season", "wrc_plus", "lo", "hi",
        "m_marcel", "m_similar", "m_ridge", "wpa", "comps")
DDL = """CREATE TABLE IF NOT EXISTS batter_wrc_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL,
    wrc_plus REAL NOT NULL, lo REAL NOT NULL, hi REAL NOT NULL,
    m_marcel REAL NOT NULL, m_similar REAL NOT NULL, m_ridge REAL NOT NULL,
    wpa INTEGER NOT NULL, comps TEXT NOT NULL, PRIMARY KEY (season, player_id))"""


def base_season(con, today=None):
    """예측의 출발점인 마지막 시즌입니다. 끝난 정규시즌 가운데 기록이 다 있는 가장 최근 해입니다."""
    d = _as_date(today)
    over = d.year if d.month >= SEASON_OVER_MONTH else d.year - 1
    pa = dict(con.execute("SELECT season, SUM(PA) FROM wrc_plus_comparison GROUP BY season"))
    for y in sorted((y for y in pa if y <= over), reverse=True):
        if y - 1 not in pa or pa[y] >= MIN_SEASON_SHARE * pa[y - 1]:
            return y
    raise SystemExit("wrc_plus_comparison 에 끝난 시즌이 없습니다")


def load(con, base):
    """(기록, 태어난 해, 복무로 빠진 시즌, 뺄 선수)를 읽습니다. base 뒤 시즌의 기록은 읽지 않습니다."""
    # wRC+ 는 선수 통계·선수 분석 화면과 같은 값(홈구장 절반 보정, wRC_half)입니다.
    wrc = {(int(p), int(y)): (int(pa), float(v)) for p, y, pa, v in con.execute(
        "SELECT batter_ID, season, PA, wRC_half FROM wrc_plus_comparison "
        "WHERE season BETWEEN ? AND ? AND wRC_half IS NOT NULL", (wf.FIRST_SEASON, base))}
    stats = {}
    for r in con.execute(
            "SELECT player_id, season, plate_appearance, at_bat, single, double, triple, home_run, base_on_balls, "
            "strikeout, sacrifice_fly FROM kbo_official_batter_stats WHERE season BETWEEN ? AND ?",
            (wf.FIRST_SEASON, base)):
        key = (int(r[0]), int(r[1]))
        # single 칸은 1루타가 아니라 안타 전부입니다.
        tpa, ab, h, d2, d3, hr, bb, so, sf = (x or 0 for x in r[2:])
        if key not in wrc or not tpa:
            continue
        ab = max(ab, 1)
        stats[key] = wf.Bat(*wrc[key], so / tpa, bb / tpa, (d2 + 2 * d3 + 3 * hr) / ab,
                            (h - hr) / max(ab - so - hr + sf, 1))
    born = {int(p): wf.born_year(b) for p, b in con.execute("SELECT player_id, birthday FROM players") if b}
    gaps = {(int(p), y) for p, a, b in con.execute(
        "SELECT player_id, out_from, out_to FROM player_military WHERE out_from IS NOT NULL")
        for y in range(int(a), int(b) + 1)}
    gone = {int(p) for p, in con.execute(
        "SELECT player_id FROM player_moves WHERE to_team IN ('은퇴', '해외') AND season > ? "
        "AND player_id IS NOT NULL", (base,))}
    return stats, born, gaps, gone


def check(rows, rmse):
    """저장해도 되는지 봅니다. 문제가 없으면 빈 목록입니다."""
    bad = []
    players = {r.player_id for r in rows}
    if len(players) < MIN_PLAYERS:
        bad.append("예측한 선수가 %d명입니다(%d명 이상이어야 함)" % (len(players), MIN_PLAYERS))
    if len({(r.player_id, r.season) for r in rows}) != len(rows) or len(rows) != len(players) * len(wf.HORIZONS):
        bad.append("줄 수 %d 이 선수 %d명 × %d 과 다릅니다" % (len(rows), len(players), len(wf.HORIZONS)))
    for r in rows:
        if not (LOW <= r.wrc_plus <= HIGH and r.lo < r.wrc_plus < r.hi):
            bad.append("값이 이상합니다: 선수 %s, %s년, %s (%s~%s)" % (r.player_id, r.season, r.wrc_plus, r.lo, r.hi))
    if not rmse[0] < MAX_RMSE:
        bad.append("1년 뒤 오차가 %.2f 입니다(%d 아래여야 함)" % (rmse[0], MAX_RMSE))
    return bad


def write(con, rows, base):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(DDL)
        con.execute("DELETE FROM batter_wrc_forecast")
        con.executemany("INSERT INTO batter_wrc_forecast (%s) VALUES (%s)" % (", ".join(COLS), ", ".join("?" * len(COLS))),
                        [(r.season, r.player_id, base, r.wrc_plus, r.lo, r.hi, r.m_marcel, r.m_similar, r.m_ridge,
                          r.wpa, json.dumps(r.comps)) for r in rows])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return len(rows)


def main(argv, today=None):
    con = sqlite3.connect(DB)
    try:
        base = base_season(con, today)
        stats, born, gaps, gone = load(con, base)
        rows, rmse = wf.forecast(stats, born, gaps, base, gone)
        print("마지막 시즌 %d, 예측 %d줄, 복무로 빠진 시즌 %d개, 은퇴·해외 %d명 제외" % (base, len(rows), len(gaps), len(gone)))
        print("과거 예측 오차(RMSE) " + ", ".join("%d년 뒤 %.2f" % x for x in zip(wf.HORIZONS, rmse)))
        for r in sorted((r for r in rows if r.season == base + 1), key=lambda r: -r.wrc_plus)[:5]:
            print("  %d %.1f (%.1f~%.1f)" % (r.player_id, r.wrc_plus, r.lo, r.hi))
        bad = check(rows, rmse)
        if bad:
            print("\n검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
            return 1
        if "--write" not in argv:
            print("\n[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            return 0
        print("\n반영 완료: %d줄" % write(con, rows, base))
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
````

- [ ] **Step 4: 통과하는지 보기**

Run: `py -m pytest -q tests/test_wrc_forecast.py tests/test_build_wrc_forecast.py`
Expected: 24 passed

- [ ] **Step 5: Commit**

```bash
git add forecast/build_wrc_forecast.py tests/test_build_wrc_forecast.py
git commit -m "feat(forecast): load, check and store forecasts" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: 병역 입력 검사

**Files:**
- Create: `scripts/military/__init__.py`, `scripts/military/entry.py`
- Test: `tests/test_military_entry.py`

**Interfaces:**
- Consumes: `scripts.contracts.entry` 의 `Bad`, `sql_value`, `scripts.contracts.news.is_kbo`.
- Produces: `scripts.military.entry` 의 `COLS`, `make_rows(entries, known) -> 줄 목록`, `statements(rows) -> [DELETE, INSERT]`.

입력 JSON 을 검사해 SQL 파일만 만듭니다. DB 에 쓰지 않습니다. 테스트의 이름은 지어낸 것입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`tests/test_military_entry.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""병역 입력 검사입니다(2026-12-25). 이름과 기사는 지어낸 것입니다."""
import json

import pytest

from scripts.contracts.entry import Bad
from scripts.military import entry as m

KNOWN = {"names": {"90001": "홍길동", "90002": "임꺽정"}, "pa": {"90001:2020": 19, "90001:2021": 0, "90001:2023": 300}}
SOURCE = {"title": "홍길동 전역 '복귀'", "url": "https://news.example.com/1", "date": "2021-09-20"}


def one(**kw):
    e = {"player_id": 90001, "name": "홍길동", "status": "완료", "source": SOURCE, "checked": "2026-12-25"}
    e.update(kw)
    return {k: v for k, v in e.items() if v is not None}


def test_통과한_줄():
    rows = m.make_rows([one(player_id=90002, name="임꺽정", status="미필"), one(out_from=2020, out_to=2021)], KNOWN)
    assert [r["player_id"] for r in rows] == [90001, 90002]
    assert tuple(rows[0].values()) == (90001, "완료", 2020, 2021, SOURCE["title"], SOURCE["url"], "2021-09-20", "2026-12-25")
    assert rows[1]["out_from"] is None


def test_2군_기록으로_확인한_줄은_주소가_없습니다():
    r, = m.make_rows([one(source={"title": "퓨처스 기록(상무)"}, out_from=2020, out_to=2021)], KNOWN)
    assert (r["source_title"], r["source_url"], r["source_date"]) == ("퓨처스 기록(상무)", None, None)


@pytest.mark.parametrize("change,word", [
    ({"name": "임꺽정"}, "이름"),
    ({"status": "면제"}, "상태"),
    ({"reason": "무릎"}, "모르는 칸"),
    ({"out_from": 2020}, "함께"),
    ({"out_from": 2021, "out_to": 2020}, "이상합니다"),
    ({"out_from": 2018, "out_to": 2021}, "이상합니다"),
    ({"out_from": 2022, "out_to": 2023}, "300타석"),
    ({"out_from": 2026, "out_to": 2027}, "완료인데"),
    ({"status": "미필", "out_from": 2020, "out_to": 2021}, "적지 않습니다"),
    ({"status": "입대 예정"}, "빠진 시즌을 적습니다"),
    ({"status": "입대 예정", "out_from": 2020, "out_to": 2021}, "입대 예정인데"),
    ({"source": {"title": "기사"}}, "url"),
    ({"source": dict(SOURCE, url="https://namu.wiki/w/x")}, "위키"),
    ({"source": dict(SOURCE, url="https://www.koreabaseball.com/x")}, "KBO"),
    ({"source": dict(SOURCE, date="2021.9.20")}, "날짜"),
    ({"checked": None}, "날짜"),
])
def test_걸리는_줄(change, word):
    e = one(**change)
    if change == {"checked": None}:
        e.pop("checked", None)
    with pytest.raises(Bad, match=word):
        m.make_rows([e], KNOWN)


def test_같은_선수가_두_번이면_멈춥니다():
    with pytest.raises(Bad, match="두 번"):
        m.make_rows([one(), one()], KNOWN)


def test_명령은_SQL_을_만들고_걸리면_만들지_않습니다(tmp_path, capsys):
    known, good, bad, out = (tmp_path / x for x in ("known.json", "good.json", "bad.json", "out.sql"))
    known.write_text(json.dumps(KNOWN), encoding="utf-8")
    good.write_text(json.dumps([one(out_from=2020, out_to=2021)]), encoding="utf-8")
    bad.write_text(json.dumps([one(), one(status="면제")]), encoding="utf-8")
    with pytest.raises(SystemExit, match="만들지 않았습니다"):
        m.main([str(bad), "--known", str(known), "--out", str(out)])
    assert not out.exists()
    assert m.main([str(good), "--known", str(known), "--out", str(out)]) == 0
    sql = out.read_text(encoding="utf-8")
    assert sql.startswith("DELETE FROM `player_military`;") and "'홍길동 전역 ''복귀'''" in sql
    assert "홍길동" not in capsys.readouterr().out, "화면에는 인원만 적습니다"
    with pytest.raises(SystemExit, match="이미 있는"):
        m.main([str(good), "--known", str(known), "--out", str(out)])
````

- [ ] **Step 2: 실패하는지 보기**

Run: `py -m pytest -q tests/test_military_entry.py`
Expected: FAIL. No module named 'scripts.military'

- [ ] **Step 3: 구현**

`scripts/military/__init__.py` 는 빈 파일입니다.

`scripts/military/entry.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""병역 입력 파일(JSON 목록)을 검사하고 player_military SQL 을 만듭니다. DB 에 쓰지 않습니다.

    py -m scripts.military.entry 입력.json --known known.json --out 결과.sql

입력 파일과 SQL 은 ~/.bstats/military/ 에만 둡니다. 공개 저장소에 올리지 않습니다.
면제 사유와 복무 형태는 적지 않습니다. 면제된 선수는 '완료'이고 빠진 시즌이 빈 칸입니다.
설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md 4장

한 줄의 모양(빠진 시즌이 없으면 out_from·out_to 를 적지 않습니다)
    {"player_id": 90001, "name": "홍길동", "status": "완료", "out_from": 2020, "out_to": 2021,
     "source": {"title": "기사 제목", "url": "https://...", "date": "2021-09-20"}, "checked": "2026-12-25"}
2군 기록(상무·경찰)으로 확인한 줄은 source 를 {"title": "퓨처스 기록(상무)"} 처럼 제목만 적습니다.

known.json 은 선수 이름과 1군 타석입니다: {"names": {선수 ID: 이름}, "pa": {"선수 ID:시즌": 타석}}
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from scripts.contracts.entry import Bad, sql_value
from scripts.contracts.news import is_kbo

STATUS = ("완료", "복무 중", "입대 예정", "미필", "예술체육요원")
KEYS = {"player_id", "name", "status", "out_from", "out_to", "source", "checked"}
RECORD_TITLES = ("퓨처스 기록(상무)", "퓨처스 기록(경찰)")
WIKI = ("wikipedia.org", "namu.wiki")
COLS = ("player_id", "status", "out_from", "out_to", "source_title", "source_url", "source_date", "checked")
MAX_OUT = 3        # 한 번에 빠지는 최대 시즌 수
PLAYED = 20        # 빠진 시즌에 이만큼 타석에 들어섰으면 잘못 적은 것입니다


def day(text, what):
    try:
        return dt.date.fromisoformat(str(text)).isoformat()
    except ValueError:
        raise Bad("%s 날짜를 YYYY-MM-DD 로 적습니다: %r" % (what, text))


def source_of(s):
    if not isinstance(s, dict) or not str(s.get("title") or "").strip():
        raise Bad("source 에 title 이 없습니다")
    if set(s) - {"title", "url", "date"}:
        raise Bad("source 에 모르는 칸이 있습니다")
    if s["title"] in RECORD_TITLES:
        return s["title"], None, None
    url = str(s.get("url") or "")
    host = (urlsplit(url).hostname or "").lower()
    if urlsplit(url).scheme not in ("http", "https") or not host:
        raise Bad("source 의 url 이 주소가 아닙니다: %r" % url)
    if is_kbo(url):
        raise Bad("KBO 사이트는 출처로 쓰지 않습니다")
    if any(host == w or host.endswith("." + w) for w in WIKI):
        raise Bad("위키는 출처로 쓰지 않습니다. 기사를 찾아 적습니다")
    return s["title"].strip(), url, day(s.get("date"), "출처")


def row_of(e, known):
    extra = set(e) - KEYS
    if extra:
        raise Bad("모르는 칸이 있습니다: %s" % ", ".join(sorted(extra)))
    pid = e.get("player_id")
    if known["names"].get(str(pid)) != e.get("name"):
        raise Bad("선수 번호 %r 의 이름은 %r 입니다" % (pid, known["names"].get(str(pid))))
    status = e.get("status")
    if status not in STATUS:
        raise Bad("상태가 %r 입니다. %s 가운데 하나를 적습니다" % (status, "·".join(STATUS)))
    checked = day(e.get("checked"), "확인한")
    a, b = e.get("out_from"), e.get("out_to")
    if (a is None) != (b is None):
        raise Bad("빠진 시즌은 첫 해와 끝 해를 함께 적습니다")
    if a is not None:
        if type(a) is not int or type(b) is not int or not a <= b < a + MAX_OUT:
            raise Bad("빠진 시즌 %r~%r 이 이상합니다" % (a, b))
        if status in ("미필", "예술체육요원"):
            raise Bad("%s 은 빠진 시즌을 적지 않습니다" % status)
        year = int(checked[:4])
        if status == "완료" and b > year:
            raise Bad("완료인데 빠진 시즌이 %d년까지입니다" % b)
        if status == "입대 예정" and a < year:
            raise Bad("입대 예정인데 빠진 시즌이 %d년부터입니다" % a)
        for y in range(a, b + 1):
            if known["pa"].get("%s:%d" % (pid, y), 0) >= PLAYED:
                raise Bad("%d년에 1군에서 %d타석에 들어섰습니다" % (y, known["pa"]["%s:%d" % (pid, y)]))
    elif status in ("복무 중", "입대 예정"):
        raise Bad("%s 이면 빠진 시즌을 적습니다" % status)
    return dict(zip(COLS, (pid, status, a, b) + source_of(e.get("source")) + (checked,)))


def make_rows(entries, known):
    """검사를 모두 통과하면 선수 번호순 줄 목록, 아니면 걸린 까닭을 모두 담아 Bad."""
    if not isinstance(entries, list) or not entries:
        raise Bad("입력은 한 줄 이상의 목록이어야 합니다")
    rows, bad = {}, []
    for e in entries:
        try:
            row = row_of(e, known)
            if row["player_id"] in rows:
                raise Bad("같은 선수가 두 번 나옵니다")
            rows[row["player_id"]] = row
        except (Bad, AttributeError, TypeError) as x:
            bad.append("%s: %s" % (e.get("name") if isinstance(e, dict) else e, x))
    if bad:
        raise Bad("\n".join(bad))
    return [rows[k] for k in sorted(rows)]


def statements(rows):
    """표를 통째로 바꾸는 문장입니다. 입력 파일이 늘 전체 목록이라 옛 줄이 남지 않습니다."""
    values = ",\n".join("(%s)" % ", ".join(sql_value(r[c]) for c in COLS) for r in rows)
    return ["DELETE FROM `player_military`",
            "INSERT INTO `player_military` (%s) VALUES\n%s" % (", ".join("`%s`" % c for c in COLS), values)]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("entries", type=Path)
    ap.add_argument("--known", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    if a.out.exists():
        raise SystemExit("이미 있는 파일입니다: %s" % a.out)
    try:
        rows = make_rows(json.loads(a.entries.read_text(encoding="utf-8")),
                         json.loads(a.known.read_text(encoding="utf-8")))
    except Bad as e:
        raise SystemExit("멈춤. SQL 을 만들지 않았습니다.\n%s" % e)
    a.out.write_text(";\n\n".join(statements(rows)) + ";\n", encoding="utf-8")
    count = {s: sum(r["status"] == s for r in rows) for s in STATUS}
    print("%d명: %s" % (len(rows), ", ".join("%s %d" % x for x in count.items())))
    print("빠진 시즌이 있는 선수 %d명\nSQL: %s" % (sum(r["out_from"] is not None for r in rows), a.out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
````

- [ ] **Step 4: 통과하는지 보기**

Run: `py -m pytest -q tests/test_military_entry.py`
Expected: 20 passed

- [ ] **Step 5: Commit**

```bash
git add scripts/military/__init__.py scripts/military/entry.py tests/test_military_entry.py
git commit -m "feat(forecast): validate hand-entered service records" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: 표 등록과 주간 작업

**Files:**
- Create: `migration/mysql/wrc_forecast.sql`
- Modify: `.github/workflows/weekly.yml`, `database/column_descriptions.json`, `database/lineage_writes.json`, `migration/mysql/mysql_to_sqlite.py`, `migration/mysql/schema.sql`, `migration/mysql/schema_types.json`, `migration/mysql/sqlite_to_bigquery.py`, `migration/sqlite_to_d1.py`, `src/lib/opsstorage.js`, `src/lib/tos.js`
- Regenerate: `dashboard_js/data/table_lineage.json`
- Test: `tests/test_forecast_pipeline.py`, `tests/test_sqlite_to_bigquery.py`, `tests/test_workflow_deps.py`

**Interfaces:**
- Consumes: Task 2 의 `COLS`, Task 3 의 `COLS`.
- Produces: MySQL 표 `batter_wrc_forecast`, `player_military`(Task 5 의 API 가 읽음).

표 두 개를 등록하고 WAR 다음에 예측 계산을 넣습니다. 예측 표는 WAR 표처럼 내려받지 않습니다. 받아 두면 계산이 실패한 주에 옛 값을 다시 올리게 됩니다. 병역 표는 데이터 탐색과 빅쿼리 복사에서 뺍니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`tests/test_forecast_pipeline.py` (새 파일)

````python
# -*- coding: utf-8 -*-
"""wRC+ 예측 표와 병역 표가 주간 작업과 등록 파일에 바르게 이어졌는지 봅니다(2026-12-25)."""
import json
import re
from pathlib import Path

import pytest

from forecast import build_wrc_forecast as b
from migration import sqlite_to_d1
from migration.mysql import mysql_to_sqlite, sqlite_to_bigquery
from scripts.military import entry

ROOT = Path(__file__).resolve().parent.parent
TABLES = {"batter_wrc_forecast": b.COLS, "player_military": entry.COLS}


def step(name):
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    return next(s for s in text.split("\n      - ") if s.startswith("name: " + name + "\n"))


@pytest.mark.parametrize("table,cols", TABLES.items())
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table, cols):
    ddl = (ROOT / "migration/mysql/wrc_forecast.sql").read_text(encoding="utf-8")
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = lambda text: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, text, re.S).group(1)  # noqa: E731
    assert body(ddl) == body(schema)
    assert tuple(re.findall(r"^  `(\w+)`", body(ddl), re.M)) == cols
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[table]["columns"]) == cols
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][table]["columns"]) == cols


def test_예측은_올리고_병역은_올리지_않습니다():
    assert "batter_wrc_forecast" in sqlite_to_d1.DERIVED_TABLES
    assert "player_military" not in sqlite_to_d1.DERIVED_TABLES


def test_예측에_쓰는_표를_내려받습니다():
    pull = set(mysql_to_sqlite.PIPELINE_TABLES)
    assert {"players", "player_military", "player_moves", "wrc_plus_comparison", "kbo_official_batter_stats"} <= pull
    # 예측 표를 내려받으면, 계산이 실패한 주에 옛 값을 다시 올립니다.
    assert "batter_wrc_forecast" not in pull


def test_병역_표는_빅쿼리에_복사하지_않습니다():
    copy, skipped = sqlite_to_bigquery.plan({"player_military": [], "teams": []}, {"player_military"})
    assert [t for t, _ in copy] == ["teams"] and [t for t, _ in skipped] == ["player_military"]


def test_예측이_실패해도_다른_결과는_올리고_실행은_빨갛게_끝냅니다():
    run, push, judge = step("wRC+ 예측 계산"), step("결과 표 적재"), step("예측 판정")
    assert "steps.re24.outcome == 'success'" in run and "continue-on-error: true" in run
    assert "python forecast/build_wrc_forecast.py --write" in run
    assert "if: steps.re24.outcome == 'success'" in push and "forecast" not in push
    assert "steps.forecast.outcome == 'failure'" in judge and "exit 1" in judge
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    assert text.index("wRC+ 예측 계산") < text.index("결과 표 적재\n")


def test_병역_입력_파일이_저장소에_없습니다():
    """입력 JSON 과 SQL 은 PC(~/.bstats/military/)에만 둡니다."""
    assert {p.name for p in (ROOT / "scripts/military").iterdir() if p.is_file()} == {"__init__.py", "entry.py"}
    for p in (ROOT / "migration/mysql").glob("*.sql"):
        assert "INSERT INTO `player_military`" not in p.read_text(encoding="utf-8"), p.name
````

`tests/test_sqlite_to_bigquery.py` (고침)

````diff
diff --git a/tests/test_sqlite_to_bigquery.py b/tests/test_sqlite_to_bigquery.py
index 8c22d12..1bdc0b0 100644
--- a/tests/test_sqlite_to_bigquery.py
+++ b/tests/test_sqlite_to_bigquery.py
@@ -657,7 +657,7 @@ TO_SQL = re.compile(r"\.to_sql\(\s*[\"'](\w+)")
 
 
 def weekly_park_scripts():
-    return sorted(set(re.findall(r"python\s+(park_factors/\w+\.py)",
+    return sorted(set(re.findall(r"python\s+((?:park_factors|forecast)/\w+\.py)",
                                  WEEKLY.read_text(encoding="utf-8"))))
 
 
````

`tests/test_workflow_deps.py` (고침)

````diff
diff --git a/tests/test_workflow_deps.py b/tests/test_workflow_deps.py
index 5f48fd9..a8e7003 100644
--- a/tests/test_workflow_deps.py
+++ b/tests/test_workflow_deps.py
@@ -84,6 +84,7 @@ ENTRYPOINTS = {
         "park_factors/build_wrc_plus.py",
         "park_factors/build_re24_run_values.py",
         "park_factors/build_war.py",
+        "forecast/build_wrc_forecast.py",
         "migration/sqlite_to_d1.py",
         "migration/export_csv.py",
         # 결과 표를 MySQL 에 올린 뒤 빅쿼리에 통째로 복사합니다.
@@ -114,7 +115,7 @@ ENTRYPOINTS = {
     ],
 }
 
-REPO_DIRS = ("crawler", "data_collection", "migration", "park_factors")
+REPO_DIRS = ("crawler", "data_collection", "migration", "park_factors", "forecast")
 
 
 def _repo_module(name):
````

- [ ] **Step 2: 실패하는지 보기**

Run: `py -m pytest -q tests/test_forecast_pipeline.py tests/test_workflow_deps.py tests/test_sqlite_to_bigquery.py && npm test`
Expected: FAIL. `wrc_forecast.sql` 이 없어 실패

- [ ] **Step 3: 구현**

`.github/workflows/weekly.yml` (고침)

````diff
diff --git a/.github/workflows/weekly.yml b/.github/workflows/weekly.yml
index dfcd512..e2a6dbd 100644
--- a/.github/workflows/weekly.yml
+++ b/.github/workflows/weekly.yml
@@ -141,6 +141,15 @@ jobs:
         timeout-minutes: 20
         run: python park_factors/build_war.py --write
 
+      # 타자 wRC+ 3년 예측입니다(2026-12-25). WAR 처럼 실패하거나 검사에 걸리면 표를 만들지
+      # 않아 MySQL 의 옛 값이 남고, 마지막의 "예측 판정"이 실행을 빨갛게 끝냅니다.
+      - name: wRC+ 예측 계산
+        id: forecast
+        if: steps.re24.outcome == 'success'
+        continue-on-error: true
+        timeout-minutes: 10
+        run: python forecast/build_wrc_forecast.py --write
+
       # 계산 결과를 MySQL 에 씁니다(sqlite_to_d1 의 mirror).
       - name: 결과 표 적재
         id: push
@@ -266,6 +275,7 @@ jobs:
             echo "| wRC+ | ${{ steps.wrc.outcome }} |"
             echo "| RE24 | ${{ steps.re24.outcome }} |"
             echo "| WAR | ${{ steps.war.outcome }} |"
+            echo "| wRC+ 예측 | ${{ steps.forecast.outcome }} |"
             echo "| 결과 표 적재 | ${{ steps.push.outcome }} |"
             echo "| 캐시 비우기 | ${{ steps.purge.outcome }} |"
             echo "| 빅쿼리 복사 | ${{ steps.bq_copy.outcome }} |"
@@ -292,6 +302,12 @@ jobs:
           echo "WAR 계산이 실패했습니다. 다른 표는 올라갔고 WAR 은 지난주 값입니다. WAR 계산 단계 기록을 보십시오."
           exit 1
 
+      - name: 예측 판정
+        if: ${{ always() && steps.forecast.outcome == 'failure' }}
+        run: |
+          echo "wRC+ 예측 계산이 실패했습니다. 다른 표는 올라갔고 예측은 옛 값입니다. wRC+ 예측 계산 단계 기록을 보십시오."
+          exit 1
+
       - name: 빅쿼리 복사 판정
         if: ${{ always() && steps.bq_copy.outcome == 'failure' }}
         run: |
````

`database/column_descriptions.json` (고침)

````diff
diff --git a/database/column_descriptions.json b/database/column_descriptions.json
index 307f179..9aaaa1f 100644
--- a/database/column_descriptions.json
+++ b/database/column_descriptions.json
@@ -48,7 +48,8 @@
         "swing_take",
         "batter_war_season",
         "pitcher_war_season",
-        "war_constants"
+        "war_constants",
+        "batter_wrc_forecast"
       ]
     },
     {
@@ -69,7 +70,8 @@
         "team_logos",
         "player_photos",
         "team_seasons",
-        "player_moves"
+        "player_moves",
+        "player_military"
       ]
     },
     {
@@ -961,6 +963,24 @@
         "pit_corr": "투수 합계를 몫에 맞추려고 이닝당 더한 승"
       }
     },
+    "batter_wrc_forecast": {
+      "category": "세이버메트릭스 분석",
+      "table_desc": "마지막 시즌에 100타석 이상 들어선 타자의 1~3년 뒤 wRC+ 예측과 범위입니다. 세 방법(Marcel, 비슷한 선수 30명, 나이 회귀)의 평균이고, 그해 100타석 이상 들어섰을 때의 값입니다.",
+      "update_freq": "매주 화 05:47 (weekly)",
+      "columns": {
+        "season": "예측하는 시즌",
+        "player_id": "선수 ID",
+        "base_season": "예측의 출발점인 마지막 시즌",
+        "wrc_plus": "예측 wRC+(세 방법의 평균)",
+        "lo": "80% 예측 구간의 아래 끝",
+        "hi": "80% 예측 구간의 위 끝",
+        "m_marcel": "Marcel 방법의 값(최근 5년 평균 × 나이 계수)",
+        "m_similar": "비슷한 선수 30명 방법의 값",
+        "m_ridge": "나이 회귀(릿지) 방법의 값",
+        "wpa": "최근 5년 가중 타석(가중치 5·4·3·2·1). 범위 폭을 정합니다",
+        "comps": "가장 비슷했던 타자 다섯 명([[선수 ID, 시즌], ...])"
+      }
+    },
     "salary_cap_season": {
       "category": "공식 통계",
       "table_desc": "경쟁균형세(샐러리캡) 시즌별 상한액·하한액(만원)과 비고·출처입니다. KBO 보도자료의 숫자를 사람이 옮겨 넣으며 자동 수집은 없습니다. 2028년 하한은 발표 전이라 2027년의 105%로 계산한 값입니다(floor_estimated=1).",
@@ -1033,6 +1053,21 @@
         "source_date": "출처 날짜"
       }
     },
+    "player_military": {
+      "category": "선수·팀·구장 마스터",
+      "table_desc": "군 복무로 빠진(빠질) 시즌입니다. 기사나 2군 기록으로 확인해 손으로 넣습니다. wRC+ 예측이 빈 시즌을 건너뛰는 데 쓰고, 데이터 탐색에서는 보이지 않습니다.",
+      "update_freq": "수동",
+      "columns": {
+        "player_id": "선수 ID",
+        "status": "완료·복무 중·입대 예정·미필·예술체육요원",
+        "out_from": "빠진(빠질) 첫 시즌, 없으면 NULL",
+        "out_to": "빠진(빠질) 끝 시즌, 없으면 NULL",
+        "source_title": "근거 제목",
+        "source_url": "근거 주소(2군 기록이면 NULL)",
+        "source_date": "근거 날짜(2군 기록이면 NULL)",
+        "checked": "확인한 날"
+      }
+    },
     "good_location_season": {
       "category": "세이버메트릭스 분석",
       "table_desc": "투수·시즌마다 구종 묶음과 카운트로 나눠 좋은 위치에 던진 공을 센 표입니다(2017~2026, 정규시즌). 선수 통계 '위치' 묶음이 GoodLOC% 를 계산할 때 읽습니다.",
````

`database/lineage_writes.json` (고침)

````diff
diff --git a/database/lineage_writes.json b/database/lineage_writes.json
index 8c0d538..8863a62 100644
--- a/database/lineage_writes.json
+++ b/database/lineage_writes.json
@@ -355,6 +355,23 @@
       },
       "desc": "공식 기록과 누적 PBP 로 2008년부터의 수비 제외 WAR(batter_war_season·pitcher_war_season·war_constants)을 다시 계산합니다. 합계 검사를 통과하지 못하면 표를 바꾸지 않습니다. 주 1회 돌고, 결과 표는 MySQL 에 올립니다."
     },
+    "forecast/build_wrc_forecast.py": {
+      "sources": [],
+      "writes": [
+        "batter_wrc_forecast"
+      ],
+      "reads": [
+        "wrc_plus_comparison",
+        "kbo_official_batter_stats",
+        "players",
+        "player_military",
+        "player_moves"
+      ],
+      "status_keys": {
+        "weekly": "park_factors"
+      },
+      "desc": "최근 5년 성적으로 타자의 1~3년 뒤 wRC+ 를 예측합니다(batter_wrc_forecast). 검사를 통과하지 못하면 표를 바꾸지 않습니다. 시즌 중에는 지난 시즌 기준 예측이 그대로입니다."
+    },
     "data_collection/pitch_run_value.py": {
       "sources": [],
       "writes": [
@@ -517,6 +534,7 @@
     "salary_cap_team": "구단별 연봉 상위 40명 합계입니다. salary_cap_season 과 같은 KBO 보도자료 4건의 붙임 숫자를 사람이 옮겨 migration/mysql/salary_cap.sql 로 넣었습니다. 새 시즌 발표가 나오면 같은 방식으로 10줄을 더합니다.",
     "fa_contracts": "FA·비FA 다년 계약입니다. 기사·구단 보도자료의 숫자를 사람이 확인해 migration/mysql/fa_contracts.sql(2026 시즌에 걸린 84건)과 fa_contracts_2027.sql(2027 시즌에 시작하는 20건)로 넣었습니다. 새 계약이 발표되면 같은 방식으로 한 줄씩 더합니다.",
     "player_moves": "선수 이적입니다. 기사·구단 발표를 사람이 확인해 migration/mysql/player_moves.sql 로 넣었습니다. 새 이적이 발표되면 같은 방식으로 한 줄씩 더합니다.",
+    "player_military": "군 복무로 빠진(빠질) 시즌입니다. 기사나 2군 기록으로 확인해 scripts/military/entry.py 로 넣습니다. 입력 파일은 저장소에 올리지 않습니다.",
     "good_location_season": "투수·시즌마다 구종 묶음과 카운트로 나눠 좋은 위치에 던진 공을 센 표입니다(2017~2026, 정규시즌). data_collection/good_location_season.py 를 손으로 돌려 채우고, 예약 작업은 없습니다."
   },
   "no_status_ok": {},
````

`migration/mysql/mysql_to_sqlite.py` (고침)

````diff
diff --git a/migration/mysql/mysql_to_sqlite.py b/migration/mysql/mysql_to_sqlite.py
index ba317eb..94aadb0 100644
--- a/migration/mysql/mysql_to_sqlite.py
+++ b/migration/mysql/mysql_to_sqlite.py
@@ -59,6 +59,10 @@ PIPELINE_TABLES = [
     # WAR 의 도루·병살 기회입니다(build_war.py). WAR 표 자체는 받지 않습니다. 받아 두면
     # 계산이 실패한 주에 옛 값을 다시 올립니다. 없으면 올리기가 건너뛰어 MySQL 값이 남습니다.
     "batter_season_extra",
+    # wRC+ 예측의 나이·병역·은퇴입니다(forecast/build_wrc_forecast.py). 예측 표도 WAR 표처럼 받지 않습니다.
+    "players",
+    "player_military",
+    "player_moves",
 ]
 
 NO_PK = {"play_by_play"}
````

`migration/mysql/schema.sql` (고침)

````diff
diff --git a/migration/mysql/schema.sql b/migration/mysql/schema.sql
index 34b17e2..353df93 100644
--- a/migration/mysql/schema.sql
+++ b/migration/mysql/schema.sql
@@ -789,6 +789,22 @@ CREATE TABLE `war_constants` (
   PRIMARY KEY (`season`)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
 
+-- 타자 wRC+ 3년 예측(2026-12-25, migration/mysql/wrc_forecast.sql). 주간 작업이 채웁니다.
+CREATE TABLE `batter_wrc_forecast` (
+  `season` SMALLINT NOT NULL,
+  `player_id` INT UNSIGNED NOT NULL,
+  `base_season` SMALLINT NOT NULL,
+  `wrc_plus` DOUBLE NOT NULL,
+  `lo` DOUBLE NOT NULL,
+  `hi` DOUBLE NOT NULL,
+  `m_marcel` DOUBLE NOT NULL,
+  `m_similar` DOUBLE NOT NULL,
+  `m_ridge` DOUBLE NOT NULL,
+  `wpa` INT NOT NULL,
+  `comps` VARCHAR(255) NOT NULL,
+  PRIMARY KEY (`season`, `player_id`)
+) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
+
 -- 경쟁균형세(샐러리캡) 상한·하한과 구단별 상위 40명 합계(2026-12-21, migration/mysql/salary_cap.sql).
 CREATE TABLE `salary_cap_season` (
   `season` SMALLINT NOT NULL,
@@ -856,6 +872,19 @@ CREATE TABLE `player_moves` (
   KEY `idx_player_moves_player` (`player_id`)
 ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
 
+-- 병역(2026-12-25, migration/mysql/wrc_forecast.sql). 손으로 넣고 데이터 탐색에서는 숨깁니다.
+CREATE TABLE `player_military` (
+  `player_id` INT UNSIGNED NOT NULL,
+  `status` VARCHAR(16) NOT NULL,
+  `out_from` SMALLINT,
+  `out_to` SMALLINT,
+  `source_title` VARCHAR(256) NOT NULL,
+  `source_url` VARCHAR(512),
+  `source_date` DATE,
+  `checked` DATE NOT NULL,
+  PRIMARY KEY (`player_id`)
+) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
+
 -- GoodLOC% 집계(2026-12-24, migration/mysql/good_location_season.sql).
 CREATE TABLE `good_location_season` (
   `season` SMALLINT NOT NULL,
````

`migration/mysql/schema_types.json` (고침)

````diff
diff --git a/migration/mysql/schema_types.json b/migration/mysql/schema_types.json
index b1ac765..4028ab6 100644
--- a/migration/mysql/schema_types.json
+++ b/migration/mysql/schema_types.json
@@ -2377,6 +2377,55 @@
   ],
   "renumber": null
  },
+ "batter_wrc_forecast": {
+  "columns": [
+   [
+    "season",
+    "int"
+   ],
+   [
+    "player_id",
+    "int"
+   ],
+   [
+    "base_season",
+    "int"
+   ],
+   [
+    "wrc_plus",
+    "double"
+   ],
+   [
+    "lo",
+    "double"
+   ],
+   [
+    "hi",
+    "double"
+   ],
+   [
+    "m_marcel",
+    "double"
+   ],
+   [
+    "m_similar",
+    "double"
+   ],
+   [
+    "m_ridge",
+    "double"
+   ],
+   [
+    "wpa",
+    "int"
+   ],
+   [
+    "comps",
+    "text"
+   ]
+  ],
+  "renumber": null
+ },
  "salary_cap_season": {
   "columns": [
    [
@@ -2581,6 +2630,43 @@
   ],
   "renumber": null
  },
+ "player_military": {
+  "columns": [
+   [
+    "player_id",
+    "int"
+   ],
+   [
+    "status",
+    "text"
+   ],
+   [
+    "out_from",
+    "int"
+   ],
+   [
+    "out_to",
+    "int"
+   ],
+   [
+    "source_title",
+    "text"
+   ],
+   [
+    "source_url",
+    "text"
+   ],
+   [
+    "source_date",
+    "text"
+   ],
+   [
+    "checked",
+    "text"
+   ]
+  ],
+  "renumber": null
+ },
  "good_location_season": {
   "columns": [
    [
````

`migration/mysql/sqlite_to_bigquery.py` (고침)

````diff
diff --git a/migration/mysql/sqlite_to_bigquery.py b/migration/mysql/sqlite_to_bigquery.py
index 645c60e..a8e63bd 100644
--- a/migration/mysql/sqlite_to_bigquery.py
+++ b/migration/mysql/sqlite_to_bigquery.py
@@ -144,7 +144,8 @@ SNAPSHOT_TABLE = "meta_bq_tables"
 
 # MySQL 에 있어도 빅쿼리에 복사하지 않는 표와 까닭입니다. 선수 사진은 BLOB 이 약
 # 100MB 이고 분석에 쓰지 않습니다(2026-12-18, data_collection/naver_player_photos.py).
-NO_COPY = {"player_photos": "선수 사진 BLOB 이라 빅쿼리에 복사하지 않습니다"}
+NO_COPY = {"player_photos": "선수 사진 BLOB 이라 빅쿼리에 복사하지 않습니다",
+           "player_military": "병역 자료라 사본을 만들지 않습니다"}
 
 
 # --- 타입과 이름 -----------------------------------------------------------
````

`migration/mysql/wrc_forecast.sql` (새 파일)

````sql
-- 타자 wRC+ 3년 예측과 병역 표입니다(2026-12-25).
-- 설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md
-- batter_wrc_forecast 는 forecast/build_wrc_forecast.py 가 주간 작업에서 채웁니다.
-- comps 는 가장 비슷했던 타자 다섯 명입니다([[선수 ID, 시즌], ...]).
CREATE TABLE `batter_wrc_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `wrc_plus` DOUBLE NOT NULL,
  `lo` DOUBLE NOT NULL,
  `hi` DOUBLE NOT NULL,
  `m_marcel` DOUBLE NOT NULL,
  `m_similar` DOUBLE NOT NULL,
  `m_ridge` DOUBLE NOT NULL,
  `wpa` INT NOT NULL,
  `comps` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 기사나 2군 기록(상무·경찰)으로 확인한 것만 scripts/military/entry.py 로 넣습니다.
-- 입력 파일은 저장소에 올리지 않습니다. 면제 사유와 복무 형태는 적지 않습니다.
CREATE TABLE `player_military` (
  `player_id` INT UNSIGNED NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `out_from` SMALLINT,
  `out_to` SMALLINT,
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512),
  `source_date` DATE,
  `checked` DATE NOT NULL,
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `batter_wrc_forecast`, `player_military`;
````

`migration/sqlite_to_d1.py` (고침)

````diff
diff --git a/migration/sqlite_to_d1.py b/migration/sqlite_to_d1.py
index 4d67286..bc92b2b 100644
--- a/migration/sqlite_to_d1.py
+++ b/migration/sqlite_to_d1.py
@@ -32,6 +32,7 @@ DERIVED_TABLES = [
     "batter_war_season",
     "pitcher_war_season",
     "war_constants",
+    "batter_wrc_forecast",
 ]
 
 # 파이프라인이 남기는 롤링 백업입니다. 올릴 이유가 없습니다.
````

`src/lib/opsstorage.js` (고침)

````diff
diff --git a/src/lib/opsstorage.js b/src/lib/opsstorage.js
index 0ccb2e1..ab9f490 100644
--- a/src/lib/opsstorage.js
+++ b/src/lib/opsstorage.js
@@ -13,7 +13,7 @@ import { KBO_TOS_HIDDEN_TABLES } from './tos.js';
 
 // 빅쿼리에 일부러 복사하지 않는 표입니다(migration/mysql/sqlite_to_bigquery.py 의 NO_COPY 와
 // 같은 목록, test/opsstorage.test.js 가 대조). 화면이 '빅쿼리에 없음' 대신 '복사 안 함'으로 보입니다.
-export const BQ_NOT_COPIED = new Set(['player_photos']);
+export const BQ_NOT_COPIED = new Set(['player_photos', 'player_military']);
 
 export const SIZE_SQL =
   'SELECT table_name AS name, data_length AS data_bytes, index_length AS index_bytes '
````

`src/lib/tos.js` (고침)

````diff
diff --git a/src/lib/tos.js b/src/lib/tos.js
index 2ce43ea..8dbdb69 100644
--- a/src/lib/tos.js
+++ b/src/lib/tos.js
@@ -10,4 +10,5 @@ export const KBO_TOS_HIDDEN_TABLES = new Set([
 // 약관과 상관없이 데이터 탐색에서만 빼는 표입니다(2026-12-18). 저장소 현황에는 그대로 보입니다.
 // player_photos 는 선수 사진 BLOB 이라 표 보기가 이미지 바이트를 숫자 배열로 쏟아 내고
 // 볼 것도 없습니다. 사진은 GET /photo/:id(routes/photo.js)로 봅니다.
-export const EXPLORER_HIDDEN_TABLES = new Set(['player_photos']);
+// player_military 는 병역 자료입니다. 화면에는 '군 복무'·'미필' 표시만 나갑니다(routes/forecast.js).
+export const EXPLORER_HIDDEN_TABLES = new Set(['player_photos', 'player_military']);
````

표와 화면의 관계 파일을 다시 만듭니다.

```bash
PYTHONUTF8=1 py scripts/build_lineage.py
```

- [ ] **Step 4: 통과하는지 보기**

Run: `py -m pytest -q tests/test_forecast_pipeline.py tests/test_workflow_deps.py tests/test_sqlite_to_bigquery.py && npm test`
Expected: Python 모두 통과, JS 637개 통과

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/weekly.yml database/column_descriptions.json database/lineage_writes.json migration/mysql/mysql_to_sqlite.py migration/mysql/schema.sql migration/mysql/schema_types.json migration/mysql/sqlite_to_bigquery.py migration/mysql/wrc_forecast.sql migration/sqlite_to_d1.py src/lib/opsstorage.js src/lib/tos.js tests/test_forecast_pipeline.py tests/test_sqlite_to_bigquery.py tests/test_workflow_deps.py dashboard_js/data/table_lineage.json
git commit -m "feat(forecast): register tables and run in the weekly job" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: API

**Files:**
- Create: `src/routes/forecast.js`
- Modify: `dashboard_js/js/stats/data.js`, `src/index.js`
- Regenerate: `dashboard_js/data/table_lineage.json`
- Test: `test/forecast.test.js`

**Interfaces:**
- Consumes: Task 4 의 표 두 개, `players.js` 의 `applyMove`, `loadMoves`, `robustPlayerLookup`.
- Produces: `GET /stats/forecast -> {base_season, seasons, players: [{player_id, name, pos, team, age, base_wrc, note, forecast}]}`, `GET /players/:id/forecast -> {player_id, base_season, note, forecast, history, comps}`(대상이 아니면 `forecast: []`), 화면의 `TeamStats.data.loadForecast(base, opts)`. `forecast` 한 칸은 `{season, wrc, lo, hi}` 또는 `{season, note}` 입니다.

병역 표에서 밖으로 나가는 것은 '군 복무'와 '미필' 두 표시뿐입니다. 테스트가 응답 글자 전체에서 상태·기간·출처가 없는지 봅니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`test/forecast.test.js` (새 파일)

````javascript
// wRC+ 예측 API 입니다(2026-12-25). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { forecastList, playerForecast, group, LIST_SQL, ONE_SQL } from '../src/routes/forecast.js';
import { EXPLORER_HIDDEN_TABLES } from '../src/lib/tos.js';

const line = (id, season, more = {}) => ({
  player_id: String(id), season, base_season: 2026, wrc_plus: 120.4, lo: 90.1, hi: 150.7, comps: '[[7,2015],[8,2012],[99,2010]]',
  name: '홍길동', pos: '외야수', birthday: 20000815, team: 'LG', base_wrc: 131.26, status: null, out_from: null, out_to: null, ...more,
});
const three = (id, more) => [2027, 2028, 2029].map((y) => line(id, y, more));

/** 질의마다 정해 둔 줄을 돌려주는 가짜 DB 입니다. */
function db({ rows = [], moves = [], history = [], names = [], player = { player_id: '1' }, fail = false } = {}) {
  return {
    prepare(sql) {
      const pick = () => (sql.includes('FROM batter_wrc_forecast') ? rows : sql.includes('FROM player_moves') ? moves
        : sql.includes('FROM wrc_plus_comparison') ? history : names);
      return {
        bind() { return this; },
        async all() { if (fail) throw new Error('끊김'); return { results: pick() }; },
        async first() { return player; },
      };
    },
  };
}
const list = async (o) => (await forecastList(new Request('https://x.test/stats/forecast'), { MYSQL: db(o) })).json();
const one = (o) => playerForecast(new Request('https://x.test/players/1/forecast'), { MYSQL: db(o) }, {}, { id: '1' });

test('목록: 선수마다 한 줄이고 세 해의 값과 범위가 있습니다', async () => {
  const b = await list({ rows: [...three(1), ...three(2, { name: '임꺽정' })] });
  assert.deepEqual([b.base_season, b.seasons, b.players.length], [2026, [2027, 2028, 2029], 2]);
  const p = b.players[0];
  assert.deepEqual([p.player_id, p.name, p.team, p.pos, p.age, p.base_wrc, p.note], [1, '홍길동', 'LG', '외야수', 27, 131.26, null]);
  assert.deepEqual(p.forecast[0], { season: 2027, wrc: 120.4, lo: 90.1, hi: 150.7 });
});

test('팀은 겨울에 옮긴 새 팀입니다', async () => {
  const moves = [{ move_id: 1, player_id: 1, from_team: 'LG', to_team: '두산', move_type: 'FA', season: 2027, announced: '2026-12-01' }];
  assert.equal((await list({ rows: three(1), moves })).players[0].team, '두산');
});

test("빠질 시즌은 '군 복무'만 보내고 값과 범위를 보내지 않습니다", () => {
  const [p] = group(three(1, { status: '입대 예정', out_from: 2027, out_to: 2028 }), []);
  assert.deepEqual(p.forecast.slice(0, 2), [{ season: 2027, note: '군 복무' }, { season: 2028, note: '군 복무' }]);
  assert.equal(p.forecast[2].wrc, 120.4);
  assert.equal(p.note, null);
});

test("병역에서 나가는 것은 '군 복무'와 '미필' 두 표시뿐입니다", async () => {
  const rows = [...three(1, { status: '미필' }), ...three(2, { status: '완료', out_from: 2019, out_to: 2020 }),
    ...three(3, { status: '예술체육요원' }), ...three(4, { status: '입대 예정', out_from: 2028, out_to: 2029 }),
    ...three(5, { status: '복무 중', out_from: 2026, out_to: 2027 })];
  const b = await list({ rows });
  assert.deepEqual(b.players.map((p) => p.note), ['미필', null, null, null, null]);
  const text = JSON.stringify(b) + JSON.stringify(await (await one({ rows: rows.slice(9, 12) })).json());
  for (const w of ['완료', '예술체육요원', '입대 예정', '복무 중', 'status', 'out_from', 'out_to', 'source', 'checked']) {
    assert.ok(!text.includes(w), w);
  }
  for (const sql of [LIST_SQL, ONE_SQL]) assert.doesNotMatch(sql, /source_|m\.checked|m\.\*/);
});

test('한 선수: 기록, 예측, 비슷했던 타자의 이름과 그해 wRC+', async () => {
  const res = await one({ rows: three(1), history: [{ season: 2025, wrc: 110.2 }, { season: 2026, wrc: 131.26 }],
    names: [{ player_id: '8', player_name: '나타자', season: null, wrc: null }, { player_id: '7', player_name: '가타자', season: 2014, wrc: 99 },
      { player_id: '7', player_name: '가타자', season: 2015, wrc: 142.6 }] });
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.deepEqual([b.player_id, b.base_season, b.forecast.length, b.history.length], [1, 2026, 3, 2]);
  assert.deepEqual(b.comps, [{ player_id: 7, name: '가타자', season: 2015, wrc: 142.6 },
    { player_id: 8, name: '나타자', season: 2012, wrc: null }]);
});

test('대상이 아니면 빈 목록, 없는 선수는 404, DB 오류는 503', async () => {
  assert.deepEqual(await (await one({ rows: [] })).json(), { player_id: 1, forecast: [] });
  assert.equal((await one({ player: null })).status, 404);
  assert.equal((await forecastList(new Request('https://x.test/stats/forecast'), { MYSQL: db({ fail: true }) })).status, 503);
});

test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 하나입니다', () => {
  assert.ok(EXPLORER_HIDDEN_TABLES.has('player_military'));
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /router\.add\('GET', '\/stats\/forecast', forecastList\)/);
  assert.match(index, /router\.add\('GET', '\/players\/:id\/forecast', playerForecast\)/);
  const lineage = JSON.parse(readFileSync(new URL('../dashboard_js/data/table_lineage.json', import.meta.url), 'utf8'));
  const t = lineage.tables.find ? lineage.tables.find((x) => x.name === 'player_military') : lineage.tables.player_military;
  assert.deepEqual([...t.routes].sort(), ['/players/:id/forecast', '/stats/forecast']);
});

test('화면이 받는 함수: 실패하면 이유와 빈 목록을 돌려줍니다', async () => {
  const ctx = vm.createContext({ console });
  vm.runInContext(readFileSync(new URL('../dashboard_js/js/stats/data.js', import.meta.url), 'utf8'), ctx);
  const load = async (res) => JSON.parse(JSON.stringify(await ctx.TeamStats.data.loadForecast('https://api', { fetch: async (u) => res(u) })));
  const ok = await load((u) => ({ ok: u === 'https://api/stats/forecast', json: async () => ({ base_season: 2026, players: [{}] }) }));
  assert.deepEqual([ok.data.players.length, ok.errors], [1, []]);
  assert.deepEqual(await load(() => ({ ok: false, status: 503 })),
    { data: { base_season: null, players: [] }, errors: [{ what: '예측', error: 'HTTP 503' }] });
});
````

- [ ] **Step 2: 실패하는지 보기**

Run: `npm test`
Expected: FAIL. `src/routes/forecast.js` 가 없어 실패

- [ ] **Step 3: 구현**

`dashboard_js/js/stats/data.js` (고침)

````diff
diff --git a/dashboard_js/js/stats/data.js b/dashboard_js/js/stats/data.js
index 6a9c4e8..99bd88b 100644
--- a/dashboard_js/js/stats/data.js
+++ b/dashboard_js/js/stats/data.js
@@ -193,6 +193,13 @@
     return { values: {}, errors: [{ what: 'WAR', error: r.ok ? '응답 모양이 다릅니다' : r.error }] };
   }
 
+  /** 타자 wRC+ 3년 예측(/stats/forecast)입니다. 시즌과 상관없이 한 벌입니다(2026-12-25). */
+  async function loadForecast(base, opts) {
+    const r = await getJson(`${base}/stats/forecast`, null, (opts || {}).fetch);
+    if (r.ok && Array.isArray(r.data.players)) return { data: r.data, errors: [] };
+    return { data: { base_season: null, players: [] }, errors: [{ what: '예측', error: r.ok ? '응답 모양이 다릅니다' : r.error }] };
+  }
+
   /** 좋은 위치 집계(/stats/good_location)를 { 투수 ID: [[구종 묶음, 카운트, 공, 1점, 2점], ...] } 로 받습니다. */
   async function loadGoodLocation(base, season, opts) {
     const r = await getJson(`${base}/stats/good_location?season=${season}`, null, (opts || {}).fetch);
@@ -264,7 +271,7 @@
     return { regulation: {}, errors: [{ what: '규정 기준', error: r.ok ? 'regulation 이 없습니다' : r.error }] };
   }
 
-  const api = { CACHE_TTL_MS, badReason, getJson, getTable, loadRefs, loadSeason, loadArsenal, loadBatterValues, loadRolling, loadSwingTake, loadWar, loadGoodLocation, loadGames, loadRange, loadStandings, loadSeasons, fallbackSeasons, loadRegulation };
+  const api = { CACHE_TTL_MS, badReason, getJson, getTable, loadRefs, loadSeason, loadArsenal, loadBatterValues, loadRolling, loadSwingTake, loadWar, loadForecast, loadGoodLocation, loadGames, loadRange, loadStandings, loadSeasons, fallbackSeasons, loadRegulation };
   TS.data = api;
   if (typeof module === 'object' && module.exports) module.exports = api;
 })(typeof window !== 'undefined' ? window : globalThis);
````

`src/index.js` (고침)

````diff
diff --git a/src/index.js b/src/index.js
index 8c31263..bb1731d 100644
--- a/src/index.js
+++ b/src/index.js
@@ -39,6 +39,7 @@ import { rollingBoard } from './routes/rollingBoard.js';
 import { salaryCap } from './routes/salaryCap.js';
 import { swingTake } from './routes/swingTake.js';
 import { war } from './routes/war.js';
+import { forecastList, playerForecast } from './routes/forecast.js';
 import { goodLocation } from './routes/goodLocation.js';
 import {
   wrcSeasons, wrcByStadium, wrcLeaderboard,
@@ -98,6 +99,8 @@ router.add('GET', '/players/:id/pa_log', paLog);
 router.add('GET', '/players/:id/bat_extra', batExtra);
 // 선수의 퓨처스(2군) 시즌 기록입니다. 저장된 표만 읽습니다.
 router.add('GET', '/players/:id/futures', futuresSeasons);
+// 타자 한 명의 wRC+ 예측 카드입니다. 예측 대상이 아니면 빈 목록입니다.
+router.add('GET', '/players/:id/forecast', playerForecast);
 router.add('GET', '/stats/team_range', statsTeamRange);
 // 투수 손별 리그 평균 무브먼트입니다. 선수 분석 무브먼트 카드의 비교 기준입니다.
 // 캐시 수명은 라우트가 시즌을 보고 직접 붙입니다(지난 시즌 30일, 올해 하루).
@@ -111,6 +114,8 @@ router.add('GET', '/stats/salary_cap', salaryCap);
 router.add('GET', '/stats/swing_take', swingTake);
 // 수비 제외 WAR. 주간 작업이 미리 계산해 둔 표를 시즌 하나씩 줍니다.
 router.add('GET', '/stats/war', war);
+// 타자 wRC+ 3년 예측. 병역은 '군 복무'·'미필' 표시만 내보냅니다.
+router.add('GET', '/stats/forecast', forecastList);
 // GoodLOC%(좋은 위치 비율). 미리 세어 둔 표를 시즌 하나씩 줍니다.
 router.add('GET', '/stats/good_location', goodLocation);
 router.add('GET', '/stats/batters', statsBatters);
````

`src/routes/forecast.js` (새 파일)

````javascript
// 타자 wRC+ 3년 예측입니다(2026-12-25).
//
//     GET /stats/forecast          선수 통계 타격 탭의 '예측' 보기
//     GET /players/:id/forecast    선수 분석의 예측 카드
//
// 표 batter_wrc_forecast 는 주간 작업(forecast/build_wrc_forecast.py)이 미리 계산합니다.
// 병역 표(player_military)는 여기서만 읽습니다. 밖으로는 '군 복무'와 '미필' 두 표시만 보냅니다.
// 상태·기간·출처는 보내지 않습니다. '군 복무'인 해는 값과 범위도 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { applyMove, loadMoves, robustPlayerLookup } from './players.js';

export const AWAY = '군 복무';
export const UNSERVED = '미필';

// wRC_half 는 선수 통계·선수 분석 화면의 wRC+ 와 같은 값입니다.
const SELECT = `SELECT f.player_id, f.season, f.base_season, f.wrc_plus, f.lo, f.hi, f.comps,
    p.player_name AS name, p.position AS pos, p.birthday, o.player_team AS team, w.wRC_half AS base_wrc,
    m.status, m.out_from, m.out_to
  FROM batter_wrc_forecast f
  JOIN players p ON p.player_id = f.player_id
  LEFT JOIN kbo_official_batter_stats o ON o.player_id = f.player_id AND o.season = f.base_season
  LEFT JOIN wrc_plus_comparison w ON w.batter_ID = f.player_id AND w.season = f.base_season
  LEFT JOIN player_military m ON m.player_id = f.player_id`;
export const LIST_SQL = `${SELECT} ORDER BY f.player_id, f.season`;
export const ONE_SQL = `${SELECT} WHERE f.player_id = ? ORDER BY f.season`;
export const HISTORY_SQL = 'SELECT season, wRC_half AS wrc FROM wrc_plus_comparison '
  + 'WHERE batter_ID = ? AND season <= ? AND wRC_half IS NOT NULL ORDER BY season';

const num = (v) => (v === null || v === undefined ? null : Number(v));

/** 한 해의 예측입니다. 빠질 시즌이면 값 대신 '군 복무'만 담습니다. */
function cell(r) {
  const season = Number(r.season);
  if (r.out_from !== null && r.out_from !== undefined
      && Number(r.out_from) <= season && season <= Number(r.out_to)) return { season, note: AWAY };
  return { season, wrc: Number(r.wrc_plus), lo: Number(r.lo), hi: Number(r.hi) };
}

/** 질의 줄(선수 × 해)을 선수마다 한 줄로 묶습니다. moves 는 이적 줄(player_moves)입니다. */
export function group(rows, moves) {
  const by = new Map();
  for (const r of rows || []) {
    const id = Number(r.player_id);
    if (!by.has(id)) {
      const base = Number(r.base_season);
      by.set(id, {
        player_id: id, name: r.name, pos: r.pos || null,
        team: applyMove({ player_id: id }, moves, base).team_id || r.team || null,
        // 화면의 나이는 선수 분석 표와 같이 연도 − 태어난 연도입니다(예측 첫 해 기준).
        age: r.birthday ? base + 1 - Number(String(r.birthday).slice(0, 4)) : null,
        base_wrc: num(r.base_wrc), note: r.status === UNSERVED ? UNSERVED : null, forecast: [],
      });
    }
    by.get(id).forecast.push(cell(r));
  }
  return [...by.values()];
}

export async function forecastList(request, env) {
  try {
    const db = env.MYSQL;
    const { results } = await db.prepare(LIST_SQL).all();
    const rows = results || [];
    const moves = await loadMoves(db, rows.map((r) => r.player_id));
    return json({
      base_season: rows.length ? Number(rows[0].base_season) : null,
      seasons: [...new Set(rows.map((r) => Number(r.season)))].sort((a, b) => a - b),
      players: group(rows, moves),
    });
  } catch (err) {
    return dbError(err);
  }
}

/** 비슷했던 타자의 [선수, 시즌]에 이름과 그해 wRC+ 를 붙입니다. */
async function withNames(db, comps) {
  if (!comps.length) return [];
  const { results } = await db.prepare(
    `SELECT p.player_id, p.player_name, w.season, w.wRC_half AS wrc FROM players p
     LEFT JOIN wrc_plus_comparison w ON w.batter_ID = p.player_id WHERE p.player_id IN (${comps.map(() => '?').join(',')})`,
  ).bind(...comps.map((c) => c[0])).all();
  const names = new Map(), wrc = new Map();
  for (const r of results || []) {
    names.set(Number(r.player_id), r.player_name);
    wrc.set(`${r.player_id}:${r.season}`, num(r.wrc));
  }
  return comps.filter((c) => names.has(c[0]))
    .map(([id, season]) => ({ player_id: id, name: names.get(id), season, wrc: wrc.get(`${id}:${season}`) ?? null }));
}

export async function playerForecast(request, env, ctx, params) {
  try {
    const db = env.MYSQL;
    const player = await robustPlayerLookup(db, params.id);
    if (!player) return json({ detail: 'Player not found' }, 404);
    const id = Number(player.player_id);
    const { results } = await db.prepare(ONE_SQL).bind(id).all();
    const rows = results || [];
    // 예측 대상이 아닌 선수(투수, 마지막 시즌 100타석 미만 등)입니다. 화면은 카드를 보이지 않습니다.
    if (!rows.length) return json({ player_id: id, forecast: [] });
    const [me] = group(rows, []);
    const base = Number(rows[0].base_season);
    const history = await db.prepare(HISTORY_SQL).bind(id, base).all();
    return json({
      player_id: id, base_season: base, note: me.note, forecast: me.forecast,
      history: (history.results || []).map((r) => ({ season: Number(r.season), wrc: Number(r.wrc) })),
      comps: await withNames(db, JSON.parse(rows[0].comps)),
    });
  } catch (err) {
    return dbError(err);
  }
}
````

표와 화면의 관계 파일을 다시 만듭니다.

```bash
PYTHONUTF8=1 py scripts/build_lineage.py
```

- [ ] **Step 4: 통과하는지 보기**

Run: `npm test`
Expected: JS 645개 통과

- [ ] **Step 5: Commit**

```bash
git add dashboard_js/js/stats/data.js src/index.js src/routes/forecast.js test/forecast.test.js dashboard_js/data/table_lineage.json
git commit -m "feat(forecast): forecast API" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 6: 선수 통계 '예측' 보기

**Files:**
- Create: `dashboard_js/js/stats/forecast.js`
- Modify: `dashboard_js/css/stats.css`, `dashboard_js/css/style.css`, `dashboard_js/js/player-stats/page.js`, `dashboard_js/js/stats/table.js`, `dashboard_js/pages/player-stats.html`
- Test: `test/forecast_stats.test.js`

**Interfaces:**
- Consumes: Task 5 의 `loadForecast`.
- Produces: `TeamStats.forecast` 의 `NOTES`, `helpText()`, `keys()`, `def(key, base)`, `rows(data)`, `title(st, base, n)`, 공용 단추 모양 `.fc-help`(`css/style.css`).

타격 탭에 '예측' 묶음을 더합니다. 이 보기에서는 팀과 포지션 고르기만 보입니다. 긴 설명은 제목 옆 ? 단추의 도움말(`js/chart-tip.js`)에 담습니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`test/forecast_stats.test.js` (새 파일)

````javascript
// 선수 통계 타격 탭의 '예측' 보기입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/data.js', 'stats/arsenal.js', 'stats/pctboard.js', 'stats/rollboard.js',
  'stats/swtake.js', 'stats/forecast.js', 'stats/table.js', 'player-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { columns: C, forecast: F, table: T, playerPage: P } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));

const year = (season, wrc) => ({ season, wrc, lo: wrc - 30, hi: wrc + 30 });
const away = (season) => ({ season, note: '군 복무' });
const DATA = { base_season: 2026, seasons: [2027, 2028, 2029], players: [
  { player_id: 1, name: '홍길동', team: '두산', pos: '외야수', age: 27, base_wrc: 131.3, note: null, forecast: [year(2027, 120.4), year(2028, 118), year(2029, 115)] },
  { player_id: 2, name: '임꺽정', team: 'LG', pos: '포수', age: 23, base_wrc: 90, note: null, forecast: [away(2027), away(2028), year(2029, 101)] },
  { player_id: 3, name: '장길산', team: 'LG', pos: '내야수', age: 24, base_wrc: 140, note: '미필', forecast: [year(2027, 130), year(2028, 131), year(2029, 132)] },
] };

test("예측 보기는 타격 탭에만 있고 첫해 예측이 높은 순입니다", () => {
  assert.equal(P.parseState('?tab=bat&group=fc').group, 'fc');
  assert.equal(P.parseState('?tab=pit&group=fc').group, 'dash');
  const rows = F.rows(DATA), keys = P.visibleKeys('bat', 'fc', 2026, null);
  assert.deepEqual(plain(keys), ['fc_age', 'fc_base', 'fc_1', 'fc_2', 'fc_3']);
  assert.deepEqual(plain(P.pickSort({ tab: 'bat', group: 'fc', sort: '', dir: '' }, keys, rows)), { key: 'fc_1', dir: 'desc' });
  assert.equal(P.needWar({ tab: 'bat', group: 'fc', season: 2026 }), false);
  assert.ok(!C.PORDER.bat.some((k) => k.startsWith('fc_')), '사용자 지정 칸에는 넣지 않습니다');
});

test("'군 복무'인 칸은 정렬할 때 어느 방향이든 맨 아래입니다", () => {
  const rows = F.rows(DATA);
  assert.deepEqual(plain(T.sortRows(rows, 'fc_1', 'desc', 'idx').map((r) => r.id)), [3, 1, 2]);
  assert.deepEqual(plain(T.sortRows(rows, 'fc_1', 'asc', 'idx').map((r) => r.id)), [1, 3, 2]);
});

test('칸: 해 이름, 값과 범위, 군 복무', () => {
  assert.deepEqual(F.keys().map((k) => F.def(k, 2026).label).join(), '나이,2026 wRC+,2027 예측,2028 예측,2029 예측');
  const cols = F.keys().map((k) => F.def(k, 2026));
  const html = T.renderTable({ cols, rows: F.rows(DATA), league: null, sort: { key: 'fc_1', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td class="fc-cell">120 <small class="fc-range">90~150</small></td>'));
  assert.equal(html.split('<span class="fc-away">군 복무</span>').length - 1, 2);
  assert.ok(html.includes('<td>131</td>'), '마지막 시즌 wRC+ 는 정수입니다');
});

test('데이터 칸의 html 이 없으면 표는 예전과 같습니다', () => {
  const html = T.renderTable({ cols: [C.pdef('bat', 'hr')], rows: [{ name: '홍길동', hr: 3 }], league: { hr: 2 },
    sort: { key: 'hr', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td>3</td>') && html.includes('<td>2</td>'));
});

test('제목과 거르기', () => {
  assert.equal(F.title({ team: 'LG', pos: '포수' }, 2026, 1), '타자 wRC+ 예측 (2026 시즌까지의 기록, LG, 포수, 1명)');
  const rows = P.filterRows(F.rows(DATA), { tab: 'bat', team: 'LG', pos: '', min: 'all' }, () => null);
  assert.deepEqual(plain(rows.map((r) => r.id)), [2, 3]);
});

test('화면 파일: 단추와 감출 자리, 스크립트 순서', () => {
  const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8');
  assert.match(html, /data-group="fc" id="group-fc"/);
  assert.match(html, /id="season-group"/);
  // 설명은 표 아래에 늘어놓지 않고 제목 옆 도움말에 담습니다. 툴팁은 선수 분석과 같은 chart-tip.js 입니다.
  assert.doesNotMatch(html, /fc-note/);
  assert.match(html, /id="ts-title">[^<]*<\/h3>\s*<button type="button" class="fc-help" id="fc-help" aria-label="예측 설명" aria-describedby="fc-help-text" hidden>/);
  assert.match(html, /js\/chart-tip\.js/);
  assert.ok(html.indexOf('js/stats/forecast.js') < html.indexOf('js/player-stats/page.js'));
});
````

- [ ] **Step 2: 실패하는지 보기**

Run: `npm test`
Expected: FAIL. `stats/forecast.js` 가 없어 실패

- [ ] **Step 3: 구현**

`dashboard_js/css/stats.css` (고침)

````diff
diff --git a/dashboard_js/css/stats.css b/dashboard_js/css/stats.css
index d82edc0..eca9f0e 100644
--- a/dashboard_js/css/stats.css
+++ b/dashboard_js/css/stats.css
@@ -125,6 +125,11 @@ a.tabbtn { text-decoration: none; display: inline-flex; align-items: center; }
 .ts-pager-top { margin-top: 0; }
 .ts-empty { margin: 0 0 var(--sp-2); font-size: 0.9rem; }
 .ts-note { margin: var(--sp-2) 0 0; font-size: 0.85rem; }
+/* 예측 묶음(2026-12-25): 값 옆의 범위, '군 복무' 칸, 이름 옆 '미필' 표시 */
+.ts-head { display: flex; align-items: baseline; min-width: 0; }
+.ts-table .fc-cell { white-space: nowrap; }
+.fc-range, .fc-away { color: var(--text-muted); font-size: 0.8rem; }
+.fc-tag { margin-left: var(--sp-1); padding: 0 var(--sp-1); border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.72rem; color: var(--text-muted); }
 /* 롤링 묶음(Savant Rolling Windows 모양, 2026-12-21): 카드 세 장(50·100·250타석), 줄마다 THEN·NOW·Δ.
    위 5명(좋아짐) · 점선 · 아래 5명(나빠짐). '전체 보기'는 카드 높이(열 줄 + 점선)를 그대로 두고 안에서 스크롤합니다. */
 .rl-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--sp-4); }
````

`dashboard_js/css/style.css` (고침)

````diff
diff --git a/dashboard_js/css/style.css b/dashboard_js/css/style.css
index 4ba6b26..23f1e79 100644
--- a/dashboard_js/css/style.css
+++ b/dashboard_js/css/style.css
@@ -1628,6 +1628,9 @@ h4 {
     text-decoration: underline;
     text-underline-offset: 2px;
 }
+/* wRC+ 예측 제목 옆 ? 단추(선수 분석 카드, 선수 통계 예측 보기). 설명은 js/chart-tip.js 가 보여 줍니다. */
+.fc-help { margin-left: var(--sp-1); flex: none; width: 1.15rem; height: 1.15rem; padding: 0; border: 1px solid var(--border-color); border-radius: 50%; background: var(--bg-card); color: var(--text-secondary); font: inherit; font-size: 0.72rem; font-weight: 700; line-height: 1; cursor: help; }
+.fc-help[hidden] { display: none; }
 /* 개인 순위 이름 링크: .lr-name(flex:1·말줄임) 레이아웃·기본색 유지 */
 a.lr-name.player-link {
     color: var(--text-primary);
````

`dashboard_js/js/player-stats/page.js` (고침)

````diff
diff --git a/dashboard_js/js/player-stats/page.js b/dashboard_js/js/player-stats/page.js
index 11705d1..474c4da 100644
--- a/dashboard_js/js/player-stats/page.js
+++ b/dashboard_js/js/player-stats/page.js
@@ -17,7 +17,8 @@
   // 'pct' 는 백분위 묶음(Savant Percentile Rankings 순위표, js/stats/pctboard.js, 2026-12-20)입니다.
   // 'roll' 은 롤링 묶음(Savant Rolling Windows 순위표, js/stats/rollboard.js, 2026-12-20)입니다.
   // 'swtk' 는 Swing/Take 묶음(Savant Swing/Take 순위표, js/stats/swtake.js, 2026-12-20)입니다.
-  const GROUPS_BY_TAB = { bat: ['dash', 'std', 'adv', 'sit', 'val', 'roll', 'swtk', 'pct', 'custom'], pit: ['dash', 'std', 'adv', 'pitch', 'loc', 'roll', 'swtk', 'pct', 'custom'] };
+  // 'fc' 는 예측 묶음(wRC+ 3년 예측, js/stats/forecast.js, 2026-12-25)입니다. 시즌·최소를 쓰지 않습니다.
+  const GROUPS_BY_TAB = { bat: ['dash', 'std', 'adv', 'sit', 'val', 'fc', 'roll', 'swtk', 'pct', 'custom'], pit: ['dash', 'std', 'adv', 'pitch', 'loc', 'roll', 'swtk', 'pct', 'custom'] };
   const SY_MODES = ['season', 'all', 'career'];
   const SPT_KEYS = ['', 'fb', 'br', 'os', 'FF', 'SI', 'FC', 'SL', 'ST', 'CU', 'CH', 'FS', 'KN', 'SV'];
   const SMIN_STEPS = [1, 100, 250, 500, 1000, 2000];
@@ -121,6 +122,7 @@
     if (group === 'pct') return TS.pctboard.keys(tab);
     if (group === 'roll') return TS.rollboard.keys();
     if (group === 'swtk') return TS.swtake.keys();
+    if (group === 'fc') return TS.forecast.keys();
     if (group === 'custom') keys = (custom && custom.length ? custom : G.dash).slice();
     else keys = (G[group] || G.dash).slice();
     // 2007 이전은 wRC+ 가 비므로 대시보드에 OPS+ 를 붙입니다(팀 통계와 같음).
@@ -142,6 +144,7 @@
     pct: [['pr_prv', 'desc'], ['pr_brv', 'desc']],
     swtk: [['st_all', 'desc']],
     loc: [['gl', 'desc'], ['gln', 'desc']],
+    fc: [['fc_1', 'desc'], ['fc_2', 'desc'], ['fc_3', 'desc']],
   };
 
   // rows 를 주면 모든 선수가 값 없음(null)인 칸(예: 2007년 이전 wRC+)은 기본 정렬에서 건너뜁니다.
@@ -154,7 +157,7 @@
     const pref = tab === 'bat' && (group === 'sit' || group === 'val') ? SORT_PREF[group]
       : tab === 'pit' && group === 'pitch' ? SORT_PREF.pitch
         : group === 'pct' ? SORT_PREF.pct
-            : group === 'swtk' || group === 'loc' ? SORT_PREF[group] : SORT_PREF[tab];
+            : group === 'swtk' || group === 'loc' || group === 'fc' ? SORT_PREF[group] : SORT_PREF[tab];
     for (const [k, d] of pref) if (keys.includes(k) && has(k)) return { key: k, dir: d };
     return { key: keys[0], dir: 'desc' };
   }
@@ -272,6 +275,7 @@
     }
     if (st.group === 'roll') return !!(store.rolls && store.rolls[rollKey(st)]);
     if (st.group === 'swtk') return !!(store.swtk && store.swtk[swtkKey(st)]);
+    if (st.group === 'fc') return !!store.forecast;
     if (st.group === 'loc') return !!locMissing(st.season) || !!(store.loc && store.loc[st.season]);
     return !isPitchGroup(st) || !!(store.arsenal && store.arsenal[st.season]);
   }
@@ -349,6 +353,8 @@
     swtk: {},
     // 수비 제외 WAR(loadWar 결과)입니다. 키는 warKey(시즌:탭)입니다.
     war: {},
+    // wRC+ 예측(loadForecast 결과)입니다. 시즌과 상관없이 한 벌입니다.
+    forecast: null,
     // 좋은 위치 집계(loadGoodLocation 결과)입니다. 키는 시즌입니다.
     loc: {},
     custom: { bat: null, pit: null }, panelOpen: false,
@@ -432,13 +438,14 @@
       if (stale(S.rolls[rk])) jobs.push(D.loadRolling(base, y, st.tab === 'pit' ? 'P' : 'B').then(r => { S.rolls[rk] = r; }));
     }
     if (needWar(st) && stale(S.war[warKey(st)])) jobs.push(D.loadWar(base, y, st.tab).then(r => { S.war[warKey(st)] = r; }));
+    if (st.group === 'fc' && stale(S.forecast)) jobs.push(D.loadForecast(base).then(r => { S.forecast = r; }));
     if (st.group === 'loc' && !locMissing(y) && stale(S.loc[y])) jobs.push(D.loadGoodLocation(base, y).then(r => { S.loc[y] = r; }));
-    // 롤링은 최소(규정)를 쓰지 않아 순위표가 필요 없습니다.
-    const needGames = (st.min === 'q' && st.group !== 'roll') || (isPitchGroup(st) && st.view === 'stats' && st.mp === 'q');
+    // 롤링과 예측은 최소(규정)를 쓰지 않아 순위표가 필요 없습니다.
+    const needGames = (st.min === 'q' && st.group !== 'roll' && st.group !== 'fc') || (isPitchGroup(st) && st.view === 'stats' && st.mp === 'q');
     if (needGames && y === liveYear() && stale(S.standings)) jobs.push(D.loadStandings(base).then(r => { S.standings = r; }));
     await Promise.all(jobs);
     // 순위표에 경기 수가 없는 팀이 있을 때만 시즌 공통 규정을 받습니다.
-    if (st.min === 'q' && stale(S.reg)) {
+    if (st.min === 'q' && st.group !== 'fc' && stale(S.reg)) {
       const sd = S.season[y];
       const list = (st.tab === 'bat' ? sd.batters : sd.pitchers) || [];
       if (needRegulation(list.map(p => p.player_team).filter(Boolean), rankNow(null).rank)) {
@@ -474,6 +481,7 @@
     document.querySelectorAll('#ts-groups [data-group]').forEach(b => b.classList.toggle('active', b.dataset.group === st.group));
     $('group-sit').hidden = st.tab !== 'bat';
     $('group-val').hidden = st.tab !== 'bat';
+    $('group-fc').hidden = st.tab !== 'bat';
     $('group-pitch').hidden = st.tab !== 'pit';
     $('group-loc').hidden = st.tab !== 'pit';
     // 구종 묶음 고르기: 보기는 늘, 구종·최소 투구 수·최소 PA 는 구종별 성적, 값·손은 구종 구성에서만 보입니다.
@@ -508,8 +516,11 @@
     }
     // 여러 시즌 보기는 시즌 하나·규정이 뜻이 없어 숨깁니다. 롤링은 'THEN·NOW 를 다 채운 선수(2N타석)'가
     // 기준이라 최소를 쓰지 않습니다(evan 26-12-21).
-    $('min-group').hidden = multi || st.group === 'roll';
-    $('min-divider').hidden = st.group === 'roll';
+    // 예측은 마지막 시즌 100타석 이상이 정해진 대상이라 시즌과 최소를 고르지 않습니다.
+    const fc = st.group === 'fc';
+    $('season-group').hidden = fc;
+    $('min-group').hidden = multi || st.group === 'roll' || fc;
+    $('min-divider').hidden = st.group === 'roll' || fc;
     $('season-select').disabled = multi;
     $('rm-select').value = st.rm || 'woba';
     $('col-panel').classList.toggle('hidden', !(st.group === 'custom' && S.panelOpen));
@@ -644,6 +655,12 @@
       Object.assign(tbl, addLoc(tbl, lc && lc.values));
     }
     $('ts-note').hidden = !(needWar(st) && keysNow().includes('war'));
+    $('fc-help').hidden = st.group !== 'fc';
+    if (st.group === 'fc') {
+      renderForecastGroup(alerts);
+      renderAlerts(alerts);
+      return;
+    }
     let qualOf = () => null;
     if (st.min === 'q') {
       const rk = rankNow(alerts);
@@ -805,11 +822,41 @@
     setPager(rows.length ? pagerHtml(pg, rows.length, st.size).replace(/명/g, st.sy === 'all' ? '줄' : '명') : '');
   }
 
-  /** 다른 묶음 칸 정의(columns.pdef)에 없는 백분위·롤링·Swing/Take 칸 정의입니다. */
+  /**
+   * 예측 묶음(wRC+ 3년 예측)을 그립니다. 대상은 API 가 정하므로 팀·포지션만 거릅니다. 팀은 겨울에 옮긴
+   * 새 팀이라 고르개도 예측 줄로 채웁니다. 미필 선수는 이름 옆에 표시합니다.
+   */
+  function renderForecastGroup(alerts) {
+    const st = S.st, T = TS.table, B = TS.forecast, esc = T.esc;
+    errAlerts(alerts, S.forecast.errors);
+    const base = S.forecast.data.base_season, all = B.rows(S.forecast.data);
+    fillSelect('team-select', teamsOf(all), 'team');
+    fillSelect('pos-select', positionsOf(all), 'pos');
+    const rows = filterRows(all, Object.assign({}, st, { min: 'all' }), () => null);
+    const keys = B.keys(), cols = keys.map(k => B.def(k, base));
+    const sort = pickSort(st, keys, all);
+    const pg = T.pageOf(rows.length, { size: st.size, index: st.page });
+    if (pg.index !== st.page) { st.page = pg.index; writeUrl(true); }
+    const [name, team] = idCols();
+    const ids = [Object.assign({}, name, { html: r => name.html(r) + (r.note ? ` <span class="fc-tag">${esc(r.note)}</span>` : '') }), team];
+    S.last = { cols: cols, rows: rows, league: null, sort: sort, idCols: ids, all: all };
+    $('ts-title').textContent = B.title(st, base, rows.length);
+    if (!all.length) {
+      $('ts-table').innerHTML = createEmptyState('예측 자료가 없습니다.');
+    } else {
+      $('ts-table').innerHTML = (rows.length ? '' : '<p class="text-muted ts-empty">조건에 맞는 선수가 없습니다.</p>')
+        + T.renderTable({ cols: cols, rows: rows, league: null, sort: sort, idCols: ids, page: { size: st.size, index: st.page } });
+    }
+    $('fc-help').dataset.tip = $('fc-help-text').textContent = B.helpText();
+    setPager(rows.length ? pagerHtml(pg, rows.length, st.size) : '');
+  }
+
+  /** 다른 묶음 칸 정의(columns.pdef)에 없는 백분위·롤링·Swing/Take·예측 칸 정의입니다. */
   function extraDef(key) {
     if (S.st.group === 'pct' && TS.pctboard) return TS.pctboard.def(S.st.tab, key);
     if (S.st.group === 'roll' && TS.rollboard) return TS.rollboard.def(S.st.tab, key, S.st.rm);
     if (S.st.group === 'swtk' && TS.swtake) return TS.swtake.def(S.st.tab, key);
+    if (S.st.group === 'fc' && TS.forecast) return TS.forecast.def(key, S.forecast && S.forecast.data.base_season);
     return null;
   }
 
@@ -903,7 +950,7 @@
         if (g !== 'pitch') Object.assign(S.st, { view: 'stats', pt: '', mp: 'q', mpa: 1, val: 'pct', hand: '' });
         resetView();
         // 구종 묶음은 구종 집계를 따로 받아야 해서 refresh 로 갑니다(이미 받았으면 바로 그림).
-        if (isPitchGroup(S.st) || g === 'pct' || g === 'roll' || g === 'swtk' || g === 'loc' || needWar(S.st)) { refresh(); return; }
+        if (isPitchGroup(S.st) || g === 'pct' || g === 'roll' || g === 'swtk' || g === 'loc' || g === 'fc' || needWar(S.st)) { refresh(); return; }
         writeUrl();
       }
       render();
````

`dashboard_js/js/stats/forecast.js` (새 파일)

````javascript
/*
 * 선수 통계 타격 탭 '예측' 보기(2026-12-25)의 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 *
 * 한 줄이 선수 한 명이고 값은 GET /stats/forecast 입니다. 칸 키는 'fc_' 로 시작합니다.
 * 해마다의 예측은 fc_1·fc_2·fc_3 이고, 범위는 값 옆에 작게 적습니다. '군 복무'인 해는 값이 null 이라
 * 정렬하면 맨 아래로 갑니다(stats/table.js sortRows).
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  // 선수 분석의 예측 카드(js/player-analytics/forecast.js)와 같은 말입니다(test/forecast_card.test.js 가 대조).
  const NOTES = [
    '그해 100타석 이상 들어섰을 때의 예측입니다. 100타석을 넘긴 타자가 다시 100타석을 넘긴 비율은 1년 뒤 74%, 2년 뒤 64%, 3년 뒤 58%입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다. wRC+는 한 시즌에 운만으로도 18점쯤 흔들립니다.',
    '그해 타석이 적으면 실제 값은 예측보다 낮은 편입니다.',
  ];

  function keys() { return ['fc_age', 'fc_base', 'fc_1', 'fc_2', 'fc_3']; }

  /** 칸 정의입니다. base 는 마지막 시즌입니다(모르면 null). */
  function def(key, base) {
    const o = { key: key, kind: 'idx', range: false, better: 'high' };
    const year = n => (base ? String(base + n) : '');
    if (key === 'fc_age') return Object.assign(o, { label: '나이', better: 'low', desc: `${year(1)}년 나이(연도 − 태어난 연도)입니다.` });
    if (key === 'fc_base') return Object.assign(o, { label: `${year(0)} wRC+`, desc: '마지막 시즌의 wRC+ 기록입니다. 리그 평균이 100 입니다.' });
    const m = /^fc_([123])$/.exec(key);
    if (!m) return null;
    const n = Number(m[1]);
    return Object.assign(o, {
      label: `${year(n)} 예측`, cls: 'fc-cell', html: r => cellHtml(r, n),
      desc: `${n}년 뒤 wRC+ 예측과 범위입니다. 최근 5년 성적에서 출발해 세 방법(나이 계수, 비슷했던 타자 30명, 회귀)으로 구한 값을 평균했습니다.\n${NOTES[1]}`,
    });
  }

  function cellHtml(r, n) {
    const f = r.fc[n - 1];
    if (!f) return '-';
    if (f.note) return `<span class="fc-away">${TS.table.esc(f.note)}</span>`;
    return `${Math.round(f.wrc)} <small class="fc-range">${Math.round(f.lo)}~${Math.round(f.hi)}</small>`;
  }

  /** API 응답을 표 줄로 바꿉니다. */
  function rows(data) {
    return ((data && data.players) || []).map(function (p) {
      const o = { id: p.player_id, name: p.name, team: p.team || '', pos: p.pos || '', note: p.note || '',
        fc: p.forecast || [], fc_age: p.age, fc_base: p.base_wrc };
      [1, 2, 3].forEach(function (n) {
        const f = o.fc[n - 1];
        o['fc_' + n] = f && !f.note ? f.wrc : null;
      });
      return o;
    });
  }

  function title(st, base, n) {
    const parts = [base ? `${base} 시즌까지의 기록` : ''].concat(st.team || [], st.pos || [], `${n}명`).filter(Boolean);
    return `타자 wRC+ 예측 (${parts.join(', ')})`;
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText() { return ['예측 읽는 법'].concat(NOTES).join('\n'); }

  const api = { NOTES, keys, def, rows, title, helpText };
  TS.forecast = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
````

`dashboard_js/js/stats/table.js` (고침)

````diff
diff --git a/dashboard_js/js/stats/table.js b/dashboard_js/js/stats/table.js
index b5c8a38..62aa26a 100644
--- a/dashboard_js/js/stats/table.js
+++ b/dashboard_js/js/stats/table.js
@@ -99,6 +99,7 @@
    * 줄 하나입니다. at 은 정렬한 전체 줄에서의 자리(0부터)와 줄 수 { i, n } 입니다.
    * opt.shadeSorted 면 정렬한 칸을 위에서부터 빨간 농도로, opt.heat(줄, 칸) 이 -1~1 을 주면
    * 그 칸을 빨강(+)·파랑(-)으로 칠합니다(선수 통계 구종 묶음, Savant 모양, 2026-12-19).
+   * 데이터 칸 정의에 html(줄) 이 있으면 값 대신 그 HTML 을 씁니다(예측 범위, 2026-12-25). cls 는 칸 클래스입니다.
    * 앞 칸에 html(줄) 이 있으면 그 HTML 을 그대로 씁니다(사진·로고·구종 배지, 부르는 쪽이 이스케이프).
    * 칸 정의·묶음 머리글에 sep 이 있으면 그 칸 왼쪽에 세로선(ts-sep)을 긋습니다(Swing/Take 존 구분, 2026-12-21).
    */
@@ -123,6 +124,7 @@
       if (c.index && !isLeague) k.push(indexClass(v, c.index));
       if ((c.kind === 'signed0' || c.kind === 'signed1') && !missing(v)) k.push(v > 0 ? 'ts-pos' : v < 0 ? 'ts-neg' : '');
       if (c.sep) k.push('ts-sep');
+      if (c.cls) k.push(c.cls);
       const cl = k.filter(Boolean).join(' ');
       let st = '';
       const ht = !isLeague && opt.heat && !missing(v) ? opt.heat(r, c) : null;
@@ -130,7 +132,7 @@
       else if (!isLeague && opt.shadeSorted && at && opt.sort && opt.sort.key === c.key && !missing(v)) {
         st = bg(HOT, 0.85 * (at.n > 1 ? 1 - at.i / (at.n - 1) : 1));
       }
-      h += `<td${cl ? ` class="${cl}"` : ''}${st}>${esc(C().fmt(v, c.kind))}</td>`;
+      h += `<td${cl ? ` class="${cl}"` : ''}${st}>${c.html && !isLeague ? c.html(r) : esc(C().fmt(v, c.kind))}</td>`;
     }
     return h + '</tr>';
   }
````

`dashboard_js/pages/player-stats.html` (고침)

````diff
diff --git a/dashboard_js/pages/player-stats.html b/dashboard_js/pages/player-stats.html
index 6b3790d..670433d 100644
--- a/dashboard_js/pages/player-stats.html
+++ b/dashboard_js/pages/player-stats.html
@@ -62,6 +62,7 @@
             <button type="button" class="tabbtn" data-group="adv">고급</button>
             <button type="button" class="tabbtn" data-group="sit" id="group-sit">상황</button>
             <button type="button" class="tabbtn" data-group="val" id="group-val" title="WAR 을 타격·주루·포지션·조정+대체로 나눠 봅니다.">가치</button>
+            <button type="button" class="tabbtn" data-group="fc" id="group-fc" title="앞으로 3년의 wRC+ 예측과 범위">예측</button>
             <button type="button" class="tabbtn" data-group="pitch" id="group-pitch" hidden>구종</button>
             <button type="button" class="tabbtn" data-group="loc" id="group-loc" title="카운트와 구종에 맞는 좋은 위치에 던진 비율(GoodLOC%)" hidden>위치</button>
             <button type="button" class="tabbtn" data-group="roll" title="Savant Rolling Windows 모양: 시즌 마지막 N타석과 시즌 전체의 wOBA·타율·장타율">롤링</button>
@@ -72,7 +73,7 @@
 
         <div class="card ctrl-card">
             <div class="card-body ctrl-bar">
-                <div class="ctrl-group">
+                <div class="ctrl-group" id="season-group">
                     <label for="season-select"><strong>시즌</strong></label>
                     <select id="season-select" class="input" style="max-width:120px;">
                         <option value="">불러오는 중…</option>
@@ -208,7 +209,10 @@
         <section>
             <div class="card ts-card">
                 <div class="card-header">
-                    <h3 class="card-title" id="ts-title">타자</h3>
+                    <div class="ts-head">
+                        <h3 class="card-title" id="ts-title">타자</h3>
+                        <button type="button" class="fc-help" id="fc-help" aria-label="예측 설명" aria-describedby="fc-help-text" hidden>?</button><span id="fc-help-text" class="sr-only" hidden></span>
+                    </div>
                     <div class="ts-actions">
                         <!-- 위쪽 쪽 넘기기: 아래 쪽 넘기기와 같은 내용입니다(evan 26-12-20). -->
                         <div id="ts-pager-top" class="ts-pager ts-pager-top"></div>
@@ -226,6 +230,7 @@
 
     <script src="../js/api.js"></script>
     <script src="../js/components.js"></script>
+    <script src="../js/chart-tip.js"></script>
     <script src="../js/stats/metrics.js"></script>
     <script src="../js/stats/columns.js"></script>
     <script src="../js/stats/data.js"></script>
@@ -234,6 +239,7 @@
     <script src="../js/stats/pctboard.js"></script>
     <script src="../js/stats/rollboard.js"></script>
     <script src="../js/stats/swtake.js"></script>
+    <script src="../js/stats/forecast.js"></script>
     <script src="../js/stats/table.js"></script>
     <script src="../js/player-stats/page.js"></script>
 </body>
````

- [ ] **Step 4: 통과하는지 보기**

Run: `npm test`
Expected: JS 651개 통과

- [ ] **Step 5: Commit**

```bash
git add dashboard_js/css/stats.css dashboard_js/css/style.css dashboard_js/js/player-stats/page.js dashboard_js/js/stats/forecast.js dashboard_js/js/stats/table.js dashboard_js/pages/player-stats.html test/forecast_stats.test.js
git commit -m "feat(stats): forecast view in player stats" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 7: 선수 분석 예측 카드

**Files:**
- Create: `dashboard_js/js/player-analytics/forecast.js`
- Modify: `dashboard_js/css/player-analytics.css`, `dashboard_js/js/api.js`, `dashboard_js/pages/player-analytics.html`
- Regenerate: `dashboard_js/data/table_lineage.json`
- Test: `test/forecast_card.test.js`

**Interfaces:**
- Consumes: Task 5 의 `GET /players/:id/forecast`, Task 6 의 `NOTES`·`helpText()`(같은 문구인지 테스트가 견줌)와 `.fc-help`.
- Produces: `PlayerAnalytics.forecast`, `api.getPlayerForecast(id)`.

Percentile Rankings 카드 아래에 둡니다. 대상이 아닌 선수와 퓨처스 보기에서는 나오지 않습니다. 비슷했던 타자는 이름에 링크를 걸고 그해 wRC+ 를 적습니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`test/forecast_card.test.js` (새 파일)

````javascript
// 선수 분석의 wRC+ 예측 카드입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/forecast.js', 'player-analytics/forecast.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const F = ctx.TeamStats.forecast;
const A = ctx.PlayerAnalytics.forecast;
const plain = (x) => JSON.parse(JSON.stringify(x));

const year = (season, wrc) => ({ season, wrc, lo: wrc - 30, hi: wrc + 30 });
const away = (season) => ({ season, note: '군 복무' });
const PLAIN = [year(2027, 120.4), year(2028, 118), year(2029, 115)];
const BACK = [away(2027), away(2028), year(2029, 101)];

const card = (forecast, history) => ({ base_season: 2026, note: null, forecast,
  history: history || [{ season: 2022, wrc: 80 }, { season: 2023, wrc: 95 }, { season: 2025, wrc: 110 }, { season: 2026, wrc: 131 }],
  comps: [{ player_id: 7, name: '가<타자', season: 2015, wrc: 142.6 }, { player_id: 8, name: '나타자', season: 2012, wrc: null }] });
const count = (s, w) => s.split(w).length - 1;

test('그래프: 빈 시즌에서 기록 선이 끊기고 예측은 마지막 기록에서 이어집니다', () => {
  const svg = A.chartSvg(card(PLAIN), 800);
  assert.equal(count(svg, 'class="pa-fc-line"'), 2);
  assert.equal(count(svg, 'pa-fc-dash'), 1);
  assert.equal(count(svg, 'class="pa-fc-band"'), 1);
  assert.equal(count(svg, 'class="pa-fc-pt"'), 4);
  assert.equal(count(svg, 'pa-fc-pt--new'), 3);
  assert.ok(svg.includes('data-tip="2027년 예측\nwRC+ 120\n80% 구간 90~150"') && !svg.includes('NaN'));
});

test("그래프: '군 복무'면 점선과 띠를 끊고, 돌아온 해는 세로선으로 범위를 보입니다", () => {
  const back = A.chartSvg(card(BACK), 800);
  assert.equal(count(back, 'pa-fc-dash') + count(back, 'class="pa-fc-band"'), 0);
  assert.equal(count(back, 'class="pa-fc-bar"'), 1);
  assert.equal(count(back, 'pa-fc-pt--new'), 1);
  const all = A.chartSvg(card([away(2027), away(2028), away(2029)]), 800);
  assert.ok(!all.includes('pa-fc-pt--new') && !all.includes('NaN'));
});

test('그래프: 기록이 한 해뿐이거나 폭이 좁아도 그립니다', () => {
  const svg = A.chartSvg(card(PLAIN, [{ season: 2026, wrc: 131 }]), 200);
  assert.ok(svg.includes('viewBox="0 0 280 260"') && !svg.includes('NaN'));
});

test('카드: 값과 범위, 군 복무, 비슷했던 타자', () => {
  const html = A.bodyHtml(card(BACK));
  assert.equal(count(html, '<b class="pa-fc-away">군 복무</b>'), 2);
  assert.ok(html.includes('<b>101</b><span class="pa-fc-range">71~131</span>'));
  assert.ok(html.includes('<a class="player-link" href="player-analytics?id=7">가&lt;타자</a> 2015년 <span>wRC+ 143</span></li>'));
  assert.ok(html.includes('>나타자</a> 2012년</li>'));
});

test('긴 설명은 카드에 늘어놓지 않고 제목 옆 도움말에 담습니다', () => {
  const html = A.bodyHtml(card(PLAIN));
  A.NOTES.forEach(n => assert.ok(!html.includes(n)));
  assert.deepEqual(A.helpText().split('\n'), ['예측 읽는 법', ...A.NOTES]);
  const page = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.match(page, /<button type="button" class="fc-help" id="pa-fc-help" aria-label="예측 설명" aria-describedby="pa-fc-help-text">/);
});

test('두 화면이 같은 한계 문구를 적습니다', () => {
  assert.deepEqual(plain(F.NOTES), plain(A.NOTES));
  assert.equal(F.helpText(), A.helpText());
  assert.match(F.NOTES[0], /74%, 2년 뒤 64%, 3년 뒤 58%/);
});

test('화면 파일: 자리와 스크립트, 퓨처스 보기에서 감추기', () => {
  const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.ok(html.indexOf('id="pa-pct-card"') < html.indexOf('id="pa-fc-card"'));
  assert.ok(html.indexOf('id="pa-fc-card"') < html.indexOf('id="pa-fut-section"'));
  assert.match(html, /player-analytics\/forecast\.js/);
  assert.match(readFileSync('dashboard_js/css/player-analytics.css', 'utf8'), /\.pa-futures > \.pa-card--fc \{ display: none; \}/);
});
````

- [ ] **Step 2: 실패하는지 보기**

Run: `npm test`
Expected: FAIL. `player-analytics/forecast.js` 가 없어 실패

- [ ] **Step 3: 구현**

`dashboard_js/css/player-analytics.css` (고침)

````diff
diff --git a/dashboard_js/css/player-analytics.css b/dashboard_js/css/player-analytics.css
index 38ef688..0585c85 100644
--- a/dashboard_js/css/player-analytics.css
+++ b/dashboard_js/css/player-analytics.css
@@ -200,6 +200,32 @@
 .pa-futures > #pa-fut-section { display: block; }
 .pa-futures > .detailed-stats-container:not(#pa-fut-section) { display: none; }
 .pa-fut-total td { font-weight: 700; border-top: 2px solid var(--border-color); }
+/* wRC+ 예측 카드(2026-12-25): 카드 줄 전체 폭입니다. 1군 성적의 예측이라 퓨처스 보기에서는 감춥니다. */
+.pa-card--fc { grid-column: 1 / -1; }
+.pa-futures > .pa-card--fc { display: none; }
+.pa-card--fc .pa-card-tabs { align-items: center; }
+.pa-fc-tag { padding: 0 var(--sp-1); border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.75rem; color: var(--text-muted); }
+.pa-fc-nums { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-2) var(--sp-8); margin-bottom: var(--sp-4); font-variant-numeric: tabular-nums; }
+.pa-fc-num { display: flex; align-items: baseline; gap: var(--sp-2); }
+.pa-fc-num b { font-size: 1.6rem; line-height: 1.2; }
+.pa-fc-num b.pa-fc-away { font-size: 1rem; color: var(--text-muted); }
+.pa-fc-year, .pa-fc-range { font-size: 0.85rem; color: var(--text-muted); }
+#pa-fc-chart { min-height: 260px; }
+.pa-fc-svg { display: block; max-width: 100%; }
+.pa-fc-grid { stroke: var(--border-color); stroke-width: 1; }
+.pa-fc-avg { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 3; }
+.pa-fc-tick { font-size: 11px; fill: var(--text-muted); }
+.pa-fc-band { fill: var(--primary); opacity: 0.16; }
+.pa-fc-bar { stroke: var(--primary); stroke-width: 6; opacity: 0.25; }
+.pa-fc-line { fill: none; stroke: var(--primary); stroke-width: 2; stroke-linejoin: round; }
+.pa-fc-dash { stroke-dasharray: 5 4; }
+.pa-fc-pt { fill: var(--primary); stroke: var(--bg-secondary); stroke-width: 1.5; }
+.pa-fc-pt--new { fill: var(--bg-secondary); stroke: var(--primary); stroke-width: 2; }
+.pa-fc-comps { display: flex; flex-wrap: wrap; gap: var(--sp-1) var(--sp-4); margin: var(--sp-3) 0 0; font-size: 0.9rem; }
+.pa-fc-comps ul { display: flex; flex-wrap: wrap; gap: var(--sp-1) var(--sp-4); margin: 0; padding: 0; list-style: none; color: var(--text-muted); }
+.pa-fc-comps .player-link { color: var(--primary); text-decoration: underline; text-underline-offset: 2px; }
+.pa-fc-comps li span { color: var(--text-primary); }
+.pa-fc-note { margin: var(--sp-4) 0 0; font-size: 0.8rem; color: var(--text-muted); }
 /* 시즌이 많아도 통산 줄까지 보이게 공용 표의 높이 제한(800px)을 풉니다. */
 #pa-fut-content .table-container { max-height: none; }
 
````

`dashboard_js/js/api.js` (고침)

````diff
diff --git a/dashboard_js/js/api.js b/dashboard_js/js/api.js
index 7ac3ae9..4305c39 100644
--- a/dashboard_js/js/api.js
+++ b/dashboard_js/js/api.js
@@ -150,6 +150,19 @@ class API {
         }
     }
 
+    /** 타자 wRC+ 3년 예측입니다. 대상이 아니거나 못 받으면 null 이고, 화면은 카드를 보이지 않습니다. */
+    static async getPlayerForecast(playerId) {
+        try {
+            const response = await fetch(`${API_BASE_URL}/players/${encodeURIComponent(playerId)}/forecast`);
+            if (!response.ok) return null;
+            const data = await response.json();
+            return data.forecast && data.forecast.length ? data : null;
+        } catch (error) {
+            console.error('Error fetching forecast:', error);
+            return null;
+        }
+    }
+
     /** 퓨처스(2군) 시즌 기록 { batter, pitcher }. 실패하면 null 입니다(기록이 없는 것과 구분합니다). */
     static async getPlayerFutures(playerId) {
         try {
````

`dashboard_js/js/player-analytics/forecast.js` (새 파일)

````javascript
/*
 * 선수 분석의 wRC+ 예측 카드(2026-12-25)를 만드는 순수 함수입니다. 화면(DOM)에는 손대지 않습니다.
 * 입력은 GET /players/:id/forecast 입니다. 기록은 실선, 예측은 점선, 범위는 옅은 띠입니다.
 * '군 복무'인 해는 값이 없어 점선과 띠를 끊습니다. 기록도 빈 시즌에서는 선을 잇지 않습니다.
 */
(function (root) {
  'use strict';
  const PA = root.PlayerAnalytics = root.PlayerAnalytics || {};

  const NOTES = [
    '그해 100타석 이상 들어섰을 때의 예측입니다. 100타석을 넘긴 타자가 다시 100타석을 넘긴 비율은 1년 뒤 74%, 2년 뒤 64%, 3년 뒤 58%입니다.',
    '범위는 80% 예측 구간입니다. 실제 값이 10번 중 8번 이 안에 드는 폭입니다. wRC+는 한 시즌에 운만으로도 18점쯤 흔들립니다.',
    '그해 타석이 적으면 실제 값은 예측보다 낮은 편입니다.',
  ];
  const HEIGHT = 260;
  const BOX = { left: 36, right: 16, top: 12, bottom: 28 };

  function esc(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }
  const range = f => `${Math.round(f.lo)}~${Math.round(f.hi)}`;

  /** 해가 이어지는 점끼리 묶습니다. 빈 해가 있으면 거기서 끊습니다. */
  function runs(points) {
    const out = [];
    points.forEach(function (p) {
      const last = out[out.length - 1];
      if (last && last[last.length - 1].season === p.season - 1) last.push(p);
      else out.push([p]);
    });
    return out;
  }

  /** 세로축 눈금입니다. 50 단위로 모든 값과 100 을 담습니다. */
  function ticks(values) {
    const lo = Math.floor(Math.min(50, ...values) / 50) * 50, hi = Math.ceil(Math.max(150, ...values) / 50) * 50;
    const out = [];
    for (let v = lo; v <= hi; v += 50) out.push(v);
    return out;
  }

  function chartSvg(data, width) {
    const W = Math.max(280, Math.round(width || 760));
    const past = data.history || [], fut = data.forecast.filter(f => !f.note);
    const first = past.length ? past[0].season : data.base_season, last = data.forecast[data.forecast.length - 1].season;
    const ys = ticks(past.map(p => p.wrc).concat(...fut.map(f => [f.lo, f.hi])));
    const x = s => BOX.left + (s - first) / (last - first) * (W - BOX.left - BOX.right);
    const y = v => BOX.top + (ys[ys.length - 1] - v) / (ys[ys.length - 1] - ys[0]) * (HEIGHT - BOX.top - BOX.bottom);
    const at = (s, v) => `${x(s).toFixed(1)},${y(v).toFixed(1)}`;
    let h = `<svg class="pa-fc-svg" viewBox="0 0 ${W} ${HEIGHT}" width="${W}" height="${HEIGHT}" role="img" aria-label="시즌별 wRC+ 기록과 예측">`;
    ys.forEach(function (v) {
      h += `<line class="${v === 100 ? 'pa-fc-avg' : 'pa-fc-grid'}" x1="${BOX.left}" x2="${W - BOX.right}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`
        + `<text class="pa-fc-tick" x="${BOX.left - 6}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${v}</text>`;
    });
    // 해 이름은 한 칸이 44px 보다 좁으면 건너뛰며 적고, 마지막 해부터 거꾸로 셉니다.
    const step = Math.max(1, Math.ceil(44 / ((W - BOX.left - BOX.right) / (last - first))));
    for (let s = last; s >= first; s -= step) h += `<text class="pa-fc-tick" x="${x(s).toFixed(1)}" y="${HEIGHT - 8}" text-anchor="middle">${s}</text>`;

    // 예측은 마지막 기록에서 이어집니다. 첫해가 '군 복무'면 잇지 않습니다.
    const tail = past.length && past[past.length - 1].season === data.base_season ? past[past.length - 1] : null;
    const start = tail ? [{ season: tail.season, wrc: tail.wrc, lo: tail.wrc, hi: tail.wrc }] : [];
    runs(start.concat(fut)).filter(r => r.length > 1).forEach(function (r) {
      h += `<path class="pa-fc-band" d="M${r.map(p => at(p.season, p.hi)).concat(r.slice().reverse().map(p => at(p.season, p.lo))).join(' L')}Z"/>`
        + `<polyline class="pa-fc-line pa-fc-dash" points="${r.map(p => at(p.season, p.wrc)).join(' ')}"/>`;
    });
    runs(past).filter(r => r.length > 1).forEach(function (r) {
      h += `<polyline class="pa-fc-line" points="${r.map(p => at(p.season, p.wrc)).join(' ')}"/>`;
    });
    // 앞뒤 해가 비어 띠가 없는 예측은 세로선으로 범위를 보입니다.
    runs(start.concat(fut)).filter(r => r.length === 1 && r[0].season > data.base_season).forEach(function (r) {
      h += `<line class="pa-fc-bar" x1="${x(r[0].season).toFixed(1)}" x2="${x(r[0].season).toFixed(1)}" y1="${y(r[0].hi).toFixed(1)}" y2="${y(r[0].lo).toFixed(1)}"/>`;
    });
    const dot = (p, cls, tip) => `<circle class="${cls}" cx="${x(p.season).toFixed(1)}" cy="${y(p.wrc).toFixed(1)}" r="4.5" data-tip="${esc(tip)}"/>`;
    past.forEach(p => { h += dot(p, 'pa-fc-pt', `${p.season}년 기록\nwRC+ ${Math.round(p.wrc)}`); });
    fut.forEach(f => { h += dot(f, 'pa-fc-pt pa-fc-pt--new', `${f.season}년 예측\nwRC+ ${Math.round(f.wrc)}\n80% 구간 ${range(f)}`); });
    return h + '</svg>';
  }

  /** 카드 안쪽입니다. 그래프는 자리(#pa-fc-chart)만 두고 폭을 안 뒤 chartSvg 로 그립니다. */
  function bodyHtml(data) {
    const nums = data.forecast.map(f => `<div class="pa-fc-num"><span class="pa-fc-year">${f.season}</span>`
      + (f.note ? `<b class="pa-fc-away">${esc(f.note)}</b>` : `<b>${Math.round(f.wrc)}</b><span class="pa-fc-range">${range(f)}</span>`) + '</div>').join('');
    const comps = (data.comps || []).map(c => `<li><a class="player-link" href="player-analytics?id=${encodeURIComponent(c.player_id)}">${esc(c.name)}</a> ${c.season}년`
      + (c.wrc === null || c.wrc === undefined ? '' : ` <span>wRC+ ${Math.round(c.wrc)}</span>`) + '</li>').join('');
    return `<div class="pa-fc-nums">${nums}</div><div id="pa-fc-chart"></div>`
      + '<p class="pa-fc-note">실선은 기록, 점선은 예측, 옅은 띠는 80% 예측 구간입니다. 100은 리그 평균입니다.</p>'
      + (comps ? `<div class="pa-fc-comps"><b>비슷했던 타자</b><ul>${comps}</ul></div>` : '');
  }

  /** 제목 옆 ? 단추의 도움말입니다(js/chart-tip.js: 첫 줄이 제목). */
  function helpText() { return ['예측 읽는 법'].concat(NOTES).join('\n'); }

  PA.forecast = { NOTES, runs, ticks, chartSvg, bodyHtml, helpText };
})(typeof window !== 'undefined' ? window : globalThis);
````

`dashboard_js/pages/player-analytics.html` (고침)

````diff
diff --git a/dashboard_js/pages/player-analytics.html b/dashboard_js/pages/player-analytics.html
index edbb52f..b4e0813 100644
--- a/dashboard_js/pages/player-analytics.html
+++ b/dashboard_js/pages/player-analytics.html
@@ -129,6 +129,13 @@
                     <div class="pa-card-body" id="pa-move-body"></div>
                 </div>
 
+                <!-- wRC+ 3년 예측 카드입니다(2026-12-25). 예측 대상 타자만 켭니다(setupForecastCard). -->
+                <div class="pa-card pa-card--fc hidden" id="pa-fc-card">
+                    <div class="pa-card-tabs"><span class="pa-card-tabs-left"><span class="pa-card-tab">wRC+ 예측</span>
+                        <button type="button" class="fc-help" id="pa-fc-help" aria-label="예측 설명" aria-describedby="pa-fc-help-text">?</button><span id="pa-fc-help-text" class="sr-only"></span></span><span class="pa-fc-tag hidden" id="pa-fc-tag"></span></div>
+                    <div class="pa-card-body" id="pa-fc-body"></div>
+                </div>
+
                 <!-- 퓨처스(2군) Standard 표(Savant 마이너리그 표 모양, 2026-12-24). 카드 줄에 pa-futures 가 붙으면
                      이 구역만 보이고 아래 1군 구역은 CSS 로 감춥니다(player-analytics.css). -->
                 <div id="pa-fut-section" class="detailed-stats-container">
@@ -277,6 +284,7 @@
     <script src="../js/player-analytics/rolling.js"></script>
     <script src="../js/player-analytics/battables.js"></script>
     <script src="../js/player-analytics/futtables.js"></script>
+    <script src="../js/player-analytics/forecast.js"></script>
     <script src="../js/player-analytics/movement.js"></script>
     <script src="https://cdn.jsdelivr.net/npm/d3-array@3/dist/d3-array.min.js"></script>
     <script src="https://cdn.jsdelivr.net/npm/d3-contour@4/dist/d3-contour.min.js"></script>
@@ -983,6 +991,44 @@
             }));
         }
 
+        // ---- wRC+ 3년 예측 카드(2026-12-25) ----
+        let fcToken = 0;
+        let fcLast = null;  // 마지막으로 그린 { data, w }
+        function drawForecast() {
+            const box = document.getElementById('pa-fc-chart');
+            if (!fcLast || !box || !box.clientWidth) return;
+            fcLast.w = box.clientWidth;
+            box.innerHTML = window.PlayerAnalytics.forecast.chartSvg(fcLast.data, fcLast.w);
+        }
+        const fcObserver = new ResizeObserver(() => {
+            const box = document.getElementById('pa-fc-chart');
+            if (fcLast && box && box.clientWidth !== fcLast.w) drawForecast();
+        });
+        function hideForecast() {
+            fcToken++;
+            fcLast = null;
+            fcObserver.disconnect();
+            document.getElementById('pa-fc-card').classList.add('hidden');
+            document.getElementById('pa-fc-body').innerHTML = '';
+        }
+        /** 예측 대상이면 카드를 켭니다. 대상이 아니거나 못 받으면 카드가 나오지 않습니다. */
+        async function setupForecastCard(playerId) {
+            const token = ++fcToken;
+            const data = await API.getPlayerForecast(playerId);
+            if (token !== fcToken || !data) return;
+            const tag = document.getElementById('pa-fc-tag');
+            tag.textContent = data.note || '';
+            tag.classList.toggle('hidden', !data.note);
+            const help = window.PlayerAnalytics.forecast.helpText();
+            document.getElementById('pa-fc-help').dataset.tip = help;
+            document.getElementById('pa-fc-help-text').textContent = help;
+            document.getElementById('pa-fc-body').innerHTML = window.PlayerAnalytics.forecast.bodyHtml(data);
+            document.getElementById('pa-fc-card').classList.remove('hidden');
+            fcLast = { data, w: 0 };
+            drawForecast();
+            fcObserver.observe(document.getElementById('pa-fc-chart'));
+        }
+
         // ---- 퓨처스(2군) 보기(2026-12-24) ----
         // Standard 제목 오른쪽 단추로 바꿉니다. 1군 구역은 늦게 온 응답이 hidden 을 풀기도 해서
         // 구역마다 감추지 않고 카드 줄의 pa-futures 클래스 하나로 감춥니다.
@@ -1157,6 +1203,7 @@
             hideMovementCard();
             hideBatPctCard();
             hideFutures();
+            hideForecast();
             hideBatTables();
             headerBar.innerHTML = '';
             cardDiv.innerHTML = createLoadingSpinner();
@@ -1227,6 +1274,8 @@
                 if (isPitcher) hideBatPctCard(); else setupBatPctCard(player, playerId);
                 // 타자 Standard·Advanced 표(1군 타자만).
                 if (!isPitcher) setupBatTables(player, playerId);
+                // wRC+ 예측(예측 대상 타자만).
+                if (!isPitcher) setupForecastCard(playerId);
                 // Standard 표의 퓨처스 보기.
                 setupFutures(player, playerId, isPitcher ? 'pitcher' : 'batter');
 
````

표와 화면의 관계 파일을 다시 만듭니다.

```bash
PYTHONUTF8=1 py scripts/build_lineage.py
```

- [ ] **Step 4: 통과하는지 보기**

Run: `npm test`
Expected: JS 658개 통과

- [ ] **Step 5: Commit**

```bash
git add dashboard_js/css/player-analytics.css dashboard_js/js/api.js dashboard_js/js/player-analytics/forecast.js dashboard_js/pages/player-analytics.html test/forecast_card.test.js dashboard_js/data/table_lineage.json
git commit -m "feat(player): forecast card" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 8: 전체 확인과 미리보기

**Files:** 저장소 밖 `C:/tmp/forecast_check/check.py`

- [ ] **Step 1: 전체 테스트**

JS 와 Python 을 동시에 돌립니다. Python 은 파일을 셋으로 나눕니다.

```bash
export PYTHONUTF8=1; mapfile -t T < <(ls tests/test_*.py); pid=()
npm test > /tmp/js.txt 2>&1 & pid+=($!)
for i in 0 1 2; do a=(); for k in "${!T[@]}"; do [ $((k%3)) = $i ] && a+=("${T[$k]}"); done
  py -m pytest -q -p no:cacheprovider "${a[@]}" > /tmp/py$i.txt 2>&1 & pid+=($!); done
for p in "${pid[@]}"; do wait $p || echo FAIL; done; grep -hE "passed|failed|^ℹ (pass|fail)" /tmp/js.txt /tmp/py?.txt
```

Expected: `FAIL` 이 없고 JS 658개, Python 1,164개 통과·2개 건너뜀입니다.

- [ ] **Step 2: 실제 자료로 계산해 기준값과 견주기**

`C:/tmp/forecast_check/check.py`

````python
"""검증 DB 의 예측을 설계 9장 기준값과 견줍니다.  py check.py 검증DB"""
import sqlite3
import sys

WANT = {"김도영": (165, 161, 162), "오스틴": (158, 155, 152), "안현민": (155, 155, 154),
        "구자욱": (144, 140, 136), "디아즈": (140, 139, 137)}
con = sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True)
bad = 0
for name, want in WANT.items():
    got = [r[0] for r in con.execute("SELECT f.wrc_plus FROM batter_wrc_forecast f JOIN players p USING (player_id) "
                                     "WHERE p.player_name = ? ORDER BY f.season", (name,))]
    off = len(got) != 3 or max(abs(a - b) for a, b in zip(got, want)) > 0.6      # 기준값은 정수로 적은 값입니다
    bad += off
    print(name, got, "기준", want, "<- 다름" if off else "")
sys.exit(bool(bad))
````

`C:/tmp/zips/prev.db` 는 운영 표의 사본에 병역 조사 결과를 넣은 DB 입니다.

```bash
cp C:/tmp/zips/prev.db C:/tmp/forecast_check/verify.db
KBO_DB=C:/tmp/forecast_check/verify.db PYTHONUTF8=1 py forecast/build_wrc_forecast.py --write && PYTHONUTF8=1 py C:/tmp/forecast_check/check.py C:/tmp/forecast_check/verify.db
```

Expected: `반영 완료: 465줄` 이고 `<- 다름` 이 없습니다.

- [ ] **Step 3: 미리보기**

직접 보며 고칠 때는 `node C:/tmp/forecast_check/preview.mjs`(파일의 `R` 을 작업 폴더로 바꿈)로 http://127.0.0.1:8795 를 엽니다. 저장하면 새로 고쳐지고, 운영 API 는 읽기만 합니다.

`C:/tmp/zips/pvfc.mjs` 의 `R` 을 `C:/tmp/b_project_weekly` 로 바꿔 `node C:/tmp/zips/pvfc.mjs light`, `node C:/tmp/zips/pvfc.mjs dark` 를 차례로 돌립니다. 테스트와 동시에 돌리면 느려져 카드가 빈 채로 찍힙니다.
Expected: 줄마다 `준비 true`, `오류 []` 이고, 끝나면 9560·9561 포트가 닫혀 있습니다. 그림을 바탕화면 폴더와 대화창에 보이고 evan 확인을 받습니다.

### Task 9: 병역 입력 파일

**Files:** `~/.bstats/military/entries.json`, `known.json`, `military.sql`(모두 PC 에만)

- [ ] **Step 1: 출처 채우기**

조사한 선수 가운데 기사 주소가 없는 선수와 위키만 근거인 선수의 기사를 찾습니다. 웹 검색에서 KBO 사이트를 뺍니다. 예술체육요원은 대회 금메달 기사 한 건으로 여러 명을 확인해도 됩니다. **끝내 기사를 찾지 못한 선수는 줄을 만들지 않습니다.** 이미 모은 주소도 그 선수의 기사인지 한 명씩 열어 봅니다.

- [ ] **Step 2: 입력 파일 쓰고 검사하기**

`C:/tmp/forecast_check/military.py`

````python
"""병역 입력을 운영 DB 로 다시 검사하고 넣습니다. 파일은 모두 ~/.bstats/military/ 에 있습니다.

    py military.py --known        # known.json(선수 이름과 1군 타석) 새로 쓰기. 운영 DB 는 읽기만 함
    py military.py                # entries.json 검사와 military.sql 대조만(쓰지 않음)
    py military.py --apply        # 넣기. evan 허락을 받은 뒤에만
"""
import datetime as dt
import json
import sys

sys.path.insert(0, "C:/tmp/b_project_weekly")
from scripts.contracts.apply import BSTATS, connect, proxy, same_text  # noqa: E402

HOME = BSTATS / "military"


def read_known(cur):
    cur.execute("SELECT player_id, player_name FROM players")
    names = {str(p): n for p, n in cur.fetchall()}
    cur.execute("SELECT player_id, season, plate_appearance FROM kbo_official_batter_stats")
    pa = {"%s:%s" % (p, y): int(n or 0) for p, y, n in cur.fetchall()}
    if len(names) < 1000 or len(pa) < 3000:
        raise SystemExit("표가 비었거나 너무 작습니다")
    return {"names": names, "pa": pa}


def table(cur, cols):
    cur.execute("SELECT %s FROM player_military ORDER BY player_id" % ", ".join(cols))
    return [tuple(None if v is None else str(v) for v in r) for r in cur.fetchall()]


def main():
    HOME.mkdir(exist_ok=True)
    with proxy():
        con = connect()
        cur = con.cursor()
        known = read_known(cur)
        if "--known" in sys.argv:
            (HOME / "known.json").write_text(json.dumps(known, ensure_ascii=False), encoding="utf-8")
            print("known.json: 선수 %d명, 타석 %d줄" % (len(known["names"]), len(known["pa"])))
            return
        from scripts.military import entry
        rows = entry.make_rows(json.loads((HOME / "entries.json").read_text(encoding="utf-8")), known)
        stmts = entry.statements(rows)
        if not same_text(";\n\n".join(stmts) + ";\n", (HOME / "military.sql").read_text(encoding="utf-8")):
            raise SystemExit("멈춤. military.sql 이 지금 운영 DB 로 만든 것과 다릅니다. entry.py 부터 다시 합니다")
        before = table(cur, entry.COLS)
        print("지금 %d줄 → 넣을 것 %d줄" % (len(before), len(rows)))
        if "--apply" not in sys.argv:
            print("확인만 했습니다. 넣으려면 --apply 를 붙입니다")
            return
        backup = BSTATS / "backups" / ("military_before_%s.json" % dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
        backup.write_text(json.dumps(before, ensure_ascii=False), encoding="utf-8")
        con.rollback()
        con.begin()
        try:
            for s in stmts:
                cur.execute(s)
            want = [tuple(None if r[c] is None else str(r[c]) for c in entry.COLS) for r in rows]
            if table(cur, entry.COLS) != want:
                raise RuntimeError("넣은 뒤 다시 읽은 값이 입력과 다릅니다")
            con.commit()
        except BaseException:
            con.rollback()
            print("되돌렸습니다. 바뀐 것이 없습니다")
            raise
        print("넣었습니다: %d줄, 백업 %s" % (len(rows), backup.name))


main()
````

`entries.json` 의 모양은 `scripts/military/entry.py` 머리글에 있습니다. 과거에 복무하고 돌아온 타자 52명과 2026년 타자를 한 파일에 모두 담습니다.

```bash
export PYTHONUTF8=1; M=~/.bstats/military
py C:/tmp/forecast_check/military.py --known
py -m scripts.military.entry $M/entries.json --known $M/known.json --out $M/military.sql
```

Expected: 상태별 인원이 나오고 '빠진 시즌이 있는 선수 53명'입니다. evan 에게 인원과 빠진 선수를 대화창에서 보여 확인받습니다.

### Task 10: 운영 반영(단계마다 evan 허락)

순서를 바꾸지 않습니다. `player_military` 가 없는데 주간 작업이 돌면 내려받기부터 실패해 wRC+ 와 WAR 까지 갱신되지 않습니다.

- [ ] **Step 1: 표 만들기(허락 1: 운영 DDL)**

`C:/tmp/forecast_check/ddl.py`

````python
"""migration/mysql/wrc_forecast.sql 의 표 두 개를 운영 MySQL 에 만듭니다. 허락 없이 돌리지 않습니다.

    py ddl.py            # 돌릴 문장만 보여 줌(연결하지 않음)
    py ddl.py --apply    # 만들기
"""
import re
import sys
from pathlib import Path

REPO = Path("C:/tmp/b_project_weekly")
sys.path.insert(0, str(REPO))
TABLES = ["batter_wrc_forecast", "player_military"]
SQL = (REPO / "migration/mysql/wrc_forecast.sql").read_text(encoding="utf-8")
body = "\n".join(x for x in SQL.splitlines() if not x.lstrip().startswith("--"))
stmts = [s.strip() for s in body.split(";") if s.strip()]
assert [re.match(r"CREATE TABLE `(\w+)`", s).group(1) for s in stmts] == TABLES
print("\n\n".join(stmts))
if "--apply" in sys.argv:
    from migration.mysql import conn
    from scripts.contracts.apply import BSTATS, proxy
    with proxy():
        con = conn.connect(conn.load_settings(BSTATS / "mysql_proxy.json"))
        cur = con.cursor()
        cur.execute("SHOW TABLES")
        have = {r[0] for r in cur.fetchall()} & set(TABLES)
        if have:
            sys.exit("이미 있습니다(멈춤): %s" % sorted(have))
        for s in stmts:
            cur.execute(s)
        for t in TABLES:
            cur.execute("SELECT COUNT(*) FROM `%s`" % t)
            print(t, cur.fetchone()[0], "줄")
        con.close()
````

`py C:/tmp/forecast_check/ddl.py` 로 문장을 evan 에게 보이고, 허락을 받으면 `--apply` 를 붙입니다.
Expected: 표 두 개가 `0 줄` 로 나옵니다.

- [ ] **Step 2: 병역 넣기(허락 2: 운영 DB 쓰기)**

`py C:/tmp/forecast_check/military.py` 로 다시 검사하고, 허락을 받으면 `--apply` 를 붙입니다.
Expected: `넣었습니다: N줄`(N 은 Task 9 에서 확인한 인원)

- [ ] **Step 3: push(허락 3)**

```bash
git fetch origin && git log --oneline origin/main..HEAD && git diff --stat origin/main..HEAD | tail -1
git push origin HEAD:refs/heads/main
```

origin/main 이 움직였으면 rebase 하고 Task 8 Step 1 을 다시 돌린 뒤 올립니다.

- [ ] **Step 4: 주간 워크플로(허락 4: 운영 DB 쓰기와 빅쿼리 복사가 함께 일어남)**

```bash
export GH_TOKEN=$(gh auth token --user Seunggon-Kim)
gh workflow run weekly.yml -R Seunggon-Kim/b_project --ref main
gh run list -R Seunggon-Kim/b_project --workflow weekly.yml --limit 1
```

끝나면 `gh run view <번호> -R Seunggon-Kim/b_project` 로 'wRC+ 예측 계산', '결과 표 적재', '빅쿼리 복사'가 모두 성공인지 봅니다.

- [ ] **Step 5: 운영 값 확인(읽기만)**

`C:/tmp/forecast_check/after.py`

````python
"""운영 MySQL 의 batter_wrc_forecast 를 검증 DB 와 견줍니다. 읽기만 합니다.  py after.py 검증DB"""
import sqlite3
import sys

sys.path.insert(0, "C:/tmp/b_project_weekly")
from scripts.contracts.apply import connect, proxy  # noqa: E402

COLS = "season, player_id, base_season, wrc_plus, lo, hi, m_marcel, m_similar, m_ridge, wpa"
Q = "SELECT %s FROM batter_wrc_forecast" % COLS
want = {r[:2]: r[2:] for r in sqlite3.connect("file:%s?mode=ro" % sys.argv[1], uri=True).execute(Q)}
with proxy():
    con = connect()
    cur = con.cursor()
    cur.execute(Q)
    prod = {tuple(map(int, r[:2])): r[2:] for r in cur.fetchall()}
    con.close()
only = set(prod) ^ set(want)
gap = max((abs(a - b) for k in set(prod) & set(want) for a, b in zip(prod[k][:7], want[k][:7])), default=0)
print("운영 %d줄, 검증 %d줄, 한쪽에만 %d줄, 가장 큰 차이 %.2f" % (len(prod), len(want), len(only), gap))
sys.exit(bool(only or not prod or gap > 0.5))
````

Run: `PYTHONUTF8=1 py C:/tmp/forecast_check/after.py C:/tmp/forecast_check/verify.db`
Expected: 운영과 검증이 모두 465줄, '한쪽에만 0줄', 가장 큰 차이 0.5 이하입니다. Task 9 에서 과거에 복무한 타자의 줄이 빠졌으면 그만큼 차이가 날 수 있으니 까닭을 확인합니다.

- [ ] **Step 6: Worker 배포(허락 5)**

`git status --short -- src` 가 비었는지 보고, 지금 운영 버전 ID(`npx wrangler@4 deployments list`)를 `~/.bstats/notes/kbo-api-rollback-version.txt` 에 적은 뒤 배포합니다.

```bash
npx wrangler@4 deploy
A=https://kbo-api.bstats-baseball.workers.dev
curl -s -A curl/8.0 "$A/stats/forecast" | cut -c1-300
curl -s -A curl/8.0 "$A/stats/forecast" | grep -cE "out_from|out_to|source|완료|예술체육|입대"
curl -s -A curl/8.0 "$A/db/tables" | grep -c player_military
```

Expected: 첫 줄에 `base_season` 2026 이 나오고, 둘째와 셋째는 `0` 입니다.

- [ ] **Step 7: Pages 배포(허락 6)**

```bash
npx wrangler@4 pages deploy dashboard_js --project-name bstats --branch main --commit-hash $(git rev-parse HEAD) --commit-message "feat(forecast): show three-year wRC+ forecasts"
```

- [ ] **Step 8: 운영 화면 확인**

1분쯤은 옛 파일이 섞여 나옵니다. 새 파일로 바뀐 뒤 선수 통계의 '예측' 보기와 선수 분석의 카드를 밝은 화면·다크 화면·휴대폰 폭으로 봅니다. 투수에게 카드가 나오지 않는지도 봅니다.

### 되돌리기

나중에 한 것부터 되돌립니다. 되돌릴 때도 단계마다 evan 허락을 받습니다.

1. Pages: 배포 직전 버전으로 되돌립니다.
2. Worker: `npx wrangler@4 rollback <적어 둔 버전 ID>`
3. 코드: `git revert` 로 Task 4~7 커밋을 되돌려 push 합니다.
4. 표: `wrc_forecast.sql` 끝의 `DROP TABLE` 을 돌립니다. 코드를 되돌리기 전에 지우면 다음 주간 작업이 실패합니다.
