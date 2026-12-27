# -*- coding: utf-8 -*-
"""지명·이적 입력 검사(scripts/draftmoves)입니다. 이름과 기록은 지어낸 것입니다."""
import json

import pytest

from scripts.contracts.entry import Bad
from scripts.draftmoves import entry

SRC = {"title": "가나일보 지명 결과", "url": "https://news.example/1", "date": "2022-09-15"}
TWO = {"title": "다라일보 지명 결과", "url": "https://news.example/2", "date": "2022-09-16"}


def man(pid, name, team=None, school=None, draft=None, order=None, position="투수"):
    return {"player_id": pid, "name": name, "team": team, "position": position, "school": school,
            "draft_year": draft, "draft_order": order}


PEOPLE = [man(1, "홍길동", "KT", "가나고", "23KT", "1라운드 1순위"), man(2, "김철수", "LG", "다라고"),
          man(3, "이영희", "LG", "마바고"), man(4, "이영희", "KT", "사아고"), man(5, "박새이름", "NC", "자차고"),
          man(6, "최일차", "SSG", "카타고", "22SK", "22 SK 1차")]


def known(players=PEOPLE, war=(), moves=()):
    return {"players": list(players), "war": [list(w) for w in war], "moves": list(moves)}


def pick(overall, team, name, **kw):
    return dict({"kind": "전면", "round": 1, "overall": overall, "team": team, "name": name, "position": "투수",
                 "school": "가나고", "source": "a", "check": "b"}, **kw)


def draft(*picks, year=2023, **kw):
    held = {"전면": "%d-09-15" % (year - 1), "1차": "%d-08-23" % (year - 1), "2차": "%d-09-13" % (year - 1)}
    return dict({"draft": year, "held_on": held, "sources": {"a": SRC, "b": TWO}, "picks": list(picks)}, **kw)


def deal(kind, *items, season=2024, announced="2023-11-20", **kw):
    return dict({"kind": kind, "season": season, "announced": announced, "source": SRC, "items": list(items)}, **kw)


def go(*files, k=None):
    named = {"%02d.json" % i: f for i, f in enumerate(files)}
    return entry.make_rows(named, k or known())


def trade(*items, **kw):
    return {"deals": [deal("트레이드", *items, **kw)]}


BASE = draft(pick(1, "KT", "홍길동"), pick(2, "LG", "없는선수"))
KIM = {"player": "김철수", "from": "LG", "to": "KT"}
HONG = {"player": "홍길동", "from": "KT", "to": "LG"}


# ---- 지명 ----

def test_지명_정보가_같은_선수를_잇고_번호를_매깁니다():
    rows = go(BASE)["draft_picks"]
    assert [(r["pick_id"], r["player_id"], r["signed"], r["check_url"]) for r in rows] == [
        (2023001, 1, 1, TWO["url"]), (2023002, None, 1, TWO["url"])]


def test_1차_지명은_순위가_없고_옛_구단_이름도_잇습니다():
    first = {"kind": "1차", "team": "SSG", "name": "최일차", "position": "투수", "school": "카타고", "source": "a", "check": "b"}
    row = go(draft(first, year=2022))["draft_picks"][0]
    assert (row["pick_id"], row["round"], row["overall"], row["player_id"], row["held_on"]) == (2022905, None, None, 6, "2021-08-23")
    with pytest.raises(Bad, match="2명"):
        go(draft(first, dict(first, name="다른이"), year=2022))
    with pytest.raises(Bad, match="kind 는 전면"):
        go(draft(first))


@pytest.mark.parametrize("picks,kw,why", [
    ([pick(1, "KT", "홍길동"), pick(3, "LG", "가")], {}, "빠진 순위"),
    ([pick(1, "KT", "홍길동"), pick(1, "LG", "가")], {}, "1순위가 2번"),
    ([pick(1, "KT", "홍길동"), pick(2, "KT", "가")], {}, "지명권이 2장"),
    ([pick(1, "KT", "홍길동"), pick(2, "LG", "가", round=2), pick(3, "NC", "나")], {}, "3순위의 라운드가 앞 순위보다 작습니다"),
    ([pick(1, "KT", "홍길동"), pick(2, "LG", "가")], {"skipped": {"2": "넘김"}}, "2순위가 2번"),
    ([pick(1, "KT", "홍길동", held_on="2023-09-15")], {}, "2022년에 열립니다"),
    ([pick(1, "KT", "홍길동"), pick(3, "LG", "가")], {"skipped": {"2": ""}}, "까닭"),
    ([pick(1, "KT", "홍길동", check="a")], {}, "서로 다른 기사"),
    ([pick(1, "KT", "홍길동", bonus="1억")], {}, "모르는 칸"),
    ([pick(1, "SK", "홍길동")], {}, "team"),
])
def test_지명_파일의_잘못을_잡습니다(picks, kw, why):
    with pytest.raises(Bad, match=why):
        go(draft(*picks, **kw))


def test_비운_순위는_까닭이_있으면_넘어갑니다():
    f = draft(pick(1, "KT", "홍길동"), pick(3, "LG", "가"), skipped={"2": "구단이 지명권을 쓰지 않음"})
    assert len(go(f)["draft_picks"]) == 2


@pytest.mark.parametrize("url", ["https://namu.wiki/w/x", "https://ko.wikipedia.org/x", "https://www.koreabaseball.com/x", "http://a.example/x"])
def test_위키와_KBO_주소는_출처로_받지_않습니다(url):
    with pytest.raises(Bad):
        go(draft(pick(1, "KT", "홍길동"), sources={"a": SRC, "b": dict(TWO, url=url)}))


def test_선수_표와_순위가_다르면_멈춥니다():
    f = lambda **kw: draft(pick(1, "LG", "가"), pick(2, "KT", "홍길동", **kw))  # noqa: E731
    with pytest.raises(Bad, match="라운드나 순위가 다릅니다"):
        go(f())
    with pytest.raises(Bad, match="까닭을 note"):
        go(f(player_id=1))
    assert go(f(player_id=1, note="기사 두 개가 모두 2순위"))["draft_picks"][1]["player_id"] == 1


def test_같은_해_파일이_둘이면_멈춥니다():
    with pytest.raises(Bad, match="2023 지명 파일이 2개"):
        go(BASE, BASE)


def test_지명_정보가_있는데_빠진_선수를_알립니다():
    with pytest.raises(Bad, match="이어지지 않았습니다: 1 홍길동"):
        go(draft(pick(1, "KT", "다른이")))


def test_지명_정보가_빈_선수는_이름과_학교가_같을_때만_잇습니다():
    f = lambda **kw: draft(pick(1, "KT", "홍길동"), pick(2, "LG", "김철수", **kw))  # noqa: E731
    assert go(f(school="다라고등학교"))["draft_picks"][1]["player_id"] == 2
    with pytest.raises(Bad, match="player_id 나 no_player_id"):
        go(f(school="다른고"))
    assert go(f(school="다른고", no_player_id=True))["draft_picks"][1]["player_id"] is None
    with pytest.raises(Bad, match="player_id 나 no_player_id"):          # 후보가 둘이면 고르지 않습니다
        go(draft(pick(1, "KT", "홍길동"), pick(2, "LG", "이영희", school="마바고")))


def test_이름을_바꾼_선수는_지금_이름을_함께_적습니다():
    f = lambda **kw: draft(pick(1, "KT", "홍길동"), pick(2, "LG", "박옛이름", player_id=5, **kw))  # noqa: E731
    with pytest.raises(Bad, match="now_name"):
        go(f())
    row = go(f(now_name="박새이름"))["draft_picks"][1]
    assert (row["player_id"], row["player_name"]) == (5, "박옛이름")


def test_입단하지_않은_지명은_자동으로_잇지_않습니다():
    old = draft({"kind": "2차", "round": 1, "overall": 1, "team": "NC", "name": "홍길동", "position": "투수", "school": "가나고", "signed": False, "source": "a", "check": "b"}, year=2020)
    rows = go(old, BASE)["draft_picks"]
    assert [(r["draft_year"], r["player_id"], r["signed"]) for r in rows][:2] == [(2020, None, 0), (2023, 1, 1)]
    old["picks"][0]["player_id"] = 1                                      # 번호를 적어도 입단은 한 번입니다
    assert [r["player_id"] for r in go(old, BASE)["draft_picks"]][:2] == [1, 1]
    with pytest.raises(Bad, match="입단한 지명이 2번"):
        go(draft({"kind": "2차", "round": 1, "overall": 1, "team": "NC", "name": "홍길동", "player_id": 1, "note": "확인",
                  "position": "투수", "school": "가나고", "source": "a", "check": "b"}, year=2020), BASE)


# ---- 이적 ----

def test_트레이드의_선수와_돈과_지명권을_적습니다():
    got = go(BASE, trade(HONG, KIM, {"money": "비공개", "from": "LG", "to": "KT"}, {"pick": [2025, 3], "from": "LG", "to": "KT"}))
    items = got["roster_deal_items"]
    assert [(i["deal_id"], i["item_no"], i["item"], i["player_id"], i["pick_round"], i["amount_manwon"]) for i in items] == [
        (1, 1, "선수", 1, None, None), (1, 2, "선수", 2, None, None), (1, 3, "돈", None, None, None), (1, 4, "지명권", None, 3, None)]


def test_지명권은_그_지명권으로_뽑은_선수와_이어집니다():
    after = draft(pick(1, "KT", "가"), pick(2, "KT", "나", **{"from": "LG"}), year=2025)
    items = [HONG, {"pick": [2025, 1], "from": "LG", "to": "KT"}]
    assert go(BASE, after, trade(*items))["roster_deal_items"][1]["pick_id"] == 2025002
    with pytest.raises(Bad, match="KT 것인데 LG 가 뽑았습니다"):
        go(BASE, draft(pick(1, "KT", "가"), pick(2, "LG", "나"), year=2025), trade(*items))
    with pytest.raises(Bad, match="뽑은 선수가 없습니다"):
        go(BASE, draft(pick(1, "KT", "가"), year=2025), trade(*items))
    assert "거래가 없습니다" in go(BASE, after, trade(HONG, KIM))["warnings"][0]


def test_두_번_거친_지명권은_원래_구단을_적습니다():
    after = draft(pick(1, "NC", "나", **{"from": "LG"}), year=2025)
    first = deal("트레이드", HONG, {"pick": [2025, 1], "from": "LG", "to": "KT"})
    second = lambda **kw: deal("트레이드", dict({"pick": [2025, 1], "from": "KT", "to": "NC"}, **kw),  # noqa: E731
                               {"player": "박새이름", "from": "NC", "to": "KT"}, announced="2023-12-01")
    got = go(BASE, after, {"deals": [first, second(owner="LG")]})
    assert [i["pick_id"] for i in got["roster_deal_items"] if i["item"] == "지명권"] == [2025001, 2025001]
    with pytest.raises(Bad, match="KT 지명권으로 뽑은 선수가 없습니다"):
        go(BASE, after, {"deals": [first, second()]})
    with pytest.raises(Bad, match="그때 KT 것이 아닙니다"):              # 넘겨받기 전에 넘길 수 없습니다
        go(BASE, after, {"deals": [dict(first, announced="2023-12-24"), second(owner="LG")]})


def fa(*items):
    return {"deals": [deal("FA", *items)]}


def test_FA_와_보상은_한_건입니다():
    got = go(BASE, fa({**HONG, "role": "FA", "money": "40억"},
                      {**KIM, "role": "보상선수", "announced": "2023-12-01", "source": dict(TWO, date="2023-12-01")},
                      {"money": "3억", "role": "보상금", "from": "LG", "to": "KT"}))
    assert len(got["roster_deals"]) == 1
    assert [(i["role"], i["amount_manwon"], i["announced"], i["source_url"]) for i in got["roster_deal_items"]] == [
        ("FA", 400000, None, None), ("보상선수", None, "2023-12-01", TWO["url"]), ("보상금", 30000, None, None)]


@pytest.mark.parametrize("file,why", [
    (fa(HONG), "FA 줄이 하나"),
    (fa({**HONG, "role": "FA", "money": "40억"}, {"money": "3억", "role": "보상금", "from": "KT", "to": "LG"}), "데려간 구단이 보냅니다"),
    (fa({**HONG, "role": "FA", "money": "40억"}, KIM), "보상선수나 보상금"),
    (fa({**HONG, "role": "FA", "money": "40억"}, {**KIM, "role": "보상선수", "to": "NC"}), "구단이 둘"),
    (fa({**HONG, "role": "FA", "money": "40억"}, *[{"money": m, "role": "보상금", "from": "LG", "to": "KT"} for m in ("3억", "1억")]), "두 줄"),
    (fa({**HONG, "role": "FA", "money": "40억"}, {**KIM, "role": "보상선수", "announced": "2023-11-01"}), "빠릅니다"),
    (trade(HONG, KIM, season=2017, announced="2017-05-01"), "2018~2027"),
    (trade(HONG, {"pick": [2023, 1], "from": "LG", "to": "KT"}), "지명 연도, 라운드"),
    (trade({**HONG, "no_player_id": True}, KIM), "까닭"),
    (trade({**HONG, "player": "없는선수"}, KIM), "선수 표에 없는 이름"),
    (trade(HONG), "한쪽만"),
    (trade({**HONG, "role": "FA"}, KIM), "role 은 FA 에만"),
    (trade({**HONG, "to": "KT"}, KIM), "같습니다"),
    (trade({**HONG, "money": "1억"}, KIM), "계약 총액"),
    (trade({"from": "KT", "to": "LG"}, KIM), "하나만"),
    (trade(HONG, KIM, season=2026), "season"),
    (trade(HONG, KIM, HONG), "같은 이적이 2번"),
    ({"deals": [deal("2차드래프트", HONG, KIM)]}, "선수 한 명"),
])
def test_이적_파일의_잘못을_잡습니다(file, why):
    with pytest.raises(Bad, match=why):
        go(BASE, file)


def test_2차_드래프트의_양도금은_돈입니다():
    got = go(BASE, {"deals": [deal("2차드래프트", HONG, {"money": "3억", "from": "LG", "to": "KT"})]})
    assert [i["item"] for i in got["roster_deal_items"]] == ["선수", "돈"]


def test_이름이_같은_이적_선수는_고르지_않고_후보를_모두_알립니다():
    lee = {"player": "이영희", "from": "KT", "to": "LG"}
    war = [(2023, 4, "KT", 0.1), (2023, 3, "LG", 0.1)]
    with pytest.raises(Bad, match=r"여럿.*player_id.*3 LG 투수 / 4 KT 투수 \(그때 KT 기록 있음\)"):
        go(BASE, trade(lee, KIM), k=known(war=war))
    got = go(BASE, trade({**lee, "player_id": 4}, KIM), k=known(war=war))
    assert got["roster_deal_items"][0]["player_id"] == 4


def test_표에_있는_이름의_no_player_id_는_까닭이_있어야_합니다():
    same = {"player": "김철수", "from": "LG", "to": "KT"}
    for why in (True, "", "  "):
        with pytest.raises(Bad, match="까닭.*2 LG 투수"):
            go(BASE, trade(HONG, {**same, "no_player_id": why}))
    got = go(BASE, trade(HONG, {**same, "no_player_id": "동명이인인 2군 선수"}))
    assert got["roster_deal_items"][1]["player_id"] is None
    for why in (True, "육성선수"):
        assert go(BASE, trade(HONG, {**same, "player": "없는선수", "no_player_id": why}))


def test_내보낸_구단이_맞지_않거나_한_시즌에_돌아오면_알립니다():
    got = go(BASE, trade({**HONG, "from": "NC"}, {**KIM, "to": "NC"}), k=known(war=[(2023, 2, "LG", 1.0)]))
    assert ["홍길동" in w for w in got["warnings"]] == [True]
    war = [(2023, 2, "LG", 1.0)]                                         # 앞선 거래로 온 구단에서 다시 떠나면 맞습니다
    on = deal("트레이드", {**HONG, "from": "LG", "to": "NC"}, {"player": "박새이름", "from": "NC", "to": "LG"}, season=2025, announced="2024-11-20")
    assert not [w for w in go(BASE, {"deals": [deal("트레이드", HONG, KIM), on]}, k=known(war=war))["warnings"] if "홍길동" in w]
    back = deal("트레이드", {**HONG, "from": "LG", "to": "KT"}, {**KIM, "from": "KT", "to": "LG"}, season=2024, announced="2024-05-01")
    got = go(BASE, {"deals": [deal("트레이드", HONG, KIM), back]}, k=known(war=[(2023, 2, "LG", 1.0)]))
    assert len([w for w in got["warnings"] if "돌아왔습니다" in w]) == 2


def test_player_moves_와_같은_거래가_있어야_합니다():
    move = {"move_id": 9, "player_name": "홍길동", "from_team": "KT", "to_team": "LG", "move_type": "트레이드", "season": 2024,
            "announced": "2023-11-20"}
    others = [dict(move, move_type="방출후계약"), dict(move, move_type="FA"), dict(move, season=2028, announced="2027-12-01")]
    assert go(BASE, trade(HONG, KIM), k=known(moves=[move] + others))
    with pytest.raises(Bad, match="player_moves 9번"):
        go(BASE, trade(HONG, KIM), k=known(moves=[dict(move, announced="2023-11-21")]))


def test_걸린_것을_한_번에_모두_알립니다():
    with pytest.raises(Bad) as e:
        go(draft(pick(1, "KT", "홍길동", source="z"), pick(2, "LG", "김철수", school="다른고")), trade(HONG))
    assert len(str(e.value).split("\n")) == 3


def two(first, then, k=None, season=2024):
    a = deal("트레이드", first, KIM, season=season, note="시험")
    b = deal("트레이드", then, {"player": "박새이름", "from": "NC", "to": "LG"}, season=season, announced="2023-11-21", note="시험")
    return [w for w in go(BASE, {"deals": [a, b]}, k=k)["warnings"] if first["player"] in w]


@pytest.mark.parametrize("extra,name", [({}, "홍길동"), ({"no_player_id": True}, "없는사람")])
def test_한_시즌에_같은_선수가_어긋나게_다시_나오면_알립니다(extra, name):
    war = known(war=[(2023, 1, "KT", 1.0)])
    one = {"player": name, "from": "KT", "to": "LG", **extra}
    assert any("앞선 거래" in w for w in two(one, one, k=war))                      # 하루 차이로 두 번 적음
    assert any("앞선 거래" in w for w in two(one, {**one, "to": "NC"}, k=war))      # KT→LG 다음에 KT→NC
    assert two(one, {**one, "from": "LG", "to": "NC"}, k=war) == []                # 정말 두 번 옮김


@pytest.mark.parametrize("announced,season", [("2023-10-01", 2024), ("2023-12-31", 2024), ("2024-01-01", 2024),
                                              ("2024-09-30", 2024)])
def test_시즌은_발표한_달로_정해집니다(announced, season):
    assert go(BASE, trade(HONG, KIM, announced=announced, season=season))
    for wrong in (season - 1, season + 1, str(season), None):
        with pytest.raises(Bad, match="season 은 %d" % season):
            go(BASE, trade(HONG, KIM, announced=announced, season=wrong))


def test_두_기사의_주소가_같으면_멈춥니다():
    with pytest.raises(Bad, match="서로 다른 기사"):
        go(draft(pick(1, "KT", "홍길동"), sources={"a": SRC, "b": dict(TWO, url=SRC["url"])}))


@pytest.mark.parametrize("file", [
    draft(pick(1, "KT", "홍길동 ")),
    draft(pick(1, "KT", "홍길동"), pick(2, "LG", "박옛이름", player_id=5, now_name=" 박새이름")),
    trade({**HONG, "player": " 홍길동"}, KIM),
    trade(HONG, {**KIM, "player": "박옛이름", "player_id": 5, "now_name": "박새이름\t"}),
])
def test_이름_앞뒤의_빈칸을_받지_않습니다(file):
    with pytest.raises(Bad, match="빈칸"):
        go(*([file] if "draft" in file else [BASE, file]))


def test_번호를_적었는데_지명_정보가_다르면_note_로_넘어가되_알립니다():
    got = go(draft(pick(1, "LG", "가"), pick(2, "KT", "홍길동", player_id=1, note="기사 두 개가 모두 2순위")))
    w, = got["warnings"]
    assert "홍길동" in w and "(2023, 'KT', 1, 1)" in w and "(2023, 'KT', 1, 2)" in w
    assert go(BASE)["warnings"] == []


@pytest.mark.parametrize("who", [
    man(7, "신인", None, "가나고", "23KT", "23 KT 육성선수"),
    man(7, "신인", None, "가나고", "23KT", "23 KT 자유선발"),
    man(53208, "바꾼이름", None, "가나고"),
])
def test_이어질_수도_있는_선수를_알립니다(who):
    k = known(PEOPLE + [who])
    f = lambda **kw: draft(pick(1, "KT", "홍길동"), pick(2, "LG", "신인", **kw))  # noqa: E731
    w, = go(f(), k=k)["warnings"]
    assert str(who["player_id"]) in w and who["name"] in w and "가나고" in w
    assert go(f(no_player_id=True), k=k)["warnings"] == []
    assert go(f(signed=False), k=k)["warnings"] == []
    assert go(f(school="다른고"), k=k)["warnings"] == []


@pytest.mark.parametrize("who", [
    man(52208, "바꾼이름", None, "가나고"),                       # 입단 연도가 다릅니다
    man(5320, "바꾼이름", None, "가나고"),                        # 다섯 자리가 아닙니다
    man(53208, "바꾼이름", None, "가나고", "23KT", "23 KT 육성선수"),
])
def test_이름이_다르고_조건이_안_맞으면_알리지_않습니다(who):
    assert go(BASE, k=known(PEOPLE + [who]))["warnings"] == []


@pytest.mark.parametrize("year,ok", [(2024, False), (2025, True), (2028, True), (2029, False)])
def test_거래한_지명권은_다음_해부터_4년_뒤까지입니다(year, ok):
    file = trade(HONG, {"pick": [year, 1], "from": "LG", "to": "KT"})
    if ok:
        assert go(BASE, file)
    else:
        with pytest.raises(Bad, match="지명 연도, 라운드"):
            go(BASE, file)


def test_FA_줄에는_money_가_있어야_합니다():
    with pytest.raises(Bad, match="FA 줄에는 money"):
        go(BASE, fa({**HONG, "role": "FA"}))
    assert go(BASE, fa({**HONG, "role": "FA", "money": "비공개"}))["roster_deal_items"][0]["amount_manwon"] is None


@pytest.mark.parametrize("url,ok", [("https://librewiki.net/wiki/x", False), ("https://www.wikitree.co.kr/articles/1", True)])
def test_위키_주소와_이름에_wiki_가_든_언론사를_가릅니다(url, ok):
    file = draft(pick(1, "KT", "홍길동"), sources={"a": SRC, "b": dict(TWO, url=url)})
    if ok:
        assert go(file)
    else:
        with pytest.raises(Bad, match="위키"):
            go(file)


def test_player_moves_의_구단이_아닌_행선지는_넘어갑니다():
    move = {"move_id": 9, "player_name": "홍길동", "from_team": "울산", "to_team": "LG", "move_type": "트레이드",
            "season": 2024, "announced": "2023-11-20"}
    assert go(BASE, trade(HONG, KIM), k=known(moves=[move, dict(move, from_team="KT", to_team="해외")]))


@pytest.mark.parametrize("kw,why", [
    ({"draft": "2023"}, "draft"),
    ({"draft": None}, "draft"),
    ({"draft": [2023]}, "draft"),
    ({"skipped": {"이": "넘김"}}, "skipped"),
    ({"skipped": {"2.5": "넘김"}}, "skipped"),
    ({"skipped": ["2"]}, "skipped"),
])
def test_파일의_draft_와_skipped_가_잘못되면_파일_이름을_알립니다(kw, why):
    with pytest.raises(Bad, match="00.json: %s" % why):
        go(dict(BASE, **kw))


def test_거래_순서는_입력_순서와_상관없습니다():
    a = deal("트레이드", {"pick": [2025, 3], "from": "LG", "to": "KT"}, KIM, note="시험")
    b = deal("트레이드", {"pick": [2025, 4], "from": "LG", "to": "NC"}, {"player": "박새이름", "from": "NC", "to": "LG"}, note="시험")
    assert entry.render_sql(go(BASE, {"deals": [a, b]})) == entry.render_sql(go(BASE, {"deals": [b, a]}))


def test_확인표에_마지막_순위와_1차_지명_수를_적습니다():
    first = {"kind": "1차", "team": "SSG", "name": "최일차", "position": "투수", "school": "카타고", "source": "a", "check": "b"}
    old = draft(first, {"kind": "2차", "round": 1, "overall": 1, "team": "NC", "name": "가", "position": "투수", "school": "나다고",
                        "source": "a", "check": "b"},
                year=2022)
    text = entry.render_table(go(old, BASE)).split("\n")
    assert "마지막 전체 순위 1, 1차 지명 1명" in text[0] and "마지막 전체 순위 2, 1차 지명 0명" in text[1]


# ---- SQL ----

def test_같은_입력은_순서가_달라도_같은_SQL_입니다(tmp_path):
    a, b = deal("트레이드", HONG, KIM), deal("트레이드", {"player": "박새이름", "from": "NC", "to": "한화"},
                                       {"money": "1억", "from": "한화", "to": "NC"}, announced="2023-12-24")
    one = entry.render_sql(go(BASE, {"deals": [a, b]}))
    assert one == entry.render_sql(go(BASE, {"deals": [b, a]}))
    assert one.count("DELETE FROM") == 3 and one.count("INSERT INTO") == 3
    for i, f in enumerate((BASE, {"deals": [a, b]})):
        (tmp_path / ("%d.json" % i)).write_text(json.dumps(f, ensure_ascii=False), encoding="utf-8")
    (tmp_path / "k").mkdir()
    (tmp_path / "k/known.json").write_text(json.dumps(known(), ensure_ascii=False), encoding="utf-8")
    assert entry.main(["--data", str(tmp_path), "--known", str(tmp_path / "k/known.json"), "--out", str(tmp_path / "o.sql")]) == 0
    assert (tmp_path / "o.sql").read_text(encoding="utf-8") == one


def test_걸리면_SQL_을_만들지_않습니다(tmp_path):
    (tmp_path / "a.json").write_text(json.dumps(trade(HONG)), encoding="utf-8")
    (tmp_path / "k").mkdir()
    (tmp_path / "k/known.json").write_text(json.dumps(known()), encoding="utf-8")
    with pytest.raises(SystemExit, match="멈춤"):
        entry.main(["--data", str(tmp_path), "--known", str(tmp_path / "k/known.json"), "--out", str(tmp_path / "o.sql")])
    assert not (tmp_path / "o.sql").exists()


# ---- 입력 전에 빈틈 잡기 ----

def unsure(**kw):
    return dict({"name": "미확인", "why": "기사가 하나뿐입니다"}, **kw)


def test_확인하지_못한_지명은_순위를_채우되_줄을_만들지_않습니다():
    f = draft(pick(1, "KT", "홍길동"), pick(3, "LG", "가"), unverified=[unsure(overall=2, team="NC")])
    got = go(f)
    assert [r["overall"] for r in got["draft_picks"]] == [1, 3]
    assert "미확인" not in entry.render_sql(got)


@pytest.mark.parametrize("picks,kw", [
    ([pick(1, "KT", "홍길동")], {"unverified": [unsure(overall=1)]}),
    ([pick(1, "KT", "홍길동")], {"unverified": [unsure(overall=2), unsure(overall=2)]}),
    ([pick(1, "KT", "홍길동")], {"skipped": {"2": "넘김"}, "unverified": [unsure(overall=2)]}),
])
def test_확인하지_못한_지명과_순위가_겹치면_멈춥니다(picks, kw):
    with pytest.raises(Bad, match="순위가 2번"):
        go(draft(*picks, **kw))


@pytest.mark.parametrize("entry_,why", [
    ({"why": "까닭"}, "name"),
    ({"name": "미확인"}, "why"),
    (unsure(why="  "), "why"),
    (unsure(school="가나고", overall=2), "모르는 칸"),
    (unsure(team="SK", overall=2), "team"),
    (unsure(overall="2"), "overall"),
    (unsure(player_id=999, overall=2), "999"),
])
def test_확인하지_못한_지명의_잘못을_잡습니다(entry_, why):
    with pytest.raises(Bad, match="00.json.*%s" % why):
        go(draft(pick(1, "KT", "홍길동"), unverified=[entry_]))


def test_확인하지_못한_지명의_번호는_이어짐_검사에서_빠집니다():
    f = lambda **kw: draft(pick(1, "LG", "가"), unverified=[unsure(name="홍길동", team="KT", overall=2, **kw)])  # noqa: E731
    assert go(f(player_id=1))
    with pytest.raises(Bad, match="이어지지 않았습니다: 1 홍길동"):
        go(f())


def second(overall, team, name, **kw):
    return pick(overall, team, name, kind="2차", **kw)


def test_확인표에_확인하지_못한_지명과_비운_순위를_적습니다():
    first = {"name": "미확인일차", "why": "기사가 없습니다", "team": "KT"}
    f = draft(second(1, "KT", "홍길동"), second(4, "LG", "가"), year=2022, skipped={"2": "구단이 넘김"},
              unverified=[unsure(overall=3, team="NC"), first])
    text = entry.render_table(go(f, k=known(PEOPLE[1:5])))
    assert "2022 확인 못 한 지명: 3순위 NC 미확인 (기사가 하나뿐입니다)" in text
    assert "2022 확인 못 한 지명: 1차 KT 미확인일차 (기사가 없습니다)" in text
    assert "2022 비운 순위: 2순위 (구단이 넘김)" in text


def gaps(*deals):
    return go(BASE, {"deals": list(deals)}, k=known(war=[(2023, 2, "LG", 1.0)]))["warnings"]


def test_FA_에_보상_줄이_없으면_날짜와_선수를_알립니다():
    star = {**HONG, "role": "FA", "money": "40억"}
    money = {"money": "3억", "role": "보상금", "from": "LG", "to": "KT"}
    man_ = {**KIM, "role": "보상선수"}
    w = gaps(deal("FA", star))
    assert [x for x in w if "2023-11-20 홍길동" in x and "보상금 줄이 없습니다" in x]
    assert [x for x in w if "2023-11-20 홍길동" in x and "보상선수 줄이 없습니다" in x]
    assert ["보상선수 줄" in x for x in gaps(deal("FA", star, money))] == [True]
    assert ["보상금 줄" in x for x in gaps(deal("FA", star, man_))] == [True]
    assert gaps(deal("FA", star, money, man_)) == []
    assert gaps(deal("FA", star, note="C등급이라 보상금만")) == []


def test_2차_드래프트에_양도금이_없으면_알립니다():
    w, = gaps(deal("2차드래프트", HONG))
    assert "2023-11-20 홍길동" in w and "양도금" in w
    assert gaps(deal("2차드래프트", HONG, {"money": "3억", "from": "LG", "to": "KT"})) == []
    assert gaps(deal("2차드래프트", HONG, note="1라운드, 양도금 없는 조건")) == []


@pytest.mark.parametrize("key", ["school", "position"])
def test_지명에는_학교와_포지션을_꼭_적습니다(key):
    f = lambda **kw: draft(dict(pick(1, "KT", "홍길동"), **kw))  # noqa: E731
    missing = pick(1, "KT", "홍길동")
    del missing[key]
    with pytest.raises(Bad, match="%s 칸" % key):
        go(draft(missing))
    with pytest.raises(Bad, match="%s 을 null" % key):
        go(f(**{key: None}))
    assert go(f(**{key: None, "note": "기사에 없음"}))["draft_picks"][0][key] is None
    for blank in ("", "  "):
        with pytest.raises(Bad, match="%s 에는 글" % key):
            go(f(**{key: blank, "note": "확인"}))


@pytest.mark.parametrize("key,size", [("name", 32), ("position", 16), ("school", 64)])
def test_지명의_칸_길이를_넘으면_멈춥니다(key, size):
    f = lambda n: draft(pick(1, "KT", "홍길동"), dict(pick(2, "LG", "가"), **{key: "가" * n}))  # noqa: E731
    assert go(f(size))
    with pytest.raises(Bad, match="%d자" % size):
        go(f(size + 1))


@pytest.mark.parametrize("key,size", [("player", 32), ("position", 16)])
def test_이적의_칸_길이를_넘으면_멈춥니다(key, size):
    f = lambda n: trade(HONG, {**KIM, "player": "없는선수", "no_player_id": True, key: "가" * n})  # noqa: E731
    assert go(BASE, f(size))
    with pytest.raises(Bad, match="%d자" % size):
        go(BASE, f(size + 1))


def firsts(year=2020, **kw):
    one = {"kind": "1차", "team": "SSG", "name": "일차", "position": "투수", "school": "나다고", "source": "a", "check": "b"}
    w = go(draft(one, year=year, **kw), k=known(PEOPLE[:5]))["warnings"]
    return [x for x in w if "1차 지명이 없는 구단" in x]


@pytest.mark.parametrize("year", [2018, 2022])
def test_1차_지명이_없는_구단을_알립니다(year):
    w, = firsts(year)
    assert w.startswith("%d" % year) and w.endswith("KIA, 삼성, LG, 두산, KT, 롯데, 한화, NC, 키움")
    w, = firsts(year, unverified=[unsure(team="KT"), unsure(team="LG", overall=5)],
                skipped={"1": "가", "2": "나", "3": "다", "4": "라"}, no_first={"NC": "징계로 지명권이 없습니다"})
    assert w.endswith("KIA, 삼성, LG, 두산, 롯데, 한화, 키움")


def test_전면_드래프트에는_1차_지명을_찾지_않습니다():
    assert not [x for x in go(BASE)["warnings"] if "1차 지명" in x]


@pytest.mark.parametrize("value", [["KT"], {"SK": "까닭"}, {"KT": ""}, {"KT": 1}])
def test_no_first_는_구단과_까닭입니다(value):
    with pytest.raises(Bad, match="00.json: no_first"):
        go(draft(pick(1, "KT", "홍길동"), no_first=value))


@pytest.mark.parametrize("who,warns", [
    (man(68208, "바꾼이름", None, "가나고"), 2018), (man(69208, "바꾼이름", None, "가나고"), 2019),
    (man(50208, "바꾼이름", None, "가나고"), 2020), (man(58208, "바꾼이름", None, "가나고"), None),
    (man(60208, "바꾼이름", None, "가나고"), None), (man(63208, "바꾼이름", None, "가나고"), None),
])
def test_번호_앞_두_자리가_입단_연도입니다(who, warns):
    for year in (2018, 2019, 2020):
        f = draft({"kind": "2차", "round": 1, "overall": 1, "team": "LG", "name": "신인", "position": "투수",
                   "school": "가나고", "source": "a", "check": "b"}, year=year)
        hit = [w for w in go(f, k=known(PEOPLE[1:5] + [who]))["warnings"] if "일 수 있습니다" in w]
        assert bool(hit) == (year == warns)


def test_지명권_줄에_원래_구단을_남깁니다():
    second = deal("트레이드", {"pick": [2025, 1], "from": "KT", "to": "NC", "owner": "LG"},
                  {"player": "박새이름", "from": "NC", "to": "KT"}, announced="2023-12-01")
    first = deal("트레이드", HONG, {"pick": [2025, 1], "from": "LG", "to": "KT"})
    got = go(BASE, {"deals": [first, second]})
    assert [(i["item"], i["from_team"], i["pick_owner"]) for i in got["roster_deal_items"]] == [
        ("선수", "KT", None), ("지명권", "LG", "LG"), ("지명권", "KT", "LG"), ("선수", "NC", None)]
    assert "`pick_owner`" in entry.render_sql(got)


def test_내보낸_구단_알림에_이은_선수의_번호와_포지션과_지금_구단을_적습니다():
    w, = gaps(deal("트레이드", {**HONG, "from": "NC"}, {**KIM, "to": "NC"}))
    assert "홍길동(번호 1, 투수, 지금 KT)" in w
    again = deal("트레이드", HONG, KIM, note="시험", announced="2023-11-21")
    w = gaps(deal("트레이드", HONG, KIM, note="시험"), again)
    assert [x for x in w if "앞선 거래" in x and "홍길동(번호 1, 투수, 지금 KT)" in x]
    back = deal("트레이드", {**HONG, "from": "LG", "to": "KT"}, {**KIM, "from": "KT", "to": "LG"}, announced="2024-05-01")
    w = gaps(deal("트레이드", HONG, KIM), back)
    assert [x for x in w if "돌아왔습니다" in x and "홍길동(번호 1, 투수, 지금 KT)" in x]


@pytest.mark.parametrize("file", [
    draft("홍길동"),
    draft(None),
    draft(pick(1, "KT", "홍길동"), picks={"a": 1}),
    draft(pick(1, "KT", "홍길동"), picks=3),
    draft(pick(1, "KT", "홍길동"), unverified=["홍길동"]),
    draft(pick(1, "KT", "홍길동"), unverified="홍길동"),
    {"deals": ["트레이드"]},
    {"deals": 1},
    trade("홍길동", KIM),
    trade(["홍길동"], KIM),
    {"deals": [dict(deal("트레이드"), items=1)]},
])
def test_객체가_아닌_입력은_파일_이름을_알립니다(file):
    with pytest.raises(Bad, match="00.json"):
        go(file)


# ---- 입력 전 마지막 손질 ----

STAR = {**HONG, "role": "FA", "money": "40억"}


@pytest.mark.parametrize("note", ["1라운드", " 2라운드. ", "(3라운드)"])
def test_2차_드래프트의_라운드만_적은_note_는_알림을_막지_않습니다(note):
    w, = gaps(deal("2차드래프트", HONG, note=note))
    assert "양도금" in w


@pytest.mark.parametrize("note,warns", [
    ("퓨처스 FA", ["보상금"]), (" 퓨처스 FA. ", ["보상금"]), ("퓨처스 FA, 보상금 없는 계약", []),
    ("C등급이라 보상금만", []), (None, ["보상금", "보상선수"]),
])
def test_퓨처스_FA_는_보상선수를_찾지_않습니다(note, warns):
    got = gaps(deal("FA", STAR, **({"note": note} if note else {})))
    assert [x.split(": ")[1].split(" 줄")[0] for x in got] == warns


TRADED = trade(HONG, {"pick": [2025, 2], "from": "LG", "to": "KT"})


def later(**kw):
    """2025 지명입니다. KT 1순위만 확인했고 2순위는 kw 로 적습니다."""
    return draft(pick(1, "KT", "가"), year=2025, **kw)


@pytest.mark.parametrize("kw", [
    {"unverified": [unsure(overall=2, round=2, team="KT", **{"from": "LG"})]},
    {"unverified": [unsure(overall=2, round=2, **{"from": "LG"})]},
    {"skipped": {"2": {"why": "지명하지 않음", "round": 2, "team": "KT", "from": "LG"}}},
    {"skipped": {"2": {"why": "지명하지 않음", "round": 2, "from": "LG"}}},
])
def test_거래한_지명권의_선수가_확인되지_않았거나_빈_순위면_비워_두고_알립니다(kw):
    got = go(BASE, later(**kw), TRADED)
    assert [i["pick_id"] for i in got["roster_deal_items"] if i["item"] == "지명권"] == [None]
    assert [w for w in got["warnings"] if "2023-11-20" in w and "2025년 2라운드 LG 지명권" in w]


@pytest.mark.parametrize("kw", [
    {"unverified": [unsure(overall=2, round=3, team="KT", **{"from": "LG"})]},
    {"unverified": [unsure(overall=2, team="KT", **{"from": "LG"})]},
    {"skipped": {"2": "지명하지 않음"}},
    {"skipped": {"2": {"why": "지명하지 않음", "round": 2, "team": "NC"}}},
])
def test_맞는_항목이_없으면_거래한_지명권은_멈춥니다(kw):
    with pytest.raises(Bad, match="뽑은 선수가 없습니다"):
        go(BASE, later(**kw), TRADED)


@pytest.mark.parametrize("kw", [
    {"unverified": [unsure(overall=2, round=2, team="NC", **{"from": "LG"})]},
    {"skipped": {"2": {"why": "지명하지 않음", "round": 2, "team": "LG"}}},
])
def test_확인되지_않은_지명도_마지막_보유_구단이_써야_합니다(kw):
    with pytest.raises(Bad, match="거래로는 KT 것인데"):
        go(BASE, later(**kw), TRADED)


@pytest.mark.parametrize("kw", [
    {"unverified": [unsure(overall=2, round=1, team="KT")]},
    {"skipped": {"2": {"why": "넘김", "round": 1, "team": "KT"}}},
    {"skipped": {"2": {"why": "넘김", "round": 1, "team": "LG", "from": "KT"}}},
])
def test_확인되지_않은_지명도_라운드마다_한_장으로_셉니다(kw):
    with pytest.raises(Bad, match="1라운드에 KT 의 지명권이 2장"):
        go(later(**kw))


@pytest.mark.parametrize("value,why", [
    ({"round": 2}, "까닭"), ({"why": " "}, "까닭"), ({"why": "가", "overall": 2}, "모르는 칸"),
    ({"why": "가", "round": "2"}, "round"), ({"why": "가", "team": "SK"}, "team"), ({"why": "가", "from": "SK"}, "from"),
    ({"why": "가", "team": "KT", "from": "KT"}, "원래 구단"),
])
def test_객체로_적은_비운_순위의_잘못을_잡습니다(value, why):
    with pytest.raises(Bad, match="00.json.*%s" % why):
        go(later(skipped={"2": value}))


@pytest.mark.parametrize("kw,why", [
    ({"round": "2"}, "round"), ({"from": "SK"}, "from"), ({"team": "KT", "from": "KT"}, "원래 구단"),
])
def test_확인하지_못한_지명의_라운드와_원래_구단도_검사합니다(kw, why):
    with pytest.raises(Bad, match="00.json.*%s" % why):
        go(later(unverified=[unsure(overall=2, **kw)]))


def test_확인하지_못한_지명의_번호는_이름과_맞아야_합니다():
    f = lambda **kw: draft(pick(1, "LG", "가"), unverified=[unsure(overall=2, player_id=1, **kw)])  # noqa: E731
    with pytest.raises(Bad, match="now_name"):
        go(f())
    assert go(f(name="홍옛이름", now_name="홍길동"))
    with pytest.raises(Bad, match="빈칸"):
        go(f(name="홍옛이름", now_name=" 홍길동"))


def test_번호로_빼_주는_것은_같은_지명_연도뿐입니다():
    other = draft(pick(1, "KT", "가"), year=2025, unverified=[unsure(name="홍길동", overall=2, player_id=1)])
    with pytest.raises(Bad, match="이어지지 않았습니다: 1 홍길동"):
        go(draft(pick(1, "LG", "나")), other)


def test_확인하지_못한_번호가_입단한_지명에도_있으면_멈춥니다():
    f = draft(pick(1, "KT", "홍길동"), unverified=[unsure(name="홍길동", overall=2, player_id=1)])
    with pytest.raises(Bad, match="홍길동.*unverified"):
        go(f)


@pytest.mark.parametrize("year,extra", [(2023, {}), (2025, {"team": "KT"}), (2022, {"round": 2}), (2018, {"round": 1})])
def test_확인하지_못한_지명에_순위가_꼭_필요한_때(year, extra):
    one = draft(second(1, "KT", "가") if year < 2023 else pick(1, "KT", "가"), year=year, unverified=[unsure(**extra)])
    with pytest.raises(Bad, match="00.json.*overall"):
        go(one, k=known(PEOPLE[1:5]))


@pytest.mark.parametrize("file,why", [
    (dict(BASE, unverifed=[]), "unverifed"),
    (dict(BASE, deals=[]), "deals"),
    ({"deals": [deal("트레이드", HONG, KIM)], "unverified": []}, "unverified"),
    ([BASE], "객체"),
    ("지명", "객체"),
    (None, "객체"),
])
def test_파일의_모르는_칸과_객체가_아닌_파일은_멈춥니다(file, why):
    with pytest.raises(Bad, match="00.json.*%s" % why):
        go(file)


@pytest.mark.parametrize("kw,rank", [
    ({"unverified": [unsure(overall=2, round=1)], "picks": [pick(1, "KT", "가", round=2)]}, 2),
    ({"skipped": {"2": {"why": "넘김", "round": 1}}, "picks": [pick(1, "KT", "가", round=2)]}, 2),
    ({"unverified": [unsure(overall=2, round=3)], "picks": [pick(1, "KT", "가"), pick(3, "LG", "나", round=2)]}, 3),
    ({"skipped": {"2": {"why": "넘김", "round": 3}}, "unverified": [unsure(overall=3, round=2)],
      "picks": [pick(1, "KT", "가")]}, 3),
    ({"skipped": {"2": "넘김"}, "picks": [pick(1, "KT", "가", round=2), pick(3, "LG", "나")]}, 3),
])
def test_확인하지_못한_지명과_비운_순위의_라운드_순서도_봅니다(kw, rank):
    with pytest.raises(Bad, match="%d순위의 라운드가 앞 순위보다 작습니다" % rank):
        go(dict(draft(year=2025), **kw))


def moved_without_deal(*files):
    return [w for w in go(BASE, *files, trade(HONG, KIM))["warnings"] if "지명권" in w]


@pytest.mark.parametrize("kw,said", [
    ({"unverified": [unsure(overall=2, round=2, team="KT", **{"from": "LG"})]},
     "2025년 2라운드 LG 지명권을 KT 가 썼는데 거래가 없습니다"),
    ({"skipped": {"2": {"why": "넘김", "round": 2, "team": "KT", "from": "LG"}}},
     "2025년 2라운드 LG 지명권을 KT 가 썼는데 거래가 없습니다"),
    ({"unverified": [unsure(overall=2, round=2, **{"from": "LG"})]},
     "2025년 2라운드 LG 지명권이 넘어갔다고 적었는데 거래가 없습니다"),
    ({"skipped": {"2": {"why": "넘김", "round": 2, "from": "LG"}}},
     "2025년 2라운드 LG 지명권이 넘어갔다고 적었는데 거래가 없습니다"),
    ({"unverified": [unsure(overall=2, team="KT", **{"from": "LG"})]},
     "2025년 2순위: LG 지명권이라고 적었는데 round 가 없어 거래와 맞춰 보지 못합니다"),
    ({"skipped": {"2": {"why": "넘김", "from": "LG"}}},
     "2025년 2순위: LG 지명권이라고 적었는데 round 가 없어 거래와 맞춰 보지 못합니다"),
])
def test_거래가_없는_확인되지_않은_지명권을_알립니다(kw, said):
    assert moved_without_deal(later(**kw)) == [said]
    assert not [w for w in go(BASE, later(**kw))["warnings"] if "지명권" in w]      # 거래를 넣기 전에는 알리지 않습니다


def test_거래가_없는_지명권_알림은_지명권_순서로_냅니다():
    f = draft(pick(1, "KT", "가"), pick(3, "NC", "나", round=3, **{"from": "SSG"}), year=2025,
              skipped={"4": {"why": "넘김", "round": 4, "from": "KT"}},
              unverified=[unsure(overall=2, round=2, team="KT", **{"from": "LG"})])
    assert [w.split()[1] for w in moved_without_deal(f)] == ["2라운드", "3라운드", "4라운드"]


@pytest.mark.parametrize("year", [2018, 2022])
def test_원래_구단을_적은_확인하지_못한_지명에는_순위가_필요합니다(year):
    one = draft(second(1, "KT", "가"), year=year, unverified=[unsure(team="KT", **{"from": "LG"})])
    with pytest.raises(Bad, match="00.json.*1차 지명에는 원래 구단이 없습니다.*overall"):
        go(one, k=known(PEOPLE[1:5]))
