# -*- coding: utf-8 -*-
"""지명자와 이적 선수를 선수 표(players)의 번호와 잇습니다. DB 를 읽지 않습니다.

하나로 정해지지 않으면 고르지 않고 Bad 로 알립니다. 입력에 player_id 를 적으면 그 번호를 쓰고,
이름을 바꾼 선수는 now_name 에 선수 표의 지금 이름을 함께 적습니다.
"""
import collections
import re

from scripts.contracts.entry import Bad, describe

OLD_NAMES = {"SK": "SSG", "넥센": "키움"}
YEAR_TEAM = re.compile(r"^(\d\d)(.+)$")
ORDER = re.compile(r"^(\d+)라운드 (\d+)순위$")
FIRST = re.compile(r"^\d+ \S+ 1차$")


def draft_info(p):
    """선수 표의 지명 정보를 (연도, 구단, 라운드, 순위)로 바꿉니다. 지명이 아니면 None, 1차 지명은 라운드와 순위가 None 입니다."""
    year, order = YEAR_TEAM.match(p.get("draft_year") or ""), p.get("draft_order") or ""
    m = ORDER.match(order)
    if not year or not (m or FIRST.match(order)):
        return None
    team = OLD_NAMES.get(year.group(2), year.group(2))
    return (2000 + int(year.group(1)), team) + ((int(m.group(1)), int(m.group(2))) if m else (None, None))


def school(text):
    text = re.sub(r"\s+", "", text or "")
    return text.replace("고등학교", "고").replace("대학교", "대")


def entry_digits(year):
    """입단 연도가 year 인 선수 번호의 앞 두 자리입니다. 2018, 2019 는 6, 2020 부터는 5 뒤에 연도 끝자리가 옵니다."""
    return ("6" if year < 2020 else "5") + str(year % 10)


class Players:
    def __init__(self, known):
        self.by_id = {p["player_id"]: p for p in known["players"]}
        self.by_name = collections.defaultdict(list)
        for p in known["players"]:
            self.by_name[p["name"]].append(p)
        self.info = {i: draft_info(p) for i, p in self.by_id.items()}
        self.notes = []                                               # 멈추지 않고 알리기만 할 글
        self.teams = collections.defaultdict(dict)                    # 선수 → {시즌: 구단들}
        for season, pid, team, _ in known["war"]:
            self.teams[pid].setdefault(season, set()).add(team)

    def given(self, e, name):
        """입력에 적힌 번호를 이름과 맞춰 봅니다."""
        p = self.by_id.get(e["player_id"])
        if p is None or p["name"] != e.get("now_name", name):
            raise Bad("번호 %r 의 이름은 %r 입니다. 이름을 바꾼 선수면 now_name 을 적습니다"
                      % (e["player_id"], p and p["name"]))
        return p["player_id"]

    def pick(self, e, year, team, rnd, overall):
        """지명자의 번호입니다. 선수 표에 없으면 None 입니다."""
        want = (year, team, rnd, overall)
        if e.get("player_id") is not None:
            pid = self.given(e, e["name"])
            if self.info[pid] and self.info[pid] != want and e.get("signed", True) and not e.get("note"):
                raise Bad("선수 표의 지명 정보 %s 와 다릅니다. 기사를 다시 보고 까닭을 note 에 적습니다" % (self.info[pid],))
            if self.info[pid] and self.info[pid] != want and e.get("signed", True):
                self.notes.append("%s %s: 선수 표의 지명 정보 %s 와 입력 %s 가 다른데 note 가 있어 넘어갑니다"
                                  % (pid, e["name"], self.info[pid], want))
            return pid
        if e.get("no_player_id") or not e.get("signed", True):
            return None
        same = self.by_name[e["name"]]
        exact = [p for p in same if self.info[p["player_id"]] == want]
        if len(exact) == 1:
            return exact[0]["player_id"]
        near = [p for p in same if (self.info[p["player_id"]] or ())[:2] == (year, team)]
        if near:
            raise Bad("선수 표의 지명 정보와 라운드나 순위가 다릅니다: %s" % (self.info[near[0]["player_id"]],))
        blank = [p for p in same if not p.get("draft_year")]
        match = [p for p in blank if school(p.get("school")) and school(p["school"]) == school(e.get("school"))]
        if len(blank) == 1 and match:
            return match[0]["player_id"]
        if blank:
            raise Bad("이름이 같은 선수가 있습니다. player_id 나 no_player_id 를 적습니다: %s" % describe_school(blank))
        self.maybe(e, year)
        return None

    def maybe(self, e, year):
        """번호 없이 남는 입단 선수가 선수 표의 누구일 수도 있으면 알립니다."""
        name, mine = e["name"], school(e.get("school"))
        if not mine:
            return
        found = []
        for i, p in self.by_id.items():
            if school(p.get("school")) != mine:
                continue
            if p["name"] == name:                                     # 육성선수, 자유선발처럼 지명이 아닌 글
                hit = p.get("draft_year") and not self.info[i]
            else:                                                     # 이름을 바꿨을 수 있음
                hit = not p.get("draft_year") and len(str(i)) == 5 and str(i)[:2] == entry_digits(year)
            if hit:
                found.append("%s %s %s" % (i, p["name"], p["school"]))
        if found:
            self.notes.append("%d 지명 %s: 선수 표의 이 선수일 수 있습니다. player_id 나 no_player_id 를 적습니다: %s"
                              % (year, name, " / ".join(found)))

    def moved(self, e, frm, season):
        """이적 선수의 번호입니다. 이름이 같은 선수가 여럿이면 고르지 않고 후보를 모두 알립니다."""
        name = e["player"]
        if e.get("player_id") is not None:
            return self.given(e, name)
        same = self.by_name[name]
        why = e.get("no_player_id")
        if why not in (None, False):                              # 빈 글도 적은 것으로 보고 까닭을 묻습니다
            if same and not (isinstance(why, str) and why.strip()):
                raise Bad("선수 표에 있는 이름입니다. 다른 사람이면 no_player_id 에 까닭을 적습니다: %s" % describe(same))
            return None
        if not same:
            raise Bad("선수 표에 없는 이름입니다: %r (정말 없으면 no_player_id 를 true 로)" % name)
        if len(same) > 1:
            marked = (describe([p]) + (" (그때 %s 기록 있음)" % frm if frm in self.near(p["player_id"], season) else "")
                      for p in same)
            raise Bad("이름이 같은 선수가 여럿입니다. player_id 를 적습니다: %s" % " / ".join(marked))
        return same[0]["player_id"]

    def near(self, pid, season):
        """그 시즌과 바로 앞 시즌에 기록을 남긴 구단들입니다."""
        return self.teams[pid].get(season, set()) | self.teams[pid].get(season - 1, set())


def describe_school(players):
    return " / ".join("%s %s %s" % (p["player_id"], p.get("team") or "소속 없음", p.get("school") or "") for p in players)
