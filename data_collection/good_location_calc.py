# -*- coding: utf-8 -*-
"""GoodLOC%(좋은 위치 비율) 계산(순수 함수). DB 를 모릅니다.

Foolish Baseball(Bailey)이 2026년에 공개한 제구 지표를 옮겼습니다.
https://www.youtube.com/watch?v=QYdjtHdd3wk

공마다 카운트 3묶음 x 구종 2묶음에 따라 좋은 위치 1점, 아주 좋은 위치 2점, 나머지 0점을
줍니다. GoodLOC% = 점수 합 / 공 수 x 100 입니다. 2점이 있어 100 을 넘을 수 있습니다.
구역 경계는 pitch_value_calc.zone_of(공격 존)와 같고, 그림자 구역만 존 안팎으로 나눕니다.
"""
from data_collection import pitch_value_calc as pv

FAST = frozenset(("직구", "투심", "싱커", "커터"))
COUNTS = ("even", "behind", "ahead")   # 투수 기준입니다.
# 배점은 빠른 공(fb)과 변화구(나머지) 두 가지입니다. 변화구를 구종별로 나눠 세는 것은 원작에
# 없는 보강이고, 배점은 같습니다.
BREAKING = {"슬라이더": "sl", "스위퍼": "sl", "슬러브": "sl", "커브": "cu", "체인지업": "ch", "포크": "fs"}
GROUPS = ("fb", "sl", "cu", "ch", "fs", "ot")
_AHEAD = frozenset(((0, 1), (0, 2), (1, 2)))


def group_of(pitch_type):
    return "fb" if pitch_type in FAST else BREAKING.get(pitch_type, "ot")


def count_of(balls, strikes):
    """투수 기준 카운트 묶음입니다. 볼 4개 이상·스트라이크 3개 이상(원천 오류)은 None 입니다."""
    if balls is None or strikes is None or not (0 <= balls <= 3 and 0 <= strikes <= 2):
        return None
    if balls == strikes:
        return "even"
    return "ahead" if (balls, strikes) in _AHEAD else "behind"


def _uv(r):
    """존 중심이 0, 존 끝이 ±1 인 좌표입니다. 위치나 존 높이가 없으면 None 입니다."""
    px, pz, top, bot = r.get("px"), r.get("pz"), r.get("sz_top"), r.get("sz_bot")
    if px is None or pz is None or top is None or bot is None or not top > bot:
        return None
    return px / pv.HALF_W, (pz - (top + bot) / 2) / ((top - bot) / 2)


def score(group, count, u, v):
    """그 자리의 점수(0·1·2)입니다."""
    r = max(abs(u), abs(v))
    heart, inside = r < 0.67, r <= 1
    edge_in = inside and not heart
    edge_out = 1 < r < 1.33
    middle = r < 1 / 3          # 존을 아홉 칸으로 나눈 한가운데
    if group == "fb":
        above = abs(u) <= 1 and 1 < v < 2         # 존 바로 위(존 너비)
        if count == "even":
            return 2 if edge_in else int((heart and not middle) or above)
        if count == "behind":
            return 2 if edge_in else int(heart)
        return 2 if edge_out or above else int(edge_in)
    low_in = edge_in and v < 0.67                 # 위쪽 띠를 뺀 존 안 가장자리
    chase = 1.33 <= r < 2 and v <= 1              # 존보다 높은 공은 뺍니다.
    if count == "even":
        return 2 if edge_out and v <= 1 else int(low_in or chase)
    if count == "behind":
        return 2 if low_in else int(heart and not middle)
    return 2 if chase else int(edge_out and v <= 1)


def classify(r):
    """(구종 묶음, 카운트, 점수) 또는 None 입니다. 구종·위치·투수·정상 카운트가 모두 있는 공만 셉니다."""
    if not pv.is_pitch(r) or not pv.has_type(r) or r.get("pitcher_ID") is None:
        return None
    c, uv = count_of(r.get("balls"), r.get("strikes")), _uv(r)
    if c is None or uv is None:
        return None
    g = group_of(r["pitch_type"])
    return g, c, score(g, c, *uv)


def season_counts(rows):
    """{(투수 ID, 구종 묶음, 카운트): [공 수, 1점 공, 2점 공]} 입니다."""
    out = {}
    for r in rows:
        k = classify(r)
        if k is None:
            continue
        d = out.setdefault((r["pitcher_ID"], k[0], k[1]), [0, 0, 0])
        d[0] += 1
        if k[2]:
            d[k[2]] += 1
    return out


def rate(cells):
    """[공 수, 1점, 2점] 여러 개를 합친 GoodLOC% 입니다. 공이 없으면 None 입니다."""
    cells = list(cells)
    n = sum(c[0] for c in cells)
    return 100 * sum(c[1] + 2 * c[2] for c in cells) / n if n else None
