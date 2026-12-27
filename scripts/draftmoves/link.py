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


class Players:
    def __init__(self, known):
        self.by_id = {p["player_id"]: p for p in known["players"]}
        self.by_name = collections.defaultdict(list)
        for p in known["players"]:
            self.by_name[p["name"]].append(p)
        self.info = {i: draft_info(p) for i, p in self.by_id.items()}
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
        return None

    def moved(self, e, frm, season):
        """이적 선수의 번호입니다. 이름이 같은 선수가 여럿이면 그때 그 구단에서 뛴 선수를 고릅니다."""
        name = e["player"]
        if e.get("player_id") is not None:
            return self.given(e, name)
        same = self.by_name[name]
        if e.get("no_player_id"):
            if same:
                raise Bad("선수 표에 있는 이름입니다: %s" % describe(same))
            return None
        if not same:
            raise Bad("선수 표에 없는 이름입니다: %r (정말 없으면 no_player_id 를 true 로)" % name)
        if len(same) > 1:
            same = [p for p in same if frm in self.near(p["player_id"], season)]
            if len(same) != 1:
                raise Bad("이름이 같은 선수가 여럿입니다. player_id 를 적습니다: %s" % describe(self.by_name[name]))
        return same[0]["player_id"]

    def near(self, pid, season):
        """그 시즌과 바로 앞 시즌에 기록을 남긴 구단들입니다."""
        return self.teams[pid].get(season, set()) | self.teams[pid].get(season - 1, set())


def describe_school(players):
    return " / ".join("%s %s %s" % (p["player_id"], p.get("team") or "소속 없음", p.get("school") or "") for p in players)
