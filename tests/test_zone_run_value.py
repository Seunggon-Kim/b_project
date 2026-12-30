# -*- coding: utf-8 -*-
"""존 칸별 Run Value 표(zone_run_value, 2026-12-30)."""
import json
import re as regex
import shutil
import subprocess
from pathlib import Path

import pytest

from data_collection import pitch_value_calc as pv
from data_collection import swing_take
from data_collection import zone_run_value as m
from tests.test_pitch_value_calc import at, row

ROOT = Path(__file__).resolve().parent.parent
RE = {(0, 0, 0, 0): 0.5, (0, 0, 1, 0): 0.6}


def halves():
    h = [at(dict(row(1, ptype="직구", result="볼"), batter_ID=7, stands="양", throws="우"), 0.0, 2.5),   # 존 5 테이크, 타자 +0.1
         at(dict(row(2, balls=1, result="타격", ptype="커브", runs=1), batter_ID=7, stands="양", throws="우",
                 pa_result="안타"), 1.9, 2.5),                                                         # 존 14 컨택, 타자 +0.4
         dict(row(3, inning=2, ptype="직구"), batter_ID=7)]                                          # 위치 없음 → 뺌
    return [h[:2], h[2:]]


def test_칸과_손과_컨택별_합():
    out = {(r["role"], r["player_id"], r["side"], r["zone"]): r for r in m.aggregate(2024, halves(), dict(RE))}
    # 양타가 우투를 만나면 투수 줄은 좌타자(L), 타자 줄은 우투수(R)입니다.
    assert set(out) == {("P", 1, "L", 5), ("P", 1, "L", 14), ("B", 7, "R", 5), ("B", 7, "R", 14)}
    a, b = out[("B", 7, "R", 5)], out[("P", 1, "L", 14)]
    assert (a["n_sw"], a["n_tk"], a["n_ct"]) == (0, 1, 0) and a["rv_tk"] == pytest.approx(0.1)
    assert (b["n_sw"], b["n_tk"], b["n_ct"]) == (1, 0, 1)
    assert b["rv_sw"] == b["rv_ct"] == pytest.approx(-0.4)


def test_선수_합은_swing_take_와_같습니다():
    def total(rows):
        t = {}
        for r in rows:
            a = t.setdefault((r["role"], r["player_id"]), [0, 0, 0, 0])
            for i, k in enumerate(("n_sw", "rv_sw", "n_tk", "rv_tk")):
                a[i] += r[k]
        return t
    a, b = total(m.aggregate(2024, halves(), dict(RE))), total(swing_take.aggregate(2024, halves(), dict(RE)))
    assert a.keys() == b.keys()
    for k in a:
        assert a[k] == pytest.approx(b[k])


@pytest.mark.parametrize("stands, throws, p, b", [
    ("우", "우", "R", "R"), ("좌", "우", "L", "R"), ("양", "우", "L", "R"), ("양", "좌", "R", "L"),
    ("양", None, "", ""), (None, "좌", "", "L"), ("우", None, "R", "")])
def test_손을_모르면_빈_글자입니다(stands, throws, p, b):
    r = {"stands": stands, "throws": throws}
    assert (m.side_of("P", r), m.side_of("B", r)) == (p, b)


def test_13칸은_화면_규칙과_경계까지_같습니다():
    node = shutil.which("node")
    if not node:
        pytest.skip("node 가 없습니다")
    xs = [-2, -10 / 12, -0.8, -10 / 36, -0.27, -0.0, 0, 10 / 36, 0.28, 10 / 12, 0.84, 1.5]
    zs = [0.5, 1.5, 1.6, 2.1, 1.6 + 1.8 / 3, 2.2, 2.5, 3.4 - 1.8 / 3, 2.8, 2.9, 1.5 + 2 / 3, 3.5 - 2 / 3, 3.4, 3.5, 4]
    ps = [{"px": x, "pz": z, "sz_top": t, "sz_bot": b}
          for t, b in [(3.4, 1.6), (None, None), (1.5, 3.5), (3.27, 1.53)] for x in xs for z in zs]
    ps.append({"px": None, "pz": 2.5, "sz_top": 3.4, "sz_bot": 1.6})
    js = ("import('./dashboard_js/js/player-analytics/arsenal.js').then(() => { let s = ''; "
          "process.stdin.on('data', d => s += d).on('end', () => console.log(JSON.stringify("
          "JSON.parse(s).map(globalThis.PlayerAnalytics.arsenal.gameZone)))); })")
    got = subprocess.run([node, "-e", js], cwd=ROOT, input=json.dumps(ps), capture_output=True, text=True,
                         encoding="utf-8", check=True).stdout
    want = [pv.game_zone(p) for p in ps]
    assert json.loads(got) == want
    assert len(set(want)) == 14   # 13칸 + 위치 없음


def test_ddl_칸은_COLS_와_같습니다():
    for rel in ("migration/mysql/zone_run_value.sql", "migration/mysql/schema.sql"):
        ddl = (ROOT / rel).read_text(encoding="utf-8")
        body = ddl[ddl.index("CREATE TABLE `zone_run_value`"):].split(") ENGINE", 1)[0]
        assert tuple(regex.findall(r"^\s+`(\w+)`", body, regex.M)) == m.COLS
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c[0] for c in types["zone_run_value"]["columns"]) == m.COLS
