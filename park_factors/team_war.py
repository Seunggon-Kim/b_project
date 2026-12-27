# -*- coding: utf-8 -*-
"""한 시즌 WAR 을 뛴 팀마다 나눕니다(player_war_team_season). DB 를 읽지 않습니다.

설계: docs/superpowers/specs/2026-12-27-draft-moves-design.md 2-3

타자는 팀별 타석, 투수는 팀별 상대 타자 수에 비례해 나눕니다. 팀은 지금 구단 이름으로 적습니다.
"""
import collections

CODES = {"HH": "한화", "HT": "KIA", "KT": "KT", "LG": "LG", "LT": "롯데", "NC": "NC", "OB": "두산", "SK": "SSG",
         "SS": "삼성", "WO": "키움"}
OLD_NAMES = {"SK": "SSG", "우리": "키움", "히어로즈": "키움", "넥센": "키움"}
COLS = ("season", "player_id", "team_id", "war")
MAX_GAP = 1e-6


def now(name):
    """공식 기록의 구단 이름을 지금 이름으로 바꿉니다."""
    return OLD_NAMES.get(name, name)


def shares(seen, official):
    """{구단: 몫} 입니다. seen 은 문자중계의 {팀 코드: 타석}, official 은 공식 기록의 구단 이름입니다."""
    total = sum(seen.values()) if seen else 0
    if total:
        return {CODES[t]: n / total for t, n in seen.items() if n}
    return {now(official): 1.0} if official else {}


def rows(season, *groups):
    """[(시즌, 선수, 구단, WAR)] 입니다. groups 는 타자 줄과 투수 줄이고, 둘 다 있는 선수는 구단마다 더합니다.

    화면의 시즌 WAR 과 합이 같도록 저장되는 값(소수 셋째 자리)을 나눕니다.
    """
    out = collections.defaultdict(float)
    for group in groups:
        for r in group:
            for team, share in r["teams"].items():
                out[r["id"], team] += round(r["war"], 3) * share
    return [(season, pid, team, round(war, 9)) for (pid, team), war in sorted(out.items())]


def check(season, team_rows, *groups):
    """선수마다 팀별 값의 합이 시즌 WAR 과 같은지 봅니다. 어긋난 것을 글로 돌려줍니다."""
    want, got = collections.defaultdict(float), collections.defaultdict(float)
    for group in groups:
        for r in group:
            want[r["id"]] += round(r["war"], 3)
    for _, pid, _, war in team_rows:
        got[pid] += war
    bad = sorted(pid for pid in want if pid not in got or not abs(want[pid] - got[pid]) <= MAX_GAP)
    return ["%d: 팀별 WAR 의 합이 시즌 WAR 과 다른 선수 %d명 %s" % (season, len(bad), bad[:5])] if bad else []
