# -*- coding: utf-8 -*-
"""결정 시점까지의 궤적으로 두 구종을 얼마나 구분할 수 있는지 셉니다(2026-12-30).

DB 를 모르는 순수 계산입니다. 표에 넣는 일은 pitch_tunnel.py 가 합니다.

- 결정 시점: 포심이 홈에 닿기 0.167초 전입니다. 투수 × 타자 손마다 하나이고, 모든 구종을
  출발(홈에서 55ft) 뒤 같은 시간에 견줍니다. 포심이 40구 미만이면 40구 이상 구종 가운데 가장 빠른 구종으로 정합니다.
- 보이는 것: 출발부터 결정 시점까지 1/3·2/3·끝 세 순간에 타자 눈에서 본 좌우각·상하각(도) 6개입니다.
  눈 위치(홈에서 옆 2.95ft, 앞 1.4ft, 높이 5.25ft)와 사람 눈의 오차 0.3도는 가정입니다.
- 오답률: 등판일을 번갈아 두 묶음으로 나눠 한쪽으로 구종마다 정규분포를 만들고, 다른 쪽 공을 두 구종이
  반반이라고 보고 가를 때 틀릴 확률(%)입니다. 50 이면 구분 불가, 0 이면 완벽히 구분입니다.
- 전체 점수: 등판일 다섯 묶음으로 나눠 그 투수의 모든 구종을 맞히게 한 뒤, 구종 비율만 알 때의
  불확실성 가운데 남은 비율(%)입니다. 공이 적으면 부풀려져 1,500구 이상만 냅니다.
"""
import numpy as np

FT2CM = 30.48
FRONT_FT = 17 / 12        # 홈플레이트 앞면
START_FT = 55.0
DECIDE_S = 0.167
EYE_X, EYE_Y, EYE_Z = 2.95, 1.4, 5.25
NOISE_DEG = 0.3
MIN_BASE = 40             # 결정 시점·전체 점수에 쓰는 구종의 최소 공 수
MIN_TYPE = 60             # 표에 남기는 구종의 최소 공 수
MIN_FOLD = 25             # 두 묶음 각각의 최소 공 수
MIN_SCORE = 1500
PAIR_DRAWS, SCORE_DRAWS = 5, 3
STEPS = 21
TRACK = ("y0", "x0", "z0", "vx0", "vy0", "vz0", "ax", "ay", "az")
# 두 구종의 순서입니다. 화면(js/stats/arsenal.js CODES)과 같습니다.
CODES = ("FF", "SI", "FC", "SL", "ST", "CU", "CH", "FS", "KN", "SV")


def flight(T, y_ft):
    """y0 에서 y_ft 까지 걸린 시간(초)입니다. T 는 TRACK 순서의 (n, 9) 배열입니다."""
    y0, vy, ay = T[:, 0], T[:, 4], T[:, 7]
    return (-vy - np.sqrt(vy * vy - 2 * ay * (y0 - y_ft))) / ay


def at(T, k):
    """시간 k(초)의 위치 (n, 3) = (x, 홈까지 거리, 높이), ft 입니다."""
    y0, x0, z0, vx, vy, vz, ax, ay, az = T.T
    return np.stack([x0 + vx * k + ax * k * k / 2, y0 + vy * k + ay * k * k / 2,
                     z0 + vz * k + az * k * k / 2], 1)


def valid(T):
    """식을 풀 수 있는 공입니다."""
    vy, ay = T[:, 4], T[:, 7]
    with np.errstate(invalid="ignore"):
        return (np.isfinite(T).all(1) & (vy < 0) & (np.abs(ay) > 1e-6)
                & (vy * vy - 2 * ay * (T[:, 0] - FRONT_FT) > 0) & (vy * vy - 2 * ay * (T[:, 0] - START_FT) > 0))


def decision_time(code, fly):
    """출발 뒤 결정 시점까지의 시간(초)입니다. 40구 이상 구종이 없으면 None."""
    if (code == "FF").sum() >= MIN_BASE:
        return float(fly[code == "FF"].mean()) - DECIDE_S
    m = [fly[code == c].mean() for c in np.unique(code) if (code == c).sum() >= MIN_BASE]
    return float(min(m)) - DECIDE_S if m else None


def angles(T, tc, left):
    """타자 눈에서 본 각도 6칸(도)입니다. left 는 좌타 여부입니다."""
    s, eye, out = flight(T, START_FT), EYE_X if left else -EYE_X, []
    for f in (1 / 3, 2 / 3, 1.0):
        p = at(T, s + f * tc)
        dist = p[:, 1] - EYE_Y
        out += [np.degrees(np.arctan2(p[:, 0] - eye, dist)), np.degrees(np.arctan2(p[:, 2] - EYE_Z, dist))]
    return np.stack(out, 1)


def _fit(X):
    C = np.cov(X.T) + np.eye(X.shape[1]) * NOISE_DEG ** 2
    return X.mean(0), np.linalg.inv(C), np.linalg.slogdet(C)[1]


def _loglik(X, m):
    d = X - m[0]
    return -0.5 * np.einsum("ij,jk,ik->i", d, m[1], d) - 0.5 * m[2]


def pair_error(A, B, fa, fb, rng):
    """두 구종의 오답률(%)입니다. fa·fb 는 공마다의 등판일 번호(0부터)입니다. 공이 모자라면 None."""
    fa, fb, out = fa % 2, fb % 2, []
    if min((f == h).sum() for f in (fa, fb) for h in (0, 1)) < MIN_FOLD:
        return None
    for h in (0, 1):
        ma, mb = _fit(A[fa == h]), _fit(B[fb == h])
        for X, own, other in ((A[fa != h], ma, mb), (B[fb != h], mb, ma)):
            for _ in range(PAIR_DRAWS):
                Z = X + rng.normal(size=X.shape) * NOISE_DEG
                out.append((1 / (1 + np.exp(np.clip(_loglik(Z, own) - _loglik(Z, other), -50, 50)))).mean())
    return float(np.mean(out) * 100)


def side_loss(F, code, day, rng):
    """한 타자 손에서 (남은 불확실성 합, 구종 비율만 알 때의 불확실성 합)입니다. 못 재면 None."""
    cs = [c for c in np.unique(code) if (code == c).sum() >= MIN_BASE]
    k = np.isin(code, cs)
    F, code, fold = F[k], code[k], day[k] % 5
    if len(cs) < 2 or any(((fold != h) & (code == c)).sum() < 20 for h in range(5) for c in cs):
        return None
    left = base = 0.0
    for h in range(5):
        tr, te = fold != h, fold == h
        if not te.any():
            continue
        ms = [_fit(F[tr & (code == c)]) for c in cs]
        pr = np.log([(tr & (code == c)).sum() / tr.sum() for c in cs])
        ti = np.searchsorted(cs, code[te])
        for _ in range(SCORE_DRAWS):
            Z = F[te] + rng.normal(size=F[te].shape) * NOISE_DEG
            ll = np.stack([_loglik(Z, m) for m in ms], 1) + pr
            ll -= ll.max(1, keepdims=True)
            p = np.exp(ll[np.arange(len(ti)), ti]) / np.exp(ll).sum(1)
            left += -np.log(np.maximum(p, 1e-6)).sum() / SCORE_DRAWS
        base += -pr[ti].sum()
    return left, base


def _gap(P, a, b):
    d = P[a].mean(0) - P[b].mean(0)
    return round(float(np.hypot(d[0], d[2]) * FT2CM), 1)


def pitcher_side(season, pid, side, g):
    """투수 × 타자 손 하나의 (구종 줄, 비교 줄, 점수 재료)입니다.

    g: T(n×9)·code·date·speed·top·bot·o_n·o_sw·sw·wh 배열의 dict(식을 풀 수 있는 공만).
    난수 씨앗을 시즌·투수·손·구종으로 정해 다시 돌려도 값이 같습니다.
    """
    T, code = g["T"], g["code"]
    s, e = flight(T, START_FT), flight(T, FRONT_FT)
    tc = decision_time(code, e - s)
    if tc is None:
        return [], [], None
    F = angles(T, tc, side == "L")
    day = np.unique(g["date"], return_inverse=True)[1]
    C, H = at(T, s + tc), at(T, e)
    path = np.stack([at(T, s + (e - s) * f) for f in np.linspace(0, 1, STEPS)], 1)   # (n, 21, 3)
    ix = {c: np.flatnonzero(code == c) for c in CODES if (code == c).sum() >= MIN_TYPE}
    scale = np.array([FT2CM, FT2CM / 100, FT2CM])     # cm, m, cm
    types, pairs = [], []
    for c, j in ix.items():
        types.append(dict(
            season=season, pitcher_ID=pid, side=side, pitch_code=c, n=len(j), n_side=len(code),
            speed=round(float(np.nanmean(g["speed"][j])), 1), fly_ms=round(float((e - s)[j].mean() * 1000), 1),
            tc_ms=round(tc * 1000, 1), zone_bot_cm=round(float(g["bot"].mean() * FT2CM), 1),
            zone_top_cm=round(float(g["top"].mean() * FT2CM), 1),
            dec_pos="[%s]" % ",".join("%.2f" % v for v in C[j].mean(0) * scale),
            path="[%s]" % ",".join("[%.1f,%.2f,%.1f]" % tuple(q) for q in path[j].mean(0) * scale),
            **{k: int(g[k][j].sum()) for k in ("o_n", "o_sw", "sw", "wh")}))
    cs = list(ix)
    for i, a in enumerate(cs):
        for b in cs[i + 1:]:
            ja, jb = ix[a], ix[b]
            rng = np.random.default_rng([season, pid, side == "L", CODES.index(a), CODES.index(b)])
            v = pair_error(F[ja], F[jb], day[ja], day[jb], rng)
            if v is not None:
                pairs.append(dict(season=season, pitcher_ID=pid, side=side, code_a=a, code_b=b, n_a=len(ja), n_b=len(jb),
                                  err=round(v, 1), gap_dec_cm=_gap(C, ja, jb), gap_home_cm=_gap(H, ja, jb),
                                  late_ms=round(float(((e - s)[jb].mean() - (e - s)[ja].mean()) * 1000), 1)))
    return types, pairs, side_loss(F, code, day, np.random.default_rng([season, pid, side == "L", 99]))


def score_of(parts):
    """두 타자 손의 재료를 더한 전체 점수입니다. 잴 수 없으면 None."""
    parts = [p for p in parts if p]
    base = sum(p[1] for p in parts)
    return round(100 * sum(p[0] for p in parts) / base, 1) if base > 0 else None
