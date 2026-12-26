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
# 금액 없이 끝난 계약만 알리는 제목입니다('재계약 대상자 연봉 계약 완료'). 협상 중인 기사는 NOT_YET 으로 뺍니다.
SIGNED = re.compile(r"재계약\s?대상자|(?:연봉|재계약|FA|다년)[^,→…]{0,15}(?:완료|체결|마쳤|(?:계약|협상)[을도]?\s?(?:모두\s?|최종\s?)?마무리)")
NOT_YET = re.compile(r"아직|언제|난항|임박|앞두|미계약|불발|결렬|못\s?(?:하|해|했|마)")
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
           or (SIGNED.search(title) and not NOT_YET.search(title))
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
