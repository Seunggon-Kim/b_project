# -*- coding: utf-8 -*-
"""퓨처스 시즌 기록과 이듬해 1군 기록의 관계 계산(순수 함수). DB 를 모릅니다.

선수는 이름이 아니라 KBO player_id 로 잇습니다. 기록 줄은 player_id, season 과 아래 칸입니다.
타자(bat): PA AB H D2 D3 HR BB HBP SO / 투수(pit): IP TBF H BB HBP SO ER
규칙은 docs/superpowers/specs/2026-12-31-tracking-check-futures-link-design.md §3 에 있습니다.
"""
import math

COUNTS = {"bat": ("PA", "AB", "H", "D2", "D3", "HR", "BB", "HBP", "SO"),
          "pit": ("OUTS", "TBF", "H", "BB", "HBP", "SO", "ER")}
METRICS = {"bat": ("k", "bb", "iso", "ops"), "pit": ("k", "bb", "era")}
STANDARD = {"bat": (100, 100), "pit": (30, 30)}     # 글에서 쓰는 최소 기준(타석, 이닝)
RESAMPLES = 400
_MOD, _MUL, _SEED = 2147483647, 48271, 7


def outs(ip):
    """'14 2/3' 같은 이닝 글자를 아웃 수로 바꿉니다."""
    if ip is None or not str(ip).strip():
        return None
    return sum(int(t[0]) if "/" in t else int(float(t)) * 3 for t in str(ip).split())


def number(v):
    return None if v is None or v == "" else float(v)


def merge_seasons(role, rows):
    """같은 선수, 같은 해의 줄을 합칩니다(2019년 경찰과 원소속 구단).

    TBF 는 한 줄이라도 비면 비웁니다. 있는 줄만 더하면 분모가 작아져 K% 가 100% 를 넘습니다.
    """
    groups = {}
    for r in rows:
        r = dict(r, OUTS=outs(r["IP"])) if role == "pit" else r
        groups.setdefault((r["player_id"], r["season"]), []).append(r)
    out = []
    for (pid, season), g in sorted(groups.items()):
        m = dict(player_id=pid, season=season)
        for c in COUNTS[role]:
            v = [number(r.get(c)) for r in g]
            known = [x for x in v if x is not None]
            m[c] = None if not known or (c == "TBF" and len(known) < len(v)) else sum(known)
        out.append(m)
    return out


def _div(a, b, times=1):
    return None if a is None or not b else times * a / b


def rates(role, m):
    """지표 값입니다. 분모를 모르면 None 입니다."""
    if role == "pit":
        return dict(k=_div(m["SO"], m["TBF"], 100), bb=_div(m["BB"], m["TBF"], 100), era=_div(m["ER"], m["OUTS"], 27))
    iso = _div(m["D2"] + 2 * m["D3"] + 3 * m["HR"], m["AB"])
    obp, avg = _div(m["H"] + m["BB"] + m["HBP"], m["PA"]), _div(m["H"], m["AB"])
    return dict(k=_div(m["SO"], m["PA"], 100), bb=_div(m["BB"], m["PA"], 100), iso=iso,
                ops=None if iso is None else obp + avg + iso)


def _size(role, m):
    return m["PA" if role == "bat" else "OUTS"]


def deviations(role, rows):
    """{(player_id, 시즌): (크기, {지표: 그해 리그 평균과의 차이})} 입니다. 크기는 타석 또는 아웃 수입니다."""
    seasons = [(m, _size(role, m), rates(role, m)) for m in merge_seasons(role, rows) if _size(role, m)]
    total = {}
    for m, size, r in seasons:
        for k, v in r.items():
            if v is not None:
                t = total.setdefault((m["season"], k), [0.0, 0.0])
                t[0] += v * size
                t[1] += size
    mean = {k: a / b for k, (a, b) in total.items()}
    return {(m["player_id"], m["season"]): (size, {k: None if v is None else v - mean[(m["season"], k)]
                                                   for k, v in r.items()}) for m, size, r in seasons}


def _join(role, a, b, min_a, min_b):
    unit = 1 if role == "bat" else 3
    out = []
    for (pid, season), (size, dev) in sorted(a.items()):
        nxt = b.get((pid, season + 1))
        if nxt is None or size < min_a * unit or nxt[0] < min_b * unit:
            continue
        row = dict(player_id=pid, season=season, size_f=int(size), size_m=int(nxt[0]))
        for k in METRICS[role]:
            row[k + "_f"], row[k + "_m"] = dev[k], nxt[1][k]
        out.append(row)
    return out


def pairs(role, futures, top, min_f, min_m):
    """퓨처스 시즌 t 와 1군 시즌 t+1 의 쌍입니다. 최소 기준은 타석 또는 이닝입니다."""
    return _join(role, deviations(role, futures), deviations(role, top), min_f, min_m)


def regression(points):
    n = len(points)
    mx, my = sum(p[0] for p in points) / n, sum(p[1] for p in points) / n
    xy = sum((x - mx) * (y - my) for x, y in points)
    xx, yy = sum((x - mx) ** 2 for x, _ in points), sum((y - my) ** 2 for _, y in points)
    return dict(n=n, r=xy / math.sqrt(xx * yy) if xx * yy > 0 else None, slope=xy / xx if xx else None)


def interval(points):
    """상관계수의 95% 구간입니다. points 는 (선수, x, y) 이고 선수 단위로 400번 다시 뽑습니다.

    화면(js/article/futures-link.js)과 같은 난수와 같은 차례를 써서 같은 자료면 같은 값이 나옵니다.
    """
    groups = {}
    for pid, x, y in sorted(points):
        groups.setdefault(pid, []).append((x, y))
    groups, seed, out = list(groups.values()), _SEED, []
    for _ in range(RESAMPLES):
        sample = []
        for _ in groups:
            seed = seed * _MUL % _MOD
            sample += groups[seed * len(groups) // _MOD]
        r = regression(sample)["r"]
        if r is not None:
            out.append(r)
    out.sort()
    cut = len(out) // 40
    return out[cut], out[-1 - cut]


def tbf_estimate_error(rows):
    """이닝으로 어림한 상대 타자 수(3 × 이닝 + 피안타 + 볼넷 + 사구)가 실제보다 얼마나 큰지 봅니다(20이닝 이상)."""
    over, diff = [], []
    for r in rows:
        o, tbf, so = outs(r["IP"]), number(r["TBF"]), number(r["SO"])
        if tbf and o and o >= 60:
            est = o + number(r["H"]) + number(r["BB"]) + number(r["HBP"])
            over.append(100 * (est / tbf - 1))
            diff.append(100 * so / est - 100 * so / tbf)
    n = len(over)
    return dict(n=n, over_pct=sum(over) / n if n else None, k_diff=sum(diff) / n if n else None)


def change(role, futures, top, link):
    """같은 쌍의 퓨처스 평균(f)과 이듬해 1군 평균(m), 1군 값이 더 낮은 쌍의 수(lower)입니다. 리그 평균을 빼지 않은 값입니다."""
    fut, first = ({(m["player_id"], m["season"]): rates(role, m) for m in merge_seasons(role, rows)} for rows in (futures, top))
    out = {}
    for k in METRICS[role]:
        v = [(fut[r["player_id"], r["season"]][k], first[r["player_id"], r["season"] + 1][k]) for r in link]
        v = [(a, b) for a, b in v if a is not None and b is not None]
        n = len(v)
        out[k] = dict(n=n, f=round(sum(a for a, _ in v) / n, 6) if n else None, m=round(sum(b for _, b in v) / n, 6) if n else None,
                      lower=sum(b < a for a, b in v))
    return out


def groups(role, seasons, reached):
    """퓨처스 시즌을 성적이 좋은 순서로 다섯 등분해 [시즌 수, 이듬해 기준을 채운 수]를 냅니다.

    타자는 OPS, 투수는 평균자책점(낮은 쪽이 위)이고 그해 리그 평균과의 차이로 견줍니다. seasons 는 {(선수, 시즌): {지표: 차이}} 입니다.
    """
    key, sign = ("ops", -1) if role == "bat" else ("era", 1)
    order = sorted((k for k, dev in seasons.items() if dev[key] is not None), key=lambda k: (sign * seasons[k][key], k))
    size, extra = divmod(len(order), 5)
    out, at = [], 0
    for i in range(5):
        part = order[at:at + size + (i < extra)]
        at += len(part)
        out.append([len(part), sum(k in reached for k in part)])
    return out


def role_summary(role, futures, top):
    """글에 쓰는 값입니다. 표에 넣는 넷째 자리 값으로 계산해 화면의 '확인하기'와 같게 둡니다."""
    fut, first = deviations(role, futures), deviations(role, top)
    lo, hi = STANDARD[role]
    link, base = _join(role, fut, first, lo, hi), _join(role, first, first, lo, hi)
    last, unit = max(s for _, s in first), 1 if role == "bat" else 3
    metrics = {}
    for k in METRICS[role]:
        pts = [(r["player_id"], round(r[k + "_f"], 4), round(r[k + "_m"], 4)) for r in link
               if r[k + "_f"] is not None and r[k + "_m"] is not None]
        ref = [(r[k + "_f"], r[k + "_m"]) for r in base if r[k + "_f"] is not None and r[k + "_m"] is not None]
        g = regression([p[1:] for p in pts])
        a, b = interval(pts)
        metrics[k] = dict(n=g["n"], r=round(g["r"], 6), lo=round(a, 6), hi=round(b, 6), slope=round(g["slope"], 6),
                          base_n=len(ref), base_r=round(regression(ref)["r"], 6))
    eligible = {k: dev for k, (size, dev) in fut.items() if size >= lo * unit and k[1] < last}
    out = dict(min=[lo, hi], pairs=len(link), players=len({r["player_id"] for r in link}), eligible=len(eligible),
               reached=len(link), first=min(s for _, s in fut), last=last - 1, metrics=metrics, change=change(role, futures, top, link),
               groups=groups(role, eligible, {(r["player_id"], r["season"]) for r in link}))
    if role == "bat":                                   # 퓨처스 삼진 비율과 이듬해 1군 OPS 의 상관계수
        r = regression([(p["k_f"], p["ops_m"]) for p in link])["r"] if link else None
        out["k_ops"] = None if r is None else round(r, 6)
    return out
