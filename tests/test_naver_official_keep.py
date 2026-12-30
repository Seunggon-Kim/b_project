# -*- coding: utf-8 -*-
"""공식 기록을 다시 쓸 때 채워 둔 투수 칸이 비지 않는지 봅니다(2026-12-30). 기록은 지어낸 값입니다."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "data_collection"))

import naver_official_stats as no  # noqa: E402


def row(**kw):
    r = dict.fromkeys(no.PITCHER_COLUMNS)
    r.update({"player_id": 1, "season": 2026, "games": 10, "innings_pitched": "10 2/3", "hits": 9, "home_run": 1,
              "base_on_balls": 4, "hit_by_pitch": 1, "strikeout": 12, "run": 5, "earned_run": 4})
    r.update(kw)
    return r


class FakeSink:
    """부른 순서를 남기고, 지운 뒤에는 옛 줄을 주지 않습니다."""

    def __init__(self, old):
        self.old, self.calls, self.rows = old, [], {}

    def query(self, sql, params=None):
        self.calls.append("query")
        return [dict(r) for r in self.old if r["season"] == params[0]]

    def execute(self, sql, params=None):
        self.calls.append("delete")
        if "pitcher" in sql:
            self.old = []

    def insert(self, table, columns, rows):
        self.calls.append("insert")
        self.rows[table] = [dict(r) for r in rows]

    def refresh_count(self, table):
        pass


def saved(old, new):
    sink = FakeSink(old)
    no.write(sink, 2026, [], new)
    assert sink.calls.index("query") < sink.calls.index("delete")
    return sink.rows["kbo_official_pitcher_stats"]


def test_blank_cell_keeps_old_value_when_games_are_the_same():
    got = saved([row(double=3, intentional_base_on_balls=0, slugging_percentage=0.4)], [row()])[0]
    assert (got["double"], got["intentional_base_on_balls"], got["slugging_percentage"]) == (3, 0, 0.4)


def test_new_value_wins_over_old():
    assert saved([row(double=3)], [row(double=2)])[0]["double"] == 2


def test_pitched_since_then_drops_old_value():
    for change in ({"games": 11}, {"innings_pitched": "11"}, {"hits": 10}, {"run": 6}):
        assert saved([row(double=3)], [row(**change)])[0]["double"] is None, change


def test_innings_written_differently_are_the_same():
    assert saved([row(innings_pitched="1/3", double=3)], [row(innings_pitched="0 1/3")])[0]["double"] == 3


def test_other_players_and_hidden_columns_are_not_kept():
    got = saved([row(double=3, blown_save=2, ground_outs=7)], [row(), row(player_id=2)])
    assert got[0]["blown_save"] is None and got[0]["ground_outs"] is None
    assert got[1]["double"] is None


def test_keep_columns_exist_and_are_not_base_columns():
    keep = set(no.KEEP_PITCHER_COLUMNS)
    assert len(keep) == 16 and keep <= set(no.PITCHER_COLUMNS)
    assert not keep & no.BASE_COLUMNS["pitcher"] and not keep & set(no.NEVER["pitcher"])
