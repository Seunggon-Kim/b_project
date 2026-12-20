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


# --- 타석 결과·스윙·2스트라이크·구종 가치(2026-12-19, Savant 구종별 성적) ---
import re  # noqa: E402

JS = (ROOT / "src" / "routes" / "pitchTrend.js").read_text(encoding="utf-8")


def js_list(name):
    body = re.search(r"^const %s = \[(.*?)\];" % name, JS, re.M | re.S).group(1)
    out = []
    for part in [p.strip() for p in body.split(",") if p.strip()]:
        if part.startswith("..."):
            out += js_list(part[3:])
        else:
            out.append(part.strip("'"))
    return out


def test_outcome_lists_match_pitch_trend():
    for name in ("B1", "BB", "SO", "HBP", "SF", "SAC", "CI", "HIT", "SWING", "WHIFF", "LOOK", "BALL"):
        assert list(getattr(m, name)) == js_list(name), name


def prow(pid, t, pa=None, pr="볼", balls=0, strikes=0):
    r = row(pid, t)
    r.update({"pa_result": pa, "pitch_result": pr, "balls": balls, "strikes": strikes})
    return r


def test_outcome_counts():
    rows = [
        prow(1, "직구", pr="스트라이크"),
        prow(1, "직구", pr="헛스윙", strikes=1),
        prow(1, "직구", pa="삼진", pr="헛스윙", balls=1, strikes=2),
        prow(1, "직구", pa="2루타", pr="타격", strikes=2),
        prow(1, "직구", pa="볼넷", pr="볼", balls=3, strikes=1),
        prow(1, "직구", pa="희생플라이", pr="타격"),
        prow(1, "직구", pa="몸에 맞는 볼", pr="몸에 맞는 볼"),
        prow(1, "직구", pr="파울", strikes=2),
    ]
    ff = m.aggregate(2026, rows)[0]
    assert (ff["pa"], ff["ab"], ff["h"], ff["b2"], ff["bb"], ff["so"], ff["sf"], ff["hbp"]) == (5, 2, 1, 1, 1, 1, 1, 1)
    # 선구: 볼·스트라이크·스윙 결과만 셉니다(몸에 맞는 볼은 어디에도 없음).
    assert (ff["pd_n"], ff["sw"], ff["wh"]) == (7, 5, 2)
    # 2스트라이크 공 3개 가운데 삼진 1개.
    assert (ff["ts_n"], ff["ts_so"]) == (3, 1)


def test_run_value_by_code():
    rv = [{"pitcher_ID": 1, "pitch_type": "직구", "n": 10, "rv": 1.5},
          {"pitcher_ID": 1, "pitch_type": "직구", "n": 5, "rv": -0.5},
          {"pitcher_ID": 1, "pitch_type": "투심", "n": 3, "rv": 0.2},
          {"pitcher_ID": 1, "pitch_type": "싱커", "n": 1, "rv": 0.1}]
    got = m.run_values(rv)
    assert got[(1, "FF")] == (15, 1.0)
    assert got[(1, "SI")][0] == 4 and abs(got[(1, "SI")][1] - 0.3) < 1e-9
    out = m.aggregate(2026, [prow(1, "직구")], got)
    assert (out[0]["rv_n"], out[0]["rv"]) == (15, 1.0)


def test_chase_counts_use_same_zone_as_batter_chase():
    # 존 밖 공(o_n)·존 밖 스윙(o_sw): 위치 있는 선구 집계 공만, 존은 pitch_value_calc 와 같음.
    base = dict(row(1, "직구"), pa_result=None, balls=0, strikes=0, sz_top=3.5, sz_bot=1.5)
    rows = [dict(base, pitch_result="헛스윙", px=1.5, pz=2.5),    # 존 밖 스윙
            dict(base, pitch_result="볼", px=0.0, pz=4.2),        # 존 밖 보기
            dict(base, pitch_result="파울", px=0.0, pz=2.5),      # 존 안
            dict(base, pitch_result="헛스윙", px=None, pz=None),  # 위치 없음
            dict(base, pitch_result="고의 볼", px=2.0, pz=2.5)]   # 선구 집계 아님
    ff = m.aggregate(2024, rows)[0]
    assert ff["o_n"] == 2 and ff["o_sw"] == 1
    from data_collection import pitch_value_calc as pv
    d = dict.fromkeys(pv.DISCIPLINE_KEYS, 0)
    for r in rows:
        pv.add_discipline(d, r)
    assert (d["o_n"], d["o_sw"]) == (ff["o_n"], ff["o_sw"])
