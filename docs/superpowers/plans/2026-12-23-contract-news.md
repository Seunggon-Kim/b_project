# 계약·이적 기사 반자동 수집 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 언론사 RSS 에서 새 계약·이적 후보를 매일 찾아 알리고, 사람이 고른 것을 검사해 운영 DB 에 안전하게 넣습니다.

**Architecture:** evan PC 에서 도는 파이썬 스크립트 세 개입니다. `news.py` 는 RSS 를 받아 후보를 알리고 DB 에 붙지 않습니다. `entry.py` 는 입력 JSON 을 검사해 SQL 과 확인표를 만듭니다. `apply.py` 는 운영 DB 의 지금 값으로 다시 검사한 뒤 한 트랜잭션으로 넣고, 앞의 두 스크립트가 쓰는 사본 `known.json` 을 새로 씁니다.

**Tech Stack:** Python 3.13 표준 라이브러리, PyMySQL(기존 `migration/mysql/conn.py`), pytest, 윈도우 작업 스케줄러·알림(Windows PowerShell 5.1)

**설계:** `docs/superpowers/specs/2026-12-23-contract-news-design.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/contract-news` 입니다.
- koreabaseball.com 은 코드·손 실행·웹 조사 어디서도 열지 않습니다.
- 기사 본문은 받지 않습니다. RSS 의 제목·링크·발행 시각만 씁니다. User-Agent 는 `rss-reader/1.0` 입니다.
- 기사 제목·링크 목록은 `~/.bstats/contract_news/` 밖으로 내보내지 않습니다. 저장소가 공개이므로 테스트에는 지어낸 이름과 제목만 씁니다. 이메일·비밀번호도 저장소에 적지 않습니다.
- `news.py` 는 한 파일만 복사돼 돌므로 표준 라이브러리만 씁니다.
- `players.team_id` 는 바꾸지 않습니다. Worker 와 화면도 바꾸지 않습니다.
- 금액 단위는 만원입니다. `last_season` 은 보장 기간까지만 적습니다.
- push, 운영 DB 쓰기, 주간 워크플로 실행은 매번 evan 허락을 받습니다. push 직전에 origin/main 을 다시 확인합니다.
- 코드 주석과 화면 글은 한국어 '~습니다' 체이고 줄표를 쓰지 않습니다.
- `sed -i` 를 쓰지 않습니다. 모든 명령은 worktree 루트에서 Git Bash 로 돌립니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `scripts/contracts/news.py` | RSS 받기, 거르기, 묶기, 알림, 작업 등록 |
| `scripts/contracts/entry.py` | 입력 검사, SQL·확인표 만들기 |
| `scripts/contracts/apply.py` | 프록시, 운영 DB 반영, `known.json`, 추정 합계 비교 |
| `tests/test_contract_{news,entry,apply}.py` | 네트워크·DB 없이 도는 테스트 |

`known.json` 모양: `{"players": [{"player_id", "name", "team", "position"}], "contracts": [fa_contracts 의 모든 칸], "moves": [player_moves 의 모든 칸], "made": "..."}`. 날짜는 `YYYY-MM-DD` 글자, 번호·금액은 정수, 빈 칸은 null 입니다.

이 계획의 코드는 2026-12-23 에 저장소 밖 임시 폴더에서 테스트를 모두 통과했습니다. 실제 RSS 두 곳으로도 거르기를 확인했습니다. 윈도우 알림, 작업 등록, 운영 DB 연결은 아직 돌려 보지 않았고 Task 4·5 에서 확인합니다.

---

### Task 1: 기사 찾기와 알림(news.py)

**Files:**
- Create: `scripts/contracts/__init__.py` (빈 파일)
- Create: `scripts/contracts/news.py`
- Test: `tests/test_contract_news.py`

**Interfaces:**
- Consumes: `~/.bstats/contract_news/known.json` (Task 3 의 `apply.py --snapshot` 이 만듦)
- Produces: `HOME: Path`, `is_kbo(url) -> bool`, `read_json(path, default=None)`(없으면 SystemExit), `write_text(path, text)`, `season_start(day: date) -> date`. Task 2·3 이 가져다 씁니다.

거르기에서 놓치기 쉬운 점입니다. 실제 피드로 돌려 보고 정했습니다.

- '무효' 만 보면 'MLB 진출 시 무효 조항' 이 든 보통 계약 기사까지 다시 알립니다. `계약 파기·계약 무효` 만 봅니다.
- 긴 계약이 이어지는 선수(내년 뒤까지)는 이번 비시즌에 발표한 것이 아니어도 '이미 넣음' 입니다.
- 은퇴 선수 이름도 찾아야 '박진만 감독' 을 선수 '박진' 으로 읽지 않습니다.
- '이름 모름' 묶음은 새 기사가 올 때마다 알립니다. 한 번 열렸다고 조용해지면 다음 소식을 놓칩니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

빈 파일 `scripts/contracts/__init__.py` 와 아래 `tests/test_contract_news.py` 를 만듭니다.

```python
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
```

- [ ] **Step 2: 실패 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_news.py`
Expected: 모으기 오류. `ImportError: cannot import name 'news' from 'scripts.contracts'`

- [ ] **Step 3: 구현**

`scripts/contracts/news.py`:

```python
# -*- coding: utf-8 -*-
"""언론사 야구 RSS 에서 새 계약·이적 후보를 찾아 윈도우 알림으로 알립니다(evan PC 에서 매일 21시).

    py scripts/contracts/news.py              받아서 거르고, 새 후보가 있으면 알림
    py scripts/contracts/news.py --done 이름   처리한 후보 닫기
    py scripts/contracts/news.py --ignore 이름 넣지 않을 후보 닫기
    py scripts/contracts/news.py --install    ~/.bstats/contract_news/app 에 복사하고 매일 21시 작업 등록
    py scripts/contracts/news.py --uninstall  작업 지우기

피드의 제목·링크·발행 시각만 쓰고 기사 본문은 받지 않습니다. RSS 는 개인 구독용이라 목록을
PC 밖으로 내보내지 않습니다. 운영 DB 에 붙지 않고, 선수·계약 사본(known.json)은
scripts/contracts/apply.py 가 만듭니다. --install 이 이 파일 하나만 복사하므로 표준 라이브러리만 씁니다.
설계: docs/superpowers/specs/2026-12-23-contract-news-design.md
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
import traceback
import urllib.error
import urllib.request
import urllib.robotparser
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit

HOME = Path.home() / ".bstats" / "contract_news"
FEEDS = [
    ("스포츠경향", "https://sports.khan.co.kr/rss/baseball_korea-baseball"),
    ("마이데일리", "https://mydaily.co.kr/kbo_rss.xml"),
]
UA = "rss-reader/1.0"
KST = dt.timezone(dt.timedelta(hours=9))
MAX_BYTES = 3 * 1024 * 1024
KEEP_DAYS = 60
FAIL_DAYS = 3
TASK = "bstats-contract-news"
UNKNOWN = "이름 모름"

OFFICIAL = re.compile(r"오피셜|공식\s?발표")
MONEY = re.compile(r"\d\s?억|\d\s?만\s?원")
DEAL = re.compile(r"계약|잔류|영입|FA|다년")
MOVE = re.compile(r"트레이드|방출|은퇴|보상선수|2차\s?드래프트|옵트아웃|옵션 실행")
REOPEN = re.compile(r"옵트아웃|옵션 실행|계약\s?(?:파기|무효)")
FOREIGN = re.compile(r"만\s?달러|외국인|외인|용병|아시아쿼터")


# ---- 받기 ----

def is_kbo(url):
    host = (urlsplit(url).hostname or "").lower()
    return host == "koreabaseball.com" or host.endswith(".koreabaseball.com")


def get(url, opener=urllib.request.urlopen):
    if is_kbo(url):
        raise ValueError("KBO 사이트는 열지 않습니다: %s" % url)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with opener(req, timeout=20) as r:
        raw = r.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise ValueError("피드가 너무 큽니다: %s" % url)
    return raw


def robots_allow(url, getter=get):
    """robots.txt 가 허용하는지 봅니다. 파일이 없으면(404) 허용, 그 밖의 오류는 그대로 올립니다."""
    parts = urlsplit(url)
    try:
        text = getter("%s://%s/robots.txt" % (parts.scheme, parts.netloc)).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return True
        raise
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(text.splitlines())
    return rp.can_fetch(UA, url)


def parse_date(text):
    text = (text or "").strip()
    try:
        d = dt.datetime.fromisoformat(text)
    except ValueError:
        try:
            d = parsedate_to_datetime(text)
        except (TypeError, ValueError):
            return None
    return (d if d.tzinfo else d.replace(tzinfo=KST)).astimezone(KST)


def parse_feed(raw, feed):
    out = []
    for item in ET.fromstring(raw).iter("item"):
        f = {c.tag.rsplit("}", 1)[-1].lower(): (c.text or "").strip() for c in item}
        at = parse_date(f.get("pubdate") or f.get("date"))
        title = re.sub(r"\s+", " ", f.get("title", ""))
        if title and at and f.get("link", "").startswith(("http://", "https://")):
            out.append({"feed": feed, "title": title, "link": f["link"], "at": at.isoformat()})
    return out


def fetch_all(feeds=FEEDS, getter=get, wait=time.sleep):
    """피드마다 받고, 실패하면 30초 뒤 한 번만 다시 받습니다. (기사 목록, {피드: 오류})"""
    items, errors = [], {}
    for name, url in feeds:
        for attempt in (0, 1):
            try:
                if not robots_allow(url, getter):
                    errors[name] = "robots.txt 가 막음"
                    break
                got = parse_feed(getter(url), name)
                if not got:
                    raise ValueError("기사가 0건")
                items += got
                errors.pop(name, None)
                break
            except Exception as e:  # 한 피드가 죽어도 다른 피드는 봅니다
                errors[name] = ("%s: %s" % (type(e).__name__, e))[:200]
                if attempt == 0:
                    wait(30)
    return items, errors


# ---- 거르기 ----

def season_start(day):
    """이번 비시즌의 시작입니다(가장 가까운 지난 10월 1일)."""
    return dt.date(day.year if day.month >= 10 else day.year - 1, 10, 1)


def bare(name):
    return re.sub(r"\(.*", "", name)


def watch_names(known):
    """(찾을 이름 전체, 그 가운데 알릴 이름)입니다. 알릴 이름은 소속이 있거나 계약·이적 표에 있는 선수입니다.

    은퇴 선수 이름까지 찾는 것은 '박진만 감독' 을 선수 '박진' 으로 읽지 않으려는 것입니다.
    """
    active = {p["name"] for p in known["players"] if p.get("team")}
    active |= {bare(r["player_name"]) for r in known["contracts"] + known["moves"]}
    every = active | {p["name"] for p in known["players"]}
    return sorted((n for n in every if len(n) >= 2), key=lambda n: (-len(n), n)), active


def find_names(title, names):
    """긴 이름부터 찾습니다. 앞 글자가 한글이면 다른 낱말의 일부로 보고 넘깁니다."""
    every, active = names
    found, rest = [], title
    for n in every:
        if n in rest and re.search(r"(?<![가-힣])" + re.escape(n), rest):
            if n in active:
                found.append((title.index(n), n))
            rest = rest.replace(n, " ")
    return [n for _, n in sorted(found)]


def classify(title, found):
    """'candidate' · 'foreign' · None"""
    hit = (OFFICIAL.search(title) or (MONEY.search(title) and DEAL.search(title))
           or (MOVE.search(title) and found))
    if FOREIGN.search(title):
        return "foreign" if hit or DEAL.search(title) else None
    return "candidate" if hit else None


def handled_names(known, today):
    """이번 비시즌에 넣은 계약·이적이 있거나, 내년 뒤까지 이어지는 계약이 있는 선수입니다."""
    start = season_start(today).isoformat()
    contracts = [r for r in known["contracts"] if not r["voided"]]
    return ({bare(r["player_name"]) for r in contracts + known["moves"] if (r["announced"] or "") >= start}
            | {bare(r["player_name"]) for r in contracts if r["last_season"] > today.year})


# ---- 상태 ----

def new_state():
    return {"last_ok": None, "fail_days": {}, "links": {}, "groups": {}}


def link_key(link):
    return hashlib.sha256(link.encode("utf-8")).hexdigest()[:24]


def process(state, items, errors, known, now):
    """상태를 고치고 이번 실행의 보고를 돌려줍니다."""
    today, day = now.date(), now.date().isoformat()
    names, handled = watch_names(known), handled_names(known, today)
    report = {"new": [], "handled": [], "foreign": [], "gap": None, "failing": [], "errors": errors}

    for g in [g for g, v in state["groups"].items() if v["first"] < season_start(today).isoformat()]:
        del state["groups"][g]
    for it in sorted(items, key=lambda x: x["at"]):
        key = link_key(it["link"])
        if key in state["links"]:
            continue
        state["links"][key] = day
        found = find_names(it["title"], names)
        kind = classify(it["title"], found)
        if kind == "foreign":
            report["foreign"].append(it)
        if kind != "candidate":
            continue
        reopen = bool(REOPEN.search(it["title"]))
        fresh = [n for n in found if reopen or n not in handled]
        if found and not fresh:
            report["handled"].append(it)
            continue
        for name in fresh or [UNKNOWN]:
            g = state["groups"].get(name)
            if g is None or (g["status"] != "open" and (reopen or name == UNKNOWN)):
                g = state["groups"][name] = {"status": "open", "first": day, "items": []}
            if g["status"] == "open":
                if name not in report["new"] and (not g["items"] or name == UNKNOWN):
                    report["new"].append(name)
                g["items"].append(it)

    if items:
        oldest = min(x["at"] for x in items)
        if state["last_ok"] and oldest > state["last_ok"]:
            report["gap"] = [state["last_ok"], oldest]
        state["last_ok"] = now.isoformat()
    for name in [n for n in state["fail_days"] if n not in errors]:
        del state["fail_days"][name]
    for name in errors:
        days = state["fail_days"].setdefault(name, [])
        if day not in days:
            days.append(day)
        if len(days) >= FAIL_DAYS:
            report["failing"].append(name)
    prune(state, today)
    return report


def prune(state, today):
    """60일 지난 제목을 지웁니다. 다시 알리지 않는 데 쓰는 링크 해시는 400일 둡니다."""
    cut = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    for name, g in list(state["groups"].items()):
        g["items"] = [x for x in g["items"] if x["at"][:10] >= cut]
        if not g["items"] and g["status"] == "open":
            del state["groups"][name]
    old = (today - dt.timedelta(days=400)).isoformat()
    state["links"] = {k: d for k, d in state["links"].items() if d >= old}


def close(state, name, status):
    if name not in state["groups"]:
        raise SystemExit("그런 후보가 없습니다: %s" % name)
    state["groups"][name].update(status=status, items=[])


# ---- 보고 ----

def lines_of(items):
    return ["    %s  %s  %s\n      %s" % (x["at"][5:16].replace("T", " "), x["feed"], x["title"], x["link"])
            for x in items]


def render(state, report, now):
    out = ["계약·이적 후보  %s" % now.strftime("%Y-%m-%d %H:%M"), ""]
    if report["gap"]:
        out += ["!! 못 본 기간: %s ~ %s (이 사이 기사는 피드에서 이미 빠졌습니다)"
                % tuple(x[:16].replace("T", " ") for x in report["gap"]), ""]
    for name, err in report["errors"].items():
        out += ["!! %s 를 받지 못했습니다: %s" % (name, err), ""]
    opened = {n: g for n, g in state["groups"].items() if g["status"] == "open"}
    out.append("[볼 것] %d명" % len(opened))
    for name in sorted(opened, key=lambda n: (n not in report["new"], n)):
        out += ["  %s%s" % (name, " (새로 나옴)" if name in report["new"] else "")] + lines_of(opened[name]["items"])
    out += ["", "[이미 넣은 선수의 새 기사] %d건" % len(report["handled"])] + lines_of(report["handled"])
    out += ["", "[외국인으로 보고 뺀 제목] %d건" % len(report["foreign"])] + lines_of(report["foreign"])
    return "\n".join(out) + "\n"


def message(report):
    """알림에 띄울 (제목, 내용)입니다. 띄울 것이 없으면 None."""
    parts = []
    if report["new"]:
        shown = ", ".join(report["new"][:5]) + (" 외" if len(report["new"]) > 5 else "")
        parts.append("새 후보 %d명: %s" % (len(report["new"]), shown))
    if report["gap"]:
        parts.append("못 본 기간 %s ~ %s" % tuple(x[5:10] for x in report["gap"]))
    if report["failing"]:
        parts.append("사흘 넘게 못 받음: " + ", ".join(report["failing"]))
    return ("bstats 계약·이적", " / ".join(parts)) if parts else None


TOAST_PS = r"""
$ErrorActionPreference = 'Stop'
[void][Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime]
[void][Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom, ContentType = WindowsRuntime]
$t = [Security.SecurityElement]::Escape($env:CN_TITLE)
$b = [Security.SecurityElement]::Escape($env:CN_BODY)
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml("<toast><visual><binding template='ToastGeneric'><text>$t</text><text>$b</text></binding></visual></toast>")
$app = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe'
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($app).Show((New-Object Windows.UI.Notifications.ToastNotification $x))
"""

INSTALL_PS = r"""
$ErrorActionPreference = 'Stop'
$a = New-ScheduledTaskAction -Execute $env:CN_PY -Argument ('"' + $env:CN_APP + '"')
$t = New-ScheduledTaskTrigger -Daily -At '21:00'
$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 5) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName $env:CN_TASK -Action $a -Trigger $t -Settings $s -Force | Out-Null
(Get-ScheduledTask -TaskName $env:CN_TASK).State
"""

UNINSTALL_PS = "Unregister-ScheduledTask -TaskName $env:CN_TASK -Confirm:$false -ErrorAction Stop"


def powershell(script, env, run=subprocess.run):
    """값은 환경 변수로만 넘깁니다. 글자를 스크립트에 끼워 넣지 않습니다."""
    r = run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script],
            env=dict(os.environ, **env), capture_output=True, text=True, errors="replace",
            timeout=60, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if r.returncode:
        raise RuntimeError("PowerShell 실패: %s" % (r.stderr or "").strip()[:300])
    return (r.stdout or "").strip()


def toast(title, body):
    powershell(TOAST_PS, {"CN_TITLE": title, "CN_BODY": body})


def install(home=HOME, run_ps=powershell):
    app = home / "app" / "news.py"
    app.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(Path(__file__).resolve(), app)
    pyw = Path(sys.executable).with_name("pythonw.exe")
    return run_ps(INSTALL_PS, {"CN_PY": str(pyw if pyw.exists() else sys.executable),
                               "CN_APP": str(app), "CN_TASK": TASK})


# ---- 실행 ----

def read_json(path, default=None):
    if path.is_file():
        return json.loads(path.read_text(encoding="utf-8"))
    if default is None:
        raise SystemExit("%s 가 없습니다. 먼저 py -m scripts.contracts.apply --snapshot 을 돌립니다." % path)
    return default


def write_text(path, text):
    """쓰다가 끊겨도 옛 파일이 남게 임시 파일에 쓰고 바꿔치기합니다."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def save_state(home, state):
    write_text(home / "state.json", json.dumps(state, ensure_ascii=False, indent=1))


def run(home=HOME, now=None, fetch=fetch_all, notify=toast):
    now = now or dt.datetime.now(KST)
    known = read_json(home / "known.json")
    state = read_json(home / "state.json", new_state())
    items, errors = fetch()
    report = process(state, items, errors, known, now)
    text = render(state, report, now)
    write_text(home / "latest.txt", text)
    save_state(home, state)
    msg = message(report)
    if msg:
        notify(*msg)
    return text


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group()
    g.add_argument("--done", metavar="이름")
    g.add_argument("--ignore", metavar="이름")
    g.add_argument("--install", action="store_true")
    g.add_argument("--uninstall", action="store_true")
    g.add_argument("--test-toast", action="store_true", help="알림이 뜨는지 봅니다")
    a = ap.parse_args(argv)
    if a.install:
        print("작업 등록:", install())
    elif a.uninstall:
        powershell(UNINSTALL_PS, {"CN_TASK": TASK})
        print("작업을 지웠습니다")
    elif a.test_toast:
        toast("bstats 계약·이적", "알림 시험입니다")
    elif a.done or a.ignore:
        state = read_json(HOME / "state.json", new_state())
        close(state, a.done or a.ignore, "done" if a.done else "ignored")
        save_state(HOME, state)
    else:
        try:
            print(run())
        except Exception:
            # pythonw 로 돌면 화면이 없습니다. 조용히 죽지 않게 파일과 알림에 남깁니다.
            write_text(HOME / "error.log", traceback.format_exc())
            toast("bstats 계약·이적", "실행이 실패했습니다. error.log 를 봅니다")
            raise
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 4: 통과 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_news.py`
Expected: `31 passed`

- [ ] **Step 5: 커밋**

```bash
git add scripts/contracts/__init__.py scripts/contracts/news.py tests/test_contract_news.py
git commit -m "feat(contracts): 언론사 RSS 에서 계약·이적 후보를 찾아 알림(news.py)" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: 입력 검사와 SQL(entry.py)

**Files:**
- Create: `scripts/contracts/entry.py`
- Test: `tests/test_contract_entry.py`

**Interfaces:**
- Consumes: Task 1 의 `HOME`, `is_kbo`, `read_json`, `season_start`
- Produces: `Bad(Exception)`, `CONTRACT_COLS`, `MOVE_COLS`, `eok(v) -> str`, `make_plan(entries: list, known: dict) -> {"updates": [(옛 줄, 바뀐 칸)], "contracts": [줄], "moves": [줄], "warnings": [str]}`, `statements(plan) -> list[str]`, `render_sql(plan) -> str`, `render_table(plan) -> str`. Task 3 이 씁니다.

입력 파일은 건들의 목록입니다. 금액은 기사 글자 그대로 적습니다.

```json
[{"kind": "contract", "name": "홍길동", "team": "KT", "type": "FA", "announced": "2027-01-05",
  "first_season": 2027, "years": 2, "plus_years": 1,
  "total": "18억", "bonus": "3억", "salary": "12억", "option": "3억",
  "evidence": "2+1년 최대 18억원(계약금 3억원, 연봉 총액 12억원, 옵션 3억원)",
  "source": {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}},
 {"kind": "move", "name": "홍길동", "from": "LG", "to": "KT", "type": "FA", "season": 2027,
  "announced": "2027-01-05",
  "source": {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}},
 {"kind": "contract_update", "contract_id": 7, "name": "홍길동", "last_season": 2026, "note_add": "옵트아웃"}]
```

- [ ] **Step 1: 실패하는 테스트 쓰기**

아래 `tests/test_contract_entry.py` 를 만듭니다.

```python
import json

import pytest

from scripts.contracts import entry
from scripts.contracts.entry import Bad

SRC = {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}
OLD = {"contract_id": 7, "player_id": 1, "player_name": "홍길동", "contract_type": "FA", "signed_team": "LG",
       "announced": "2023-12-01", "first_season": 2024, "last_season": 2027, "years": 4, "total_manwon": 380000,
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None, "voided": 0,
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


@pytest.mark.parametrize("years,plus,last,opt", [(2, None, 2028, None), (2, 1, 2028, 3), (6, 1, 2032, 7)])
def test_끝_시즌은_보장_기간까지이고_옵션은_전체_기간(years, plus, last, opt):
    r = one(deal(years=years, plus_years=plus if plus else ...))
    assert (r["last_season"], r["option_years"]) == (last, opt)


def test_세_금액의_합이_총액이_아니면_옵션_기간을_비웁니다():
    r = one(deal(plus_years=1, salary=..., evidence="18억, 계약금 3억, 옵션 3억"))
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
```

- [ ] **Step 2: 실패 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_entry.py`
Expected: 모으기 오류. `ImportError: cannot import name 'entry' from 'scripts.contracts'`

- [ ] **Step 3: 구현**

`scripts/contracts/entry.py`:

```python
# -*- coding: utf-8 -*-
"""계약·이적 입력 파일(JSON 목록)을 검사하고 SQL 과 확인표를 만듭니다. DB 에 붙지 않습니다.

    py -m scripts.contracts.entry 입력.json --out migration/mysql/contracts_20270105.sql

금액은 기사에 적힌 글자 그대로 받아 코드가 만원 단위로 바꿉니다. 하나라도 어긋나면 SQL 을
만들지 않습니다. 입력 형식과 검사 규칙: docs/superpowers/specs/2026-12-23-contract-news-design.md §5
"""
import argparse
import datetime as dt
import json
import re
import sys
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit

from scripts.contracts.news import HOME, is_kbo, read_json, season_start

TEAMS = ("KIA", "삼성", "LG", "두산", "KT", "SSG", "롯데", "한화", "NC", "키움")
MOVE_FROM = TEAMS + ("울산",)
MOVE_TO = TEAMS + ("울산", "은퇴", "해외")
MOVE_TYPES = ("FA", "트레이드", "보상선수", "2차드래프트", "방출후계약", "은퇴", "해외진출", "기타")
MIN_TOTAL, MAX_TOTAL = 10000, 5000000  # 1억 ~ 500억(만원)
MONEY_KEYS = (("total", "총액"), ("bonus", "계약금"), ("salary", "연봉"), ("option", "옵션"))
CONTRACT_COLS = ("contract_id", "player_id", "player_name", "contract_type", "signed_team", "announced",
                 "first_season", "last_season", "years", "total_manwon", "bonus_manwon", "salary_manwon",
                 "option_max_manwon", "option_years", "voided", "note", "source_title", "source_url", "source_date")
MOVE_COLS = ("move_id", "player_id", "player_name", "position", "from_team", "to_team", "move_type", "season",
             "announced", "note", "source_title", "source_url", "source_date")
KEYS = {
    "contract": {"kind", "name", "player_id", "no_player_id", "team", "type", "announced", "first_season", "years",
                 "plus_years", "total", "bonus", "salary", "option", "computed", "evidence", "source", "note"},
    "move": {"kind", "name", "player_id", "no_player_id", "position", "from", "to", "type", "season", "announced",
             "source", "note"},
    "contract_update": {"kind", "contract_id", "name", "last_season", "voided", "note_add"},
}

AMOUNT = re.compile(r"^(?:(\d+(?:\.\d+)?)억)?(?:(\d+)(천)?만)?원?$")
IN_TEXT = re.compile(r"\d[\d,]*(?:\.\d+)?\s*억(?:\s*\d[\d,]*\s*천?\s*만)?|\d[\d,]*\s*천?\s*만(?!\s*달러)")


class Bad(Exception):
    """검사에 걸린 까닭입니다."""


def parse_money(text):
    """'11억 5000만원' 같은 글자를 만원 단위 정수로 바꿉니다."""
    s = re.sub(r"[\s,]", "", str(text))
    m = AMOUNT.match(s)
    if not m or not (m.group(1) or m.group(2)):
        raise Bad("금액을 읽지 못했습니다: %r (예: '50억', '11억 5000만원')" % text)
    won = Decimal(m.group(1) or 0) * 10000 + Decimal(m.group(2) or 0) * (1000 if m.group(3) else 1)
    if won != won.to_integral_value():
        raise Bad("만원보다 작은 금액입니다: %r" % text)
    return int(won)


def money_in(text):
    return {parse_money(x) for x in IN_TEXT.findall(text or "")}


def eok(v):
    return "미공개" if v is None else "%s억" % format((Decimal(v) / 10000).normalize(), "f")


def need_date(e, key, where=None):
    v = (where or e).get(key)
    try:
        return dt.date.fromisoformat(str(v)).isoformat()
    except ValueError:
        raise Bad("%s 날짜가 YYYY-MM-DD 가 아닙니다: %r" % (key, v))


def need_int(e, key, lo, hi):
    v = e.get(key)
    if type(v) is not int or not lo <= v <= hi:
        raise Bad("%s 는 %d~%d 사이 정수여야 합니다: %r" % (key, lo, hi, v))
    return v


def need_in(e, key, allowed):
    if e.get(key) not in allowed:
        raise Bad("%s 는 %s 가운데 하나여야 합니다: %r" % (key, "·".join(allowed), e.get(key)))
    return e[key]


def need_source(e):
    s = e.get("source") or {}
    title, url = (s.get("title") or "").strip(), s.get("url") or ""
    if not title or len(title) > 256:
        raise Bad("출처 제목이 없거나 256자를 넘습니다")
    if urlsplit(url).scheme != "https" or not urlsplit(url).hostname or len(url) > 512:
        raise Bad("출처 주소는 https 여야 합니다: %r" % url)
    if is_kbo(url):
        raise Bad("KBO 사이트는 출처로 쓰지 않습니다")
    return {"source_title": title, "source_url": url, "source_date": need_date(e, "date", s)}


def need_note(text):
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) > 1024:
        raise Bad("note 가 1024자를 넘습니다")
    return text or None


def resolve(e, known):
    """선수 번호와 포지션입니다. 이름이 같은 선수가 여럿이면 번호를 적게 합니다."""
    name = e.get("name")
    same = [p for p in known["players"] if p["name"] == name]
    if e.get("no_player_id"):
        if same:
            raise Bad("선수 표에 있는 이름입니다: %s" % describe(same))
        return None, e.get("position")
    if e.get("player_id") is not None:
        same = [p for p in same if p["player_id"] == e["player_id"]]
        if not same:
            raise Bad("번호 %r 와 이름 %r 가 맞는 선수가 없습니다" % (e["player_id"], name))
    if not same:
        raise Bad("선수 표에 없는 이름입니다: %r (정말 없으면 no_player_id 를 true 로)" % name)
    if len(same) > 1:
        raise Bad("이름이 같은 선수가 여럿입니다. player_id 를 적습니다: %s" % describe(same))
    return same[0]["player_id"], same[0].get("position")


def describe(players):
    return " / ".join("%s %s %s" % (p["player_id"], p.get("team") or "소속 없음", p.get("position") or "") for p in players)


def option_years(years, plus, total, bonus, salary, option):
    """+N년 총액이 세 금액의 합과 같으면 옵션도 전체 기간의 금액으로 봅니다(evan 2026-12-23)."""
    if plus and option and total == (bonus or 0) + (salary or 0) + option:
        return years + plus
    return None


def contract_row(e, known, cid):
    pid, _ = resolve(e, known)
    announced = need_date(e, "announced")
    first = need_int(e, "first_season", int(announced[:4]), int(announced[:4]) + 1)
    years = need_int(e, "years", 1, 15)
    plus = need_int(e, "plus_years", 0, 10) if "plus_years" in e else 0
    computed, shown = set(e.get("computed") or []), money_in(e.get("evidence"))
    if computed - {k for k, _ in MONEY_KEYS}:
        raise Bad("computed 에 모르는 칸이 있습니다: %s" % sorted(computed))
    v = {}
    for key, label in MONEY_KEYS:
        v[key] = parse_money(e[key]) if e.get(key) is not None else None
        if v[key] is not None and key not in computed and v[key] not in shown:
            raise Bad("%s %s 가 근거 문장에 없습니다. 근거에 있는 금액: %s"
                      % (label, eok(v[key]), ", ".join(eok(x) for x in sorted(shown)) or "없음"))
    if v["total"] is None:
        raise Bad("총액이 없습니다")
    if not MIN_TOTAL <= v["total"] <= MAX_TOTAL:
        raise Bad("총액이 1억~500억을 벗어납니다: %s" % eok(v["total"]))
    parts = [v[k] for k in ("bonus", "salary", "option")]
    got = sum(x or 0 for x in parts)
    if (None not in parts and got != v["total"]) or got > v["total"]:
        raise Bad("계약금+연봉+옵션 %s 이 총액 %s 과 맞지 않습니다" % (eok(got), eok(v["total"])))
    note = e.get("note") or ""
    if plus:
        note = ("%d+%d년. " % (years, plus)) + note
    if computed:
        note += " (계산값: %s)" % ", ".join(label for key, label in MONEY_KEYS if key in computed)
    row = {"contract_id": cid, "player_id": pid, "player_name": e["name"], "contract_type": need_in(e, "type", ("FA", "다년")),
           "signed_team": need_in(e, "team", TEAMS), "announced": announced, "first_season": first,
           "last_season": first + years - 1, "years": years, "total_manwon": v["total"], "bonus_manwon": v["bonus"],
           "salary_manwon": v["salary"], "option_max_manwon": v["option"],
           "option_years": option_years(years, plus, v["total"], v["bonus"], v["salary"], v["option"]),
           "voided": 0, "note": need_note(note)}
    return dict(row, **need_source(e))


def move_row(e, known, mid):
    pid, position = resolve(e, known)
    announced = need_date(e, "announced")
    frm, to, kind = need_in(e, "from", MOVE_FROM), need_in(e, "to", MOVE_TO), need_in(e, "type", MOVE_TYPES)
    if frm == to:
        raise Bad("이전 구단과 새 구단이 같습니다")
    if (to == "은퇴") != (kind == "은퇴") or (to == "해외") != (kind == "해외진출"):
        raise Bad("새 구단 %s 와 종류 %s 가 맞지 않습니다" % (to, kind))
    year = int(announced[:4])
    row = {"move_id": mid, "player_id": pid, "player_name": e["name"], "position": e.get("position") or position,
           "from_team": frm, "to_team": to, "move_type": kind, "season": need_int(e, "season", year, year + 1),
           "announced": announced, "note": need_note(e.get("note"))}
    return dict(row, **need_source(e))


def update_change(e, contracts):
    old = next((c for c in contracts if c["contract_id"] == e.get("contract_id")), None)
    if old is None or old["player_name"] != e.get("name"):
        raise Bad("계약 번호 %r 와 이름 %r 가 맞는 계약이 없습니다" % (e.get("contract_id"), e.get("name")))
    new = {}
    if e.get("last_season") is not None:
        new["last_season"] = need_int(e, "last_season", old["first_season"], old["first_season"] + 20)
    if e.get("voided") is not None:
        new["voided"] = need_int(e, "voided", 0, 1)
    new = {k: v for k, v in new.items() if v != old[k]}
    if not new:
        raise Bad("바뀌는 것이 없습니다")
    if not (e.get("note_add") or "").strip():
        raise Bad("왜 고치는지 note_add 에 적습니다")
    new["note"] = need_note(". ".join(x for x in ((old["note"] or "").rstrip(". "), e["note_add"].strip()) if x))
    return old, new


def same_player(a, b):
    if a["player_id"] is None or b["player_id"] is None:
        return a["player_name"] == b["player_name"]
    return a["player_id"] == b["player_id"]


def make_plan(entries, known):
    """검사를 모두 통과하면 {updates, contracts, moves, warnings}, 아니면 (선수, 까닭) 목록을 담아 Bad."""
    contracts = [dict(c) for c in known["contracts"]]
    moves = list(known["moves"])
    plan = {"updates": [], "contracts": [], "moves": [], "warnings": []}
    bad = []
    order = {"contract_update": 0, "contract": 1, "move": 2}
    if not isinstance(entries, list) or not entries:
        raise Bad("입력은 한 건 이상의 목록이어야 합니다")
    for e in sorted(entries, key=lambda x: order.get(x.get("kind"), 9)):
        try:
            kind = need_in(e, "kind", tuple(KEYS))
            extra = set(e) - KEYS[kind]
            if extra:
                raise Bad("모르는 칸이 있습니다: %s" % ", ".join(sorted(extra)))
            if kind == "contract_update":
                old, new = update_change(e, contracts)
                plan["updates"].append((dict(old), new))
                old.update(new)
            elif kind == "contract":
                row = contract_row(e, known, max((c["contract_id"] for c in contracts), default=0) + 1)
                for c in contracts:
                    if (not c["voided"] and same_player(c, row) and c["first_season"] <= row["last_season"]
                            and row["first_season"] <= c["last_season"]):
                        raise Bad("계약 %d번(%s %d~%d)과 시즌이 겹칩니다. contract_update 로 먼저 끝냅니다"
                                  % (c["contract_id"], c["signed_team"], c["first_season"], c["last_season"]))
                contracts.append(row)
                plan["contracts"].append(dict(row, evidence=e.get("evidence")))
            else:
                row = move_row(e, known, max((m["move_id"] for m in moves), default=0) + 1)
                mine = [m for m in moves if same_player(m, row)]
                if any(m["season"] == row["season"] and m["to_team"] == row["to_team"] for m in mine):
                    raise Bad("같은 이적이 이미 있습니다")
                start = season_start(dt.date.fromisoformat(row["announced"])).isoformat()
                recent = [m for m in mine if (m["announced"] or "") >= start]
                now = recent[-1]["to_team"] if recent else next(
                    (p.get("team") for p in known["players"] if p["player_id"] == row["player_id"]), None)
                if now and now != row["from_team"]:
                    plan["warnings"].append("%s: 이전 구단을 %s 로 적었는데 자료에는 %s 입니다"
                                            % (row["player_name"], row["from_team"], now))
                moves.append(row)
                plan["moves"].append(row)
        except (Bad, KeyError, TypeError) as x:
            bad.append("%s: %s" % (e.get("name") if isinstance(e, dict) else e, x))
    if bad:
        raise Bad("\n".join(bad))
    return plan


# ---- SQL 과 확인표 ----

def sql_value(v):
    if v is None:
        return "NULL"
    if isinstance(v, int):
        return str(v)
    return "'" + str(v).replace("\\", "\\\\").replace("'", "''") + "'"


def insert_sql(table, cols, row):
    return "INSERT INTO `%s` (%s) VALUES\n(%s)" % (
        table, ", ".join("`%s`" % c for c in cols), ", ".join(sql_value(row[c]) for c in cols))


def update_sql(old, new):
    return "UPDATE `fa_contracts` SET %s WHERE `contract_id`=%d AND `player_name`=%s AND `last_season`=%d AND `voided`=%d" % (
        ", ".join("`%s`=%s" % (k, sql_value(v)) for k, v in new.items()),
        old["contract_id"], sql_value(old["player_name"]), old["last_season"], old["voided"])


def statements(plan):
    """순서대로 한 문장씩입니다. 옛 계약을 고친 뒤 새 줄을 넣습니다."""
    return ([update_sql(o, n) for o, n in plan["updates"]]
            + [insert_sql("fa_contracts", CONTRACT_COLS, r) for r in plan["contracts"]]
            + [insert_sql("player_moves", MOVE_COLS, r) for r in plan["moves"]])


def undo(plan):
    out = ["DELETE FROM `player_moves` WHERE `move_id`=%d" % r["move_id"] for r in reversed(plan["moves"])]
    out += ["DELETE FROM `fa_contracts` WHERE `contract_id`=%d" % r["contract_id"] for r in reversed(plan["contracts"])]
    return out + ["UPDATE `fa_contracts` SET %s WHERE `contract_id`=%d"
                  % (", ".join("`%s`=%s" % (k, sql_value(o[k])) for k in n), o["contract_id"])
                  for o, n in reversed(plan["updates"])]


def render_sql(plan):
    head = ("-- 계약·이적 추가입니다. scripts/contracts/entry.py 가 만들었습니다(손으로 고치지 않습니다).\n"
            "-- 기사·구단 발표를 사람이 확인했습니다. 금액 단위는 만원입니다.\n"
            "-- 계약 고침 %d건, 새 계약 %d건, 이적 %d건\n\n"
            % (len(plan["updates"]), len(plan["contracts"]), len(plan["moves"])))
    return (head + "".join(s + ";\n\n" for s in statements(plan)) + "-- 되돌리기:\n"
            + "".join("-- %s;\n" % s for s in undo(plan)))


def render_table(plan):
    out = []
    for o, n in plan["updates"]:
        out += ["[계약 고침] %d번 %s" % (o["contract_id"], o["player_name"])]
        out += ["  %s: %s -> %s" % (k, o[k], v) for k, v in n.items()]
    for r in plan["contracts"]:
        out += ["[새 계약] %d번 %s(선수 번호 %s)  %s %s  %d~%d (보장 %d년)" % (
                    r["contract_id"], r["player_name"], r["player_id"], r["signed_team"], r["contract_type"],
                    r["first_season"], r["last_season"], r["years"]),
                "  총액 %s = 계약금 %s + 연봉 %s + 옵션 %s%s" % (
                    eok(r["total_manwon"]), eok(r["bonus_manwon"]), eok(r["salary_manwon"]), eok(r["option_max_manwon"]),
                    " (옵션 %d년으로 나눔)" % r["option_years"] if r["option_years"] else ""),
                "  근거: %s" % (r["evidence"] or ""), "  비고: %s" % (r["note"] or ""),
                "  출처: %s %s" % (r["source_date"], r["source_url"])]
    for r in plan["moves"]:
        out += ["[이적] %d번 %s(선수 번호 %s, %s)  %s -> %s  %s, %d 시즌" % (
                    r["move_id"], r["player_name"], r["player_id"], r["position"], r["from_team"], r["to_team"],
                    r["move_type"], r["season"]),
                "  비고: %s" % (r["note"] or ""), "  출처: %s %s" % (r["source_date"], r["source_url"])]
    return "\n".join(out + ["!! 경고 " + w for w in plan["warnings"]])


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("entries", type=Path)
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--known", type=Path, default=HOME / "known.json")
    a = ap.parse_args(argv)
    if a.out.exists():
        raise SystemExit("이미 있는 파일입니다: %s" % a.out)
    try:
        plan = make_plan(json.loads(a.entries.read_text(encoding="utf-8")), read_json(a.known))
    except Bad as e:
        raise SystemExit("멈춤. SQL 을 만들지 않았습니다.\n%s" % e)
    a.out.write_text(render_sql(plan), encoding="utf-8")
    print(render_table(plan))
    print("\nSQL: %s" % a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 4: 통과 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_entry.py`
Expected: `42 passed`

- [ ] **Step 5: 커밋**

```bash
git add scripts/contracts/entry.py tests/test_contract_entry.py
git commit -m "feat(contracts): 계약·이적 입력 검사와 SQL·확인표 만들기(entry.py)" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: 운영 DB 반영(apply.py)

**Files:**
- Create: `scripts/contracts/apply.py`
- Test: `tests/test_contract_apply.py`

**Interfaces:**
- Consumes: Task 1 의 `HOME`, `read_json`, `write_text`. Task 2 의 `make_plan`, `render_sql`, `render_table`, `statements`, `Bad`, `eok`, `CONTRACT_COLS`, `MOVE_COLS`. 기존 `migration.mysql.conn.connect(settings)`, `load_settings(path)`
- Produces: `load_known(cur) -> dict`, `apply(db, entries, sql_text, write, home, backups) -> bool`, `proxy()`, `cap_check()`. `~/.bstats/contract_news/known.json`

SQL 파일을 나눠서 돌리지 않습니다. 운영 DB 의 지금 값으로 계획을 다시 만들고, 그 SQL 이 evan 이 본 파일과 같을 때만 문장을 하나씩 돌립니다. 줄 수나 번호가 그 사이 바뀌었으면 여기서 걸립니다.

프록시 계정 이메일은 저장소가 아니라 `~/.bstats/gcloud_account.txt` 에서 읽습니다(Task 4 에서 만듦).

- [ ] **Step 1: 실패하는 테스트 쓰기**

아래 `tests/test_contract_apply.py` 를 만듭니다.

```python
import json
import re

import pytest

from scripts.contracts import apply as ap
from scripts.contracts import entry

SRC = {"title": "홍길동, KT 와 계약", "url": "https://news.example/1", "date": "2027-01-05"}
OLD = {"contract_id": 7, "player_id": 1, "player_name": "홍길동", "contract_type": "FA", "signed_team": "LG",
       "announced": "2023-12-01", "first_season": 2024, "last_season": 2027, "years": 4, "total_manwon": 380000,
       "bonus_manwon": None, "salary_manwon": None, "option_max_manwon": None, "option_years": None, "voided": 0,
       "note": "옛 계약", "source_title": "t", "source_url": "https://news.example/0", "source_date": "2023-12-01"}
MOVE = {"move_id": 3, "player_id": 2, "player_name": "김철수", "position": "포수", "from_team": "KT", "to_team": "LG",
        "move_type": "FA", "season": 2027, "announced": "2026-12-01", "note": None, "source_title": "t",
        "source_url": "https://news.example/2", "source_date": "2026-12-01"}
ENTRIES = [
    {"kind": "contract_update", "contract_id": 7, "name": "홍길동", "last_season": 2026, "note_add": "옵트아웃"},
    {"kind": "contract", "name": "홍길동", "team": "KT", "type": "FA", "announced": "2027-01-05", "first_season": 2027,
     "years": 2, "total": "18억", "evidence": "2년 18억원", "source": SRC},
    {"kind": "move", "name": "홍길동", "from": "LG", "to": "KT", "type": "FA", "season": 2027,
     "announced": "2027-01-05", "source": SRC}]


class FakeDB:
    """두 표를 메모리에 두고 entry.py 가 만드는 문장만 알아듣습니다."""

    def __init__(self, fail_at=None, corrupt=False):
        self.data = {"fa_contracts": [dict(OLD)], "player_moves": [dict(MOVE)]}
        self.saved, self.log, self.fail_at, self.corrupt = json.dumps(self.data), [], fail_at, corrupt
        self.rows, self.writes = [], 0

    def cursor(self):
        return self

    def begin(self):
        self.log.append("begin")

    def commit(self):
        self.log.append("commit")
        self.saved = json.dumps(self.data)

    def rollback(self):
        self.log.append("rollback")
        self.data = json.loads(self.saved)

    def fetchall(self):
        return self.rows

    @staticmethod
    def values(text):
        return [None if x == "NULL" else int(x) if x[0] != "'" else x[1:-1].replace("''", "'").replace("\\\\", "\\")
                for x in re.findall(r"NULL|-?\d+|'(?:[^']|'')*'", text)]

    def execute(self, sql):
        if sql.startswith("SELECT player_id"):
            self.rows = [(i, {1: "홍길동", 2: "김철수"}.get(i, "선수%d" % i), "LG", "투수") for i in range(1, 1200)]
            return len(self.rows)
        if sql.startswith("SELECT"):
            t = self.data[re.search(r"FROM `(\w+)`", sql).group(1)]
            cols = re.findall(r"`(\w+)`", sql.split(" FROM ")[0])
            self.rows = [tuple(r[c] for c in cols) for r in t]
            return len(self.rows)
        if "meta_table_counts" in sql:
            self.log.append("counts")
            return 1
        self.writes += 1
        if self.writes == self.fail_at:
            return 0
        if sql.startswith("INSERT"):
            head, body = sql.split(" VALUES\n")
            names = re.findall(r"`(\w+)`", head)
            row = dict(zip(names[1:], self.values(body)))
            if self.corrupt and names[0] == "fa_contracts":
                row["total_manwon"] //= 10
            self.data[names[0]].append(row)
            return 1
        sets, where = sql.split(" SET ")[1].split(" WHERE ")
        cid = int(re.search(r"`contract_id`=(\d+)", where).group(1))
        row = next(r for r in self.data["fa_contracts"] if r["contract_id"] == cid)
        row.update(zip(re.findall(r"`(\w+)`=", sets), self.values(re.sub(r"`\w+`=", "", sets))))
        return 1


def sql_for(db):
    return entry.render_sql(entry.make_plan(ENTRIES, ap.load_known(db)))


def test_확인만_하면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, ENTRIES, sql_for(db), False, tmp_path, tmp_path) is False
    assert db.writes == 0 and list(tmp_path.iterdir()) == []


def test_백업하고_넣고_사본을_새로_씁니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, ENTRIES, sql_for(db).replace("\n", "\r\n"), True, tmp_path, tmp_path) is True
    assert db.log[-1] == "commit" and "counts" in db.log
    known = json.loads((tmp_path / "known.json").read_text(encoding="utf-8"))
    assert [(c["contract_id"], c["last_season"]) for c in known["contracts"]] == [(7, 2026), (8, 2028)]
    assert known["moves"][-1]["to_team"] == "KT"
    backup = json.loads(next(tmp_path.glob("contracts_moves_before_*.json")).read_text(encoding="utf-8"))
    assert backup["contracts"] == [OLD] and backup["moves"] == [MOVE]


def test_SQL_파일이_다르면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    text = sql_for(db)
    db.data["fa_contracts"].append(dict(OLD, contract_id=8, player_id=2, player_name="김철수"))
    with pytest.raises(SystemExit, match="다릅니다"):
        ap.apply(db, ENTRIES, text, True, tmp_path, tmp_path)
    assert db.writes == 0


@pytest.mark.parametrize("kw", [{"fail_at": 1}, {"fail_at": 3}, {"corrupt": True}])
def test_중간에_어긋나면_모두_되돌리고_사본을_바꾸지_않습니다(tmp_path, kw):
    db = FakeDB(**kw)
    with pytest.raises(RuntimeError):
        ap.apply(db, ENTRIES, sql_for(db), True, tmp_path, tmp_path)
    assert "commit" not in db.log and db.log[-1] == "rollback"
    assert db.data == {"fa_contracts": [OLD], "player_moves": [MOVE]}
    assert not (tmp_path / "known.json").exists()


class FakeProxy:
    def __init__(self, dead=False):
        self.dead, self.stopped = dead, 0

    def __call__(self, *a, **k):
        return self

    def poll(self):
        return 1 if self.dead else None

    def terminate(self):
        self.stopped += 1

    def wait(self, n):
        pass


@pytest.fixture
def account(tmp_path, monkeypatch):
    f = tmp_path / "gcloud_account.txt"
    f.write_text("someone@example.com\n", encoding="utf-8")
    monkeypatch.setattr(ap, "ACCOUNT_FILE", f)


def test_실패해도_자기가_띄운_프록시를_끕니다(account):
    px, state = FakeProxy(), iter([False, True])
    with pytest.raises(ValueError):
        with ap.proxy(px, lambda: next(state), lambda s: None):
            raise ValueError("작업 실패")
    assert px.stopped == 1


def test_포트를_이미_쓰면_띄우지_않고_바로_꺼지면_알려_줍니다(account):
    px = FakeProxy(dead=True)
    with pytest.raises(SystemExit, match="다른 프로그램"):
        with ap.proxy(px, lambda: True):
            pass
    assert px.stopped == 0
    with pytest.raises(SystemExit, match="바로 꺼졌습니다"):
        with ap.proxy(px, lambda: False, lambda s: None):
            pass


def test_표가_너무_작으면_사본을_만들지_않습니다():
    db = FakeDB()
    db.data["player_moves"] = []
    with pytest.raises(SystemExit, match="너무 작습니다"):
        ap.load_known(db)


def test_추정_합계는_캐시가_새로_바뀐_뒤에만_비교합니다(tmp_path, capsys):
    (tmp_path / "cap_before.json").write_text(json.dumps({"applied": 1000, "totals": {"KT": 10000, "LG": 20000}}))
    after = {"KT": 15000, "LG": 20000}
    assert ap.cap_check(tmp_path, lambda: (after, 600), lambda: 1500) is None
    assert ap.cap_check(tmp_path, lambda: (after, 10), lambda: 1500) == {"KT": (10000, 15000)}
    assert "KT: 1억 -> 1.5억" in capsys.readouterr().out
```

- [ ] **Step 2: 실패 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_apply.py`
Expected: 모으기 오류. `ImportError: cannot import name 'apply' from 'scripts.contracts'`

- [ ] **Step 3: 구현**

`scripts/contracts/apply.py`:

```python
# -*- coding: utf-8 -*-
"""검사를 통과한 계약·이적을 운영 DB 에 넣고 선수·계약 사본(known.json)을 새로 씁니다.

    py -m scripts.contracts.apply --snapshot                  known.json 만 새로 쓰기(읽기만 함)
    py -m scripts.contracts.apply 입력.json 파일.sql           운영 DB 로 다시 검사만(쓰지 않음)
    py -m scripts.contracts.apply 입력.json 파일.sql --apply   넣기(매번 evan 허락을 받은 뒤)
    py -m scripts.contracts.apply --cap-check                 넣기 전후의 구단 추정 합계 비교

SQL 파일을 그대로 돌리지 않습니다. 운영 DB 의 지금 값으로 입력을 다시 검사해 만든 SQL 이
evan 이 본 파일과 글자까지 같을 때만 넣습니다. 그 사이 표가 바뀌었으면 멈춥니다.
"""
import argparse
import contextlib
import datetime as dt
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from scripts.contracts import entry
from scripts.contracts.news import HOME, read_json, write_text

BSTATS = Path.home() / ".bstats"
SETTINGS = BSTATS / "mysql_loader_proxy.json"
INSTANCE = "bstats-kbo:asia-northeast3:bstats-mysql"
ACCOUNT_FILE = BSTATS / "gcloud_account.txt"
CAP_URL = "https://kbo-api.bstats-baseball.workers.dev/stats/salary_cap"
INT_COLS = {"contract_id", "move_id", "player_id", "first_season", "last_season", "years", "total_manwon",
            "bonus_manwon", "salary_manwon", "option_max_manwon", "option_years", "voided", "season"}


# ---- 프록시 ----

def port_open(port=3307):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", port)) == 0


@contextlib.contextmanager
def proxy(popen=subprocess.Popen, is_open=port_open, sleep=time.sleep):
    """Cloud SQL 프록시를 띄우고, 성공하든 실패하든 자기가 띄운 것만 끕니다."""
    if is_open():
        raise SystemExit("3307 포트를 다른 프로그램이 쓰고 있습니다")
    env = dict(os.environ, CLOUDSDK_CORE_ACCOUNT=ACCOUNT_FILE.read_text(encoding="utf-8").strip())
    px = popen([str(BSTATS / "bin" / "cloud-sql-proxy.exe"), "--gcloud-auth", "--address", "127.0.0.1",
                "--port", "3307", INSTANCE], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(30):
            if is_open():
                break
            if px.poll() is not None:
                raise SystemExit("프록시가 바로 꺼졌습니다. gcloud 로그인을 확인합니다")
            sleep(1)
        else:
            raise SystemExit("프록시가 30초 안에 열리지 않았습니다")
        yield
    finally:
        px.terminate()
        px.wait(10)


def connect():
    from migration.mysql import conn
    return conn.connect(conn.load_settings(SETTINGS))


# ---- 읽기 ----

def select(cur, table, cols, key):
    cur.execute("SELECT %s FROM `%s` ORDER BY `%s`" % (", ".join("`%s`" % c for c in cols), table, key))
    return [{c: v if v is None else int(v) if c in INT_COLS else str(v) for c, v in zip(cols, r)}
            for r in cur.fetchall()]


def load_known(cur):
    cur.execute("SELECT player_id, player_name, team_id, position FROM players ORDER BY player_id")
    players = [{"player_id": int(a), "name": b, "team": c or None, "position": d} for a, b, c, d in cur.fetchall()]
    known = {"players": players,
             "contracts": select(cur, "fa_contracts", entry.CONTRACT_COLS, "contract_id"),
             "moves": select(cur, "player_moves", entry.MOVE_COLS, "move_id")}
    if len(players) < 1000 or not known["contracts"] or not known["moves"]:
        raise SystemExit("표가 비었거나 너무 작습니다. known.json 을 바꾸지 않았습니다")
    return known


def save_known(known, home=HOME):
    made = dt.datetime.now().isoformat(timespec="seconds")
    write_text(home / "known.json", json.dumps(dict(known, made=made), ensure_ascii=False))


# ---- 넣기 ----

def same_text(a, b):
    return a.replace("\r\n", "\n") == b.replace("\r\n", "\n")


def expected(live, plan):
    """다 넣은 뒤 두 표에 있어야 할 줄입니다."""
    changed = {o["contract_id"]: n for o, n in plan["updates"]}
    contracts = [dict(c, **changed.get(c["contract_id"], {})) for c in live["contracts"]]
    contracts += [{k: r[k] for k in entry.CONTRACT_COLS} for r in plan["contracts"]]
    return contracts, live["moves"] + plan["moves"]


def refresh_counts(cur):
    """데이터 탐색기가 보여 주는 행 수를 맞춥니다(src/lib/counts.js)."""
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    for t in ("fa_contracts", "player_moves"):
        cur.execute("UPDATE meta_table_counts SET n=(SELECT COUNT(*) FROM `%s`), updated_at='%s' WHERE name='%s'"
                    % (t, now, t))


def apply(db, entries, sql_text, write, home=HOME, backups=BSTATS / "backups"):
    cur = db.cursor()
    live = load_known(cur)
    try:
        plan = entry.make_plan(entries, live)
    except entry.Bad as e:
        raise SystemExit("멈춤. 운영 DB 로 다시 검사하니 걸립니다.\n%s" % e)
    print(entry.render_table(plan))
    if not same_text(entry.render_sql(plan), sql_text):
        raise SystemExit("멈춤. SQL 파일이 지금 운영 DB 로 만든 것과 다릅니다. entry.py 부터 다시 합니다")
    if not write:
        print("\n확인만 했습니다. 넣으려면 --apply 를 붙입니다")
        return False
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup = backups / ("contracts_moves_before_%s.json" % stamp)
    write_text(backup, json.dumps({k: live[k] for k in ("contracts", "moves")}, ensure_ascii=False))
    print("\n백업", backup.name)
    db.rollback()  # 읽느라 열린 트랜잭션을 닫고 새로 시작합니다
    db.begin()
    try:
        for s in entry.statements(plan):
            n = cur.execute(s)
            if n != 1:
                raise RuntimeError("한 줄이 바뀌어야 하는데 %s 줄입니다: %s" % (n, s[:120]))
        after = load_known(cur)
        if (after["contracts"], after["moves"]) != expected(live, plan):
            raise RuntimeError("넣은 뒤 다시 읽은 값이 입력과 다릅니다")
        refresh_counts(cur)
        db.commit()
    except BaseException:
        db.rollback()
        print("되돌렸습니다. 바뀐 것이 없습니다")
        raise
    save_known(after, home)
    print("넣었습니다. 계약 %d줄, 이적 %d줄" % (len(after["contracts"]), len(after["moves"])))
    return True


# ---- 구단 추정 합계 ----

def fetch_cap(opener=urllib.request.urlopen):
    """({구단: 추정 합계}, 응답이 만들어진 지 몇 초인지)"""
    req = urllib.request.Request(CAP_URL, headers={"User-Agent": "curl/8.0"})
    with opener(req, timeout=60) as r:
        age = int(r.headers.get("Age") or 0)
        data = json.loads(r.read())
    return {t["team"]: t["total"] for t in data["estimate"]["teams"]}, age


def cap_check(home=HOME, fetch=fetch_cap, now=time.time):
    before = read_json(home / "cap_before.json")
    totals, age = fetch()
    if now() - age < before["applied"]:
        print("아직 넣기 전 응답이 캐시에 있습니다. 길면 한 시간 뒤에 다시 봅니다")
        return None
    diff = {t: (before["totals"].get(t), v) for t, v in totals.items() if before["totals"].get(t) != v}
    print("\n".join("%s: %s -> %s" % (t, entry.eok(a), entry.eok(b)) for t, (a, b) in diff.items())
          or "구단별 추정 합계가 모두 그대로입니다")
    return diff


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("entries", type=Path, nargs="?")
    ap.add_argument("sql", type=Path, nargs="?")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--snapshot", action="store_true")
    ap.add_argument("--cap-check", action="store_true")
    a = ap.parse_args(argv)
    if a.cap_check:
        cap_check()
        return 0
    if not a.snapshot and not (a.entries and a.sql):
        ap.error("입력 JSON 과 SQL 파일을 모두 적습니다")
    totals = fetch_cap()[0] if a.apply else None
    with proxy():
        db = connect()
        try:
            if a.snapshot:
                known = load_known(db.cursor())
                save_known(known)
                print("선수 %d명, 계약 %d줄, 이적 %d줄" % tuple(len(known[k]) for k in ("players", "contracts", "moves")))
                return 0
            done = apply(db, json.loads(a.entries.read_text(encoding="utf-8")), a.sql.read_text(encoding="utf-8"), a.apply)
        finally:
            db.close()
    if done:
        write_text(HOME / "cap_before.json", json.dumps({"applied": time.time(), "totals": totals}, ensure_ascii=False))
        print("한 시간 뒤 --cap-check 로 구단 추정 합계를 봅니다")
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [ ] **Step 4: 통과 확인**

Run: `PYTHONUTF8=1 py -m pytest -q -p no:cacheprovider tests/test_contract_apply.py`
Expected: `10 passed`

- [ ] **Step 5: 커밋**

```bash
git add scripts/contracts/apply.py tests/test_contract_apply.py
git commit -m "feat(contracts): 검사한 계약·이적을 운영 DB 에 넣고 사본을 새로 씀(apply.py)" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: 운영 자료로 확인(읽기만)

**Files:** 저장소 파일은 바꾸지 않습니다. 확인용 `C:/tmp/contract_check/check_2027.py` 는 커밋하지 않습니다.

**Interfaces:**
- Consumes: Task 1~3 전부
- Produces: `~/.bstats/contract_news/known.json`, `~/.bstats/gcloud_account.txt`

- [ ] **Step 1: 프록시 계정 파일 만들기**

`~/.bstats/gcloud_account.txt` 에 bstats 프로젝트의 개인 gcloud 계정 이메일을 한 줄로 적습니다. 회사 계정은 403 이 납니다. 계정은 `gcloud auth list` 에서 고릅니다.

- [ ] **Step 2: 사본 만들기(운영 DB 읽기만 함)**

Run: `PYTHONUTF8=1 py -m scripts.contracts.apply --snapshot`
Expected: `선수 2천여 명, 계약 104줄, 이적 22줄` 과 같은 한 줄. 끝난 뒤 `netstat -ano | grep ":3307 .*LISTEN"` 이 비어야 합니다.

- [ ] **Step 3: 이미 넣은 2027 계약 20건을 다시 만들어 대조**

단위 바꾸기, 기간, 옵션 기간, 번호 순서가 운영 DB 와 같은지 봅니다. 근거 문장은 DB 값으로 만들어 넣으므로 기사와의 대조는 아닙니다.

`C:/tmp/contract_check/check_2027.py`:

```python
"""이미 넣은 2027 계약 20건을 새 입력 형식으로 다시 만들어 표의 값과 비교합니다(읽기만, 커밋하지 않음).
사용: py check_2027.py known.json"""
import json, re, sys
from pathlib import Path
from scripts.contracts import entry
known = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
real = [c for c in known["contracts"] if 85 <= c["contract_id"] <= 104]
old = [dict(c, last_season=2027) if c["contract_id"] == 26 else c for c in known["contracts"] if c["contract_id"] < 85]
assert len(real) == 20
def text(v): return None if v is None else "%d억 %d만원" % divmod(v, 10000) if v % 10000 else "%d억원" % (v // 10000)
rows = [{"kind": "contract_update", "contract_id": 26, "name": "함덕주", "last_season": 2026, "note_add": "옵트아웃"}]
for c in real:
    m = re.search(r"(\d)\+(\d)년", c["note"] or "")
    money = {k: text(c[k + "_manwon"] if k != "option" else c["option_max_manwon"]) for k in ("total", "bonus", "salary", "option")}
    rows.append(dict(money, kind="contract", name=c["player_name"], player_id=c["player_id"], team=c["signed_team"], type=c["contract_type"],
        announced=c["announced"], first_season=c["first_season"], years=c["years"], plus_years=int(m.group(2)) if m else 0,
        evidence=", ".join(v for v in money.values() if v), note=c["note"],
        source={"title": c["source_title"], "url": c["source_url"], "date": c["source_date"]}))
plan = entry.make_plan(rows, dict(known, contracts=old))
diff = [(c["player_name"], k, c[k], n[k]) for c, n in zip(real, plan["contracts"]) for k in entry.CONTRACT_COLS if k != "note" and c[k] != n[k]]
print("비교 %d건, 다른 칸 %d개" % (len(plan["contracts"]), len(diff)), diff)
sys.exit(bool(diff))
```

Run: `PYTHONUTF8=1 PYTHONPATH=C:/tmp/b_project_weekly py C:/tmp/contract_check/check_2027.py ~/.bstats/contract_news/known.json`
Expected: `비교 20건, 다른 칸 0개 []`

- [ ] **Step 4: 실제 RSS 한 번(알림도 확인)**

Run: `PYTHONUTF8=1 py scripts/contracts/news.py`
Expected: `[볼 것]` 이 나오고 윈도우 알림이 한 번 뜹니다. 이미 넣은 선수(김호령·박동원·배정대·김주원)는 `[이미 넣은 선수의 새 기사]` 에만 있어야 하고, '박진만' 기사가 '박진' 묶음으로 나오지 않아야 합니다. 이어서 한 번 더 돌리면 알림이 뜨지 않아야 합니다.

알림이 보이지 않으면 `py scripts/contracts/news.py --test-toast` 로 따로 보고, 윈도우 설정의 알림에서 PowerShell 이 꺼져 있지 않은지 evan 에게 묻습니다.

- [ ] **Step 5: 볼 것 목록을 evan 에게 보이고 닫기**

`latest.txt` 의 후보를 보여 드리고, 넣지 않을 묶음은 `--ignore 이름` 으로 닫습니다.

### Task 5: 전체 테스트, push, 작업 등록

**Files:** 바꾸는 파일 없음

- [ ] **Step 1: 전체 테스트(JS 와 Python 셋을 동시에)**

```bash
export PYTHONUTF8=1; L=$(mktemp -d); ls tests/test_*.py > $L/all
for k in 0 1 2; do (py -m pytest -q -p no:cacheprovider $(awk -v k=$k 'NR%3==k' $L/all) > $L/py$k 2>&1; echo "py$k exit $?" >> $L/py$k) & done
(npm test > $L/js 2>&1; echo "js exit $?" >> $L/js) & wait; tail -n 2 $L/py?; grep -E "tests|pass|fail|exit" $L/js | tail -4
```

Expected: 네 줄 모두 `exit 0`. JS 621건, Python 은 기존 929건에 새 테스트를 더한 수입니다.

- [ ] **Step 2: push 허락 받기**

`git fetch origin && git log --oneline origin/main..HEAD` 로 올릴 커밋을 evan 에게 보이고 허락을 받습니다. origin/main 이 89a56db 가 아니면 새 커밋을 확인하고 rebase 한 뒤 Step 1 을 다시 합니다.

- [ ] **Step 3: push**

Run: `git push origin HEAD:refs/heads/main`

- [ ] **Step 4: 매일 21시 작업 등록**

Run: `PYTHONUTF8=1 py scripts/contracts/news.py --install`
Expected: `작업 등록: Ready`

- [ ] **Step 5: 등록한 작업이 실제로 도는지 확인**

Run(PowerShell): `Start-ScheduledTask -TaskName 'bstats-contract-news'`, 20초 뒤 `(Get-ScheduledTaskInfo -TaskName 'bstats-contract-news').LastTaskResult`
Expected: `0` 이고 `~/.bstats/contract_news/latest.txt` 의 시각이 방금으로 바뀝니다. `error.log` 가 없어야 합니다.

## 넣는 절차(다음 계약부터)

1. 알림이 오면 evan 이 넣을 선수를 고릅니다.
2. 세션에서 기사를 읽고 입력 JSON 을 씁니다. 금액과 근거 문장은 기사 그대로 옮깁니다.
3. `py -m scripts.contracts.entry 입력.json --out migration/mysql/contracts_YYYYMMDD.sql` 로 검사하고 확인표를 evan 에게 보입니다.
4. 허락을 받으면 `py -m scripts.contracts.apply 입력.json 그.sql --apply` 를 돌리고 SQL 을 커밋합니다.
5. 한 시간 뒤 `--cap-check` 로 구단 추정 합계를 보고, `news.py --done 이름` 으로 닫습니다.
6. 빅쿼리 사본이 필요하면 주간 워크플로 실행을 따로 허락받습니다.
