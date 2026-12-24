# -*- coding: utf-8 -*-
"""이닝 칸도 문자중계도 없는 경기의 희생타(naver_box_stats.GAP_SACS)와 리그 wOBA 분모.

2017-09-23 삼성·한화 한 경기 때문에 타자 28명의 2017 타석·희생번트·희생플라이가 비었고,
wRC+ 의 리그 평균 wOBA 는 그 28명의 안타만 세고 타석은 빼서 .413(실제 .353)이 되었습니다.
"""
import collections
import gzip
import json
import re
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data_collection"))

import naver_box_stats as nbx  # noqa: E402
import naver_official_stats as no  # noqa: E402

GID = "20170101AABB02017"


def box_file(tmp_path, gid=GID):
    def b(code, name, ab, bb, hit, inn1=""):
        return {"playerCode": code, "name": name, "ab": ab, "bb": bb, "hit": hit, "inn1": inn1}
    d = {"battersBoxscore": {"away": [b("1", "가나다", 4, 0, 2), b("2", "라마바", 3, 1, 1)], "home": []},
         "pitchersBoxscore": {"away": [], "home": []}, "etcRecords": [], "pitchingResult": []}
    f = tmp_path / (gid + ".json.gz")
    with gzip.open(f, "wt", encoding="utf-8") as fh:
        json.dump(d, fh, ensure_ascii=False)
    return f


def nv(**kw):
    return dict({"at_bat": 4, "single": 2, "base_on_balls": 0, "hit_by_pitch": 0, "strikeout": 0,
                 "on_base_percentage": 0.4, "slugging_percentage": 0.5}, **kw)


def extra(row, box):
    return no.batter_extra(row, box, collections.Counter(), False, 0, 0)


def test_희생타를_아는_빈_경기는_타석과_희생타를_채웁니다(tmp_path, monkeypatch):
    monkeypatch.setattr(nbx, "GAP_SACS", {GID: {1: ("sf",)}})
    bat, _, _ = nbx.season([box_file(tmp_path)])
    one = extra(nv(), bat[1])
    assert (one["plate_appearance"], one["sacrifice_fly"], one["sacrifice_bunts"]) == (5, 1, 0)
    # 희생타가 없던 선수도 '0 개인 것을 안다'로 봅니다.
    two = extra(nv(at_bat=3, single=1, base_on_balls=1), bat[2])
    assert (two["plate_appearance"], two["sacrifice_fly"], two["sacrifice_bunts"]) == (4, 0, 0)


def test_알_수_없는_칸은_계속_비웁니다(tmp_path, monkeypatch):
    monkeypatch.setattr(nbx, "GAP_SACS", {GID: {1: ("sf",)}})
    bat, _, _ = nbx.season([box_file(tmp_path)])
    out = extra(nv(), bat[1])
    for c in ("intentional_base_on_balls", "ground_into_double_play", "ground_outs", "air_outs",
              "go_ao", "extended_runs"):
        assert out[c] is None, c


def test_희생타를_모르는_빈_경기가_하나라도_있으면_비웁니다(tmp_path, monkeypatch):
    monkeypatch.setattr(nbx, "GAP_SACS", {GID: {1: ("sf",)}})
    files = [box_file(tmp_path), box_file(tmp_path, "20170102AABB02017")]
    bat, _, _ = nbx.season(files)
    out = extra(nv(at_bat=8, single=4), bat[1])
    assert out["plate_appearance"] is None and out["sacrifice_fly"] is None


def test_실제로_푼_경기는_희생타_다섯_개입니다():
    got = nbx.GAP_SACS["20170923SSHH02017"]
    assert sorted(t for v in got.values() for t in v) == ["sf", "sh", "sh", "sh", "sh"]


def test_리그_wOBA_는_희생플라이가_빈_줄을_분자에서도_뺍니다():
    src = (ROOT / "park_factors" / "build_wrc_plus.py").read_text(encoding="utf-8")
    sql = re.search(r'LGW=\{\}\s*for r in cur\.execute\("""(.*?)"""\)', src, re.S).group(1)
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    cols = ("season", "at_bat", "single", "double", "triple", "home_run", "base_on_balls",
            "hit_by_pitch", "sacrifice_fly")
    con.execute("CREATE TABLE kbo_official_batter_stats (%s)" % ",".join(cols))
    con.executemany("INSERT INTO kbo_official_batter_stats VALUES (?,?,?,?,?,?,?,?,?)", [
        (2017, 400, 120, 20, 2, 10, 40, 5, 5),
        (2017, 500, 170, 30, 3, 25, 60, 6, None)])
    r = con.execute(sql).fetchone()
    assert (r["hr"], r["bb"], r["den"]) == (10, 40, 450)


class FakeSink:
    def __init__(self, hit=1):
        self.hit, self.calls = hit, []

    def execute(self, sql, params=None):
        self.calls.append((sql, params))
        return self.hit


def test_채우기_스크립트는_빈_줄만_고치고_줄_수가_다르면_되돌립니다():
    import pytest
    sys.path.insert(0, str(ROOT / "migration"))
    import fill_2017_gap_batters as fg
    todo = [(i, "가나다", {"plate_appearance": 5, "sacrifice_bunts": 1, "sacrifice_fly": 0})
            for i in range(fg.EXPECTED)]
    s = FakeSink()
    assert fg.write(s, todo) == fg.EXPECTED
    assert all("plate_appearance IS NULL" in q for q, _ in s.calls)
    assert s.calls[0][1] == (5, 1, 0, 2017, 0)
    with pytest.raises(RuntimeError):
        fg.write(FakeSink(hit=0), todo)
