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
