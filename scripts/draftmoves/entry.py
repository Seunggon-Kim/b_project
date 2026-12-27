# -*- coding: utf-8 -*-
"""지명·이적 입력 파일을 검사하고 표 세 개(draft_picks, roster_deals, roster_deal_items)의 SQL 을 만듭니다.

    py -m scripts.draftmoves.entry --out ~/.bstats/draft/draft_moves.sql

DB 에 붙지 않습니다. 입력은 scripts/draftmoves/data/*.json 전부이고 늘 전체 목록입니다. SQL 은 세 표를
통째로 바꿉니다. 하나라도 어긋나면 만들지 않습니다. known.json 은 apply.py --snapshot 이 만듭니다.
설계: docs/superpowers/specs/2026-12-27-draft-moves-design.md 2장, 4장

지명 파일(한 해에 하나)
    {"draft": 2023, "held_on": {"전면": "2022-09-15"},
     "sources": {"a": {"title": "기사 제목", "url": "https://...", "date": "2022-09-15"}, "b": {...}},
     "skipped": {"57": "구단이 넘긴 까닭"},
     "picks": [{"kind": "전면", "round": 1, "overall": 1, "team": "한화", "name": "홍길동", "position": "투수",
                "school": "가나고", "source": "a", "check": "b"}]}
    source 와 check 는 주소가 서로 다른 기사여야 합니다. 이름 앞뒤에는 빈칸을 두지 않습니다.
    더 적을 수 있는 칸: from(넘겨받은 지명권의 원래 구단), signed(false 면 입단하지 않음), player_id, now_name,
    no_player_id, held_on, note
    school 과 position 은 모든 지명에 꼭 적습니다. 기사에 없으면 null 로 두고 note 에 까닭을 적습니다. 빈 글은 받지 않습니다.
    글자 수는 이름 32, position 16, school 64 까지입니다(이적 줄의 이름과 position 도 같습니다).

    기사 두 개로 확인하지 못한 지명은 picks 대신 unverified 에 적습니다. 표에 줄을 만들지 않고 확인표에만 나옵니다.
     "unverified": [{"name": "홍길동", "why": "기사가 하나뿐임", "overall": 57, "team": "KT", "player_id": 123}]
    name 과 why 는 꼭 적습니다. overall 은 2023년 지명부터 꼭 적습니다. 2018~2022 에서 overall 이 없으면 1차 지명이고,
    round 를 적었으면 overall 도 적습니다. 1차 지명에는 원래 구단이 없으므로 from 을 적었으면 overall 도 적습니다.
    overall 은 순위 검사에서 채운 것으로 보고, picks, skipped, unverified 에 같은 순위가 겹치면 멈춥니다.
    더 적을 수 있는 칸: round, from(거래한 지명권이면 원래 구단), now_name
    player_id 는 picks 처럼 이름과 맞춰 봅니다. 그 선수는 같은 지명 연도의 이어짐 검사에서만 빠지며,
    입단한 지명에도 있으면 멈춥니다.

    skipped 의 값은 까닭 글이나 {"why": "까닭", "round": 2, "team": "KT", "from": "LG"} 입니다(why 만 필수).
    전체 순위가 커질 때 라운드가 작아지면 안 됩니다. picks, unverified, skipped 를 함께 보며 round 가 없는 항목은 빼고 견줍니다.
    round 와 구단(from, 없으면 team)을 적은 unverified, skipped 는 라운드마다 구단당 한 장인지 함께 셉니다.
    거래한 지명권이 그런 항목과 맞으면 pick_id 를 비우고 알리며, team 을 적었으면 마지막 보유 구단과 견줍니다.
    트레이드를 적었는데 from 을 적은 지명(unverified, skipped 포함)의 지명권을 옮긴 거래가 없으면 알립니다.
    unverified, skipped 에 from 은 있고 round 가 없으면 거래와 맞춰 보지 못한다고 알립니다.
    지명 파일과 이적 파일의 맨 바깥에 모르는 칸이 있으면 멈춥니다.

    2018~2022 지명에 1차 지명이 없는 구단이 있으면 알립니다. overall 없이 unverified 에 적었거나
     "no_first": {"KT": "까닭"} 에 적은 구단은 알리지 않습니다.

이적 파일
    season 은 announced 의 달로 정해집니다. 10~12월 발표는 다음 해, 1~9월 발표는 그해입니다.
    {"deals": [{"kind": "트레이드", "season": 2024, "announced": "2023-11-20", "source": {...}, "note": "...",
                "items": [{"player": "홍길동", "from": "KT", "to": "LG"},
                          {"pick": [2025, 3], "from": "LG", "to": "KT"},
                          {"money": "1억", "from": "LG", "to": "KT"}]}]}
    선수 표에 없는 선수는 no_player_id 를 true 로 적습니다. 이름이 같은 선수가 표에 있는데 다른 사람이면
    no_player_id 에 true 대신 까닭을 글로 적습니다. 지명권의 연도는 season 다음 해부터 4년 뒤까지입니다.
    지명권을 거쳐서 넘겼으면 owner 에 원래 구단을 적습니다. 금액이 공개되지 않았으면 money 를 "비공개" 로 적습니다.
    FA 는 선수마다 role 을 "FA" 나 "보상선수" 로 적고, 계약 총액은 FA 선수 줄의 money 에(꼭 적습니다), 보상금은 role 이
    "보상금" 인 줄에 적습니다. 보상선수의 날짜와 출처가 다르면 그 줄에 announced 와 source 를 적습니다.
    FA 에 보상선수나 보상금 줄이 없거나 2차 드래프트에 양도금 줄이 없으면 알립니다. 그 거래의 note 에 까닭을
    적으면 알리지 않습니다(예: "C등급이라 보상금만"). 다만 정해진 문구만 적은 것은 까닭으로 보지 않습니다.
    퓨처스 FA 는 보상선수를 찾지 않고, 보상금은 퓨처스 FA 말고 다른 말이 있어야 알리지 않습니다.
    2차 드래프트는 N라운드 말고 다른 말이 있어야 알리지 않습니다.
    note 에 쓰는 말은 정해져 있습니다. 퓨처스 FA 거래의 note 에는 퓨처스 FA 를, 2차 드래프트 거래의 note 에는
    N라운드(예: 1라운드)를 적습니다.
"""
import argparse
import collections
import json
import re
import sys
from pathlib import Path
from urllib.parse import urlsplit

from scripts.contracts.entry import TEAMS, Bad, need_date, need_in, need_int, need_note, need_source, parse_money, sql_value
from scripts.draftmoves.link import Players

DATA = Path(__file__).resolve().parent / "data"
HOME = Path.home() / ".bstats" / "draft"
FIRST_YEAR, LAST_YEAR, OPEN_FROM = 2018, 2027, 2023          # OPEN_FROM 부터 전면 드래프트입니다
KINDS = ("트레이드", "2차드래프트", "FA")
WIKI = ("wikipedia.org", "namu.wiki", "namu.moe", "fandom.com", "librewiki.net")
HIDDEN = "비공개"
CHUNK = 200
TABLES = {
    "draft_picks": ("pick_id", "draft_year", "held_on", "kind", "round", "overall", "team_id", "from_team", "player_id",
                    "player_name", "position", "school", "signed", "note", "source_title", "source_url", "source_date",
                    "check_url"),
    "roster_deals": ("deal_id", "kind", "season", "announced", "note", "source_title", "source_url", "source_date"),
    "roster_deal_items": ("deal_id", "item_no", "item", "role", "from_team", "to_team", "player_id", "player_name",
                          "position", "pick_year", "pick_round", "pick_owner", "pick_id", "amount_manwon", "announced",
                          "source_title", "source_url", "source_date"),
}
PICK_KEYS = {"kind", "round", "overall", "team", "from", "name", "position", "school", "source", "check", "signed",
             "player_id", "now_name", "no_player_id", "held_on", "note"}
DEAL_KEYS = {"kind", "season", "announced", "source", "note", "items"}
ITEM_KEYS = {"player", "pick", "money", "from", "to", "owner", "role", "position", "player_id", "now_name", "no_player_id",
             "announced", "source"}
UNSURE_KEYS = {"name", "why", "overall", "round", "team", "from", "player_id", "now_name"}
SKIP_KEYS = {"why", "round", "team", "from"}
DRAFT_KEYS = {"draft", "held_on", "sources", "skipped", "picks", "unverified", "no_first"}
DEAL_FILE_KEYS = {"deals"}
LENGTHS = {"player_name": 32, "position": 16, "school": 64}   # 표의 VARCHAR 길이입니다


def only(e, keys):
    if not isinstance(e, dict):
        raise Bad("객체({...})가 아닙니다: %r" % (e,))
    extra = set(e) - keys
    if extra:
        raise Bad("모르는 칸이 있습니다: %s" % ", ".join(sorted(extra)))


def trimmed(e, *keys):
    for k in keys:
        if isinstance(e.get(k), str) and e[k] != e[k].strip():
            raise Bad("%s 의 앞뒤에 빈칸이 있습니다: %r" % (k, e[k]))


def fits(row):
    for k, size in LENGTHS.items():
        if isinstance(row.get(k), str) and len(row[k]) > size:
            raise Bad("%s 은 %d자까지입니다: %r" % (k, size, row[k]))
    return row


def stated(e, key):
    """꼭 적는 칸입니다. null 은 note 가 있어야 하고 빈 글은 받지 않습니다."""
    if key not in e:
        raise Bad("%s 칸이 없습니다. 기사에 없으면 null 로 두고 note 에 까닭을 적습니다" % key)
    if e[key] is None:
        if not need_note(e.get("note")):
            raise Bad("%s 을 null 로 두려면 note 에 까닭을 적습니다" % key)
    elif not isinstance(e[key], str) or not e[key].strip():
        raise Bad("%s 에는 글이나 null 을 적습니다: %r" % (key, e[key]))
    return e[key]


def source(e):
    out = need_source(e)
    host = (urlsplit(out["source_url"]).hostname or "").lower()
    if any(host == w or host.endswith("." + w) for w in WIKI):
        raise Bad("위키는 출처로 쓰지 않습니다. 기사를 찾아 적습니다")
    return out


# ---- 지명 ----

def pick_row(f, e, players):
    only(e, PICK_KEYS)
    year = f["draft"]
    kind = need_in(e, "kind", ("전면",) if year >= OPEN_FROM else ("1차", "2차"))
    team = need_in(e, "team", TEAMS)
    if kind == "1차":
        if e.get("round") is not None or e.get("overall") is not None or e.get("from"):
            raise Bad("1차 지명에는 라운드, 순위, 원래 구단이 없습니다")
        rnd = overall = None
    else:
        rnd, overall = need_int(e, "round", 1, 12), need_int(e, "overall", 1, 130)
    if e.get("from") is not None and need_in(e, "from", TEAMS) == team:
        raise Bad("원래 구단이 뽑은 구단과 같습니다")
    if not (e.get("name") or "").strip():
        raise Bad("이름이 없습니다")
    trimmed(e, "name", "now_name")
    school, position = stated(e, "school"), stated(e, "position")
    if e.get("signed", True) not in (True, False):
        raise Bad("signed 는 true 나 false 입니다")
    src, check = (source({"source": f["sources"].get(e.get(k))}) for k in ("source", "check"))
    if src["source_url"] == check["source_url"]:                  # 같은 열쇠를 두 번 적은 것도 여기서 걸립니다
        raise Bad("source 와 check 는 서로 다른 기사여야 합니다")
    held = need_date(e if e.get("held_on") else f["held_on"], "held_on" if e.get("held_on") else kind)
    if int(held[:4]) != year - 1:
        raise Bad("%d 지명은 %d년에 열립니다: %s" % (year, year - 1, held))
    # 번호는 다시 만들어도 같습니다. 1차 지명은 900번대에 구단 순서로 둡니다.
    return fits(dict({"pick_id": year * 1000 + (overall or 900 + TEAMS.index(team)), "draft_year": year, "held_on": held,
                      "kind": kind, "round": rnd, "overall": overall, "team_id": team, "from_team": e.get("from"),
                      "player_id": players.pick(e, year, team, rnd, overall), "player_name": e["name"],
                      "position": position, "school": school, "signed": int(e.get("signed", True)),
                      "note": need_note(e.get("note"))}, check_url=check["source_url"], **src))


def unsure_row(f, e, players):
    """확인하지 못한 지명입니다. 표에 넣지 않고 순위 검사와 확인표에만 씁니다."""
    only(e, UNSURE_KEYS)
    for k in ("name", "why"):
        if not isinstance(e.get(k), str) or not e[k].strip():
            raise Bad("unverified 에는 %s 를 꼭 적습니다" % k)
    trimmed(e, "name", "now_name")
    overall = None if e.get("overall") is None else need_int(e, "overall", 1, 130)
    where = pick_place(e)
    if overall is None and (f["draft"] >= OPEN_FROM or where["round"]):
        raise Bad("overall 을 적습니다. overall 이 없는 것은 2022년까지의 1차 지명뿐입니다")
    if overall is None and where["from"]:
        raise Bad("1차 지명에는 원래 구단이 없습니다. 거래한 지명권이면 overall 을 적고, 1차 지명이면 from 을 지웁니다")
    pid = None if e.get("player_id") is None else players.given(e, e["name"])
    return dict(where, draft_year=f["draft"], overall=overall, name=e["name"], why=e["why"], player_id=pid)


def pick_place(e):
    """확인하지 못한 지명과 비운 순위에 적는 라운드, 뽑은 구단, 원래 구단입니다. 모두 없어도 됩니다."""
    rnd = None if e.get("round") is None else need_int(e, "round", 1, 12)
    team, frm = (None if e.get(k) is None else need_in(e, k, TEAMS) for k in ("team", "from"))
    if frm and frm == team:
        raise Bad("원래 구단이 뽑은 구단과 같습니다")
    return {"round": rnd, "team": team, "from": frm}


def skip_row(f, rank, value):
    """비운 순위입니다. 값은 까닭 글이거나 객체입니다."""
    if isinstance(value, dict):
        only(value, SKIP_KEYS)
        why, where = value.get("why"), pick_place(value)
        if not isinstance(why, str) or not why.strip():
            raise Bad("객체로 적을 때는 why 에 까닭을 적습니다")
    else:
        why, where = value, pick_place({})
    return dict(where, draft_year=f["draft"], overall=int(rank), why=str(why or "").strip())


def held_key(u):
    """(연도, 라운드, 원래 구단)입니다. 라운드나 구단을 모르면 None 입니다."""
    owner = u["from"] or u["team"]
    return (u["draft_year"], u["round"], owner) if u["round"] and owner else None


def no_first_clubs(f, rows, unsure):
    """1차 지명이 있던 해에 1차 지명이 빠진 구단을 알립니다."""
    if f["draft"] >= OPEN_FROM:
        return []
    have = {r["team_id"] for r in rows if r["kind"] == "1차"} | set(f.get("no_first") or {})
    have |= {u["team"] for u in unsure if u["overall"] is None}
    lost = [t for t in TEAMS if t not in have]
    return ["%d: 1차 지명이 없는 구단입니다. unverified 나 no_first 에 적습니다: %s" % (f["draft"], ", ".join(lost))] if lost else []


def order_gaps(f, rows, unsure, skips):
    """한 해의 전체 순위와 라운드를 봅니다."""
    bad, year = [], f["draft"]
    first = collections.Counter(r["team_id"] for r in rows if r["kind"] == "1차")
    bad += ["%d 1차: %s 이 %d명입니다" % (year, t, n) for t, n in first.items() if n > 1]
    rest = sorted((r for r in rows if r["overall"]), key=lambda r: r["overall"])
    bad += ["%d: %d순위를 비운 까닭이 없습니다" % (year, s["overall"]) for s in skips if not s["why"]]
    seen = collections.Counter([r["overall"] for r in rest + skips] + [u["overall"] for u in unsure if u["overall"]])
    bad += ["%d: %d순위가 %d번 나옵니다" % (year, k, n) for k, n in seen.items() if n > 1]
    missing = sorted(set(range(1, max(seen, default=0) + 1)) - set(seen))
    if missing:
        bad.append("%d: 빠진 순위가 있습니다: %s" % (year, missing))
    ranked = sorted((r["overall"], r["round"]) for r in rest + unsure + skips if r["overall"] and r["round"])
    bad += ["%d: %d순위의 라운드가 앞 순위보다 작습니다" % (year, b[0]) for a, b in zip(ranked, ranked[1:]) if b[1] < a[1]]
    owners = collections.Counter([(r["round"], r["from_team"] or r["team_id"]) for r in rest]
                                 + [held_key(u)[1:] for u in unsure + skips if held_key(u)])
    bad += ["%d: %d라운드에 %s 의 지명권이 %d장입니다. from 을 확인합니다" % (year, rnd, t, n)
            for (rnd, t), n in owners.items() if n > 1]
    return bad


def all_linked(picks, players, unsure):
    """입력한 해의 지명 정보가 있는 선수는 모두 이어져야 하고, 한 선수는 한 번만 입단합니다."""
    years = {r["draft_year"] for r in picks}
    signed = collections.Counter(r["player_id"] for r in picks if r["player_id"] and r["signed"])
    held = {(u["draft_year"], u["player_id"]) for u in unsure}
    lost = [p for i, p in players.by_id.items() if players.info[i] and players.info[i][0] in years and i not in signed
            and (players.info[i][0], i) not in held]
    return (["선수 표에 지명 정보가 있는데 이어지지 않았습니다: %s %s %s" % (p["player_id"], p["name"], players.info[p["player_id"]])
             for p in lost]
            + ["%s: unverified 에 적은 선수가 입단한 지명에도 있습니다" % players.by_id[i]["name"]
               for i in sorted({i for _, i in held if i in signed})]
            + ["%s: 입단한 지명이 %d번입니다" % (players.by_id[i]["name"], n) for i, n in signed.items() if n > 1])


# ---- 이적 ----

def item_row(d, e, no, players):
    only(e, ITEM_KEYS)
    trimmed(e, "player", "now_name")
    frm, to = need_in(e, "from", TEAMS), need_in(e, "to", TEAMS)
    if frm == to:
        raise Bad("보낸 구단과 받은 구단이 같습니다")
    row = dict.fromkeys(TABLES["roster_deal_items"])
    row.update(item_no=no, from_team=frm, to_team=to, role=e.get("role"))
    if ("player" in e) + ("pick" in e) + ("money" in e and "player" not in e) != 1:
        raise Bad("한 줄에는 player, pick, money 가운데 하나만 적습니다")
    if "money" in e:
        if "player" in e and e.get("role") != "FA":
            raise Bad("선수 줄의 money 는 FA 계약 총액에만 씁니다")
        row["amount_manwon"] = None if e["money"] == HIDDEN else parse_money(e["money"])
    elif d["kind"] == "FA" and e.get("role") == "FA":
        raise Bad('FA 줄에는 money 를 적습니다(금액 또는 "%s")' % HIDDEN)
    if "player" in e:
        pid = players.moved(e, frm, d["season"])
        row.update(item="선수", player_id=pid, player_name=e["player"],
                   position=e.get("position") or (players.by_id[pid].get("position") if pid else None))
    elif "pick" in e:
        year, rnd = e["pick"]
        if type(year) is not int or type(rnd) is not int or not d["season"] < year <= d["season"] + 4 or not 1 <= rnd <= 12:
            raise Bad("지명권은 [지명 연도, 라운드] 입니다. 연도는 season 다음 해부터 4년 뒤까지입니다: %r" % (e["pick"],))
        row.update(item="지명권", pick_year=year, pick_round=rnd,
                   pick_owner=need_in(e, "owner", TEAMS) if "owner" in e else frm)
    else:
        row["item"] = "돈"
    if e.get("announced"):
        row["announced"] = need_date(e, "announced")
        if row["announced"] < d["announced"]:
            raise Bad("줄의 날짜가 거래 날짜보다 빠릅니다")
    if e.get("source"):
        row.update(source(e))
    return fits(row)


def deal_row(e, players):
    only(e, DEAL_KEYS)
    announced = need_date(e, "announced")
    season = int(announced[:4]) + (int(announced[5:7]) >= 10)      # 10월부터는 다음 시즌의 이적입니다
    if type(e.get("season")) is not int or e["season"] != season:
        raise Bad("season 은 %d 이어야 합니다(발표일 %s): %r" % (season, announced, e.get("season")))
    d = dict({"kind": need_in(e, "kind", KINDS), "season": season, "announced": announced,
              "note": need_note(e.get("note"))}, **source(e))
    if not FIRST_YEAR <= d["season"] <= LAST_YEAR:
        raise Bad("적용 시즌이 %d~%d 가 아닙니다" % (FIRST_YEAR, LAST_YEAR))
    listed = e.get("items") or []
    if not isinstance(listed, list):
        raise Bad("items 는 목록이어야 합니다")
    items = [item_row(d, x, n, players) for n, x in enumerate(listed, 1)]
    shape(d, items)
    return d, items


def shape(d, items):
    """종류마다 있어야 할 줄이 있는지 봅니다."""
    if not items:
        raise Bad("오간 것이 없습니다")
    people = [i for i in items if i["item"] == "선수"]
    senders, takers = {i["from_team"] for i in items}, {i["to_team"] for i in items}
    if d["kind"] != "FA" and any(i["role"] for i in items):
        raise Bad("role 은 FA 에만 적습니다")
    if d["kind"] == "트레이드":
        if senders != takers and not d["note"]:
            raise Bad("한쪽만 받은 거래입니다. 까닭을 note 에 적습니다")
        return
    if len(senders | takers) != 2:
        raise Bad("구단이 둘이어야 합니다")
    if d["kind"] == "2차드래프트":
        if len(people) != 1 or len(items) > 2 or any(i["item"] == "지명권" for i in items):
            raise Bad("2차 드래프트는 선수 한 명과 양도금만 적습니다")
        back = [i for i in items if i["item"] == "돈"]
    else:
        fa = [i for i in people if i["role"] == "FA"]
        if len(fa) != 1:
            raise Bad("FA 줄이 하나여야 합니다")
        people, back = fa, [i for i in items if i is not fa[0]]
        for i in back:
            if (i["item"], i["role"]) not in (("선수", "보상선수"), ("돈", "보상금")):
                raise Bad("FA 의 다른 줄은 보상선수나 보상금이어야 합니다")
        if max(collections.Counter(i["role"] for i in back).values(), default=0) > 1:
            raise Bad("보상선수나 보상금이 두 줄입니다")
    if any((i["from_team"], i["to_team"]) != (people[0]["to_team"], people[0]["from_team"]) for i in back):
        raise Bad("양도금과 보상은 선수를 데려간 구단이 보냅니다")


def reason(note, fixed):
    """note 에서 정해진 문구(fixed 정규식)를 뺀 뒤에도 남는 말이 있는지 봅니다. 빈칸과 문장 부호는 말이 아닙니다."""
    return bool(re.sub(r"[\W_]+", "", re.sub(fixed, "", note or "")))


def thin(deals):
    """FA 의 보상 줄과 2차 드래프트의 양도금 줄이 빠졌으면 알립니다. note 에 까닭이 있는 거래는 넘어갑니다."""
    out = []
    for d, items in deals:
        if d["kind"] == "트레이드":
            continue
        roles = {i["role"] for i in items}
        if d["kind"] == "FA":
            if reason(d["note"], "퓨처스 FA"):
                continue
            want = ("보상금",) if "퓨처스 FA" in (d["note"] or "") else ("보상금", "보상선수")
            lack = [w + " 줄" for w in want if w not in roles]
        else:
            if reason(d["note"], r"\d+라운드"):
                continue
            lack = [] if any(i["item"] == "돈" for i in items) else ["양도금 줄"]
        name = next(i["player_name"] for i in items if i["item"] == "선수" and i["role"] != "보상선수")
        out += ["%s %s: %s이 없습니다. 없는 것이 맞으면 note 에 까닭을 적습니다" % (d["announced"], name, x) for x in lack]
    return out


def join_picks(deals, picks, held):
    """거래의 지명권과 그 지명권으로 뽑은 선수를 잇습니다. (걸린 글, 알릴 글)"""
    bad, warn, years = [], [], {r["draft_year"] for r in picks}
    by_owner = {(r["draft_year"], r["round"], r["from_team"] or r["team_id"]): r for r in picks if r["round"]}
    gone = {held_key(u): u for u in held if held_key(u)}        # 확인하지 못했거나 비운 지명
    holder = {}
    for d, items in deals:
        for i in items:
            if i["item"] != "지명권":
                continue
            key = (i["pick_year"], i["pick_round"], i["pick_owner"])
            if holder.get(key, key[2]) != i["from_team"]:
                bad.append("%s 거래: %d년 %d라운드 %s 지명권은 그때 %s 것이 아닙니다" % ((d["announced"],) + key + (i["from_team"],)))
            holder[key] = i["to_team"]
            if key in by_owner:
                i["pick_id"] = by_owner[key]["pick_id"]
            elif key in gone:
                warn.append("%s 거래: %d년 %d라운드 %s 지명권으로 뽑은 선수는 확인하지 못했거나 비운 순위라 잇지 않습니다"
                            % ((d["announced"],) + key))
            elif key[0] in years:
                bad.append("%s 거래: %d년 %d라운드 %s 지명권으로 뽑은 선수가 없습니다" % ((d["announced"],) + key))
    for key, team in holder.items():
        used = by_owner[key]["team_id"] if key in by_owner else gone.get(key, {}).get("team")
        if used and used != team:
            bad.append("%d년 %d라운드 %s 지명권: 거래로는 %s 것인데 %s 가 뽑았습니다" % (key + (team, used)))
    if any(d["kind"] == "트레이드" for d, _ in deals):
        moved = {key: r["team_id"] for key, r in by_owner.items() if r["from_team"]}
        moved.update({key: u["team"] for key, u in gone.items() if u["from"]})
        warn += [("%d년 %d라운드 %s 지명권을 %s 가 썼는데 거래가 없습니다" % (key + (team,))) if team
                 else "%d년 %d라운드 %s 지명권이 넘어갔다고 적었는데 거래가 없습니다" % key
                 for key, team in sorted(moved.items()) if key not in holder]
        # 라운드가 없으면 어느 지명권인지 알 수 없습니다
        warn += ["%d년 %d순위: %s 지명권이라고 적었는데 round 가 없어 거래와 맞춰 보지 못합니다" % x
                 for x in sorted((u["draft_year"], u["overall"], u["from"]) for u in held if u["from"] and not u["round"])]
    return bad, warn


def where_from(deals, picks, players):
    """내보낸 구단이 그때 그 선수의 구단이 맞는지, 한 시즌에 떠났다 돌아왔는지 봅니다. 알릴 글만 냅니다.

    선수는 번호로, 번호가 없으면 이름으로 따라갑니다. 같은 시즌에 앞선 거래가 있으면 그 거래의 받은 구단과만 견줍니다.
    """
    out, now, left = [], {r["player_id"]: r["team_id"] for r in picks if r["player_id"] and r["signed"]}, set()
    went = {}                                                      # (선수, 시즌) → 그 시즌 마지막으로 간 구단
    for d, items in deals:
        for i in items:
            if i["item"] != "선수":
                continue
            pid, frm, season = i["player_id"], i["from_team"], d["season"]
            who = i["player_name"] if pid is None else pid
            # 동명이인을 잘못 이었으면 보이도록 이은 선수의 번호, 포지션, 지금 구단을 함께 적습니다.
            label = i["player_name"]
            if pid is not None:
                p = players.by_id[pid]
                label += "(번호 %s, %s, 지금 %s)" % (pid, p.get("position") or "포지션 없음", p.get("team") or "소속 없음")
            if (who, season) in went:
                if frm != went[who, season]:
                    out.append("%s %s: %s 가 내보냈다고 적었는데 같은 시즌의 앞선 거래로는 %s 소속입니다"
                               % (d["announced"], label, frm, went[who, season]))
            # 번호가 없는 선수는 기록이 없으므로 앞선 거래가 있을 때만 견줍니다.
            elif (who in now if pid is None else frm not in players.near(pid, season)) and frm != now.get(who):
                out.append("%s %s: %s 가 내보냈다고 적었는데 그때 기록이나 앞선 거래에 없습니다"
                           % (d["announced"], label, frm))
            if (who, season, i["to_team"]) in left:
                out.append("%s %s: 한 시즌 안에 %s 로 돌아왔습니다. WAR 을 어떻게 나눌지 정합니다"
                           % (d["announced"], label, i["to_team"]))
            left.add((who, season, frm))
            now[who] = went[who, season] = i["to_team"]
    return out


def same_as_moves(deals, moves):
    """지금 소속을 정하는 player_moves 의 같은 이적이 여기에도 있는지 봅니다. 아직 넣지 않은 종류는 넘어갑니다."""
    have, kinds = set(), {d["kind"] for d, _ in deals}
    for d, items in deals:
        for i in items:
            if i["item"] == "선수":
                have.add((i["role"] or d["kind"], i["player_name"], i["from_team"], i["to_team"], i["announced"] or d["announced"]))
    out = []
    for m in moves:
        kind = m["move_type"]
        if m["from_team"] not in TEAMS or m["to_team"] not in TEAMS:
            continue
        if {"보상선수": "FA"}.get(kind, kind) in kinds and m["season"] <= LAST_YEAR:
            key = (kind, m["player_name"], m["from_team"], m["to_team"], m["announced"])
            if key not in have:
                out.append("player_moves %d번과 같은 거래가 없습니다: %s" % (m["move_id"], " ".join(map(str, key))))
    return out


# ---- 모으기 ----

def who(e):
    """걸린 글에 붙일 이름입니다. 모양이 틀린 입력에서도 멈추지 않습니다."""
    if not isinstance(e, dict):
        return ""
    if e.get("name"):
        return e["name"]
    items = e.get("items")
    return [i.get("player") for i in items if isinstance(i, dict) and i.get("player")] if isinstance(items, list) else []


def make_rows(files, known):
    """{표: 줄 목록, "warnings": 알릴 글, "unverified": 확인 못 한 지명, "skipped": 비운 순위}.

    걸리는 것이 있으면 모두 담아 Bad 를 냅니다. files 는 {파일 이름: 내용} 입니다.
    """
    players, bad, warn, picks, deals = Players(known), [], [], [], []
    unsure, skips = [], []
    years = collections.Counter(f["draft"] for f in files.values() if isinstance(f, dict) and type(f.get("draft")) is int)
    bad += ["%s 지명 파일이 %d개입니다" % x for x in years.items() if x[1] > 1]
    for name, f in sorted(files.items()):
        if not isinstance(f, dict):
            bad.append("%s: 파일 전체가 객체({...})여야 합니다" % name)
            continue
        extra = set(f) - (DRAFT_KEYS if "draft" in f else DEAL_FILE_KEYS)
        if extra:
            bad.append("%s: 모르는 칸이 있습니다: %s" % (name, ", ".join(sorted(extra))))
            continue
        if "draft" in f:
            skipped = f.get("skipped") or {}
            if type(f["draft"]) is not int:
                bad.append("%s: draft 는 정수 연도여야 합니다: %r" % (name, f["draft"]))
                continue
            if not isinstance(skipped, dict) or not all(re.fullmatch("[1-9][0-9]*", str(k)) for k in skipped):
                bad.append("%s: skipped 는 {\"전체 순위(정수)\": \"까닭\"} 입니다: %r" % (name, skipped))
                continue
            no_first = f.get("no_first") or {}
            if not isinstance(no_first, dict) or not all(
                    k in TEAMS and isinstance(v, str) and v.strip() for k, v in no_first.items()):
                bad.append("%s: no_first 는 {\"구단\": \"까닭\"} 입니다: %r" % (name, no_first))
                continue
        one = f.get("picks") if "draft" in f else f.get("deals")
        if not one or ("draft" in f and not FIRST_YEAR <= f["draft"] <= LAST_YEAR):
            bad.append("%s: 지명 파일도 이적 파일도 아니거나 비었습니다" % name)
            continue
        other = (f.get("unverified") or []) if "draft" in f else []
        if not isinstance(one, list) or not isinstance(other, list):
            bad.append("%s: picks, unverified, deals 는 목록이어야 합니다" % name)
            continue
        rows, held = [], []
        for e, unsure_one in [(x, False) for x in one] + [(x, True) for x in other]:
            try:
                if unsure_one:
                    held.append(unsure_row(f, e, players))
                else:
                    rows.append(pick_row(f, e, players) if "draft" in f else deal_row(e, players))
            except (Bad, KeyError, TypeError, ValueError, AttributeError) as x:
                bad.append("%s %s: %s" % (name, who(e), x if isinstance(x, Bad) else repr(x)))
        if "draft" in f:
            picks += rows
            unsure += held
            empty = []
            for rank, value in skipped.items():
                try:
                    empty.append(skip_row(f, rank, value))
                except (Bad, TypeError) as x:
                    bad.append("%s: skipped %s: %s" % (name, rank, x))
            skips += empty
            # 걸린 줄이 있으면 빠진 순위로 또 나오므로 건너뜁니다
            if len(rows) == len(one) and len(held) == len(other) and len(empty) == len(skipped):
                bad += order_gaps(f, rows, held, empty)
                warn += no_first_clubs(f, rows, held)
        else:
            deals += rows
    if bad:
        raise Bad("\n".join(bad))
    picks.sort(key=lambda r: r["pick_id"])
    # 마지막에 거래 내용 전체를 견주어, 입력 순서가 달라도 번호가 같게 합니다.
    deals.sort(key=lambda x: (x[0]["announced"], x[0]["kind"], x[1][0]["from_team"], x[1][0]["player_name"] or "",
                              json.dumps(x, ensure_ascii=False, sort_keys=True)))
    said = collections.Counter((d["announced"], i["player_name"], i["from_team"], i["to_team"])
                               for d, items in deals for i in items if i["item"] == "선수")
    bad += ["같은 이적이 %d번 나옵니다: %s" % (n, " ".join(k)) for k, n in said.items() if n > 1]
    pick_bad, pick_warn = join_picks(deals, picks, unsure + skips)
    bad += pick_bad + all_linked(picks, players, unsure) + same_as_moves(deals, known["moves"])
    if bad:
        raise Bad("\n".join(bad))
    for n, (d, items) in enumerate(deals, 1):
        d["deal_id"] = n
        for i in items:
            i["deal_id"] = n
    return {"draft_picks": picks, "roster_deals": [d for d, _ in deals], "roster_deal_items": [i for _, x in deals for i in x],
            "warnings": warn + players.notes + pick_warn + where_from(deals, picks, players) + thin(deals),
            "unverified": sorted(unsure, key=lambda u: (u["draft_year"], u["overall"] or 0, u["name"])),
            "skipped": sorted(skips, key=lambda s: (s["draft_year"], s["overall"]))}


def statements(rows):
    """세 표를 통째로 바꾸는 (문장, 바뀌어야 할 줄 수) 입니다. 지우는 문장은 줄 수를 세지 않습니다."""
    out = [("DELETE FROM `%s`" % t, None) for t in TABLES]
    for t, cols in TABLES.items():
        for i in range(0, len(rows[t]), CHUNK):
            part = rows[t][i:i + CHUNK]
            out.append(("INSERT INTO `%s` (%s) VALUES\n%s" % (
                t, ", ".join("`%s`" % c for c in cols),
                ",\n".join("(%s)" % ", ".join(sql_value(r[c]) for c in cols) for r in part)), len(part)))
    return out


def render_sql(rows):
    head = "-- 지명·이적 표 세 개를 통째로 바꿉니다. scripts/draftmoves/entry.py 가 만들었습니다(손으로 고치지 않습니다).\n\n"
    return head + "".join(s + ";\n\n" for s, _ in statements(rows))


def render_table(rows):
    out, picks = [], rows["draft_picks"]
    for y in sorted({r["draft_year"] for r in picks}):
        one = [r for r in picks if r["draft_year"] == y]
        out.append("%d 지명 %d명: 선수 표와 이은 선수 %d명, 입단하지 않은 선수 %d명, 넘겨받은 지명권 %d장, "
                   "마지막 전체 순위 %d, 1차 지명 %d명" % (
                       y, len(one), sum(r["player_id"] is not None for r in one), sum(not r["signed"] for r in one),
                       sum(r["from_team"] is not None for r in one), max((r["overall"] or 0 for r in one), default=0),
                       sum(r["kind"] == "1차" for r in one)))
    # 표에 줄이 없는 지명과 순위는 여기에서만 보이므로 하나씩 적습니다.
    out += ["%d 확인 못 한 지명: %s %s %s (%s)" % (u["draft_year"], "%d순위" % u["overall"] if u["overall"] else "1차",
                                             u["team"] or "구단 모름", u["name"], u["why"]) for u in rows["unverified"]]
    out += ["%d 비운 순위: %d순위 (%s)" % (s["draft_year"], s["overall"], s["why"]) for s in rows["skipped"]]
    count = collections.Counter((r["season"], r["kind"]) for r in rows["roster_deals"])
    out += ["%d %s %d건" % (k + (n,)) for k, n in sorted(count.items())]
    return "\n".join(out + ["!! 확인할 것: " + w for w in rows["warnings"]])


def load(folder=DATA):
    files = {p.name: json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder.glob("*.json"))}
    if not files:
        raise Bad("입력 파일이 없습니다: %s" % folder)
    return files


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--known", type=Path, default=HOME / "known.json")
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    try:
        rows = make_rows(load(a.data), json.loads(a.known.read_text(encoding="utf-8")))
    except Bad as e:
        raise SystemExit("멈춤. SQL 을 만들지 않았습니다.\n%s" % e)
    a.out.write_text(render_sql(rows), encoding="utf-8")
    print(render_table(rows))
    print("\nSQL: %s" % a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
