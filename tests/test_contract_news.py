import datetime as dt
import json
import urllib.error

import pytest

from scripts.contracts import news

NOW = dt.datetime(2027, 1, 10, 21, 0, tzinfo=news.KST)


def player(name, pid=1, team="KT"):
    return {"player_id": pid, "name": name, "team": team, "position": "투수"}


def known(*names, contracts=(), moves=()):
    return {"players": [player(n, i) for i, n in enumerate(names, 1)],
            "contracts": list(contracts), "moves": list(moves)}


def item(title, link=None, at="2027-01-10T12:00:00+09:00", feed="가신문"):
    return {"feed": feed, "title": title, "link": link or "https://news.example/" + title, "at": at}


def go(state, items, k, now=NOW, errors=None):
    return news.process(state, items, errors or {}, k, now)


RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
<item><title><![CDATA[[오피셜]  홍길동 &amp; KT]]></title><link>https://news.example/1</link><pubDate>Sun, 10 Jan 2027 09:00:00 +0900</pubDate></item>
<item><title>둘째</title><link>https://news.example/2</link><dc:date>2027-01-09T00:00:00Z</dc:date></item>
<item><title>날짜 없음</title><link>https://news.example/3</link></item>
<item><title>이상한 주소</title><link>javascript:alert(1)</link><pubDate>2027-01-09</pubDate></item>
</channel></rss>""".encode("utf-8")


def test_피드에서_제목_링크_시각만_읽습니다():
    got = news.parse_feed(RSS, "가신문")
    assert [x["link"] for x in got] == ["https://news.example/1", "https://news.example/2"]
    assert got[0]["title"].startswith("[오피셜] 홍길동")
    assert got[1]["at"] == "2027-01-09T09:00:00+09:00"


@pytest.mark.parametrize("url", ["https://www.koreabaseball.com/x", "https://koreabaseball.com/"])
def test_KBO_사이트는_열지_않습니다(url):
    def never(*a, **k):
        raise AssertionError("열면 안 됩니다")
    with pytest.raises(ValueError):
        news.get(url, never)


def test_robots가_막으면_피드를_받지_않습니다():
    asked = []

    def getter(url):
        asked.append(url)
        return b"User-agent: *\nDisallow: /"
    items, errors = news.fetch_all([("가신문", "https://news.example/rss")], getter, lambda s: None)
    assert items == [] and "robots" in errors["가신문"]
    assert asked == ["https://news.example/robots.txt"]


def test_robots가_없으면_허용하고_다른_오류는_올립니다():
    def code(n):
        def getter(url):
            raise urllib.error.HTTPError(url, n, "x", {}, None)
        return getter
    assert news.robots_allow("https://news.example/rss", code(404)) is True
    with pytest.raises(urllib.error.HTTPError):
        news.robots_allow("https://news.example/rss", code(503))


def test_실패하면_30초_뒤_한_번만_다시_받고_다른_피드는_봅니다():
    calls, waits = [], []

    def getter(url):
        calls.append(url)
        if url.endswith("robots.txt"):
            return b""
        if "bad" in url:
            raise OSError("끊김")
        return RSS
    items, errors = news.fetch_all([("나쁨", "https://bad.example/rss"), ("좋음", "https://ok.example/rss")],
                                   getter, waits.append)
    assert len(items) == 2 and list(errors) == ["나쁨"]
    assert waits == [30] and calls.count("https://bad.example/rss") == 2


@pytest.mark.parametrize("title,found,want", [
    ("[오피셜] KT, 코치 선임", [], "candidate"),
    ("[공식 발표] 홍길동 잔류", ["홍길동"], "candidate"),
    ("홍길동 4년 50억에 잔류", ["홍길동"], "candidate"),
    ("홍길동 5000만원에 재계약", ["홍길동"], "candidate"),
    ("홍길동 방출", ["홍길동"], "candidate"),
    ("어느 코치 은퇴 이야기", [], None),
    ("KT, 재계약 대상자 연봉 계약 완료", [], "candidate"),
    ("LG 선수단 45명과 2027년 연봉계약 완료", [], "candidate"),
    ("NC, 2027시즌 연봉 협상 마무리", [], "candidate"),
    ("홍길동 재계약 완료", ["홍길동"], "candidate"),
    ("KT, 홍길동과 FA 계약 체결", ["홍길동"], "candidate"),
    ("홍길동 연봉 협상 난항", ["홍길동"], None),
    ("홍길동 FA 계약 임박", ["홍길동"], None),
    ("KT, 연봉 협상 아직 마무리 못 해", [], None),
    ("KT 재계약 대상자 연봉 계약 언제 끝나나", [], None),
    ("KT, 유니폼 후원 계약 체결", [], None),
    ("거포와 재계약 불발→대체자 영입 완료", [], None),
    ("재계약 끝낸 KT, 새 전광판 설치 완료", [], None),
    ("KT, 외국인 투수와 재계약 완료", [], "foreign"),
    ("홍길동 시즌 준비 순조", ["홍길동"], None),
    ("50억 사나이의 훈련", [], None),
    ("[오피셜] KT, 새 투수와 100만 달러 계약", [], "foreign"),
    ("새 외인 타자 영입", [], "foreign"),
    ("외국인 감독이 본 야구", [], None),
])
def test_제목_거르기(title, found, want):
    assert news.classify(title, found) == want


def test_이름은_긴_것부터_찾고_다른_낱말의_일부는_넘깁니다():
    k = known("박민", "박민우", "김철수", "박진")
    k["players"].append(player("박진만", 9, None))
    names = news.watch_names(k)
    assert news.find_names("김철수는 이적, 박민우 재계약", names) == ["김철수", "박민우"]
    assert news.find_names("이박민 코치", names) == []
    assert news.find_names("박진만이 콕 집은 보상선수", names) == []


def test_소속이_없는_선수는_알리지_않습니다():
    k = {"players": [player("옛선수", 1, None), player("홍길동", 2)], "contracts": [], "moves": []}
    assert news.find_names("옛선수 홍길동", news.watch_names(k)) == ["홍길동"]


def test_이름_모름은_새_기사마다_알리고_닫아도_다시_엽니다():
    st, k = news.new_state(), known("홍길동")
    assert go(st, [item("[오피셜] KT 선수 영입")], k)["new"] == ["이름 모름"]
    assert go(st, [item("[오피셜] LG 선수 영입")], k)["new"] == ["이름 모름"]
    news.close(st, "이름 모름", "ignored")
    assert go(st, [item("[오피셜] NC 선수 영입")], k)["new"] == ["이름 모름"]


def test_한_제목에_선수가_여럿이면_각자_묶고_이름이_없으면_이름_모름():
    st = news.new_state()
    r = go(st, [item("[오피셜] 홍길동 김철수 맞트레이드"), item("[오피셜] KT 선수 영입")], known("홍길동", "김철수"))
    assert sorted(r["new"]) == ["김철수", "이름 모름", "홍길동"]


def test_같은_기사는_다시_알리지_않고_새_기사는_묶음에만_더합니다():
    st, k = news.new_state(), known("홍길동")
    a = item("홍길동 4년 50억 계약")
    assert go(st, [a], k)["new"] == ["홍길동"]
    r = go(st, [a, item("50억 홍길동 FA 계약 뒷이야기")], k)
    assert r["new"] == [] and len(st["groups"]["홍길동"]["items"]) == 2


def test_이번_비시즌에_넣은_선수는_내리고_옵트아웃은_다시_엽니다():
    row = {"player_name": "홍길동", "announced": "2026-12-01", "last_season": 2027, "voided": 0}
    k = known("홍길동", contracts=[row])
    r = go(news.new_state(), [item("50억 홍길동 FA 계약 뒷이야기")], k)
    assert r["new"] == [] and len(r["handled"]) == 1
    assert go(news.new_state(), [item("홍길동 옵트아웃 선언")], k)["new"] == ["홍길동"]
    assert go(news.new_state(), [item("[오피셜] 홍길동 50억 계약, 해외 진출 시 무효 조항")], k)["new"] == []
    row["announced"] = "2026-09-30"
    assert go(news.new_state(), [item("50억 홍길동 FA 계약")], k)["new"] == ["홍길동"]
    row["last_season"] = 2028
    assert go(news.new_state(), [item("50억 홍길동 FA 계약")], k)["new"] == []


def test_닫은_묶음은_조용하고_다음_비시즌에는_다시_알립니다():
    st, k = news.new_state(), known("홍길동")
    go(st, [item("홍길동 50억 계약")], k)
    news.close(st, "홍길동", "ignored")
    assert go(st, [item("홍길동 50억 계약 후문")], k)["new"] == []
    later = dt.datetime(2027, 11, 20, 21, 0, tzinfo=news.KST)
    assert go(st, [item("홍길동 60억 FA 계약", at="2027-11-20T10:00:00+09:00")], k, later)["new"] == ["홍길동"]
    with pytest.raises(SystemExit):
        news.close(st, "없는이름", "done")


def test_못_본_기간은_모든_피드를_합쳐_봅니다():
    st, k = news.new_state(), known("홍길동")
    st["last_ok"] = "2027-01-05T21:00:00+09:00"
    r = go(st, [item("가", at="2027-01-08T00:00:00+09:00"), item("나", at="2027-01-05T10:00:00+09:00")], k)
    assert r["gap"] is None
    st["last_ok"] = "2027-01-05T21:00:00+09:00"
    r = go(st, [item("다", at="2027-01-08T00:00:00+09:00")], k)
    assert r["gap"] == ["2027-01-05T21:00:00+09:00", "2027-01-08T00:00:00+09:00"]
    assert "못 본 기간" in news.message(r)[1]


def test_하나도_못_받으면_마지막_성공_시각을_그대로_둡니다():
    st = news.new_state()
    st["last_ok"] = "2027-01-05T21:00:00+09:00"
    go(st, [], known("홍길동"), errors={"가신문": "끊김"})
    assert st["last_ok"] == "2027-01-05T21:00:00+09:00"


def test_사흘_연달아_실패하면_알리고_성공하면_지웁니다():
    st, k = news.new_state(), known("홍길동")
    got = [go(st, [], k, NOW + dt.timedelta(days=d), {"가신문": "끊김"})["failing"] for d in (0, 0, 1, 2)]
    assert got == [[], [], [], ["가신문"]]
    go(st, [], k, NOW + dt.timedelta(days=3))
    assert st["fail_days"] == {}


def test_60일_지난_제목은_지우고_링크_해시는_남깁니다():
    st, k = news.new_state(), known("홍길동")
    a = item("홍길동 50억 계약")
    go(st, [a], k)
    r = go(st, [a], k, NOW + dt.timedelta(days=61))
    assert st["groups"] == {} and len(st["links"]) == 1 and r["new"] == []
    assert "홍길동" not in json.dumps(st, ensure_ascii=False)


def test_실행하면_파일을_쓰고_새_후보가_있을_때만_알립니다(tmp_path):
    (tmp_path / "known.json").write_text(json.dumps(known("홍길동"), ensure_ascii=False), encoding="utf-8")
    sent = []
    fetch = lambda: ([item("홍길동 4년 50억 계약")], {})
    text = news.run(tmp_path, NOW, fetch, lambda *a: sent.append(a))
    assert "홍길동 (새로 나옴)" in text and (tmp_path / "latest.txt").read_text(encoding="utf-8") == text
    news.run(tmp_path, NOW, fetch, lambda *a: sent.append(a))
    assert sent == [("bstats 계약·이적", "새 후보 1명: 홍길동")]


def test_선수_사본이_없으면_만드는_법을_알려_줍니다(tmp_path):
    with pytest.raises(SystemExit, match="--snapshot"):
        news.run(tmp_path, NOW, lambda: ([], {}), lambda *a: None)


def test_설치는_파일을_복사하고_값을_환경_변수로_넘깁니다(tmp_path):
    seen = {}
    news.install(tmp_path, lambda script, env: seen.update(script=script, env=env))
    assert (tmp_path / "app" / "news.py").is_file()
    assert "StartWhenAvailable" in seen["script"] and "21:00" in seen["script"]
    assert seen["env"]["CN_APP"] == str(tmp_path / "app" / "news.py")
    assert str(tmp_path) not in seen["script"]
