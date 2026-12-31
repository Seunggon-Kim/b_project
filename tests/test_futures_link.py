# -*- coding: utf-8 -*-
"""퓨처스 시즌과 이듬해 1군 시즌을 잇는 계산입니다(2026-12-31). 기록은 지어낸 것입니다."""
import json
import re
from pathlib import Path

import pytest

from data_collection import futures_link as fl
from data_collection import futures_link_calc as fc

ROOT = Path(__file__).resolve().parent.parent


def bat(pid, season, pa=200, so=40, **kw):
    return dict(dict(player_id=pid, season=season, PA=pa, AB=pa - 20, H=50, D2=10, D3=0, HR=5, BB=15, HBP=5, SO=so), **kw)


def pit(pid, season, ip="50", tbf=200, so=40, **kw):
    return dict(dict(player_id=pid, season=season, IP=ip, TBF=tbf, H=50, BB=15, HBP=5, SO=so, ER=20), **kw)


def test_이닝_글자를_아웃으로_바꿉니다():
    assert [fc.outs(s) for s in ("14 2/3", "1/3", "90", "", None)] == [44, 1, 270, None, None]


def test_이름이_아니라_ID_로_다음_해를_잇습니다():
    fut = [bat(1, 2020, name="옛이름"), bat(2, 2020, name="같은이름"), bat(3, 2020)]
    top = [bat(1, 2021, name="새이름"), bat(9, 2021, name="같은이름"), bat(3, 2020), bat(3, 2022)]
    got = fc.pairs("bat", fut, top, 50, 50)
    assert [(r["player_id"], r["season"]) for r in got] == [(1, 2020)]      # 개명은 이어지고 동명이인·같은 해·두 해 뒤는 아닙니다


def test_최소_기준은_양쪽에_모두_걸립니다():
    fut = [bat(1, 2020, pa=99), bat(2, 2020, pa=100), bat(3, 2020, pa=100)]
    top = [bat(1, 2021), bat(2, 2021, pa=99), bat(3, 2021, pa=100)]
    assert [r["player_id"] for r in fc.pairs("bat", fut, top, 100, 100)] == [3]
    fut, top = [pit(1, 2020, ip="29 2/3"), pit(2, 2020, ip="30")], [pit(1, 2021), pit(2, 2021)]
    got = fc.pairs("pit", fut, top, 30, 30)
    assert [(r["player_id"], r["size_f"]) for r in got] == [(2, 90)]        # 투수 크기는 아웃 수입니다


def test_같은_해_두_줄은_합칩니다():
    """2019년 경찰에서 전역한 선수는 원소속 구단 줄이 따로 있습니다."""
    two = fc.merge_seasons("bat", [bat(1, 2019, pa=60, so=10), bat(1, 2019, pa=40, so=20)])
    assert len(two) == 1 and (two[0]["PA"], two[0]["SO"]) == (100, 30)
    p = fc.merge_seasons("pit", [pit(1, 2019, ip="10 1/3", tbf=50), pit(1, 2019, ip="20 2/3", tbf=90)])
    assert (p[0]["OUTS"], p[0]["TBF"]) == (93, 140)


def test_한_줄이라도_TBF_가_비면_합친_TBF_도_비웁니다():
    """한 줄의 TBF 만으로 두 줄의 삼진을 나눠 K% 가 216% 로 나온 적이 있습니다."""
    rows = [pit(1, 2019, ip="60", tbf=None, so=60), pit(1, 2019, ip="8", tbf=30, so=5), pit(2, 2019)]
    assert fc.merge_seasons("pit", rows)[0]["TBF"] is None
    r = fc.rates("pit", fc.merge_seasons("pit", rows)[0])
    assert r["k"] is None and r["bb"] is None and r["era"] is not None
    got = fc.pairs("pit", rows, [pit(1, 2020), pit(2, 2020)], 20, 20)
    assert [x["k_f"] is None for x in got] == [True, False]                 # 쌍은 남고 K%·BB% 만 빕니다
    assert all(x["era_f"] is not None for x in got)


def test_투수_비율은_실제_상대_타자_수로_나눕니다():
    r = fc.rates("pit", fc.merge_seasons("pit", [pit(1, 2020, ip="50", tbf=200, so=40, BB=15, H=50, ER=20)])[0])
    assert (r["k"], r["bb"], r["era"]) == (20.0, 7.5, 3.6)


def test_타자_지표():
    r = fc.rates("bat", fc.merge_seasons("bat", [bat(1, 2020)])[0])
    assert (r["k"], r["bb"]) == (20.0, 7.5)
    assert r["iso"] == pytest.approx(25 / 180)
    assert r["ops"] == pytest.approx(70 / 200 + 50 / 180 + 25 / 180)        # 출루율은 (안타+볼넷+사구)/타석


def test_값은_그해_리그_평균과의_차이이고_평균은_타석으로_가중합니다():
    fut = [bat(1, 2020, pa=100, so=30), bat(2, 2020, pa=300, so=30), bat(3, 2021, pa=100, so=90)]
    top = [bat(1, 2021, pa=100, so=20), bat(2, 2021, pa=100, so=10)]
    got = {r["player_id"]: r for r in fc.pairs("bat", fut, top, 50, 50)}
    assert got[1]["k_f"] == pytest.approx(30 - 15)                          # 리그 60/400 = 15%
    assert got[2]["k_f"] == pytest.approx(10 - 15)
    assert got[1]["k_m"] == pytest.approx(20 - 15)


def test_상관계수와_기울기():
    r = fc.regression([(0, 1), (1, 3), (2, 5)])
    assert (r["n"], r["r"], r["slope"]) == (3, pytest.approx(1), pytest.approx(2))


# 화면(dashboard_js/js/article/futures-link.js)과 같은 자료, 같은 답입니다. test/futures_link_article.test.js 가 같은 숫자를 봅니다.
SAMPLE = [(1, 0.0, 1.0), (1, 1.0, 0.5), (2, 2.0, 2.5), (3, 3.0, 2.0), (4, 4.0, 5.0), (5, 5.0, 3.0), (6, -1.0, 0.0)]


def test_구간은_선수_단위로_다시_뽑고_몇_번_돌려도_같습니다():
    a, b = fc.interval(SAMPLE)
    assert (round(a, 4), round(b, 4)) == tuple(json.loads((ROOT / "test/fixtures/futures_link_interval.json").read_text())["interval"])
    assert (a, b) == fc.interval(list(reversed(SAMPLE)))                    # 줄 차례가 바뀌어도 같습니다
    assert a < fc.regression([s[1:] for s in SAMPLE])["r"] < b


def test_요약은_비교값과_이듬해_기준을_채운_비율을_냅니다():
    fut = [bat(i, 2020, so=20 + 5 * i, BB=10 + i, HR=i) for i in range(1, 7)] + [bat(1, 2026)]
    top = [bat(i, y, so=20 + 5 * i, BB=10 + i, HR=i) for i in range(1, 5) for y in (2021, 2022)]
    s = fc.role_summary("bat", fut, top)
    assert s["pairs"] == 4 and s["players"] == 4
    assert sum(n for n, _ in s["groups"]) == 6 and "k_ops" in s
    assert (s["reached"], s["eligible"]) == (4, 6)                          # 2026년 퓨처스는 이듬해가 없어 뺍니다
    assert s["metrics"]["k"]["r"] == pytest.approx(1) and s["metrics"]["k"]["base_r"] == pytest.approx(1)


def test_이닝으로_어림한_상대_타자_수의_오차():
    rows = [pit(1, 2020, ip="50", tbf=200), pit(2, 2020, ip="19", tbf=50), pit(3, 2020, tbf=None)]     # 20이닝 이상만
    e = fc.tbf_estimate_error(rows)
    assert (e["n"], e["over_pct"]) == (1, pytest.approx(10.0))              # 150 + 50 + 15 + 5 = 220
    assert e["k_diff"] == pytest.approx(100 * 40 / 220 - 20)


def test_질의가_읽는_칸이_표에_있습니다():
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    for table, sql in fl.READS.values():
        body = re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, schema, re.S).group(1)
        for c in re.findall(r"`(\w+)` AS", sql):
            assert "`%s`" % c in body, (table, c)


def test_파일은_구분마다_필요한_칸만_넷째_자리까지_둡니다():
    names = [(1, "옛이름"), (2, "나"), (1, "새이름"), (9, "다른선수")]
    b = fl.pair_file("bat", fc.pairs("bat", [bat(2, 2020, so=50), bat(1, 2020)], [bat(1, 2021), bat(2, 2021, so=77)], 50, 50), names)
    assert b["cols"] == ["player_id", "season", "size_f", "size_m", "k_f", "k_m", "bb_f", "bb_m", "iso_f", "iso_m", "ops_f", "ops_m"]
    assert b["rows"][0][:5] == [1, 2020, 200, 200, -2.5] and b["rows"][1][0] == 2
    assert b["names"] == {"1": "새이름", "2": "나"}
    p = fl.pair_file("pit", fc.pairs("pit", [pit(1, 2020, tbf=None)], [pit(1, 2021)], 20, 20), [])
    r = dict(zip(p["cols"], p["rows"][0]))
    assert r["k_f"] is None and r["era_f"] == 0 and r["size_f"] == 150 and "iso_f" not in r


def test_기록_변화는_같은_선수의_실제_값_평균입니다():
    fut = [bat(1, 2020, so=20), bat(2, 2020, so=40), bat(3, 2020, so=60)]
    top = [bat(1, 2021, so=40), bat(2, 2021, so=60), bat(3, 2021, so=50), bat(3, 2020, pa=10)]
    c = fc.change("bat", fut, top, fc.pairs("bat", fut, top, 100, 100))["k"]
    assert (c["n"], c["f"], c["m"], c["lower"]) == (3, 20.0, 25.0, 1)        # 리그 평균을 빼지 않은 값입니다


def test_투수_기록_변화는_상대_타자_수를_모르는_쌍을_뺍니다():
    fut, top = [pit(1, 2020, tbf=None), pit(2, 2020), pit(3, 2020)], [pit(i, 2021) for i in (1, 2, 3)]
    c = fc.change("pit", fut, top, fc.pairs("pit", fut, top, 30, 30))
    assert (c["k"]["n"], c["era"]["n"]) == (2, 3)


def test_성적_묶음은_좋은_순서로_다섯_등분하고_이듬해_기준을_채운_수를_셉니다():
    ops = {(i, 2020): dict(ops=i / 100) for i in range(1, 13)}
    assert fc.groups("bat", ops, {(i, 2020) for i in (12, 11, 10, 5)}) == [[3, 3], [3, 0], [2, 1], [2, 0], [2, 0]]
    era = {(i, 2020): dict(era=i) for i in range(1, 6)}                     # 투수는 평균자책점이 낮은 쪽이 위입니다
    assert fc.groups("pit", era, {(1, 2020), (2, 2020)}) == [[1, 1], [1, 1], [1, 0], [1, 0], [1, 0]]


def test_글의_요약_파일이_같은_모양입니다():
    s = json.loads(fl.SUMMARY.read_text(encoding="utf-8"))
    # 반올림을 두 번 하면 0.50496 이 0.51 로 보입니다. 그래서 여섯째 자리까지 둡니다.
    assert round(s["bat"]["metrics"]["iso"]["r"], 2) == 0.50
    assert set(s) == {"bat", "pit"}
    assert set(s["bat"]["metrics"]) == {"k", "iso", "bb", "ops"} and set(s["pit"]["metrics"]) == {"bb", "k", "era"}
    for role in ("bat", "pit"):
        g = s[role]["groups"]
        assert (sum(n for n, _ in g), sum(k for _, k in g)) == (s[role]["eligible"], s[role]["reached"])
        assert {k: c["n"] for k, c in s[role]["change"].items()} == {k: m["n"] for k, m in s[role]["metrics"].items()}
    assert abs(s["bat"]["k_ops"]) < 0.1
