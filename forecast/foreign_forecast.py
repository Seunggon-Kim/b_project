# -*- coding: utf-8 -*-
"""외국인 선수의 1년 뒤 타석·이닝과 WAR 입니다. DB 를 모르는 계산 함수만 둡니다. 뎁스차트가 씁니다.

설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 2-2

값이 두 벌입니다.
  mix   재계약 외국인. 외국인도 넣어 학습한 사이트 식과, 과거에 다음 해에도 뛴 외국인의 평균 WAR 을 반씩 섞습니다
  dom   아시아쿼터. 국내 선수로 학습한 사이트 식 그대로입니다
식은 war_forecast.py 의 것을 그대로 부릅니다. 국내 선수의 예측은 바꾸지 않습니다.
"""
from collections import namedtuple

import numpy as np

from forecast import war_forecast as w
from forecast import wrc_forecast as wf

Row = namedtuple("Row", "player_id role vol_mix war_mix vol_dom war_dom")
MIN_CASES = 12           # 과거 사례가 이보다 적으면 평균을 내지 않고 mix 를 비웁니다


def average(table, base, foreign, group):
    """과거에 다음 해에도 뛴 외국인의 평균 WAR 입니다. group 은 같은 역할의 줄입니다."""
    k = group & foreign & (table.h == 1) & (table.vol > 0) & (table.end >= wf.FIRST_TEST) & (table.end <= base)
    return float(table.war[k].mean()) if k.sum() >= MIN_CASES else None


def bat_model(d, table, train, test, base):
    vol = w.fit(table, train, test, w.BAT_LIMITS)[0]
    return vol, w.bat_war(d, table, test, vol, base)[0]


def pit_model(t, train, test):
    vol, _, a, b = w.pit_fit(t, train, test)
    return vol[test], ((a + b) / 2)[test]


def forecast(kind, data, base, skip=()):
    """base 시즌에 100타석(투수 30이닝) 이상인 외국인의 줄입니다. kind 는 bat 이나 pit 입니다."""
    every = data._replace(foreign=set())      # 표에 외국인도 넣습니다
    if kind == "bat":
        table = w.bat_table(every, base)
        groups = {"BAT": np.ones(len(table.keys), bool)}
        model = lambda train, test: bat_model(every, table, train, test, base)  # noqa: E731
    else:
        t = w.pit_table(every, base)
        table, groups = t.table, {"SP": t.start, "RP": ~t.start}
        model = lambda train, test: pit_model(t, train, test)  # noqa: E731
    foreign = np.array([p in data.foreign for p, _ in table.keys])
    past = table.end <= base
    test = foreign & (table.h == 1) & np.array([s == base and p not in skip for p, s in table.keys])
    if not test.any():
        return []
    vol_all, war_all = model(past, test)
    vol_dom, war_dom = model(past & ~foreign, test)
    mean = {role: average(table, base, foreign, g) for role, g in groups.items()}
    out = []
    for n, i in enumerate(np.where(test)[0]):
        role = next(r for r, g in groups.items() if g[i])
        m = mean[role]
        out.append(Row(table.keys[i][0], role, None if m is None else round(float(vol_all[n]), 1),
                       None if m is None else round((float(war_all[n]) + m) / 2, 2),
                       round(float(vol_dom[n]), 1), round(float(war_dom[n]), 2)))
    return sorted(out)
