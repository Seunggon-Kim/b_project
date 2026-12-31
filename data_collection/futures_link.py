# -*- coding: utf-8 -*-
"""아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'가 읽는 파일 세 개를 만듭니다.

    dashboard_js/data/futures_link_summary.json               글에 쓰는 요약
    dashboard_js/data/futures_link_bat.json, _pit.json        퓨처스 시즌과 이듬해 1군 시즌의 쌍

계산은 futures_link_calc.py 입니다. 이미 저장된 시즌 기록만 읽고, 새로 수집하거나 표를 만들지 않습니다.
예약 작업은 없습니다. 파일을 다시 만들면 화면을 배포해야 보입니다.

    py data_collection/futures_link.py --dry-run          # 저장된 파일과 다르면 알리고 1 로 끝납니다
    py data_collection/futures_link.py
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import futures_link_calc as fc  # noqa: E402

SUMMARY = ROOT / "dashboard_js" / "data" / "futures_link_summary.json"
PAIRS = {r: SUMMARY.with_name("futures_link_%s.json" % r) for r in ("bat", "pit")}
KEEP = {"bat": (50, 50), "pit": (20, 20)}            # 화면에서 고를 수 있는 가장 낮은 기준입니다.
METRICS = {"bat": ("k", "bb", "iso", "ops"), "pit": ("k", "bb", "era")}


def _select(table, cols, where):
    return table, "SELECT %s FROM %s WHERE %s" % (", ".join("`%s` AS %s" % c for c in cols), table, where)


_ID = (("player_id", "player_id"), ("season", "season"))
_same = lambda names: tuple((n, n) for n in names.split())  # noqa: E731
# 1군 기록 표의 single 칸은 1루타가 아니라 안타 전부입니다.
READS = {
    "bat_f": _select("futures_season_stats", _ID + (("double_hit", "D2"), ("triple_hit", "D3")) + _same("PA AB H HR BB HBP SO"),
                     "kind = 'batter'"),
    "pit_f": _select("futures_season_stats", _ID + _same("IP TBF H BB HBP SO ER"), "kind = 'pitcher'"),
    "bat_m": _select("kbo_official_batter_stats", _ID + (
        ("plate_appearance", "PA"), ("at_bat", "AB"), ("single", "H"), ("double", "D2"), ("triple", "D3"),
        ("home_run", "HR"), ("base_on_balls", "BB"), ("hit_by_pitch", "HBP"), ("strikeout", "SO")), "season >= 2008"),
    "pit_m": _select("kbo_official_pitcher_stats", _ID + (
        ("innings_pitched", "IP"), ("total_batters_faced", "TBF"), ("hits", "H"), ("base_on_balls", "BB"),
        ("hit_by_pitch", "HBP"), ("strikeout", "SO"), ("earned_run", "ER")), "season >= 2008"),
}


# 시즌 순으로 읽어 가장 최근 이름을 씁니다.
NAMES = {r: _select("kbo_official_%s_stats" % t, (("player_id", "player_id"), ("player_name", "player_name")), "season >= 2008 ORDER BY season")
         for r, t in (("bat", "batter"), ("pit", "pitcher"))}


def pair_file(role, pairs, names):
    """화면이 받는 쌍입니다. size 는 타자 타석 수, 투수 아웃 수이고 값은 그해 리그 평균과의 차이입니다."""
    values = [m + s for m in METRICS[role] for s in ("_f", "_m")]
    rows = [[r["player_id"], r["season"], r["size_f"], r["size_m"]]
            + [None if r[c] is None else round(r[c], 4) + 0.0 for c in values] for r in pairs]
    ids = {r[0] for r in rows}
    return {"role": role, "cols": ["player_id", "season", "size_f", "size_m"] + values,
            "rows": sorted(rows, key=lambda r: r[:2]), "names": {str(i): n for i, n in names if i in ids}}


def build(data, names):
    """읽은 기록에서 {파일: 내용}을 만듭니다."""
    out, summary = {}, {}
    for role in ("bat", "pit"):
        fut, top = data[role + "_f"], data[role + "_m"]
        out[PAIRS[role]] = json.dumps(pair_file(role, fc.pairs(role, fut, top, *KEEP[role]), names[role]),
                                      ensure_ascii=False, separators=(",", ":")) + "\n"
        summary[role] = fc.role_summary(role, fut, top)
    e = fc.tbf_estimate_error(data["pit_f"])
    summary["pit"]["tbf_estimate"] = {k: v if k == "n" else round(v, 2) for k, v in e.items()}
    out[SUMMARY] = json.dumps(summary, ensure_ascii=False, indent=1) + "\n"
    return out


def read(con):
    data, names = {}, {}
    for key, (_table, sql) in list(READS.items()) + list(NAMES.items()):
        cur = con.cursor()
        cur.execute(sql)
        cols = [d[0] for d in cur.description]
        if key in NAMES:
            names[key] = cur.fetchall()
        else:
            data[key] = [dict(zip(cols, r)) for r in cur.fetchall()]
    return data, names


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        files = build(*read(con))
    finally:
        con.close()
    changed = [p for p, text in files.items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    for p in changed:
        if not args.dry_run:
            p.write_text(files[p], encoding="utf-8", newline="\n")
        print(("다릅니다: " if args.dry_run else "썼습니다: ") + p.name)
    if changed:
        print("글의 숫자가 맞는지 test/futures_link_article.test.js 로 확인하십시오.")
    return int(args.dry_run and bool(changed))


if __name__ == "__main__":
    sys.exit(main())
