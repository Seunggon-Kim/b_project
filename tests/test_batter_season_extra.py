import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from data_collection import batter_season_extra as m  # noqa: E402


def p(bid, pitch="볼", pa=None, on_1b=False, outs=0):
    return {"batter_ID": bid, "pitch_result": pitch, "pa_result": pa, "on_1b": on_1b, "outs": outs}


def d(text, b1=None, b2=None, b3=None):
    return {"description": text, "on_1b_id": b1, "on_2b_id": b2, "on_3b_id": b3}


def by_id(out):
    return {r["player_id"]: r for r in out}


def test_steal_patterns_and_runner_ids():
    rows = [
        d("1루주자 김도영 : 도루로 2루까지 진루;", b1=52605),
        d("2루주자 김도영 : 도루로 3루까지 진루;", b2=52605),
        d("최형우 : 삼진 아웃; 1루주자 박찬호 : 도루로 2루까지 진루;", b1=64646),
        d("1루주자 홍창기 : 이중도루로 2루까지 진루; 2루주자 박해민 : 이중도루로 3루까지 진루;", b1=1, b2=2),
        d("3루주자 신민재 : 삼중도루로 홈인;", b3=3),
        d("1루주자 박성한 : 도루실패아웃 (포수->유격수 태그아웃);", b1=4),
        d("1루주자 고명준 : 도루실패 기록하며 2루까지 진루 (투수->1루수 송구 실책->유격수);", b1=5),
        # 도루가 아닌 것: 무관심도루, 이중도루에서 다른 주자가 잡힘.
        d("1루주자 라모스 : 무관심도루로 2루까지 진루;", b1=6),
        d("1루주자 안치영 : 이중도루 실패시 2루까지 진루;", b1=7),
        # 주자 칸이 비면 누구인지 모르므로 세지 않습니다.
        d("1루주자 누구 : 도루로 2루까지 진루;"),
        d("1루주자 누구 : 도루로 2루까지 진루;", b1=-1),
        # 2019 까지는 콜론 뒤가 두 칸입니다.
        d("1루주자 이종욱 :  도루로 2루까지 진루", b1=8),
        d("2루주자 김현수 :  도루실패아웃 (포수->3루수 태그아웃)", b1=1, b2=9),
    ]
    s = m.steals(rows)
    assert s[52605] == [2, 0]
    assert s[64646] == [1, 0]
    assert s[1] == [1, 0] and s[2] == [1, 0] and s[3] == [1, 0]
    assert s[4] == [0, 1] and s[5] == [0, 1]
    assert 6 not in s and 7 not in s
    assert s[8] == [1, 0] and s[9] == [0, 1]
    assert len(s) == 9


def test_aggregate_counts():
    rows = [
        p(10, "볼"), p(10, "파울"), p(10, "타격", pa="실책"),
        p(10, "고의 볼"), p(10, "고의 볼"), p(10, "고의 볼"), p(10, "고의 볼", pa="고의4구"),
        p(10, "타격", pa="병살타", on_1b=True, outs=1),
        p(10, "타격", pa="플라이 아웃", on_1b=True, outs=2),   # 2아웃은 병살 기회가 아님
        p(10, None),                                          # 공이 아닌 행(도루 등)
        p(None, "볼"),                                        # 타자 ID 없음
        p(-1, "볼", pa="삼진"),                               # 자리 채움 ID(2026 에 1행)
        p(10, None, pa="자동 고의4구"),                       # 공 없이 끝난 타석
        p(10, "타격", pa="희생번트 실책", on_1b=True, outs=0),
    ]
    out = by_id(m.aggregate(2024, rows, [d("1루주자 x : 도루로 2루까지 진루;", b1=10),
                                         d("1루주자 y : 도루로 2루까지 진루;", b1=99)]))
    r = out[10]
    assert r["np"] == 10
    assert r["pa"] == 6
    assert r["roe"] == 1
    assert r["gidpo"] == 2
    assert r["sb"] == 1 and r["cs"] == 0
    # 대주자처럼 타석 없이 도루만 있는 선수도 한 줄을 받습니다.
    assert out[99]["sb"] == 1 and out[99]["pa"] == 0 and out[99]["np"] == 0
    assert set(out) == {10, 99}


def test_insert_rows_follow_cols():
    out = m.aggregate(2024, [p(10, "볼", pa="삼진")], [])
    assert m.insert_rows(out)[0][:2] == (2024, 10)
    assert len(m.insert_rows(out)[0]) == len(m.COLS)


def test_sql_is_regular_season_only_and_escapes_like():
    assert "gameID NOT LIKE '3333%%'" in m.pitch_sql()
    assert "LIKE '%%도루%%'" in m.steal_sql()
    assert m.steal_sql().count("%s") == 2 and m.pitch_sql().count("%s") == 2


def test_ddl_matches_cols():
    ddl = (ROOT / "migration/mysql/batter_season_extra.sql").read_text(encoding="utf-8")
    cols = re.findall(r"^\s+`(\w+)`", ddl, re.M)
    assert tuple(cols) == m.COLS


def test_seasons_from_args():
    class A:
        season = None
        current = False
        from_ = 2008
        to = 2010
    assert m.seasons_from_args(A, None) == [2008, 2009, 2010]
    A.from_ = 2007
    try:
        m.seasons_from_args(A, None)
        raise AssertionError("2007 은 막아야 합니다")
    except SystemExit:
        pass
