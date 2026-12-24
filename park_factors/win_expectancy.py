# -*- coding: utf-8 -*-
"""KBO 승리 확률과 등판 상황의 중요도(LI)입니다. DB 를 모르는 계산 함수입니다.

직접 센 승률을 쓰지 않습니다. (이닝, 초·말, 아웃, 주자, 점수 차)로 나온 상황이
8,354가지라 드문 상황은 표본이 너무 적습니다. 대신 시즌마다 24개 상황(아웃 ×
주자)에서 이닝 끝까지 낸 점수의 분포를 세고, 마지막 이닝에서 거꾸로 계산합니다.

입력 halves 는 {(경기, 이닝, 초인가): [PA, ...]} 이고 PA 는 타석 순서대로입니다.
점수 차는 늘 '홈 − 원정'입니다.
"""
import collections

# 타석이 시작할 때의 아웃·주자(1루 1, 2루 2, 3루 4 의 합)·점수, 그 타석에서 난 점수, 투수입니다.
PA = collections.namedtuple("PA", "outs base away home runs pitcher")

MAX_RUNS = 10    # 한 이닝에 더 낼 점수의 상한
MAX_DIFF = 15    # 점수 차의 상한


def last_inning(season):
    """무승부로 끝나는 이닝입니다. 2008 은 제한이 없어 그해 가장 긴 18회로 둡니다."""
    if season <= 2008:
        return 18
    return 12 if season <= 2024 else 11


def clip(diff):
    return max(-MAX_DIFF, min(MAX_DIFF, diff))


def run_distribution(halves):
    """{(아웃, 주자): [0점 확률, 1점 확률, ...]} 입니다.

    9회 이후 말 공격은 끝내기로 잘리므로 뺍니다.
    """
    count = collections.defaultdict(collections.Counter)
    for (_, inning, top), pas in halves.items():
        if not top and inning >= 9:
            continue
        left = sum(p.runs for p in pas)
        for p in pas:
            count[p.outs, p.base][min(left, MAX_RUNS)] += 1
            left -= p.runs
    return {s: [c[r] / sum(c.values()) for r in range(MAX_RUNS + 1)] for s, c in count.items()}


def transitions(halves):
    """{(아웃, 주자): Counter{(다음 상황 또는 None, 득점): 횟수}} 입니다. None 은 이닝 끝입니다."""
    out = collections.defaultdict(collections.Counter)
    for pas in halves.values():
        for i, p in enumerate(pas):
            nxt = (pas[i + 1].outs, pas[i + 1].base) if i + 1 < len(pas) else None
            out[p.outs, p.base][nxt, p.runs] += 1
    return out


class WinModel:
    """홈 팀 승률입니다. 무승부는 0.5 로 셉니다."""

    def __init__(self, dist, last):
        self.dist, self.last, self._memo = dist, last, {}

    def _half_over(self, inning, top, diff):
        """하프이닝이 끝난 뒤의 승률입니다."""
        if top:
            return self.state(inning, False, 0, 0, diff)
        if inning >= 9 and diff != 0:
            return 1.0 if diff > 0 else 0.0
        if inning >= self.last:
            return 0.5
        return self.state(inning + 1, True, 0, 0, diff)

    def after(self, inning, top, nxt, diff):
        """타석 하나가 끝난 뒤의 승률입니다. nxt 는 (아웃, 주자), 이닝이 끝났으면 None 입니다."""
        diff = clip(diff)
        if not top and inning >= 9 and diff > 0:
            return 1.0                                   # 끝내기
        if nxt is None:
            return self._half_over(inning, top, diff)
        return self.state(inning, top, nxt[0], nxt[1], diff)

    def state(self, inning, top, outs, base, diff):
        inning, diff = min(inning, self.last), clip(diff)
        if not top and inning >= 9 and diff > 0:
            return 1.0                                   # 9회말은 앞선 채 시작하지 않습니다
        key = (inning, top, outs, base, diff)
        if key not in self._memo:
            sign = -1 if top else 1
            self._memo[key] = sum(p * self.after(inning, top, None, diff + sign * r)
                                  for r, p in enumerate(self.dist[outs, base]) if p)
        return self._memo[key]


def leverage(halves, model, trans):
    """{하프이닝: [LI, ...]} 입니다. 그 시즌 모든 타석의 평균이 1 입니다."""
    memo = {}

    def swing(inning, top, outs, base, diff):
        key = (min(inning, model.last), top, outs, base, clip(diff))
        if key not in memo:
            now, sign, moved, n = model.state(*key), -1 if top else 1, 0.0, 0
            for (nxt, runs), times in trans[outs, base].items():
                moved += times * abs(model.after(key[0], top, nxt, key[4] + sign * runs) - now)
                n += times
            memo[key] = moved / n
        return memo[key]

    raw = {k: [swing(k[1], k[2], p.outs, p.base, p.home - p.away) for p in pas]
           for k, pas in halves.items()}
    total = sum(sum(v) for v in raw.values())
    mean = total / sum(len(v) for v in raw.values())
    return {k: [x / mean for x in v] for k, v in raw.items()}


def game_li(halves, li):
    """{구원 투수: gmLI} 입니다. 경기에 들어온 순간의 LI 를 등판마다 하나씩 평균합니다."""
    entered, first = collections.defaultdict(list), {}
    seen = set()
    for key in sorted(halves, key=lambda k: (k[0], k[1], not k[2])):
        side = (key[0], key[2])
        for p, x in zip(halves[key], li[key]):
            first.setdefault(side, p.pitcher)
            if (side, p.pitcher) in seen:
                continue
            seen.add((side, p.pitcher))
            if p.pitcher != first[side]:
                entered[p.pitcher].append(x)
    return {pid: sum(v) / len(v) for pid, v in entered.items()}
