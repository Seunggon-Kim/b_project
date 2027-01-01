# -*- coding: utf-8 -*-
"""'구종별 성적' 화면이 읽는 dashboard_js/data/pitch_splits/ 의 파일을 만듭니다(2027-01-01).

요인 통계의 '구종별 성적' 탭과 선수 분석의 '구종별 성적' 카드가 읽습니다.
빅쿼리 사본(bstats-kbo.bstats, 매주 복사)을 읽기만 하고, 표를 만들거나 고치지 않습니다. 전 시즌 투구를
훑는 계산이라 운영 MySQL 에는 부담이 커서 사본을 씁니다. 예약 작업은 없습니다.
파일을 다시 만들면 화면을 배포해야 보입니다.

    py data_collection/pitch_splits.py --dry-run     # 저장된 파일과 다르면 알리고 1 로 끝납니다
    py data_collection/pitch_splits.py --to 2026

파일
    league.json      리그 합계. v·z·x = 구속·수직·수평 구간, o = 투구 순서
    map_<구종>.json  리그 합계. 수평 × 수직 5cm 칸
    p/<투수>.json    투수 한 명의 v·z·x·o
줄은 [앞 칸들, COUNTS...] 이고 뒤쪽의 0 은 적지 않습니다. 앞 칸은 write() 위의 설명을 보십시오.
"""
import argparse
import datetime
import json
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection.pitch_arsenal_season import B1, BB, CODES, HBP, PD, SAC, SF, SO, SWING, WHIFF  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
OUT = ROOT / "dashboard_js" / "data" / "pitch_splits"
DB = "`bstats-kbo.bstats.%s`"
FIRST_SEASON = 2017        # 2016 은 무브먼트가 있는 공이 절반쯤입니다.
STEP = 15                  # 투구 순서는 15구씩 묶습니다.
LAST_STEP = 6              # 91구부터는 한 묶음입니다.
CELL = 5                   # 무브먼트 지도 한 칸(cm)

COUNTS = ("n", "rv", "sw", "wh", "pa", "ab", "b1", "b2", "b3", "hr", "bb", "so", "hbp", "sf")
# 투구 순서: 공 수, 구속 합, 무브먼트 공 수, 수직 합, 수평 합, 같은 경기 첫 15구와 견준 공 수·구속 차이 합,
# 견준 무브먼트 공 수·수직 차이 합·수평 차이 합
ORDER = ("n", "vs", "m", "zs", "xs", "dn", "dv", "dm", "dz", "dx")
WEIGHTS = (("bb", "fg_wbb"), ("hbp", "fg_whbp"), ("b1", "fg_w1b"), ("b2", "fg_w2b"), ("b3", "fg_w3b"), ("hr", "fg_whr"))

# 구간의 경계입니다. 구종마다 공의 가운데 96%가 들어가게 2017~2026년 분포로 정했습니다.
# 포심 패스트볼은 공이 많아 구속을 2km/h 씩 나눕니다. v 는 km/h, z·x 는 cm 입니다.
EDGES = {
    "FF": {"v": range(138, 155, 2), "z": range(15, 41, 5), "x": range(0, 31, 5)},
    "SI": {"v": range(129, 151, 3), "z": range(-15, 31, 5), "x": range(5, 31, 5)},
    "FC": {"v": range(132, 147, 2), "z": range(5, 26, 5), "x": range(-15, 16, 5)},
    "SL": {"v": range(122, 141, 2), "z": range(-5, 21, 5), "x": range(-20, 16, 5)},
    "ST": {"v": range(120, 139, 2), "z": range(-15, 16, 5), "x": range(-30, 1, 5)},
    "CU": {"v": range(108, 133, 3), "z": range(-25, 16, 5), "x": range(-30, 6, 5)},
    "CH": {"v": range(117, 139, 3), "z": range(-15, 26, 5), "x": range(0, 36, 5)},
    "FS": {"v": range(122, 141, 2), "z": range(-5, 26, 5), "x": range(-5, 26, 5)},
}
TYPES = tuple(EDGES)
HANDS = {"좌": "L", "우": "R"}
# 수평 무브먼트는 투수가 던지는 팔 쪽이 + 입니다(pfx 는 포수 시점 인치).
X_CM = "IF(h = '좌', 1, -1) * px * 2.54"
Z_CM = "pz * 2.54"
CUTS = {"v": ("v", "TRUE"), "z": (Z_CM, "pz IS NOT NULL"), "x": (X_CM, "px IS NOT NULL")}


def quoted(values):
    return ", ".join("'%s'" % v for v in values)


def code_sql(col="t"):
    """원천 구종 이름 → 두 글자 코드입니다. 화면에 없는 구종(너클볼 등)은 NULL 입니다."""
    return "CASE %s %s END" % (col, " ".join("WHEN '%s' THEN '%s'" % kv for kv in CODES.items() if kv[1] in EDGES))


def where_regular(last):
    return ("game_date BETWEEN %d0101 AND %d1231 AND SUBSTR(gameID, 1, 4) NOT IN (%s)"
            % (FIRST_SEASON, last, quoted(NON_REGULAR)))


def base_sql(last):
    """공마다 득점 가치(rv, 실점을 막으면 +)를 붙입니다. 계산은 pitch_value_calc.py 와 같습니다."""
    return f"""WITH r AS (SELECT DIV(game_date, 10000) y, gameID g, pbp_id i, inning, inning_topbot tb, outs, balls, strikes,
  IF(on_1b_id IS NOT NULL, 1, 0) + IF(on_2b_id IS NOT NULL, 2, 0) + IF(on_3b_id IS NOT NULL, 4, 0) bases,
  pitch_result pr, IFNULL(runs_scored, 0) runs, pitcher_ID p, {code_sql('pitch_type')} t, pitch_type raw, throws h, stands s,
  speed v, pfx_x px, pfx_z pz, IFNULL(pa_result, '') pa FROM {DB % 'play_by_play'} WHERE {where_regular(last)}),
w AS (SELECT *, LEAD(outs) OVER q o2, LEAD(balls) OVER q b2, LEAD(strikes) OVER q s2, LEAD(bases) OVER q bases2, LEAD(i) OVER q i2
  FROM r WINDOW q AS (PARTITION BY g, inning, tb ORDER BY i)),
d AS (SELECT w.*, CASE s WHEN '좌' THEN 'L' WHEN '우' THEN 'R' WHEN '양' THEN IF(h = '우', 'L', 'R') ELSE '' END side,
  a.re - IF(w.i2 IS NULL, 0, IFNULL(b.re, 0)) - w.runs rv FROM w
  JOIN {DB % 'run_expectancy'} a ON a.season = y AND a.bases = w.bases AND a.outs = w.outs AND a.balls = w.balls AND a.strikes = w.strikes
  LEFT JOIN {DB % 'run_expectancy'} b ON b.season = y AND b.bases = w.bases2 AND b.outs = w.o2 AND b.balls = w.b2 AND b.strikes = w.s2
  WHERE w.pr IS NOT NULL AND w.t IS NOT NULL AND w.p > 0 AND v > 0)
"""


def counts_sql():
    hit = {"b1": B1, "b2": ("2루타",), "b3": ("3루타",), "hr": ("홈런",), "bb": BB, "so": SO, "hbp": HBP, "sf": SF}
    col = {"n": "COUNT(*)", "rv": "ROUND(SUM(rv), 3)", "sw": "COUNTIF(pr IN (%s))" % quoted(SWING),
           "wh": "COUNTIF(pr IN (%s))" % quoted(WHIFF), "pa": "COUNTIF(pa <> '')",
           "ab": "COUNTIF(pa <> '' AND pa NOT IN (%s))" % quoted((*BB, *HBP, *SAC, "타격방해")),
           **{k: "COUNTIF(pa IN (%s))" % quoted(v) for k, v in hit.items()}}
    return ", ".join("%s %s" % (col[k], k) for k in COUNTS)


def band_sql(cut):
    """구간 번호입니다. 경계를 몇 개 넘었는지 세므로 0 은 첫 경계 미만입니다."""
    col = CUTS[cut][0]
    return "CASE t %s END" % " ".join(
        "WHEN '%s' THEN %s" % (t, " + ".join("IF(%s >= %d, 1, 0)" % (col, e) for e in EDGES[t][cut])) for t in TYPES)


def packed(keys, cols):
    """한 투수의 줄을 JSON 글자 하나로 받습니다(줄마다 받으면 수십만 줄이라 느립니다)."""
    return "CONCAT('[', STRING_AGG(CONCAT('[', %s, ']')), ']')" % ", ',', ".join(
        ["CAST(%s AS STRING)" % k if k in ("y", "b") else "'\"', %s, '\"'" % k for k in keys] + ["CAST(%s AS STRING)" % c for c in cols])


def cut_sql(cut, last):
    return (base_sql(last) + "SELECT p, %s j FROM (SELECT p, y, t, IFNULL(h, '') h, side, %s b, %s FROM d WHERE %s GROUP BY 1, 2, 3, 4, 5, 6) GROUP BY p"
            % (packed(("y", "t", "h", "side", "b"), COUNTS), band_sql(cut), counts_sql(), CUTS[cut][1]))


def map_sql(last):
    return (base_sql(last) + "SELECT t, y, IFNULL(h, '') h, side, CAST(FLOOR(%s / %d) * %d AS INT64) mx, CAST(FLOOR(%s / %d) * %d AS INT64) mz, %s "
            "FROM d WHERE px IS NOT NULL AND pz IS NOT NULL GROUP BY 1, 2, 3, 4, 5, 6" % (X_CM, CELL, CELL, Z_CM, CELL, CELL, counts_sql()))


def order_sql(last):
    """그 경기에서 몇 번째로 던진 공인지입니다. 순서는 모든 구종을 함께 셉니다."""
    return f"""WITH a AS (SELECT DIV(game_date, 10000) y, gameID g, pitcher_ID p, IFNULL(throws, '') h, {code_sql('pitch_type')} t, speed v, pfx_x px, pfx_z pz,
  ROW_NUMBER() OVER (PARTITION BY gameID, pitcher_ID ORDER BY pbp_id) k FROM {DB % 'play_by_play'}
  WHERE {where_regular(last)} AND pitcher_ID > 0 AND pitch_result IN ({quoted(PD)})),
b AS (SELECT y, g, p, h, t, LEAST(DIV(k - 1, {STEP}), {LAST_STEP}) b, COUNTIF(v > 0) n, AVG(IF(v > 0, v, NULL)) v,
  COUNTIF(px IS NOT NULL AND pz IS NOT NULL) m, AVG({Z_CM}) z, AVG({X_CM}) x FROM a WHERE t IS NOT NULL GROUP BY 1, 2, 3, 4, 5, 6),
j AS (SELECT b.*, f.v v0, f.z z0, f.x x0 FROM b LEFT JOIN b f ON f.g = b.g AND f.p = b.p AND f.t = b.t AND f.h = b.h AND f.b = 0)
SELECT p, {packed(("y", "t", "h", "b"), ORDER)} j FROM (SELECT p, y, t, h, b, SUM(n) n, ROUND(SUM(IFNULL(n * v, 0)), 3) vs, SUM(m) m,
  ROUND(SUM(IFNULL(m * z, 0)), 3) zs, ROUND(SUM(IFNULL(m * x, 0)), 3) xs,
  SUM(IF(v - v0 IS NULL, 0, n)) dn, ROUND(SUM(IFNULL(n * (v - v0), 0)), 3) dv,
  SUM(IF(z - z0 IS NULL, 0, m)) dm, ROUND(SUM(IFNULL(m * (z - z0), 0)), 3) dz, ROUND(SUM(IFNULL(m * (x - x0), 0)), 3) dx
  FROM j GROUP BY 1, 2, 3, 4, 5 HAVING n > 0) GROUP BY p"""


def weights_sql(last):
    return ("SELECT season, %s FROM %s WHERE season BETWEEN %d AND %d ORDER BY season"
            % (", ".join(c for _, c in WEIGHTS), DB % "kbo_woba_weights_by_season", FIRST_SEASON, last))


def trim(row):
    """뒤쪽의 0 을 떼고, 소수점이 필요 없는 수는 정수로 바꿉니다."""
    out = [int(v) if isinstance(v, float) and v == int(v) else v for v in row]
    while out and out[-1] == 0:
        out.pop()
    return out


def add_up(rows, keys):
    """앞 칸(keys 번째)이 같은 줄을 더합니다. 소수는 합친 뒤에 둘째 자리까지 남깁니다."""
    acc = {}
    for head, values in rows:
        k = tuple(head[i] for i in keys)
        a = acc.setdefault(k, [0] * len(values))
        for i, v in enumerate(values):
            a[i] += v
    return [trim([*k, *(round(v, 2) for v in acc[k])]) for k in sorted(acc)]


def split_rows(text, heads):
    """투수 한 명의 JSON 글자를 (앞 칸, 값) 줄로 바꿉니다. 손은 L·R 로 적습니다."""
    out = []
    for r in json.loads(text):
        r[2] = HANDS.get(r[2], "")
        out.append((r[:heads], r[heads:]))
    return out


def build(raw):
    """질의 결과 {v, z, x, o: {투수: 글자}, map: 줄, weights: 줄} 로 {파일 이름: 내용} 을 만듭니다."""
    files, league, players = {}, {}, defaultdict(dict)
    hands = defaultdict(lambda: defaultdict(int))
    for part, heads in (("v", 5), ("z", 5), ("x", 5), ("o", 4)):
        every = []
        mine = (0, 1, 3, 4) if heads == 5 else (0, 1, 3)       # 투수 파일에는 던지는 손을 줄마다 적지 않습니다.
        for pid, text in raw[part].items():
            rows = split_rows(text, heads)
            every += rows
            players[pid][part] = add_up(rows, mine)
            if part == "v":
                for head, values in rows:
                    hands[pid][head[2]] += values[0]
        league[part] = add_up(every, range(heads))
    for pid, parts in players.items():
        if parts.get("v"):                                     # 구속이 잡힌 공이 없으면 보일 것이 없습니다.
            files["p/%d.json" % pid] = {"hand": max(hands[pid], key=hands[pid].get), **parts}
    cells = defaultdict(list)
    for t, y, h, *rest in raw["map"]:
        cells[t].append(((y, HANDS.get(h, ""), *rest[:3]), rest[3:]))
    for t in TYPES:
        files["map_%s.json" % t] = add_up(cells[t], range(5))
    files["league.json"] = {
        "seasons": sorted({r[0] for r in league["v"]}),
        "edges": {t: {c: list(e) for c, e in cuts.items()} for t, cuts in EDGES.items()},
        "weights": {str(y): {k: round(float(v), 4) for (k, _), v in zip(WEIGHTS, vs)} for y, *vs in raw["weights"]},
        **league}
    return files


def dump(content):
    return json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n"


def read(client, last):
    def rows(sql):
        return [tuple(r.values()) for r in client.query(sql).result(page_size=50000)]
    sqls = {**{c: cut_sql(c, last) for c in CUTS}, "o": order_sql(last), "map": map_sql(last), "weights": weights_sql(last)}
    with ThreadPoolExecutor(len(sqls)) as ex:
        got = {k: f.result() for k, f in {k: ex.submit(rows, q) for k, q in sqls.items()}.items()}
    return {**got, **{k: {int(p): j for p, j in got[k]} for k in ("v", "z", "x", "o")}}


def changed(files, folder=OUT):
    """저장된 파일과 다른 이름, 이제 필요 없는 이름입니다."""
    old = {p.relative_to(folder).as_posix(): p for p in folder.rglob("*.json")}
    diff = sorted(n for n, c in files.items() if n not in old or old[n].read_text(encoding="utf-8") != dump(c))
    return diff, sorted(set(old) - set(files))


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--to", type=int, default=datetime.datetime.now(KST).year)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    from scripts.ops.cost_report import bq_client
    t = time.time()
    files = build(read(bq_client(), args.to))
    diff, gone = changed(files)
    print("파일 %d개, 바뀐 파일 %d개, 없앨 파일 %d개, %.1f초" % (len(files), len(diff), len(gone), time.time() - t))
    if args.dry_run:
        return int(bool(diff or gone))
    (OUT / "p").mkdir(parents=True, exist_ok=True)
    for name in diff:
        (OUT / name).write_text(dump(files[name]), encoding="utf-8", newline="\n")
    for name in gone:
        (OUT / name).unlink()
    print("썼습니다: %s" % OUT.relative_to(ROOT).as_posix())
    return 0


if __name__ == "__main__":
    sys.exit(main())
