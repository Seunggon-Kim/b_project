from migration import check_pbp_vaa as c


def test_vaa_of_league_fastball_is_about_minus_five():
    # 흔한 직구 궤적(az -14.5, 솟는 힘 때문에 중력 -32.2 보다 작음)입니다. 리그 직구 평균 VAA 는 약 -4.9 도.
    v = c.vaa_of(50.0, -123.6, -3.06, 25.9, -14.5)
    assert -6 < v < -4


def test_vaa_of_none_when_not_computable():
    assert c.vaa_of(None, -123.6, -3.06, 25.9, -14.5) is None
    assert c.vaa_of(50.0, 1.0, -3.06, 25.9, -14.5) is None
    assert c.vaa_of(50.0, -123.6, -3.06, 0, -14.5) is None


def test_differs():
    v = c.vaa_of(50.0, -123.6, -3.06, 25.9, -14.5)
    assert not c.differs((50.0, -123.6, -3.06, 25.9, -14.5, v))
    assert c.differs((50.0, -123.6, -3.06, 25.9, -14.5, v + 0.01))
    assert c.differs((None, -123.6, -3.06, 25.9, -14.5, v))
    assert not c.differs((None, -123.6, -3.06, 25.9, -14.5, None))
