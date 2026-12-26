# -*- coding: utf-8 -*-
"""예측 표(wRC+, 타석·WAR)와 병역 표가 주간 작업과 등록 파일에 바르게 이어졌는지 봅니다(2026-12-25)."""
import json
import re
from pathlib import Path

import pytest

from forecast import build_depth as bd
from forecast import build_war_forecast as bw
from forecast import build_wrc_forecast as b
from migration import sqlite_to_d1
from migration.mysql import mysql_to_sqlite, sqlite_to_bigquery
from scripts.military import entry

ROOT = Path(__file__).resolve().parent.parent
TABLES = {"batter_wrc_forecast": ("wrc_forecast.sql", b.COLS), "player_military": ("wrc_forecast.sql", entry.COLS),
          "batter_war_forecast": ("war_forecast.sql", bw.KINDS["bat"].cols),
          "pitcher_war_forecast": ("pitcher_war_forecast.sql", bw.KINDS["pit"].cols),
          "depth_usage_season": ("depth_chart.sql", bd.COLS[bd.USAGE]), "foreign_war_forecast": ("depth_chart.sql", bd.COLS[bd.FOREIGN]),
          "depth_roster": ("depth_roster.sql", ("roster_id", "season", "kind", "player_id", "player_name", "team_id", "quota", "is_new", "pos",
                                                "source_title", "source_url", "source_date"))}


def step(name):
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    return next(s for s in text.split("\n      - ") if s.startswith("name: " + name + "\n"))


@pytest.mark.parametrize("table", TABLES)
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table):
    file, cols = TABLES[table]
    ddl = (ROOT / "migration/mysql" / file).read_text(encoding="utf-8")
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = lambda text: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, text, re.S).group(1)  # noqa: E731
    assert body(ddl) == body(schema)
    assert tuple(re.findall(r"^  `(\w+)`", body(ddl), re.M)) == cols
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[table]["columns"]) == cols
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][table]["columns"]) == cols


def test_예측은_올리고_병역은_올리지_않습니다():
    assert {"batter_wrc_forecast", "batter_war_forecast", "pitcher_war_forecast"} <= set(sqlite_to_d1.DERIVED_TABLES)
    # 2군 기록은 투수의 복무 시즌을 찾느라 내려받기만 합니다.
    assert not {"player_military", "futures_season_stats"} & set(sqlite_to_d1.DERIVED_TABLES)


def test_예측에_쓰는_표를_내려받습니다():
    pull = set(mysql_to_sqlite.PIPELINE_TABLES)
    assert {"players", "player_military", "player_moves", "wrc_plus_comparison", "kbo_official_batter_stats",
            "kbo_official_pitcher_stats", "futures_season_stats"} <= pull
    # 예측 표를 내려받으면, 계산이 실패한 주에 옛 값을 다시 올립니다.
    assert not {"batter_wrc_forecast", "batter_war_forecast", "pitcher_war_forecast"} & pull
    # 투수 WAR 과 상수도 이번 실행의 WAR 단계가 만든 것만 씁니다.
    assert not {"pitcher_war_season", "war_constants"} & pull


def test_뎁스차트_표는_올리기만_하고_내려받지_않습니다():
    tables = {bd.USAGE, bd.FOREIGN}
    assert tables <= set(sqlite_to_d1.DERIVED_TABLES) and not tables & set(mysql_to_sqlite.PIPELINE_TABLES)
    # 명단은 손으로 넣으므로 주간 작업이 건드리지 않습니다.
    assert "depth_roster" not in sqlite_to_d1.DERIVED_TABLES


def test_뎁스차트_계산이_실패해도_다른_결과는_올리고_실행은_빨갛게_끝냅니다():
    run, judge = step("뎁스차트 계산"), step("뎁스차트 판정")
    assert "if: steps.war.outcome == 'success'" in run and "continue-on-error: true" in run
    assert "python forecast/build_depth.py --write" in run
    assert "steps.depth.outcome == 'failure'" in judge and "exit 1" in judge
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    assert text.index("타석·WAR 예측 계산\n") < text.index("뎁스차트 계산\n") < text.index("결과 표 적재\n")


def test_병역_표는_빅쿼리에_복사하지_않습니다():
    copy, skipped = sqlite_to_bigquery.plan({"player_military": [], "teams": []}, {"player_military"})
    assert [t for t, _ in copy] == ["teams"] and [t for t, _ in skipped] == ["player_military"]


def test_예측이_실패해도_다른_결과는_올리고_실행은_빨갛게_끝냅니다():
    run, push, judge = step("wRC+ 예측 계산"), step("결과 표 적재"), step("예측 판정")
    assert "steps.re24.outcome == 'success'" in run and "continue-on-error: true" in run
    assert "python forecast/build_wrc_forecast.py --write" in run
    assert "if: steps.re24.outcome == 'success'" in push and "forecast" not in push
    assert "steps.forecast.outcome == 'failure'" in judge and "exit 1" in judge
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    assert text.index("wRC+ 예측 계산") < text.index("결과 표 적재\n")


def test_타석_WAR_예측은_이번에_계산한_WAR_이_있을_때만_돕니다():
    run, judge = step("타석·WAR 예측 계산"), step("타석·WAR 예측 판정")
    assert "if: steps.war.outcome == 'success'" in run and "continue-on-error: true" in run
    assert "python forecast/build_war_forecast.py --write" in run
    assert "steps.war_forecast.outcome == 'failure'" in judge and "exit 1" in judge
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    assert text.index("name: WAR 계산\n") < text.index("타석·WAR 예측 계산\n") < text.index("결과 표 적재\n")
    assert {"play_by_play", "games"} <= set(mysql_to_sqlite.PIPELINE_TABLES)


def test_병역_입력_파일이_저장소에_없습니다():
    """입력 JSON 과 SQL 은 PC(~/.bstats/military/)에만 둡니다."""
    assert {p.name for p in (ROOT / "scripts/military").iterdir() if p.is_file()} == {"__init__.py", "entry.py"}
    for p in (ROOT / "migration/mysql").glob("*.sql"):
        assert "INSERT INTO `player_military`" not in p.read_text(encoding="utf-8"), p.name
