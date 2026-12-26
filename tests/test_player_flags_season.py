# -*- coding: utf-8 -*-
"""선수 분류(아시아쿼터)가 쓰는 시즌을 봅니다.

예전에는 player_info_scraper.py·player_registry_sync.py 가 각자 2026 을
박았습니다(2026-10-05 검토). 이제 player_flags.ASIA_QUOTA_BY_SEASON 의
가장 최근 시즌을 씁니다. 보유자는 KBO 공시라 계산할 수 없으므로 2027
공시가 나오면 표에 그 시즌만 더합니다.
"""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data_collection"))

import player_flags as pf  # noqa: E402

QUOTA = "55348"  # 2026 아시아쿼터(웰스)


def test_오늘은_2026_표를_씁니다():
    assert pf.LATEST_QUOTA_SEASON == 2026
    assert pf.classify_player(QUOTA, "호주") == pf.classify_player(QUOTA, "호주", 2026)
    assert pf.classify_player(QUOTA, "호주")[2] == "아시아쿼터"


def test_새_시즌을_표에_더하면_그_시즌을_씁니다(monkeypatch):
    table = dict(pf.ASIA_QUOTA_BY_SEASON)
    table[2027] = {"99999": {"name": "새선수", "nationality": "일본"}}
    monkeypatch.setattr(pf, "ASIA_QUOTA_BY_SEASON", table)
    monkeypatch.setattr(pf, "LATEST_QUOTA_SEASON", max(table))
    assert pf.classify_player("99999", "일본 고교")[2] == "아시아쿼터"
    # 2027 에 없는 2026 보유자는 외국인으로 돌아갑니다.
    assert pf.classify_player(QUOTA, "호주")[2] == "외국인"


def test_경력에_외국_학교만_적힌_외국인도_외국인입니다():
    for pid, career in (("53827", "Eide Luis Agusto Tursios Lima"), ("54529", "Dr. Felipe Guevara(고)"),
                        ("67559", "Indian river community(대)")):
        assert pf.classify_player(pid, career)[1:] == (1, "외국인")
        assert pf.classify_player(int(pid), career)[0] in pf.FOREIGN_COUNTRIES
    # 외국 대학을 나온 국내 선수는 그대로 국내입니다.
    assert pf.classify_player("51005", "Boise State(대)")[1] == 0


def test_외국에서_학교를_다닌_한국_선수는_국내입니다():
    # 여섯 명의 경력은 나라 이름으로 시작합니다. 번호로 바로잡지 않으면 외국인이 됩니다.
    for pid in ("68092", "68260", "62022", "63295", "79720", "63077"):
        assert pf.classify_player(pid, "일본 고교")[1] == 0
    assert pf.classify_player("99998", "일본 고교")[1] == 1


def test_부르는_곳이_시즌을_박지_않습니다():
    for name in ("player_info_scraper.py", "player_registry_sync.py"):
        src = (ROOT / "data_collection" / name).read_text(encoding="utf-8")
        assert "CLASSIFY_SEASON = pf.LATEST_QUOTA_SEASON" in src, name
