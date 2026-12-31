# -*- coding: utf-8 -*-
"""퓨처스 시즌과 이듬해 1군 시즌의 쌍(futures_link_season)과 글에 쓰는 요약 파일을 만듭니다.

아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'(GET /stats/futures_link)가 읽습니다. 계산은 futures_link_calc.py
입니다. 이미 저장된 시즌 기록만 읽고 새로 수집하지 않습니다. 예약 작업은 없습니다.

    py data_collection/futures_link.py --dry-run          # 요약 파일과 다르면 알리고 1 로 끝납니다
    py data_collection/futures_link.py --write-summary --dry-run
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
TABLE = "futures_link_season"
KEEP = {"bat": (50, 50), "pit": (20, 20)}            # 화면에서 고를 수 있는 가장 낮은 기준입니다.
VALUES = tuple(m + s for m in ("k", "bb", "iso", "ops", "era") for s in ("_f", "_m"))
COLS = ("role", "player_id", "season", "size_f", "size_m") + VALUES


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


def table_rows(role, pairs):
    return [(role, r["player_id"], r["season"], r["size_f"], r["size_m"])
            + tuple(None if r.get(c) is None else round(r[c], 4) + 0.0 for c in VALUES) for r in pairs]


def build(data):
    """읽은 기록에서 (표 줄, 요약)을 만듭니다."""
    rows, summary = [], {}
    for role in ("bat", "pit"):
        fut, top = data[role + "_f"], data[role + "_m"]
        rows += table_rows(role, fc.pairs(role, fut, top, *KEEP[role]))
        summary[role] = fc.role_summary(role, fut, top)
    e = fc.tbf_estimate_error(data["pit_f"])
    summary["pit"]["tbf_estimate"] = {k: v if k == "n" else round(v, 2) for k, v in e.items()}
    return rows, summary


def read(con):
    data = {}
    for key, (_table, sql) in READS.items():
        cur = con.cursor()
        cur.execute(sql)
        names = [d[0] for d in cur.description]
        data[key] = [dict(zip(names, r)) for r in cur.fetchall()]
    return data


def write(con, rows):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM " + TABLE)
        cur.executemany("INSERT INTO %s (%s) VALUES (%s)"
                        % (TABLE, ", ".join(COLS), ", ".join(["%s"] * len(COLS))), rows)
        con.commit()
    except Exception:
        con.rollback()
        raise


def save_summary(summary):
    SUMMARY.write_text(json.dumps(summary, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--write-summary", action="store_true")
    args = ap.parse_args(argv)
    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        rows, summary = build(read(con))
        for role in ("bat", "pit"):
            s = summary[role]
            print("%s: %d쌍 %d명, %s" % (role, s["pairs"], s["players"],
                                       ", ".join("%s %.2f" % (k, v["r"]) for k, v in s["metrics"].items())), flush=True)
        if args.write_summary:
            save_summary(summary)
        elif json.loads(SUMMARY.read_text(encoding="utf-8")) != summary:
            print("요약 파일과 다릅니다. 글의 숫자를 확인하고 --write-summary 로 다시 만드십시오.")
            return 1
        if not args.dry_run and rows:
            write(con, rows)
            print("%d줄을 썼습니다" % len(rows))
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main())
