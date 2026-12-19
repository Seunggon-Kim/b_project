import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from data_collection import pitch_arsenal_season as m  # noqa: E402


def row(pid, t, spd=150.0, px=-5.0, pz=15.0, x0=-1.0, z0=6.0, vaa=-4.5):
    return {"pitcher_ID": pid, "pitch_type": t, "speed": spd, "pfx_x": px, "pfx_z": pz,
            "x0": x0, "z0": z0, "vaa": vaa}


def by_key(out):
    return {(r["pitcher_ID"], r["pitch_code"]): r for r in out}


def test_code_of():
    assert [m.code_of(t) for t in ("직구", "투심", "싱커", "커터", "슬라이더", "스위퍼", "커브",
                                   "체인지업", "포크", "너클볼", "슬러브", "모름")] == \
        ["FF", "SI", "SI", "FC", "SL", "ST", "CU", "CH", "FS", "KN", "SV", "OT"]


def test_aggregate_units_and_counts():
    rows = [row(1, "직구", spd=150), row(1, "직구", spd=152), row(1, "투심", spd=145),
            row(1, "직구", spd=None, px=None, pz=None, x0=None, z0=None, vaa=None)]
    out = by_key(m.aggregate(2026, rows))
    ff = out[(1, "FF")]
    assert ff["season"] == 2026
    assert ff["n"] == 3 and ff["n_trk"] == 2
    assert ff["speed"] == 151.0
    assert ff["pfx_z_cm"] == round(15.0 * 2.54, 3) and ff["pfx_x_cm"] == round(-5.0 * 2.54, 3)
    assert ff["rel_z_cm"] == round(6.0 * 30.48, 3) and ff["rel_x_cm"] == round(-1.0 * 30.48, 3)
    assert ff["vaa"] == -4.5
    assert out[(1, "SI")]["n"] == 1


def test_sinker_names_merge_and_pitchers_split():
    out = by_key(m.aggregate(2026, [row(1, "투심"), row(1, "싱커"), row(2, "투심")]))
    assert out[(1, "SI")]["n"] == 2 and out[(2, "SI")]["n"] == 1


def test_speed_zero_is_not_tracked_and_each_metric_has_own_count():
    # 구속 0 은 잰 값이 아닙니다. 무브먼트·릴리스·VAA 는 그 칸이 있는 공으로만 평균합니다.
    rows = [row(1, "직구", spd=0, vaa=None), row(1, "직구", spd=140, vaa=-5.0)]
    ff = m.aggregate(2026, rows)[0]
    assert ff["speed"] == 140.0
    assert ff["vaa"] == -5.0
    assert ff["n_trk"] == 1


def test_no_tracking_gives_nulls():
    ff = m.aggregate(2016, [row(1, "직구", spd=None, px=None, pz=None, x0=None, z0=None, vaa=None)])[0]
    assert ff["n"] == 1 and ff["n_trk"] == 0
    assert ff["speed"] is None and ff["pfx_x_cm"] is None and ff["vaa"] is None and ff["rel_z_cm"] is None


def test_insert_rows_follow_cols():
    out = m.aggregate(2026, [row(1, "직구")])
    assert m.insert_rows(out) == [tuple(out[0][c] for c in m.COLS)]


def test_rows_without_pitcher_id_are_skipped():
    # 원천에 투수 ID 가 빈 공이 있습니다(2019 1구·2020 11구, 이름만 있음). 누구 공인지 이을 수 없어 뺍니다.
    rows = [row(None, "직구"), row(1, "직구")]
    out = m.aggregate(2020, rows)
    assert [(r["pitcher_ID"], r["n"]) for r in out] == [(1, 1)]
    assert m.skipped_rows(rows) == 1
