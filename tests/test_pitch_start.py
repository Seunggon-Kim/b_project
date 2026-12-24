# -*- coding: utf-8 -*-
"""투구 추적값의 시작점(y0)입니다(2026-12-24).

네이버 자료의 시작점이 2026-07-16 경기부터 홈에서 50ft 가 아니라 55ft 입니다. 수집기가 50 을
고정해 두어 그 뒤 공의 위치·무브먼트가 어긋났습니다. 네이버가 알린 변경은 아니고, 55 로 다시
계산하면 자동 판정(ABS) 일치율이 77.6% → 98.7%(전반기 98.7%)로 돌아와 그렇게 봅니다.
"""
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "crawler"))

import game_parse as gp  # noqa: E402

# 흔한 직구 궤적입니다(지어낸 값). 시작점 50ft 에서 잰 것으로 둡니다.
AT50 = dict(x0=-1.8, z0=6.0, vx0=4.3, vy0=-136.0, vz0=-4.3, ax=-8.5, ay=34.0, az=-9.5)


def move_start(p, y_from, y_to):
    """같은 공을 다른 시작점에서 잰 값으로 바꿉니다(등가속도 운동)."""
    vy = -((p["vy0"] ** 2 + 2 * p["ay"] * (y_to - y_from)) ** 0.5)
    t = (vy - p["vy0"]) / p["ay"]
    at = lambda s, v, a: p[s] + p[v] * t + p[a] * t * t / 2  # noqa: E731
    return dict(p, x0=at("x0", "vx0", "ax"), z0=at("z0", "vz0", "az"), vy0=vy,
                vx0=p["vx0"] + p["ax"] * t, vz0=p["vz0"] + p["az"] * t)


def relay_row(p):
    """convert_row_to_save_format 이 받는 중계 한 줄입니다."""
    return [1, 1, "1구 볼", 1, "직구", "260716_1", 150, None, None, 0, 3.4, 1.6,
            p["vy0"], p["vz0"], p["vx0"], p["z0"], p["ax"], p["x0"], p["ay"], p["az"], 0]


def saved(game_date, p):
    gs = gp.game_status()
    gs.game_date = game_date
    return gs.convert_row_to_save_format(relay_row(p))


@pytest.mark.parametrize("day,want", [
    ("20260709", 50), ("20260715", 50), ("20260716", 55), ("20261016", 55), ("20270320", 55),
    (20260715, 50), (20260716, 55), ("20160401", 50)])
def test_start_distance_follows_the_game_date(day, want):
    assert gp.pitch_start_y(day) == want


def test_same_pitch_gives_the_same_location_from_either_start():
    a = gp.pitch_location_break(50, **AT50)
    b = gp.pitch_location_break(55, **move_start(AT50, 50, 55))
    for i, k in enumerate(("px", "pz", "pfx_x", "pfx_z")):
        assert a[i] == pytest.approx(b[i], abs=1e-9), k


def test_saved_row_uses_one_start_for_both_the_value_and_the_column():
    for day, y0 in (("20260715", 50), ("20260716", 55)):
        r = saved(day, AT50)
        assert r["y0"] == y0
        want = gp.pitch_location_break(y0, **AT50)
        assert tuple(r[k] for k in gp.LOCATION_COLS) == pytest.approx(want)


def test_before_the_change_values_stay_as_they_were():
    """고치기 전 코드(y0=50 고정)가 낸 값입니다."""
    r = saved("20260715", AT50)
    got = [round(r[k], 3) for k in ("px", "pz", "pfx_x", "pfx_z")]
    assert got == [-0.785, 3.721, -4.607, 12.291]


def test_pitch_without_tracking_stays_empty():
    p = dict(AT50, x0=float("nan"))
    r = saved("20260716", p)
    assert r["y0"] is None and r["px"] is None
