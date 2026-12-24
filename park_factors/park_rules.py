# -*- coding: utf-8 -*-
"""구장 판정과 파크팩터의 공통 규칙입니다. DB 를 모르는 함수만 둡니다.

득점 파크팩터(compute_self_park_factors.py)와 FIP 파크팩터(fip_park_factor.py)가
같은 구장 이름, 같은 3년 창, 같은 식을 쓰게 하려고 한 곳에 모았습니다.
"""

ALL_TEAMS = ['LG', 'OB', 'HT', 'KT', 'LT', 'SK', 'WO', 'NC', 'SS', 'HH']


def team_park(team, season):
    """그 시즌 주 구장의 정식 이름입니다.

    KIA 는 2013년까지 무등야구장, 2014년부터 광주-KIA 챔피언스 필드를
    씁니다. 전에는 연도와 무관하게 챔피언스 필드였습니다. 2014년에
    지은 구장 이름이 2008년 기록에 붙어 있었습니다.
    """
    if team in ('LG', 'OB'): return '서울종합운동장 야구장'
    if team == 'HT': return '광주-KIA 챔피언스 필드' if season >= 2014 else '무등야구장'
    if team == 'KT': return '케이티위즈파크'
    if team == 'LT': return '사직야구장'
    if team == 'SK': return '인천 SSG 랜더스필드'
    if team == 'WO': return '고척스카이돔' if season >= 2016 else '목동야구장'
    if team == 'NC': return '창원NC파크' if season >= 2019 else '마산종합운동장 야구장'
    if team == 'SS': return '대구 삼성 라이온즈파크' if season >= 2016 else '대구시민운동장 야구장'
    if team == 'HH': return '대전 한화생명 볼파크' if season >= 2025 else '대전 한밭야구장'
    return None


def home_shorts(team, season):
    """그 시즌 주 구장의 PBP 약칭입니다. 둘일 수도 있습니다.

    한화는 같은 대전 구장을 시기에 따라 '한밭' 과 '대전' 두 이름으로
    씁니다(2008~2016·2019·2024 는 '한밭', 2017~2018·2020~2023 은
    '대전'). 2025년에 한화생명 볼파크로 옮겼고 그때도 '대전' 입니다.
    """
    if team in ('LG', 'OB'): return {'잠실'}
    if team == 'HT': return {'광주'} if season >= 2014 else {'무등'}
    if team == 'KT': return {'수원'}
    if team == 'LT': return {'사직'}
    if team == 'SK': return {'문학'}
    if team == 'WO': return {'고척'} if season >= 2016 else {'목동'}
    if team == 'NC': return {'창원'} if season >= 2019 else {'마산'}
    if team == 'SS': return {'대구'} if season >= 2016 else {'시민'}
    if team == 'HH': return {'대전'} if season >= 2025 else {'한밭', '대전'}
    return set()


def park_full(home_team, stadium_short, season):
    """홈 경기가 열린 구장의 정식 이름입니다. 보조 구장이면 None 입니다.

    **주 구장 약칭과 맞는지로 가립니다.** 전에는 세 곳(청주·울산·포항)만
    걸렀습니다. 목록에 없던 군산(KIA 2009~2013, 10,717타석)과 제주(넥센
    2008, 1,415타석), 그리고 롯데가 2008~2010 에 쓴 마산(5,240타석)이 주
    구장 경기로 섞여 들어가 파크팩터를 흐렸습니다. 주 구장이 아니면 전부
    보조로 보면 새 보조 구장이 생겨도 저절로 걸러집니다.
    """
    if stadium_short not in home_shorts(home_team, season):
        return None
    return team_park(home_team, season)


def window(season, first, last):
    """그 해 파크팩터를 계산할 때 함께 볼 세 시즌입니다.

    앞이 모자라면 뒤로 채웁니다. 2015 는 [2013, 2014, 2015], 첫 시즌인
    2008 은 [2008, 2009, 2010] 입니다.
    """
    base = [y for y in (season - 2, season - 1, season) if first <= y <= last]
    while len(base) < 3 and max(base) + 1 <= last:
        base.append(max(base) + 1)
    return sorted(set(base))


def ratio(home, road):
    """팬그래프 운영식 10H ÷ (9R + H) 입니다. 잴 수 없으면 None 입니다."""
    if home is None or road is None or (9 * road + home) == 0:
        return None
    return 10.0 * home / (9.0 * road + home)
