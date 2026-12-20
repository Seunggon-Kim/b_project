# -*- coding: utf-8 -*-
"""롤링 순위표(rolling_leaderboard, 2026-12-20)."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from data_collection import rolling_leaderboard as m  # noqa: E402

W = {"fg_wBB": 0.7, "fg_wHBP": 0.72, "fg_w1B": 0.9, "fg_w2B": 1.25, "fg_w3B": 1.6, "fg_wHR": 2.0}


def js_list(name):
    js = (ROOT / "src/routes/palog.js").read_text(encoding="utf-8")
    body = re.search(r"^const %s = \[(.*?)\];" % name, js, re.M | re.S).group(1)
    return tuple(x.strip().strip("'") for x in body.split(",") if x.strip())


def test_분류_목록은_palog_와_같습니다():
    for name in ("B1", "BB", "SO", "HBP", "SF", "SAC", "CI"):
        assert getattr(m, name) == js_list(name), name


def test_글자_코드():
    cases = {"안타": "1", "2루타": "2", "3루타": "3", "홈런": "H", "고의4구": "B", "몸에 맞는 볼": "P",
             "희생플라이": "F", "희생번트": "X", "타격방해": "X", "삼진": "K", "땅볼 아웃": "O", "실책": "O"}
    for r, c in cases.items():
        assert m.code_of(r) == c, r


def test_값_계산():
    woba, ba, slg = m.stats(list("1KHBOFX2"), W)
    # 타수 1 K H O 2 = 5, 안타 3, 루타 1+4+2 = 7, wOBA 분모 5 + B + F = 7
    assert ba == round(3 / 5, 4) and slg == round(7 / 5, 4)
    assert woba == round((0.9 + 2.0 + 0.7 + 1.25) / 7, 4)
    assert m.stats(list("BX"), W)[1] is None
    assert m.stats(list("1"), None)[0] is None


def pa(b, p, r, d=20240401):
    return {"batter_ID": b, "pitcher_ID": p, "pa_result": r, "game_date": d}


def test_마지막_N타석_과_시즌():
    rows = [pa(1, 9, "삼진")] * 3 + [pa(1, 9, "홈런", 20240410)] * 2 + [pa(2, 9, "안타")]
    out = m.aggregate(2024, rows, W, windows=(2, 5))
    b1 = {r["win"]: r for r in out if r["role"] == "B" and r["player_id"] == 1}
    assert b1[2]["ba"] == 1.0 and b1[2]["slg"] == 4.0
    assert b1[5]["ba"] == round(2 / 5, 4)
    assert b1[2]["s_pa"] == 5 and b1[2]["s_ba"] == round(2 / 5, 4)
    assert b1[2]["last_date"] == 20240410
    # 타석이 구간보다 적은 선수는 그 구간 줄이 없습니다(2번 타자 1타석).
    assert not [r for r in out if r["role"] == "B" and r["player_id"] == 2]
    # 투수는 상대한 타석 전체(6타석)입니다. 마지막 2타자 = 홈런·안타.
    p9 = {r["win"]: r for r in out if r["role"] == "P" and r["player_id"] == 9}
    assert p9[2]["ba"] == 1.0 and p9[2]["slg"] == round(5 / 2, 4)
    assert p9[5]["s_pa"] == 6


def test_직전_N타석_THEN():
    # 1번 타자: 삼진 4 → 홈런 2 → 안타 2 (8타석). 구간 2: NOW=안타 2, THEN=홈런 2. 구간 4: NOW=홈런·안타, THEN=삼진 4.
    rows = [pa(1, 9, "삼진")] * 4 + [pa(1, 9, "홈런")] * 2 + [pa(1, 9, "안타")] * 2
    out = m.aggregate(2024, rows, W, windows=(2, 4, 5))
    b1 = {r["win"]: r for r in out if r["role"] == "B" and r["player_id"] == 1}
    assert b1[2]["slg"] == 1.0 and b1[2]["t_slg"] == 4.0 and b1[2]["t_ba"] == 1.0
    assert b1[2]["t_woba"] == round(2.0, 4)
    assert b1[4]["ba"] == 1.0 and b1[4]["t_ba"] == 0.0 and b1[4]["t_woba"] == 0.0
    # 2N(10)타석이 안 되면 THEN 은 비웁니다. NOW 줄은 그대로 있습니다.
    assert b1[5]["ba"] == round(4 / 5, 4)
    assert b1[5]["t_woba"] is None and b1[5]["t_ba"] is None and b1[5]["t_slg"] is None


def test_ID_없거나_자리채움이면_뺍니다():
    out = m.aggregate(2024, [pa(None, -1, "삼진")] * 3, W, windows=(1,))
    assert out == []


def test_ddl_칸은_COLS_와_같습니다():
    # 처음 만든 표 칸 + 끝에 더한 THEN 칸(rolling_leaderboard_v2.sql) 순서가 COLS 와 같습니다.
    ddl = (ROOT / "migration/mysql/rolling_leaderboard.sql").read_text(encoding="utf-8")
    alter = (ROOT / "migration/mysql/rolling_leaderboard_v2.sql").read_text(encoding="utf-8")
    cols = re.findall(r"^\s+`(\w+)`", ddl, re.M) + re.findall(r"ADD COLUMN `(\w+)`", alter)
    assert tuple(cols) == m.COLS
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = re.search(r"CREATE TABLE `rolling_leaderboard` \((.*?)\n\)", schema, re.S).group(1)
    assert tuple(re.findall(r"^\s+`(\w+)`", body, re.M)) == m.COLS
