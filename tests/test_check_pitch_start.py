# -*- coding: utf-8 -*-
"""새 자료의 공 위치 점검(data_collection/check_pitch_start.py)입니다. 공은 지어낸 것입니다."""
from data_collection import check_pitch_start as cp

TRACK = dict(x0=-1.8, vx0=4.3, vy0=-136.0, ax=-8.5, ay=34.0, az=-9.5, vz0=-4.3, sz_top=3.4, sz_bot=1.6)


def day(assumed, true, n=200, date=20270401):
    """true 에서 시작한 공을 assumed 로 계산해 저장한 하루치입니다. 판정은 실제 위치로 합니다."""
    rows = []
    for i in range(n):
        p = dict(TRACK, z0=4.0 + 4.0 * i / n, game_date=date)
        real, kept = cp.locate(true, p), cp.locate(assumed, p)
        rows.append(dict(p, y0=assumed, px=kept[0], pz=kept[1], pitch_result="스트라이크" if cp.in_zone(real, p) else "볼"))
    return rows


def test_a_right_start_passes():
    r = cp.check_day(day(55, 55))
    assert r["ok"] and r["agree"] == 1.0


def test_a_moved_start_is_reported_with_the_better_distance():
    r = cp.check_day(day(55, 60))
    assert not r["ok"] and r["agree"] < cp.MIN_AGREE
    assert abs(r["best_y"] - 60) <= 0.5


def test_a_day_with_few_calls_is_not_judged():
    r = cp.check_day(day(55, 60, n=cp.MIN_CALLS - 1))
    assert r["ok"] is None


def test_only_ball_and_strike_calls_are_counted():
    rows = day(55, 55) + [dict(r, pitch_result="헛스윙") for r in day(55, 60)]
    assert cp.check_day(rows)["calls"] == 200


def test_exit_code_is_one_when_any_day_fails():
    good, bad = day(55, 55), day(55, 60, date=20270402)
    assert cp.report(good) == 0
    assert cp.report(good + bad) == 1
