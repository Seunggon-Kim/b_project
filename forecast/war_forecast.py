# -*- coding: utf-8 -*-
"""타석과 수비 제외 WAR 의 1~3년 뒤 예측 식입니다. DB 를 모르는 계산 함수만 둡니다.

설계: docs/superpowers/specs/2026-12-25-war-forecast-design.md 3장

해마다 세 가지를 구합니다.
  출전량   그해 기준(타자 100타석, 투수 30이닝)을 넘겼을 때의 타석이나 이닝. 릿지 회귀
  WAR     그해 기준을 넘겼을 때의 WAR. 타자는 wRC+ 예측과 타석 예측으로 계산하고,
          투수는 릿지 회귀와 비슷했던 투수 50명의 평균
  가능성   그해 기준을 넘길 확률. 로지스틱 회귀

세 해를 따로 학습하지 않고 한 식으로 학습합니다. 따로 학습하면 먼 해의 가능성이 앞 해보다 높아지는
선수가 많습니다. 타석, 이닝, WAR 은 모두 144경기 기준으로 바꿔 셉니다. 외국인은 학습에서도 뺍니다.
"""
from collections import namedtuple

import numpy as np

from forecast import wrc_forecast as wf

War = namedtuple("War", "pa war pos run")        # 한 시즌: 타석, WAR, 포지션 점수, 주루 점수(도루 + 병살)
Use = namedtuple("Use", "starts late pa")        # 한 시즌: 선발 출전 경기, 마지막 3분의 1 기간 타석, 문자중계 타석
Bats = namedtuple("Bats", "stats born gaps wars use foreign")
Arm = namedtuple("Arm", "sp rp level li war")    # 한 시즌: 선발 이닝, 구원 이닝, 실점 수준(리그 100), 등판 상황 중요도, WAR
Line = namedtuple("Line", "k bb hr games")       # 한 시즌: 삼진, 볼넷과 사구, 홈런, 경기 수
Arms = namedtuple("Arms", "arms lines born gaps velo foreign")   # velo 는 그해 리그 평균과의 구속 차이
Table = namedtuple("Table", "keys h end X vol war")   # 학습·예측 줄. end 는 결과 시즌, vol·war 는 실제 값
PitTable = namedtuple("PitTable", "table start near now")   # 선발인지, 비슷한 투수를 찾는 칸, 최근 3년 WAR 평균
BatNear = namedtuple("BatNear", "table start near")   # comps_of 에 주는 타자 자료. 타자는 한 묶음이라 start 가 모두 참입니다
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

PIT_LIMITS = (30, 200)
PIT_EDGES = {"SP": {"vol": (110,), "war": (1.5,)}, "RP": {"vol": (50,), "war": (0.6,)}}
PIT_STEPS = (0, 3, 5, 18)    # 햇수와 곱하는 재료: 올해 이닝, 나이, 실점 수준, 실력 × 이닝
PIT_WEIGHTS = (5, 4, 3)
LEVEL_REGRESS = 400          # 실점 수준을 리그 평균(100)으로 당기는 가중 이닝
LEVEL_MAX = 250
SIMILAR_ARMS = 50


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


def distances(S, S_new):
    """S_new 의 줄마다 S 와의 마할라노비스 거리를 차례로 냅니다. 칸끼리의 상관을 감안한 거리입니다."""
    inverse = np.linalg.pinv(np.cov(S.T))
    for s in S_new:
        yield np.sqrt((((S - s) @ inverse) * (S - s)).sum(1))


def comps_of(t, base, i, least):
    """i 번째 줄(1년 뒤 예측)과 비슷했던 선수 5명의 [선수, 시즌]입니다. 이듬해에도 기준(least)을 넘긴 시즌에서 찾습니다."""
    table = t.table
    k = np.where((table.end <= base) & (table.h == 1) & (table.vol >= least) & (t.start == t.start[i]))[0]
    out, seen = [], {table.keys[i][0]}
    for j in k[np.argsort(next(distances(t.near[k], t.near[[i]])), kind="stable")]:
        p, s = table.keys[j]
        if p not in seen:
            seen.add(p)
            out.append([p, s])
            if len(out) == wf.COMPS:
                break
    return out


def fit(table, train, test, limits):
    """(출전량, 가능성)입니다. 출전량은 기준을 넘긴 줄로만, 가능성은 못 넘긴 줄까지 넣어 학습합니다."""
    ok = table.vol >= limits[0]
    a = train & ok
    vol = np.clip(wf.ridge(table.X[a], table.vol[a], np.ones(a.sum()), table.X[test]), *limits)
    return vol, logistic(table.X[train], ok[train].astype(float), table.X[test])


def measure(table, tested, rows, least, vol_edges, war_edges):
    """과거 예측의 오차로 (출전량 범위, WAR 범위, 해마다의 오차)를 구합니다. rows 는 볼 줄, least 는 뛴 기준입니다."""
    vol_widths, war_widths, err = [], [], {"vol": [], "war": []}
    for h in wf.HORIZONS:
        k = rows & (table.h == h) & (table.vol >= least) & ~np.isnan(tested.vol)
        dv, dw = (table.vol - tested.vol)[k], (table.war - tested.war)[k]
        vol_widths.append(bands(dv, tested.vol[k], vol_edges))
        war_widths.append(bands(dw, tested.war[k], war_edges))
        err["vol"].append(rmse(dv))
        err["war"].append(rmse(dw))
    return (vol_widths, vol_edges), (war_widths, war_edges), err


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


def bat_near(d, table):
    """비슷한 타자를 찾는 칸입니다: 나이, 최근 3년 가중 타석, 최근 성적, 삼진율, 볼넷율, 순장타율, 포지션·주루 점수."""
    X, b = table.X, [d.stats[k] for k in table.keys]
    w = np.array(PIT_WEIGHTS) / sum(PIT_WEIGHTS)
    near = np.c_[X[:, 3], X[:, :3] @ w, X[:, 5], [x.k for x in b], [x.bb for x in b], [x.iso for x in b],
                 [extra_runs(d, *k) for k in table.keys]]
    return BatNear(table, np.ones(len(table.keys), bool), near)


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
    everyone = np.ones(len(table.keys), bool)
    vol_bands, war_bands, err = measure(table, backtest_bat(d, table, base), everyone, BAT_LIMITS[0], BAT_VOL_EDGES, BAT_WAR_EDGES)
    test = np.array([s == base and p not in skip for p, s in table.keys])
    vol, chance = fit(table, table.end <= base, test, BAT_LIMITS)
    war, wrc = bat_war(d, table, test, vol, base)
    # 비슷했던 타자는 화면에 보이기만 합니다. 예측값은 wRC+ 예측과 타석 예측으로 구합니다.
    near = bat_near(d, table)
    comps = {table.keys[i][0]: comps_of(near, base, i, BAT_LIMITS[0]) for i in np.where(test & (table.h == 1))[0]}
    more = [(round(float(x), 1), comps[table.keys[i][0]]) for x, i in zip(wrc, np.where(test)[0])]
    return rows_of(table, test, base, vol, war, chance, more, vol_bands, war_bands, BAT_LIMITS), err


def rows_of(table, test, base, vol, war, chance, more, vol_bands, war_bands, limits):
    """예측 줄을 선수마다 세 해로 묶고 범위를 붙입니다. vol 부터 more 까지는 test 줄의 순서대로입니다."""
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
                           r2(war[n]), r2(w[0]), r2(w[1]), round(float(chance[n]), 3), more[n]))
    return out


# --- 투수 ------------------------------------------------------------------

def run_level(fipr9, lg_ra9, pf):
    """구장을 보정한 FIP 기반 실점 수준입니다. 리그 평균이 100 이고 낮을수록 좋습니다."""
    return min(fipr9 / lg_ra9 * 100 / max(pf, .5), LEVEL_MAX)


def innings(arms, player, season):
    """144경기 기준 이닝입니다. 던지지 않은 해는 0 입니다."""
    x = arms.get((player, season))
    return (x.sp + x.rp) * scale(season) if x else 0.0


def pit_inputs(d, p, s, h):
    """투수 재료 20칸입니다(설계 3-4)."""
    seasons = seasons3(d.gaps, p, s)
    ip = ([innings(d.arms, p, y) for y in seasons] + [0.0] * 3)[:3]
    war = ([value(d.arms, p, y) for y in seasons] + [0.0] * 3)[:3]
    n = total = 0.0
    for w, y in zip(PIT_WEIGHTS, seasons):
        x = d.arms.get((p, y))
        if x:
            n += w * (x.sp + x.rp)
            total += w * (x.sp + x.rp) * x.level
    level = (total + LEVEL_REGRESS * 100) / (n + LEVEL_REGRESS)
    age, x, z, k = s + h - d.born[p], d.arms[(p, s)], d.lines.get((p, s)) or Line(0, 0, 0, 0), scale(s)
    raw = max(x.sp + x.rp, 1)
    return [*ip, age, age * age / 30, level, x.sp / raw, x.sp * k, x.li, *war,
            z.k / raw * 9, z.bb / raw * 9, z.hr / raw * 9, z.games * k, max(0, age - LATE_AGE),
            level * ip[0] / 100, (200 - level) * float(np.mean(ip)) / 100, sum(v > 0 for v in ip)]


def pit_table(d, base):
    """기준 시즌 30이닝 이상인 국내 투수의 줄입니다. 복무로 빠진 해가 결과인 줄은 뺍니다(예측할 줄은 둡니다)."""
    who = sorted((p, s) for (p, s), x in d.arms.items()
                 if FIRST_BASE <= s <= base and x.sp + x.rp >= PIT_LIMITS[0] and p in d.born and p not in d.foreign)
    keys, hs, parts = [], [], []
    for h in wf.HORIZONS:
        now = [(p, s) for p, s in who if (p, s + h) not in d.gaps or s == base]
        parts.append((h, np.array([pit_inputs(d, p, s, h) for p, s in now], float)))
        keys += now
        hs += [h] * len(now)
    end = np.array([s + h for (_, s), h in zip(keys, hs)])
    X = stack(parts, PIT_STEPS)
    table = Table(keys, np.array(hs), end, X,
                  np.array([innings(d.arms, p, e) for (p, _), e in zip(keys, end)]),
                  np.array([value(d.arms, p, e) for (p, _), e in zip(keys, end)]))
    w = np.array(PIT_WEIGHTS) / sum(PIT_WEIGHTS)
    velo = [d.velo.get(k, 0.0) for k in keys]
    # 비슷한 투수를 찾는 칸: 나이, 가중 이닝, 실점 수준, 9이닝당 삼진·볼넷과 사구·홈런, 구속
    near = np.c_[X[:, 3], X[:, :3] @ w, X[:, 5], X[:, 12:15], velo]
    return PitTable(table, np.array([d.arms[k].sp >= d.arms[k].rp for k in keys]), near, X[:, 9:12] @ w)


def similar_arms(S, change, S_new):
    """비슷했던 투수 50명의 평균 변화입니다. 가까울수록 크게 셉니다."""
    out = []
    for d in distances(S, S_new):
        order = np.argsort(d, kind="stable")[:SIMILAR_ARMS]
        out.append(np.average(change[order], weights=1 / (d[order] + .3)))
    return np.array(out)


def pit_fit(t, train, test):
    """(이닝, 가능성, 회귀 WAR, 비슷했던 투수 WAR)입니다. 모든 줄 길이이고, test 가 아닌 줄은 NaN 입니다."""
    table = t.table
    vol, chance, by_ridge, by_similar = np.full((4, len(table.keys)), np.nan)
    for role in (t.start, ~t.start):
        a, b = train & role, test & role
        if not b.any():
            continue
        vol[b], chance[b] = fit(table, a, b, PIT_LIMITS)
        ok = a & (table.vol >= PIT_LIMITS[0])
        by_ridge[b] = wf.ridge(table.X[ok], table.war[ok], np.ones(ok.sum()), table.X[b])
        for h in wf.HORIZONS:
            k, q = ok & (table.h == h), b & (table.h == h)
            if q.any():
                by_similar[q] = t.now[q] + similar_arms(t.near[k], (table.war - t.now)[k], t.near[q])
    return vol, chance, by_ridge, by_similar


def backtest_pit(t, last):
    """해마다 그 전 자료만으로 예측한 값입니다. 예측하지 않은 줄은 NaN 입니다."""
    end = t.table.end
    out = Test(*(np.full(len(end), np.nan) for _ in range(3)))
    for year in range(wf.FIRST_TEST, last + 1):
        test = end == year
        vol, chance, a, b = pit_fit(t, end < year, test)
        out.vol[test], out.chance[test], out.war[test] = vol[test], chance[test], ((a + b) / 2)[test]
    return out


def forecast_pit(d, base, skip=()):
    """base 시즌 30이닝 이상인 국내 투수의 1~3년 뒤입니다. (줄 목록, 역할마다 해마다의 오차)를 돌려줍니다."""
    t = pit_table(d, base)
    table = t.table
    tested = backtest_pit(t, base)
    test = np.array([s == base and p not in skip for p, s in table.keys])
    vol, chance, a, b = pit_fit(t, table.end <= base, test)
    comps = {table.keys[i][0]: comps_of(t, base, i, PIT_LIMITS[0]) for i in np.where(test & (table.h == 1))[0]}
    rows, err = [], {}
    for role, mask in (("SP", t.start), ("RP", ~t.start)):
        vol_bands, war_bands, err[role] = measure(table, tested, mask, PIT_LIMITS[0], PIT_EDGES[role]["vol"], PIT_EDGES[role]["war"])
        now = test & mask
        more = [(role, round(float(a[i]), 2), round(float(b[i]), 2), comps[table.keys[i][0]]) for i in np.where(now)[0]]
        rows += rows_of(table, now, base, vol[now], ((a + b) / 2)[now], chance[now], more, vol_bands, war_bands, PIT_LIMITS)
    return sorted(rows, key=lambda r: (r.player_id, r.season)), err
