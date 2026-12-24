# -*- coding: utf-8 -*-
"""구장별 FIP 파크팩터입니다(팬그래프 투수 WAR 의 구장 보정). DB 를 모르는 계산 함수입니다.

득점 파크팩터와 같은 3년 창, 같은 식(park_rules)으로 홈런·볼넷+사구·삼진을 따로 잽니다.
입력 games 는 경기마다 {season, home, away, park, hr, bb, k, pa} 입니다. park 는
park_rules.park_full 값(보조 구장이면 None)이고, 타석과 볼넷에서 고의4구는 뺍니다.
"""
from park_rules import ALL_TEAMS, ratio, team_park, window

EVENTS = ("hr", "bb", "k")


def _rates(games):
    pa = sum(g["pa"] for g in games)
    return {e: sum(g[e] for g in games) / pa for e in EVENTS} if pa else None


def components(games, season, first, last):
    """{구장: {"hr": PF, "bb": PF, "k": PF}} 입니다. 1 이 중립입니다."""
    win = set(window(season, first, last))
    games = [g for g in games if g["season"] in win]
    out = {}
    for park in sorted({g["park"] for g in games if g["park"]}):
        home = [g for g in games if g["park"] == park]
        years = {g["season"] for g in home}
        if season not in years:
            continue
        teams = {t for t in ALL_TEAMS for y in years if team_park(t, y) == park}
        road = [g for g in games
                if g["away"] in teams and g["park"] != park and g["season"] in years]
        h, r = _rates(home), _rates(road)
        if h and r:
            out[park] = {e: ratio(h[e], r[e]) for e in EVENTS}
    return out


def fip_pf(comp, league):
    """구장 하나의 FIP 파크팩터입니다. 홈 경기가 절반이라 (1 + PF) ÷ 2 로 돌려줍니다.

    league 는 리그 평균 투수의 9이닝당 {"hr": 13HR, "bb": 3(BB+HBP), "k": −2K, "const": 상수}
    이고 넷을 더하면 리그 RA9 입니다.
    """
    ra9 = sum(league.values())
    full = (sum(league[e] * comp[e] for e in EVENTS) + league["const"]) / ra9
    return (1 + full) / 2


def by_team(comps, league, season):
    """{PBP 팀 코드: 절반을 반영한 FIP 파크팩터} 입니다."""
    return {t: fip_pf(comps[team_park(t, season)], league)
            for t in ALL_TEAMS if team_park(t, season) in comps}
