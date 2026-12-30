import json

import pytest

from scripts.contracts import entry
from scripts.contracts.entry import Bad

SRC = {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}
OLD = {"contract_id": 7, "player_id": 1, "player_name": "홍길동", "contract_type": "FA", "signed_team": "LG",
       "announced": "2023-12-01", "first_season": 2024, "last_season": 2027, "years": 4, "total_manwon": 380000,
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None,
       "salary_years": None, "guaranteed_manwon": None, "voided": 0,
       "note": "옛 계약", "source_title": "t", "source_url": "https://news.example/0", "source_date": "2023-12-01"}


def known(contracts=(), moves=()):
    return {"players": [{"player_id": 1, "name": "홍길동", "team": "KT", "position": "투수"},
                        {"player_id": 2, "name": "김철수", "team": "KT", "position": "투수"},
                        {"player_id": 3, "name": "김철수", "team": "LG", "position": "포수"}],
            "contracts": list(contracts), "moves": list(moves)}


def deal(**kw):
    e = {"kind": "contract", "name": "홍길동", "team": "KT", "type": "FA", "announced": "2027-01-05",
         "first_season": 2027, "years": 2, "total": "18억", "bonus": "3억", "salary": "12억", "option": "3억",
         "evidence": "2년 최대 18억원(계약금 3억원, 연봉 총액 12억원, 옵션 3억원)", "source": dict(SRC)}
    e.update(kw)
    return {k: v for k, v in e.items() if v is not ...}


def move(**kw):
    e = {"kind": "move", "name": "홍길동", "from": "KT", "to": "두산", "type": "트레이드", "season": 2027,
         "announced": "2027-01-05", "source": dict(SRC)}
    e.update(kw)
    return e


def one(e, k=None):
    p = entry.make_plan([e], k or known())
    return (p["contracts"] + p["moves"])[0]


@pytest.mark.parametrize("text,want", [
    ("50억", 500000), ("11억 5000만원", 115000), ("11억5천만 원", 115000), ("5,000만원", 5000),
    ("2.5억", 25000), ("1,000억", 10000000), ("7천만원", 7000)])
def test_금액_읽기(text, want):
    assert entry.parse_money(text) == want


@pytest.mark.parametrize("text", ["50", "", "원", "5000", "11억 5000", "50억 달러", "약 50억", "0.00001억"])
def test_애매한_금액은_읽지_않습니다(text):
    with pytest.raises(Bad):
        entry.parse_money(text)


def test_근거_문장의_금액을_모두_찾고_달러는_뺍니다():
    got = entry.money_in("4년 최대 44억원(계약금 18억, 연봉 20억 5천만원, 인센티브 5000만원), 100만 달러")
    assert got == {440000, 180000, 205000, 5000}


def test_맞는_계약은_칸마다_채웁니다():
    r = one(deal())
    assert (r["contract_id"], r["player_id"], r["first_season"], r["last_season"], r["years"]) == (1, 1, 2027, 2028, 2)
    assert (r["total_manwon"], r["bonus_manwon"], r["salary_manwon"], r["option_max_manwon"]) == (180000, 30000, 120000, 30000)
    assert r["option_years"] is None and r["voided"] == 0


@pytest.mark.parametrize("change,why", [
    ({"total": "1억 8000만원", "bonus": "3000만원", "salary": "1억 2000만원", "option": "3000만원"}, "근거 문장에 없습니다"),
    ({"bonus": "2억", "evidence": "18억, 계약금 2억, 연봉 12억, 옵션 3억"}, "맞지 않습니다"),
    ({"option": ..., "salary": "16억", "evidence": "18억, 계약금 3억, 연봉 16억"}, "맞지 않습니다"),
    ({"total": ...}, "총액이 없습니다"),
    ({"total": "600억", "bonus": ..., "salary": ..., "option": ..., "evidence": "600억"}, "벗어납니다"),
    ({"team": "키움히어로즈"}, "team"),
    ({"first_season": 2029}, "first_season"),
    ({"years": "2"}, "years"),
    ({"source": dict(SRC, url="http://news.example/1")}, "https"),
    ({"source": dict(SRC, url="https://www.koreabaseball.com/1")}, "KBO"),
    ({"announced": "2027.1.5"}, "YYYY-MM-DD"),
    ({"optoin": "3억"}, "모르는 칸"),
])
def test_어긋난_계약은_멈춥니다(change, why):
    with pytest.raises(Bad, match=why):
        entry.make_plan([deal(**change)], known())


def test_계산한_금액은_적어_두면_통과하고_비고에_남습니다():
    e = deal(option="3억", evidence="18억, 계약금 3억, 연봉 12억", computed=["option"], note="옵션 내역 미공개")
    assert one(e)["note"] == "옵션 내역 미공개 (계산값: 옵션)"


def test_이름이_같은_선수는_번호를_적어야_합니다():
    with pytest.raises(Bad, match="2 KT 투수 / 3 LG 포수"):
        one(deal(name="김철수"))
    assert one(deal(name="김철수", player_id=3))["player_id"] == 3
    with pytest.raises(Bad, match="맞는 선수가 없습니다"):
        one(deal(name="김철수", player_id=1))


def test_선수_표에_없는_선수():
    with pytest.raises(Bad, match="no_player_id"):
        one(move(name="새선수"))
    r = one(move(name="새선수", no_player_id=True, position="투수"))
    assert r["player_id"] is None and r["position"] == "투수"


def test_겹치는_계약은_옛_계약을_끝내야_넣습니다():
    with pytest.raises(Bad, match="7번"):
        entry.make_plan([deal()], known([OLD]))
    end = {"kind": "contract_update", "contract_id": 7, "name": "홍길동", "last_season": 2026, "note_add": "옵트아웃"}
    p = entry.make_plan([deal(), end], known([OLD]))
    assert p["contracts"][0]["contract_id"] == 8
    assert p["updates"][0][1] == {"last_season": 2026, "note": "옛 계약. 옵트아웃"}
    assert entry.make_plan([deal()], known([dict(OLD, voided=1)]))["contracts"]


def test_연장_계약은_지금_계약이_끝난_다음_해부터_시작할_수_있습니다():
    old = dict(OLD, last_season=2028, years=5)
    r = one(deal(first_season=2029), known([old]))
    assert (r["contract_id"], r["first_season"], r["last_season"]) == (8, 2029, 2030)
    for first, contracts in ((2030, [old]), (2029, [dict(old, voided=1)]), (2029, [dict(old, player_id=2)]), (2029, [])):
        with pytest.raises(Bad, match="first_season"):
            one(deal(first_season=first), known(contracts))


@pytest.mark.parametrize("years,plus,last,opt", [(2, None, 2028, None), (2, 1, 2028, 3), (6, 1, 2032, 7)])
def test_끝_시즌은_보장_기간까지이고_옵션은_전체_기간(years, plus, last, opt):
    r = one(deal(years=years, plus_years=plus if plus else ...))
    assert (r["last_season"], r["option_years"]) == (last, opt)


def test_세_금액의_합이_총액이_아니면_옵션_기간을_비웁니다():
    r = one(deal(plus_years=1, salary=..., salary_years=3, evidence="18억, 계약금 3억, 옵션 3억"))
    assert r["option_years"] is None


def test_이적_검사():
    r = one(move())
    assert (r["move_id"], r["position"], r["from_team"], r["to_team"]) == (1, "투수", "KT", "두산")
    for bad in (move(to="KT"), move(to="은퇴"), move(type="은퇴"), move(to="해외"), move(type="아무거나")):
        with pytest.raises(Bad):
            one(bad)
    with pytest.raises(Bad, match="이미 있습니다"):
        one(move(), known(moves=[dict(r)]))


def test_이전_구단이_자료와_다르면_경고만_합니다():
    p = entry.make_plan([move(**{"from": "NC"})], known())
    assert p["moves"] and "자료에는 KT" in p["warnings"][0]


def test_여러_건이_틀리면_모두_알려_줍니다():
    with pytest.raises(Bad) as x:
        entry.make_plan([deal(total=...), move(to="KT")], known())
    assert "총액이 없습니다" in str(x.value) and "같습니다" in str(x.value)


def test_SQL은_따옴표와_역슬래시를_막고_되돌리기를_남깁니다():
    p = entry.make_plan([deal(source=dict(SRC, title="'최대' \\ 18억"))], known())
    sql = entry.render_sql(p)
    assert "'''최대'' \\\\ 18억'" in sql
    assert "-- DELETE FROM `fa_contracts` WHERE `contract_id`=1;" in sql


def test_명령은_틀리면_파일을_만들지_않습니다(tmp_path, capsys):
    k, e, out = tmp_path / "known.json", tmp_path / "e.json", tmp_path / "o.sql"
    k.write_text(json.dumps(known(), ensure_ascii=False), encoding="utf-8")
    e.write_text(json.dumps([deal(total="180억")], ensure_ascii=False), encoding="utf-8")
    args = [str(e), "--out", str(out), "--known", str(k)]
    with pytest.raises(SystemExit, match="멈춤"):
        entry.main(args)
    assert not out.exists()
    e.write_text(json.dumps([deal()], ensure_ascii=False), encoding="utf-8")
    assert entry.main(args) == 0 and "총액 18억 = 계약금 3억" in capsys.readouterr().out
    with pytest.raises(SystemExit, match="이미 있는"):
        entry.main(args)
