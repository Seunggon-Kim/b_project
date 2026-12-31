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
