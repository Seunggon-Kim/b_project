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
MONEY_KEYS = (("total", "총액"), ("bonus", "계약금"), ("salary", "연봉"), ("option", "옵션"), ("guaranteed", "보장액"))
CONTRACT_COLS = ("contract_id", "player_id", "player_name", "contract_type", "signed_team", "announced",
                 "first_season", "last_season", "years", "total_manwon", "bonus_manwon", "salary_manwon",
                 "option_max_manwon", "option_years", "salary_years", "guaranteed_manwon", "voided", "note",
                 "source_title", "source_url", "source_date")
MOVE_COLS = ("move_id", "player_id", "player_name", "position", "from_team", "to_team", "move_type", "season",
             "announced", "note", "source_title", "source_url", "source_date")
KEYS = {
    "contract": {"kind", "name", "player_id", "no_player_id", "team", "type", "announced", "first_season", "years",
                 "plus_years", "total", "bonus", "salary", "option", "guaranteed", "salary_years", "computed",
                 "evidence", "source", "note"},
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


def salary_years(e, years, plus, v):
    """연봉 총액이 걸친 기간입니다. +N년 총액이 세 금액의 합과 같으면 연봉도 전체 기간의 금액으로 봅니다(evan 2026-12-30)."""
    if e.get("salary_years") is not None:
        n = need_int(e, "salary_years", years, years + plus)
        return n if n != years else None
    if not plus or v["guaranteed"] is not None:
        return None
    if v["salary"] is None:
        raise Bad("연봉 총액을 모르는 %d+%d년 계약입니다. 총액이 걸친 기간을 salary_years 에 적습니다" % (years, plus))
    return years + plus if v["total"] == (v["bonus"] or 0) + v["salary"] + (v["option"] or 0) else None


def contract_row(e, known, cid):
    pid, _ = resolve(e, known)
    announced = need_date(e, "announced")
    year = int(announced[:4])
    # 계약이 끝나기 전에 맺은 연장 계약은 지금 계약이 끝난 바로 다음 해부터 시작합니다. 그 밖의 먼 해는 잘못 적은 것으로 봅니다.
    ends = [c["last_season"] for c in known["contracts"]
            if not c["voided"] and same_player(c, {"player_id": pid, "player_name": e["name"]})]
    after = max(ends, default=year) + 1
    first = after if e.get("first_season") == after > year else need_int(e, "first_season", year, year + 1)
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
    if v["guaranteed"] is not None and (v["salary"] is not None or v["guaranteed"] + (v["option"] or 0) > v["total"]):
        raise Bad("보장액은 연봉 총액을 모를 때만 적고, 옵션을 더해 총액을 넘지 않아야 합니다")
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
           "salary_years": salary_years(e, years, plus, v), "guaranteed_manwon": v["guaranteed"],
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
                row = contract_row(e, dict(known, contracts=contracts), max((c["contract_id"] for c in contracts), default=0) + 1)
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
                    (" (옵션 %d년으로 나눔)" % r["option_years"] if r["option_years"] else "")
                    + (" (연봉 %d년으로 나눔)" % r["salary_years"] if r["salary_years"] else "")
                    + (" (보장액 %s)" % eok(r["guaranteed_manwon"]) if r["guaranteed_manwon"] is not None else "")),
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
