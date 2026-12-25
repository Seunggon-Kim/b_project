# -*- coding: utf-8 -*-
"""병역 입력 파일(JSON 목록)을 검사하고 player_military SQL 을 만듭니다. DB 에 쓰지 않습니다.

    py -m scripts.military.entry 입력.json --known known.json --out 결과.sql

입력 파일과 SQL 은 ~/.bstats/military/ 에만 둡니다. 공개 저장소에 올리지 않습니다.
면제 사유와 복무 형태는 적지 않습니다. 면제된 선수는 '완료'이고 빠진 시즌이 빈 칸입니다.
설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md 4장

한 줄의 모양(빠진 시즌이 없으면 out_from·out_to 를 적지 않습니다)
    {"player_id": 90001, "name": "홍길동", "status": "완료", "out_from": 2020, "out_to": 2021,
     "source": {"title": "기사 제목", "url": "https://...", "date": "2021-09-20"}, "checked": "2026-12-25"}
2군 기록(상무·경찰)으로 확인한 줄은 source 를 {"title": "퓨처스 기록(상무)"} 처럼 제목만 적습니다.
기사가 없어 저장소 주인이 직접 확인해 준 줄은 {"title": "직접 확인"} 으로 적습니다.

known.json 은 선수 이름과 1군 타석입니다: {"names": {선수 ID: 이름}, "pa": {"선수 ID:시즌": 타석}}
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from scripts.contracts.entry import Bad, sql_value
from scripts.contracts.news import is_kbo

STATUS = ("완료", "복무 중", "입대 예정", "미필", "예술체육요원")
KEYS = {"player_id", "name", "status", "out_from", "out_to", "source", "checked"}
NO_URL_TITLES = ("퓨처스 기록(상무)", "퓨처스 기록(경찰)", "직접 확인")
WIKI = ("wikipedia.org", "namu.wiki")
COLS = ("player_id", "status", "out_from", "out_to", "source_title", "source_url", "source_date", "checked")
MAX_OUT = 3        # 한 번에 빠지는 최대 시즌 수
PLAYED = 20        # 빠진 시즌에 이만큼 타석에 들어섰으면 잘못 적은 것입니다


def day(text, what):
    try:
        return dt.date.fromisoformat(str(text)).isoformat()
    except ValueError:
        raise Bad("%s 날짜를 YYYY-MM-DD 로 적습니다: %r" % (what, text))


def source_of(s):
    if not isinstance(s, dict) or not str(s.get("title") or "").strip():
        raise Bad("source 에 title 이 없습니다")
    if set(s) - {"title", "url", "date"}:
        raise Bad("source 에 모르는 칸이 있습니다")
    if s["title"] in NO_URL_TITLES:
        return s["title"], None, None
    url = str(s.get("url") or "")
    host = (urlsplit(url).hostname or "").lower()
    if urlsplit(url).scheme not in ("http", "https") or not host:
        raise Bad("source 의 url 이 주소가 아닙니다: %r" % url)
    if is_kbo(url):
        raise Bad("KBO 사이트는 출처로 쓰지 않습니다")
    if any(host == w or host.endswith("." + w) for w in WIKI):
        raise Bad("위키는 출처로 쓰지 않습니다. 기사를 찾아 적습니다")
    return s["title"].strip(), url, day(s.get("date"), "출처")


def row_of(e, known):
    extra = set(e) - KEYS
    if extra:
        raise Bad("모르는 칸이 있습니다: %s" % ", ".join(sorted(extra)))
    pid = e.get("player_id")
    if known["names"].get(str(pid)) != e.get("name"):
        raise Bad("선수 번호 %r 의 이름은 %r 입니다" % (pid, known["names"].get(str(pid))))
    status = e.get("status")
    if status not in STATUS:
        raise Bad("상태가 %r 입니다. %s 가운데 하나를 적습니다" % (status, "·".join(STATUS)))
    checked = day(e.get("checked"), "확인한")
    a, b = e.get("out_from"), e.get("out_to")
    if (a is None) != (b is None):
        raise Bad("빠진 시즌은 첫 해와 끝 해를 함께 적습니다")
    if a is not None:
        if type(a) is not int or type(b) is not int or not a <= b < a + MAX_OUT:
            raise Bad("빠진 시즌 %r~%r 이 이상합니다" % (a, b))
        if status in ("미필", "예술체육요원"):
            raise Bad("%s 은 빠진 시즌을 적지 않습니다" % status)
        year = int(checked[:4])
        if status == "완료" and b > year:
            raise Bad("완료인데 빠진 시즌이 %d년까지입니다" % b)
        if status == "입대 예정" and a < year:
            raise Bad("입대 예정인데 빠진 시즌이 %d년부터입니다" % a)
        for y in range(a, b + 1):
            if known["pa"].get("%s:%d" % (pid, y), 0) >= PLAYED:
                raise Bad("%d년에 1군에서 %d타석에 들어섰습니다" % (y, known["pa"]["%s:%d" % (pid, y)]))
    elif status in ("복무 중", "입대 예정"):
        raise Bad("%s 이면 빠진 시즌을 적습니다" % status)
    return dict(zip(COLS, (pid, status, a, b) + source_of(e.get("source")) + (checked,)))


def make_rows(entries, known):
    """검사를 모두 통과하면 선수 번호순 줄 목록, 아니면 걸린 까닭을 모두 담아 Bad."""
    if not isinstance(entries, list) or not entries:
        raise Bad("입력은 한 줄 이상의 목록이어야 합니다")
    rows, bad = {}, []
    for e in entries:
        try:
            row = row_of(e, known)
            if row["player_id"] in rows:
                raise Bad("같은 선수가 두 번 나옵니다")
            rows[row["player_id"]] = row
        except (Bad, AttributeError, TypeError) as x:
            bad.append("%s: %s" % (e.get("name") if isinstance(e, dict) else e, x))
    if bad:
        raise Bad("\n".join(bad))
    return [rows[k] for k in sorted(rows)]


def statements(rows):
    """표를 통째로 바꾸는 문장입니다. 입력 파일이 늘 전체 목록이라 옛 줄이 남지 않습니다."""
    values = ",\n".join("(%s)" % ", ".join(sql_value(r[c]) for c in COLS) for r in rows)
    return ["DELETE FROM `player_military`",
            "INSERT INTO `player_military` (%s) VALUES\n%s" % (", ".join("`%s`" % c for c in COLS), values)]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("entries", type=Path)
    ap.add_argument("--known", type=Path, required=True)
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    if a.out.exists():
        raise SystemExit("이미 있는 파일입니다: %s" % a.out)
    try:
        rows = make_rows(json.loads(a.entries.read_text(encoding="utf-8")),
                         json.loads(a.known.read_text(encoding="utf-8")))
    except Bad as e:
        raise SystemExit("멈춤. SQL 을 만들지 않았습니다.\n%s" % e)
    a.out.write_text(";\n\n".join(statements(rows)) + ";\n", encoding="utf-8")
    count = {s: sum(r["status"] == s for r in rows) for s in STATUS}
    print("%d명: %s" % (len(rows), ", ".join("%s %d" % x for x in count.items())))
    print("빠진 시즌이 있는 선수 %d명\nSQL: %s" % (sum(r["out_from"] is not None for r in rows), a.out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
