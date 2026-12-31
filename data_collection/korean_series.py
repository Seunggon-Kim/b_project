# -*- coding: utf-8 -*-
"""한국시리즈 우승 이력입니다.

## 왜 파일로 들고 있는가

KBO 사이트에는 한국시리즈 우승 이력을 주는 페이지가 없습니다.
`History/Champion/*`, `Record/Post/*`, `Schedule/*` 를 모두 두드려 봤지만
전부 404 였습니다. 우리 `games` 표에도 2008년부터만 있습니다.

그래서 `database/korean_series_champion.json` 에 적어 두고 Worker(`src/routes/teamrecord.js`)가
읽습니다. 새 우승 구단은 파일에 한 줄 더하고 Worker 를 배포합니다. 값의 근거는 두 갈래입니다.

    1982~2007   사람이 적은 값 (26회)
    2008~2025   `games` 의 `7777` 경기에서 계산 (4승 먼저 한 팀)
    2026        사람이 적은 값 (수집이 10월 20일에 멈춰 한국시리즈 경기가 없음)

2008년 이후를 굳이 계산하는 이유는 **손으로 적은 값을 기계가 검산**
하도록 두기 위해서입니다. 파일에 오타가 나면 `verify()` 가 잡습니다.

## 1985년

1985년에는 한국시리즈가 열리지 않았습니다. 삼성이 전기·후기를 모두
1위로 끝내 통합우승했기 때문입니다. 우승 구단으로는 세되 `note` 를
남겨 화면에서 밝힙니다.

## 계보

파일에는 **그 시즌 표기명**만 적습니다. 'OB' 이지 '두산' 이 아닙니다.
프랜차이즈로 묶는 일은 `team_seasons` 가 합니다. 계보 판단이 두 곳에
있으면 언젠가 어긋납니다.
"""

import json
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / 'database' / 'korean_series_champion.json'
CHAMPIONS = [(c['season'], c['team_name'], c['note'])
             for c in json.loads(PATH.read_text(encoding='utf-8'))['champions']]

# `games` 에서 한국시리즈 경기를 가리키는 접두입니다.
KS_PREFIX = '7777'
# 계산으로 확인할 수 있는 첫 시즌입니다. 그 전은 경기 기록이 없습니다.
FIRST_COMPUTABLE = 2008


def winner_from_games(rows):
    """한국시리즈 경기에서 시즌별 우승 구단을 뽑습니다.

    `rows` 는 `(season, winner_team_name)` 입니다. 무승부는 미리 빼고
    넣습니다. 한 시즌에 가장 많이 이긴 팀이 우승입니다.

    4승제라 4승을 먼저 하면 시리즈가 끝납니다. 그래서 최다승이 곧
    우승입니다. 동률은 나올 수 없습니다.
    """
    tally = {}
    for season, team in rows:
        tally.setdefault(season, {})
        tally[season][team] = tally[season].get(team, 0) + 1
    out = {}
    for season, teams in tally.items():
        best = max(teams.items(), key=lambda kv: kv[1])
        out[season] = best[0]
    return out


def verify(computed):
    """표와 계산 결과를 맞춰 봅니다. 어긋난 시즌 목록을 돌려줍니다.

    2008년 이후만 봅니다. 그 전은 계산할 근거가 없습니다.
    """
    table = {s: t for s, t, _ in CHAMPIONS}
    bad = []
    for season, team in sorted(computed.items()):
        if season < FIRST_COMPUTABLE:
            continue
        if table.get(season) != team:
            bad.append((season, table.get(season), team))
    return bad
