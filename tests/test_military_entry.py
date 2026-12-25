# -*- coding: utf-8 -*-
"""병역 입력 검사입니다(2026-12-25). 이름과 기사는 지어낸 것입니다."""
import json

import pytest

from scripts.contracts.entry import Bad
from scripts.military import entry as m

KNOWN = {"names": {"90001": "홍길동", "90002": "임꺽정"}, "pa": {"90001:2020": 19, "90001:2021": 0, "90001:2023": 300}}
SOURCE = {"title": "홍길동 전역 '복귀'", "url": "https://news.example.com/1", "date": "2021-09-20"}


def one(**kw):
    e = {"player_id": 90001, "name": "홍길동", "status": "완료", "source": SOURCE, "checked": "2026-12-25"}
    e.update(kw)
    return {k: v for k, v in e.items() if v is not None}


def test_통과한_줄():
    rows = m.make_rows([one(player_id=90002, name="임꺽정", status="미필"), one(out_from=2020, out_to=2021)], KNOWN)
    assert [r["player_id"] for r in rows] == [90001, 90002]
    assert tuple(rows[0].values()) == (90001, "완료", 2020, 2021, SOURCE["title"], SOURCE["url"], "2021-09-20", "2026-12-25")
    assert rows[1]["out_from"] is None


def test_2군_기록으로_확인한_줄은_주소가_없습니다():
    r, = m.make_rows([one(source={"title": "퓨처스 기록(상무)"}, out_from=2020, out_to=2021)], KNOWN)
    assert (r["source_title"], r["source_url"], r["source_date"]) == ("퓨처스 기록(상무)", None, None)


def test_직접_확인한_줄은_주소가_없습니다():
    r, = m.make_rows([one(source={"title": "직접 확인"}, status="미필")], KNOWN)
    assert (r["source_title"], r["source_url"], r["source_date"]) == ("직접 확인", None, None)


@pytest.mark.parametrize("change,word", [
    ({"name": "임꺽정"}, "이름"),
    ({"status": "면제"}, "상태"),
    ({"reason": "무릎"}, "모르는 칸"),
    ({"out_from": 2020}, "함께"),
    ({"out_from": 2021, "out_to": 2020}, "이상합니다"),
    ({"out_from": 2018, "out_to": 2021}, "이상합니다"),
    ({"out_from": 2022, "out_to": 2023}, "300타석"),
    ({"out_from": 2026, "out_to": 2027}, "완료인데"),
    ({"status": "미필", "out_from": 2020, "out_to": 2021}, "적지 않습니다"),
    ({"status": "입대 예정"}, "빠진 시즌을 적습니다"),
    ({"status": "입대 예정", "out_from": 2020, "out_to": 2021}, "입대 예정인데"),
    ({"source": {"title": "기사"}}, "url"),
    ({"source": dict(SOURCE, url="https://namu.wiki/w/x")}, "위키"),
    ({"source": dict(SOURCE, url="https://www.koreabaseball.com/x")}, "KBO"),
    ({"source": dict(SOURCE, date="2021.9.20")}, "날짜"),
    ({"checked": None}, "날짜"),
])
def test_걸리는_줄(change, word):
    e = one(**change)
    if change == {"checked": None}:
        e.pop("checked", None)
    with pytest.raises(Bad, match=word):
        m.make_rows([e], KNOWN)


def test_같은_선수가_두_번이면_멈춥니다():
    with pytest.raises(Bad, match="두 번"):
        m.make_rows([one(), one()], KNOWN)


def test_명령은_SQL_을_만들고_걸리면_만들지_않습니다(tmp_path, capsys):
    known, good, bad, out = (tmp_path / x for x in ("known.json", "good.json", "bad.json", "out.sql"))
    known.write_text(json.dumps(KNOWN), encoding="utf-8")
    good.write_text(json.dumps([one(out_from=2020, out_to=2021)]), encoding="utf-8")
    bad.write_text(json.dumps([one(), one(status="면제")]), encoding="utf-8")
    with pytest.raises(SystemExit, match="만들지 않았습니다"):
        m.main([str(bad), "--known", str(known), "--out", str(out)])
    assert not out.exists()
    assert m.main([str(good), "--known", str(known), "--out", str(out)]) == 0
    sql = out.read_text(encoding="utf-8")
    assert sql.startswith("DELETE FROM `player_military`;") and "'홍길동 전역 ''복귀'''" in sql
    assert "홍길동" not in capsys.readouterr().out, "화면에는 인원만 적습니다"
    with pytest.raises(SystemExit, match="이미 있는"):
        m.main([str(good), "--known", str(known), "--out", str(out)])
