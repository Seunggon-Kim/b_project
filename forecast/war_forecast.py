# -*- coding: utf-8 -*-
"""타석과 수비 제외 WAR 의 1~3년 뒤 예측 식입니다. DB 를 모르는 계산 함수만 둡니다.

설계: docs/superpowers/specs/2026-12-25-war-forecast-design.md 3장

해마다 세 가지를 구합니다.
  출전량   그해 기준(타자 100타석)을 넘겼을 때의 타석. 릿지 회귀
  WAR     그해 기준을 넘겼을 때의 WAR. 타자는 wRC+ 예측과 타석 예측으로 계산
  가능성   그해 기준을 넘길 확률. 로지스틱 회귀

세 해를 따로 학습하지 않고 한 식으로 학습합니다. 따로 학습하면 먼 해의 가능성이 앞 해보다 높아지는
선수가 많습니다. 타석과 WAR 은 모두 144경기 기준으로 바꿔 셉니다. 외국인은 학습에서도 뺍니다.
"""
from collections import namedtuple

import numpy as np

from forecast import wrc_forecast as wf

War = namedtuple("War", "pa war pos run")        # 한 시즌: 타석, WAR, 포지션 점수, 주루 점수(도루 + 병살)
Use = namedtuple("Use", "starts late pa")        # 한 시즌: 선발 출전 경기, 마지막 3분의 1 기간 타석, 문자중계 타석
Bats = namedtuple("Bats", "stats born gaps wars use foreign")
Table = namedtuple("Table", "keys h end X vol war")   # 학습·예측 줄. end 는 결과 시즌, vol·war 는 실제 값
Test = namedtuple("Test", "vol war chance")
Row = namedtuple("Row", "player_id season vol vol_lo vol_hi war war_lo war_hi chance more")

FULL_GAMES = 144
GAMES = {2008: 126, 2009: 133, 2010: 133, 2011: 133, 2012: 133, 2013: 128, 2014: 128}
FIRST_BASE = 2010       # 최근 3년을 볼 수 있는 첫 기준 시즌
LOGIT_PENALTY = 5.0
MIN_BAND = 10            # 묶음의 줄이 이보다 적으면 전체 오차로 범위를 구합니다
LATE_AGE = 33           # 이 나이를 넘은 햇수를 따로 셉니다

BAT_LIMITS = (100, 650)
BAT_VOL_EDGES = (250, 400)
BAT_WAR_EDGES = (0.5, 2.0)
BAT_STEPS = (0, 1, 3, 5)     # 햇수와 곱하는 재료: 올해·작년 타석, 나이, 최근 성적
EXTRA_WEIGHTS = (3, 2, 1)
EXTRA_REGRESS = 300          # 포지션·주루 점수를 0 으로 당기는 타석


# --- 공용 ------------------------------------------------------------------

def scale(season):
    return FULL_GAMES / GAMES.get(season, FULL_GAMES)


def volume(wars, player, season):
    """144경기 기준 타석입니다. 뛰지 않은 해는 0 입니다."""
    x = wars.get((player, season))
    return x.pa * scale(season) if x else 0.0


def value(wars, player, season):
    x = wars.get((player, season))
    return x.war * scale(season) if x else 0.0


def seasons3(gaps, player, season):
    """최근 3년으로 셀 시즌입니다. 복무로 빠진 시즌만 건너뜁니다."""
    return wf.recent_seasons(gaps, player, season)[:3]


def rmse(err):
    return float(np.sqrt(np.mean(np.square(err))))


def logistic(X, y, X_new, penalty=LOGIT_PENALTY):
    """칸을 표준화한 뒤 푸는 릿지 로지스틱 회귀입니다(뉴턴법). 절편에는 벌점을 주지 않습니다."""
    mean, sd = X.mean(0), X.std(0)
    sd = np.where(sd == 0, 1, sd)
    Z = np.c_[np.ones(len(X)), (X - mean) / sd]
    R = penalty * np.eye(Z.shape[1])
    R[0, 0] = 0
    beta = np.zeros(Z.shape[1])
    for _ in range(30):
        p = 1 / (1 + np.exp(-Z @ beta))
        beta += np.linalg.solve(Z.T @ (Z * (p * (1 - p))[:, None]) + R, Z.T @ (y - p) - R @ beta)
    return 1 / (1 + np.exp(-np.c_[np.ones(len(X_new)), (X_new - mean) / sd] @ beta))


def stack(parts, steps):
    """[(몇 년 뒤, 재료)] 를 한 표로 쌓습니다. 2년 뒤인지, 3년 뒤인지와 (햇수 − 1) × 재료를 더합니다."""
    return np.concatenate([np.c_[X, np.full(len(X), h == 2), np.full(len(X), h == 3), X[:, list(steps)] * (h - 1)]
                           for h, X in parts]).astype(float)


def bands(err, pred, edges):
    """예측 크기 묶음별 오차의 10%·90% 지점입니다(80% 예측 구간)."""
    group, tail = np.digitize(pred, edges), (1 - wf.COVER) / 2
    out = []
    for g in range(len(edges) + 1):
        e = err[group == g]
        out.append(tuple(float(q) for q in np.quantile(e if len(e) >= MIN_BAND else err, [tail, 1 - tail])))
    return out


def spread(widths, edges, preds):
    """세 해의 (아래 끝, 위 끝)입니다. 먼 해의 폭이 앞 해보다 좁으면 앞 해의 폭을 씁니다."""
    out, down, up = [], 0.0, 0.0
    for width, v in zip(widths, preds):
        lo, hi = width[int(np.digitize(v, edges))]
        down, up = min(down, lo), max(up, hi)
        out.append((v + down, v + up))
    return out


def fit(table, train, test, limits):
    """(출전량, 가능성)입니다. 출전량은 기준을 넘긴 줄로만, 가능성은 못 넘긴 줄까지 넣어 학습합니다."""
    ok = table.vol >= limits[0]
    a = train & ok
    vol = np.clip(wf.ridge(table.X[a], table.vol[a], np.ones(a.sum()), table.X[test]), *limits)
    return vol, logistic(table.X[train], ok[train].astype(float), table.X[test])


# --- 타자 ------------------------------------------------------------------

def bat_inputs(d, p, s, h):
    seasons = seasons3(d.gaps, p, s)
    pa = ([volume(d.wars, p, y) for y in seasons] + [0.0] * 3)[:3]
    age = s + h - d.born[p]
    m = wf.recent(d.stats, d.gaps, p, s)[0]
    x, u, k = d.wars.get((p, s)) or War(0, 0.0, 0.0, 0.0), d.use.get((p, s)), scale(s)
    n = max(x.pa, 1)
    late = [u.starts * k, u.late * k, u.late / u.pa if u.pa else 1 / 3] if u else [0, 0, 1 / 3]
    over = max(0, age - LATE_AGE)
    return [*pa, age, age * age / 30, m, *late, d.stats[(p, s)].wrc, x.pos / n * 600, x.run / n * 600, x.war * k,
            over, over * m / 100]


def bat_table(d, base):
    """기준 시즌 100타석 이상인 국내 타자의 줄입니다. 복무로 빠진 해가 결과인 줄은 뺍니다(예측할 줄은 둡니다)."""
    keys, hs, parts = [], [], []
    for h in wf.HORIZONS:
        now = [(p, s) for s in range(FIRST_BASE, base + 1) for p in wf.players_of(d.stats, d.born, s)
               if p not in d.foreign and ((p, s + h) not in d.gaps or s == base)]
        parts.append((h, np.array([bat_inputs(d, p, s, h) for p, s in now], float)))
        keys += now
        hs += [h] * len(now)
    end = np.array([s + h for (_, s), h in zip(keys, hs)])
    return Table(keys, np.array(hs), end, stack(parts, BAT_STEPS),
                 np.array([volume(d.wars, p, e) for (p, _), e in zip(keys, end)]),
                 np.array([value(d.wars, p, e) for (p, _), e in zip(keys, end)]))


def extra_runs(d, p, s):
    """최근 3년(3/2/1) 포지션·주루 점수를 0 쪽으로 당긴 600타석당 값입니다."""
    n = total = 0.0
    for w, y in zip(EXTRA_WEIGHTS, seasons3(d.gaps, p, s)):
        x = d.wars.get((p, y))
        if x:
            n += w * x.pa
            total += w * (x.pos + x.run)
    return total / (n + EXTRA_REGRESS) * 600


def bat_rate(d, last):
    """타석당 WAR = c0 + c1 × wRC+ + c2 × 포지션·주루 점수입니다. last 시즌까지로 맞춥니다.

    점수를 승수로 바꾸는 비율이라 외국인 타자의 시즌도 씁니다.
    """
    k = [q for q in d.wars if q in d.stats and q[1] <= last and d.stats[q].pa >= wf.MIN_PA]
    pa = np.array([d.wars[q].pa for q in k], float)
    X = np.c_[np.ones(len(k)), [d.stats[q].wrc for q in k], [(d.wars[q].pos + d.wars[q].run) / d.wars[q].pa * 600 for q in k]]
    return np.linalg.lstsq(X * pa[:, None], np.array([d.wars[q].war for q in k]), rcond=None)[0]


def bat_wrc(d, targets, h, last):
    """wRC+ 예측(wrc_forecast 의 세 방법 평균)입니다."""
    a, b, c, _ = wf.predict(d.stats, d.born, d.gaps, wf.training(d.stats, d.born, last, h), targets, h)
    return (a + b + c) / 3


def bat_war(d, table, test, vol, last):
    """(WAR, wRC+ 예측)입니다. test 줄의 순서대로 돌려줍니다."""
    at = np.where(test)[0]
    wrc = np.empty(len(at))
    for h in wf.HORIZONS:
        now = np.where(table.h[at] == h)[0]
        if len(now):
            wrc[now] = bat_wrc(d, [table.keys[at[i]] for i in now], h, last)
    c0, c1, c2 = bat_rate(d, last)
    extra = np.array([extra_runs(d, *table.keys[i]) for i in at])
    return (c0 + c1 * wrc + c2 * extra) * vol, wrc


def backtest_bat(d, table, last):
    """해마다 그 전 자료만으로 예측한 값입니다. 예측하지 않은 줄은 NaN 입니다."""
    out = Test(*(np.full(len(table.keys), np.nan) for _ in range(3)))
    for year in range(wf.FIRST_TEST, last + 1):
        train, test = table.end < year, table.end == year
        vol, chance = fit(table, train, test, BAT_LIMITS)
        out.vol[test], out.chance[test] = vol, chance
        out.war[test] = bat_war(d, table, test, vol, year - 1)[0]
    return out


def forecast_bat(d, base, skip=()):
    """base 시즌 100타석 이상인 국내 타자의 1~3년 뒤입니다. (줄 목록, 해마다의 오차)를 돌려줍니다."""
    table = bat_table(d, base)
    tested = backtest_bat(d, table, base)
    vol_widths, war_widths, err = [], [], {"vol": [], "war": []}
    for h in wf.HORIZONS:
        k = (table.h == h) & (table.vol >= BAT_LIMITS[0]) & ~np.isnan(tested.vol)
        dv, dw = (table.vol - tested.vol)[k], (table.war - tested.war)[k]
        vol_widths.append(bands(dv, tested.vol[k], BAT_VOL_EDGES))
        war_widths.append(bands(dw, tested.war[k], BAT_WAR_EDGES))
        err["vol"].append(rmse(dv))
        err["war"].append(rmse(dw))
    test = np.array([s == base and p not in skip for p, s in table.keys])
    vol, chance = fit(table, table.end <= base, test, BAT_LIMITS)
    war, wrc = bat_war(d, table, test, vol, base)
    return rows_of(table, test, base, vol, war, chance, wrc, (vol_widths, BAT_VOL_EDGES), (war_widths, BAT_WAR_EDGES),
                   BAT_LIMITS), err


def rows_of(table, test, base, vol, war, chance, more, vol_bands, war_bands, limits):
    """예측 줄을 선수마다 세 해로 묶고 범위를 붙입니다."""
    by = {}
    for n, i in enumerate(np.where(test)[0]):
        by.setdefault(table.keys[i][0], {})[int(table.h[i])] = n
    out = []
    for p in sorted(by):
        at = [by[p][h] for h in wf.HORIZONS]
        v_range, w_range = spread(*vol_bands, vol[at]), spread(*war_bands, war[at])
        for h, n, v, w in zip(wf.HORIZONS, at, v_range, w_range):
            r1 = lambda x: round(float(x), 1)  # noqa: E731
            r2 = lambda x: round(float(x), 2)  # noqa: E731
            out.append(Row(p, base + h, r1(vol[n]), r1(max(limits[0], v[0])), r1(min(limits[1], v[1])),
                           r2(war[n]), r2(w[0]), r2(w[1]), round(float(chance[n]), 3), r1(more[n])))
    return out
