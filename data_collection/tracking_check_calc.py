# -*- coding: utf-8 -*-
"""측정 점검(구장 치우침, 투수 이탈) 계산(순수 함수). DB 를 모릅니다.

입력 줄은 (경기, 투수, 구종) 하나의 평균입니다: game, date(YYYYMMDD), stadium, pitcher, type,
n(구종·구속이 있는 공), nt(그중 무브먼트가 있는 공), v(km/h), x·z(인치, 포수 시점).
규칙은 docs/superpowers/specs/2026-12-31-tracking-check-futures-link-design.md §2 에 있습니다.
"""
import math
import statistics

METRICS = ("v", "x", "z")
# 공 추적 시작점이 50ft 에서 55ft 로 바뀐 것으로 보이는 날입니다(docs/2026-12-24-pitch-start-55ft.md).
CHANGE_DATE = 20260716
MIN_GAME_PITCHES = 50      # 구장 치우침에 쓰는 경기의 최소 공 수
MIN_CELL_GAMES = 3         # 구장·달 한 칸의 최소 경기 수
FASTBALLS = ("직구", "투심")
MIN_START_PITCHES = 10
RECENT = 3
MIN_GAMES = 8              # 최근 3경기 + 그 앞 5경기
MIN_BASE_PITCHES = 100
SHIFT = {"v": 1.5, "x": 1.5, "z": 1.5}     # km/h, 인치
SERIES = 20
_CITY = {"한밭": "대전", "마산": "창원"}


def missing_stadium(name):
    return _CITY.get(name, name)


def bias_stadium(name, season):
    """2025년에 문을 연 대전 새 구장은 옛 한밭 구장과 섞지 않습니다."""
    return name if name == "한밭" and season >= 2025 else _CITY.get(name, name)


def segment(date):
    """측정 구간입니다. 2026년만 7월 16일 앞(0)과 뒤(1)로 나뉩니다."""
    return int(date // 10000 == CHANGE_DATE // 10000 and date >= CHANGE_DATE)


def period(date):
    """달 × 10 입니다. 2026년 7월 16~31일만 71 입니다."""
    return date // 100 % 100 * 10 + int(date // 100 == CHANGE_DATE // 100 and date >= CHANGE_DATE)


def _weight(r, metric):
    return r["n"] if metric == "v" else r["nt"]


def _mean(pairs):
    pairs = list(pairs)
    return sum(v * w for v, w in pairs) / sum(w for _, w in pairs)


def game_residuals(rows, metric, iterations=60):
    """투수·구종 평균을 뺀 나머지의 경기 평균입니다. [(경기, 날짜, 구장, 값, 공 수)]

    (투수 × 구종) 평균과 구장 평균을 공 수로 가중해 번갈아 맞춥니다. 구장마다 던진 투수가 달라서
    한 번에 빼면 투수 차이가 구장 차이로 남기 때문입니다.
    """
    obs = []
    for r in rows:
        w = _weight(r, metric)
        if r[metric] is not None and w:
            obs.append(((r["pitcher"], r["type"]), bias_stadium(r["stadium"], r["date"] // 10000), r[metric], w, r))
    if not obs:
        return []
    pw, sw = {}, {}
    for p, s, _, w, _r in obs:
        pw[p] = pw.get(p, 0) + w
        sw[s] = sw.get(s, 0) + w
    b, total = dict.fromkeys(sw, 0.0), sum(sw.values())
    a = {}
    for _ in range(iterations):
        a = dict.fromkeys(pw, 0.0)
        for p, s, y, w, _r in obs:
            a[p] += w * (y - b[s])
        a = {p: v / pw[p] for p, v in a.items()}
        nb = dict.fromkeys(sw, 0.0)
        for p, s, y, w, _r in obs:
            nb[s] += w * (y - a[p])
        nb = {s: v / sw[s] for s, v in nb.items()}
        mid = sum(nb[s] * sw[s] for s in sw) / total
        b = {s: v - mid for s, v in nb.items()}
    games = {}
    for p, s, y, w, r in obs:
        g = games.setdefault((r["game"], r["date"], s), [0.0, 0])
        g[0] += w * (y - a[p])
        g[1] += w
    return [k + (e / w, w) for k, (e, w) in sorted(games.items())]


def stadium_bias(games):
    """{(구장, 기간): {games, bias, centered}} 입니다. centered 는 그 기간 전체 구장 평균을 0 으로 둔 값입니다."""
    cells = {}
    for _game, date, stadium, e, w in games:
        if w >= MIN_GAME_PITCHES:
            cells.setdefault((stadium, period(date)), []).append(e)
    out = {k: dict(games=len(v), bias=sum(v) / len(v)) for k, v in cells.items() if len(v) >= MIN_CELL_GAMES}
    for p in {k[1] for k in out}:
        same = [c for k, c in out.items() if k[1] == p]
        mid = _mean((c["bias"], c["games"]) for c in same)
        for c in same:
            c["centered"] = c["bias"] - mid
    return out


def season_bias(rows, metric):
    """한 시즌의 구장 치우침입니다. 측정 구간마다 따로 맞춥니다."""
    games = []
    for seg in (0, 1):
        games += game_residuals([r for r in rows if segment(r["date"]) == seg], metric)
    return stadium_bias(games)


def _fastball(starts):
    """많이 던진 구종 하나만 남깁니다. 공 수가 같으면 직구입니다."""
    n = {t: sum(r["n"] for r in starts if r["type"] == t) for t in FASTBALLS}
    top = max(FASTBALLS, key=lambda t: n[t])
    return [r for r in starts if r["type"] == top]


def pitcher_shifts(rows, bias):
    """대상 투수마다 최근 3경기와 그 앞 경기를 견준 값입니다. bias 는 {항목: season_bias 결과} 입니다."""
    by = {}
    for r in rows:
        if r["type"] in FASTBALLS:
            by.setdefault(r["pitcher"], []).append(r)
    out = []
    for pitcher, starts in sorted(by.items()):
        k = []
        for r in _fastball(starts):
            cell = (bias_stadium(r["stadium"], r["date"] // 10000), period(r["date"]))
            if r["n"] < MIN_START_PITCHES or r["x"] is None or any(cell not in bias[m] for m in METRICS):
                continue
            k.append(dict(r, **{m: r[m] - bias[m][cell]["bias"] for m in METRICS}))
        k.sort(key=lambda r: (r["date"], str(r["game"])))
        k = [r for r in k if segment(r["date"]) == segment(k[-1]["date"])]
        old, new = k[:-RECENT], k[-RECENT:]
        if len(k) < MIN_GAMES or sum(r["n"] for r in old) < MIN_BASE_PITCHES:
            continue
        metrics = {}
        for m in METRICS:
            base, recent = _mean((r[m], r["n"]) for r in old), _mean((r[m], r["n"]) for r in new)
            sd, diff = statistics.stdev(r[m] for r in old), recent - base
            metrics[m] = dict(base=base, recent=recent, diff=diff, sd=sd, series=[r[m] for r in k[-SERIES:]],
                              flag=abs(diff) >= SHIFT[m] and abs(diff) >= 2 * sd / math.sqrt(RECENT))
        out.append(dict(pitcher=pitcher, type=k[-1]["type"], games=len(k), last_date=k[-1]["date"], metrics=metrics))
    return out
