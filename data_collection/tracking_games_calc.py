# -*- coding: utf-8 -*-
"""측정 점검의 '경기별 측정 치우침' 계산(순수 함수). DB 를 모릅니다.

입력 줄은 tracking_check_calc.py 와 같습니다. 무브먼트를 (투수, 구종) + (경기)로 나눠 경기마다 값 하나를 구합니다.
구장·달 평균을 먼저 빼면, 달 중간에 구장의 값이 바뀌었을 때 정상으로 돌아온 경기가 벗어난 경기로 잡힙니다.
규칙은 docs/superpowers/specs/2026-12-31-tracking-check-futures-link-design.md §2-2 에 있습니다.
"""
from bisect import insort
from statistics import median

import numpy as np

from data_collection import tracking_check_calc as tc

METRICS = ("x", "z")
CM = 2.54
LIMIT = 3.8                # cm. 화면에 보이는 값(소수 한 자리)에 댑니다.
MIN_PITCHERS = 6           # 5구 이상 던진 투수가 이만큼은 있어야 경기 값을 씁니다.
MIN_PITCHES = 5
MIN_STADIUM_GAMES = 8
MIN_LEVEL_GAMES = 4        # 값이 바뀌었다고 보려면 앞뒤로 이만큼은 이어져야 합니다.
SPLIT_COST = 10.0          # 구간을 하나 더 나눌 때 드는 비용(cm)
NEAR, MIN_NEAR = 5, 3      # 한 경기만 다른지 볼 때 견주는 앞뒤 경기 수
SAME_SIDE = 0.9


def shown(v):
    """인치 값이 화면에 보이는 cm(소수 한 자리)입니다. tracking-model.js 의 shown 과 같습니다."""
    return float(np.sign(v) * np.floor(abs(v) * CM * 10 + 0.5) / 10)


def game_values(rows, metric, tolerance=1e-5, limit=5000):
    """{경기: (값, {투수: 그 투수만의 값})} 입니다. 값은 인치이고 모든 경기의 중앙값이 0 입니다."""
    obs = [r for r in rows if r[metric] is not None and r["nt"]]
    if not obs:
        return {}
    kinds = {k: i for i, k in enumerate(sorted({(r["pitcher"], r["type"]) for r in obs}))}
    games = {g: i for i, g in enumerate(sorted({r["game"] for r in obs}))}
    k = np.array([kinds[r["pitcher"], r["type"]] for r in obs])
    g = np.array([games[r["game"]] for r in obs])
    w = np.array([float(r["nt"]) for r in obs])
    y = np.array([float(r[metric]) for r in obs])
    kw, gw = np.bincount(k, w), np.bincount(g, w)
    e = np.zeros(len(games))
    for _ in range(limit):
        a = np.bincount(k, w * (y - e[g])) / kw
        new = np.bincount(g, w * (y - a[k])) / gw
        new -= np.median(new)
        done = np.abs(new - e).max() < tolerance
        e = new
        if done:
            break
    a = np.bincount(k, w * (y - e[g])) / kw
    by = [{} for _ in games]
    for r, gi, left, n in zip(obs, g, y - a[k], w):
        cell = by[gi].setdefault(r["pitcher"], [0.0, 0.0])
        cell[0] += left * n
        cell[1] += n
    return {name: (float(e[i]), {p: s / n for p, (s, n) in by[i].items() if n >= MIN_PITCHES}) for name, i in games.items()}


def cuts(values):
    """값(인치)이 바뀐 자리로 나눈 구간의 경계 [0, ..., n] 입니다."""
    v = [x * CM for x in values]
    n = len(v)
    best, prev = [0.0] + [float("inf")] * n, [0] * (n + 1)
    for i in range(0, n - MIN_LEVEL_GAMES + 1):
        if best[i] == float("inf"):
            continue
        part = []
        for j in range(i, n):
            insort(part, v[j])
            m = len(part)
            if m >= MIN_LEVEL_GAMES:
                cost = best[i] + sum(part[(m + 1) // 2:]) - sum(part[:m // 2]) + SPLIT_COST
                if cost < best[j + 1]:
                    best[j + 1], prev[j + 1] = cost, i
    out = [n]
    while out[-1]:
        out.append(prev[out[-1]])
    out.reverse()
    while len(out) > 2:             # 차이가 표시 기준보다 작은 이웃 구간은 작은 것부터 합칩니다.
        mid = [shown(median(values[a:b])) for a, b in zip(out, out[1:])]
        gap = [round(abs(b - a), 1) for a, b in zip(mid, mid[1:])]
        i = gap.index(min(gap))
        if gap[i] >= LIMIT:
            break
        del out[i + 1]
    return out


def alone(values, sides, usual):
    """앞뒤 경기, 평소 값과 모두 다르고 투수들이 같은 쪽으로 벗어난 경기의 자리입니다.

    sides 는 경기마다 투수별 값, usual 은 경기마다 그 구간의 중앙값입니다. 값이 바뀐 날 바로 뒤에서는 앞뒤 경기만 보면
    평소 값과 비슷한 경기도 잡히므로 셋을 모두 봅니다.
    """
    out = []
    for i, v in enumerate(values):
        before, after = values[max(0, i - NEAR):i], values[i + 1:i + 1 + NEAR]
        if min(len(before), len(after)) < MIN_NEAR:
            continue
        gap = [round(shown(v) - shown(u), 1) for u in (median(before), median(after), usual[i])]
        if min(map(abs, gap)) < LIMIT or len({d > 0 for d in gap}) > 1:
            continue
        if sum((s - usual[i]) * gap[0] > 0 for s in sides[i]) >= SAME_SIDE * len(sides[i]):
            out.append(i)
    return out


def season_games(rows):
    """한 시즌의 (경기 줄, 구간 줄, 한 경기만 다른 줄)입니다. 측정 구간마다 따로 맞춥니다.

    경기 줄은 dict(game, date, stadium, pitchers, x, z), 구간은 [항목, 구장, 첫 경기 자리, 마지막 경기 자리, 중앙값],
    한 경기만 다른 줄은 [항목, 경기 자리] 입니다. 자리는 경기 줄의 번호입니다.
    """
    games, levels, single = [], [], []
    for seg in (0, 1):
        part = [r for r in rows if tc.segment(r["date"]) == seg]
        fit = {m: game_values(part, m) for m in METRICS}
        where = {r["game"]: (r["date"], tc.bias_stadium(r["stadium"], r["date"] // 10000)) for r in part}
        by = {}
        for g, (date, stadium) in where.items():
            if all(g in fit[m] and len(fit[m][g][1]) >= MIN_PITCHERS for m in METRICS):
                by.setdefault(stadium, []).append((date, g))
        for stadium, list_ in sorted(by.items()):
            if len(list_) < MIN_STADIUM_GAMES:
                continue
            first = len(games)
            for date, g in sorted(list_):
                games.append(dict(game=g, date=date, stadium=stadium, pitchers=len(fit["x"][g][1]),
                                  **{m: round(fit[m][g][0], 2) for m in METRICS}))
            for m in METRICS:
                v = [r[m] for r in games[first:]]
                edge = cuts(v)
                mid = [(a, b, round(median(v[a:b]), 3)) for a, b in zip(edge, edge[1:])]
                levels += [[m, stadium, first + a, first + b - 1, u] for a, b, u in mid]
                sides = [list(fit[m][r["game"]][1].values()) for r in games[first:]]
                single += [[m, first + i] for i in alone(v, sides, [u for a, b, u in mid for _ in range(a, b)])]
    return games, levels, single
