# -*- coding: utf-8 -*-
"""타자 wRC+ 3년 예측 표(batter_wrc_forecast)를 만듭니다.

주간 작업에서 wRC+ 다음에 돕니다. 식은 forecast/wrc_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md

    py forecast/build_wrc_forecast.py            # 미리보기
    py forecast/build_wrc_forecast.py --write    # 반영

계산이 실패하거나 검사(check)를 통과하지 못하면 아무것도 쓰지 않고 1 로 끝냅니다.
"""
import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for _p in (ROOT, ROOT / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from forecast import wrc_forecast as wf  # noqa: E402
from kbo_season import _as_date  # noqa: E402

DB = os.environ.get("KBO_DB") or str(ROOT / "database" / "kbo_stats.db")

# 정규시즌은 가장 늦어도 10월 31일에 끝났습니다(2020·2021). 11월부터 그해를 끝난 시즌으로 봅니다.
SEASON_OVER_MONTH = 11
# 수집이 멈춘 해를 마지막 시즌으로 쓰지 않으려고, 리그 타석이 앞 시즌의 90% 는 있어야 합니다.
MIN_SEASON_SHARE = 0.9

# 저장 전 검사 기준입니다(설계 6장).
MIN_PLAYERS = 100
LOW, HIGH = 20, 220
MAX_RMSE = 26

COLS = ("season", "player_id", "base_season", "wrc_plus", "lo", "hi",
        "m_marcel", "m_similar", "m_ridge", "wpa", "comps")
DDL = """CREATE TABLE IF NOT EXISTS batter_wrc_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL,
    wrc_plus REAL NOT NULL, lo REAL NOT NULL, hi REAL NOT NULL,
    m_marcel REAL NOT NULL, m_similar REAL NOT NULL, m_ridge REAL NOT NULL,
    wpa INTEGER NOT NULL, comps TEXT NOT NULL, PRIMARY KEY (season, player_id))"""


def base_season(con, today=None):
    """예측의 출발점인 마지막 시즌입니다. 끝난 정규시즌 가운데 기록이 다 있는 가장 최근 해입니다."""
    d = _as_date(today)
    over = d.year if d.month >= SEASON_OVER_MONTH else d.year - 1
    pa = dict(con.execute("SELECT season, SUM(PA) FROM wrc_plus_comparison GROUP BY season"))
    for y in sorted((y for y in pa if y <= over), reverse=True):
        if y - 1 not in pa or pa[y] >= MIN_SEASON_SHARE * pa[y - 1]:
            return y
    raise SystemExit("wrc_plus_comparison 에 끝난 시즌이 없습니다")


def people(con, base):
    """(태어난 해, 복무로 빠진 시즌, 은퇴하거나 해외로 간 선수)입니다. 타석·이닝·WAR 예측도 씁니다."""
    born = {int(p): wf.born_year(b) for p, b in con.execute("SELECT player_id, birthday FROM players") if b}
    gaps = {(int(p), y) for p, a, b in con.execute(
        "SELECT player_id, out_from, out_to FROM player_military WHERE out_from IS NOT NULL")
        for y in range(int(a), int(b) + 1)}
    gone = {int(p) for p, in con.execute(
        "SELECT player_id FROM player_moves WHERE to_team IN ('은퇴', '해외') AND season > ? "
        "AND player_id IS NOT NULL", (base,))}
    return born, gaps, gone


def load(con, base):
    """(기록, 태어난 해, 복무로 빠진 시즌, 뺄 선수)를 읽습니다. base 뒤 시즌의 기록은 읽지 않습니다."""
    # wRC+ 는 선수 통계·선수 분석 화면과 같은 값(홈구장 절반 보정, wRC_half)입니다.
    wrc = {(int(p), int(y)): (int(pa), float(v)) for p, y, pa, v in con.execute(
        "SELECT batter_ID, season, PA, wRC_half FROM wrc_plus_comparison "
        "WHERE season BETWEEN ? AND ? AND wRC_half IS NOT NULL", (wf.FIRST_SEASON, base))}
    stats = {}
    for r in con.execute(
            "SELECT player_id, season, plate_appearance, at_bat, single, double, triple, home_run, base_on_balls, "
            "strikeout, sacrifice_fly FROM kbo_official_batter_stats WHERE season BETWEEN ? AND ?",
            (wf.FIRST_SEASON, base)):
        key = (int(r[0]), int(r[1]))
        # single 칸은 1루타가 아니라 안타 전부입니다.
        tpa, ab, h, d2, d3, hr, bb, so, sf = (x or 0 for x in r[2:])
        if key not in wrc or not tpa:
            continue
        ab = max(ab, 1)
        stats[key] = wf.Bat(*wrc[key], so / tpa, bb / tpa, (d2 + 2 * d3 + 3 * hr) / ab,
                            (h - hr) / max(ab - so - hr + sf, 1))
    return (stats, *people(con, base))


def check(rows, rmse):
    """저장해도 되는지 봅니다. 문제가 없으면 빈 목록입니다."""
    bad = []
    players = {r.player_id for r in rows}
    if len(players) < MIN_PLAYERS:
        bad.append("예측한 선수가 %d명입니다(%d명 이상이어야 함)" % (len(players), MIN_PLAYERS))
    if len({(r.player_id, r.season) for r in rows}) != len(rows) or len(rows) != len(players) * len(wf.HORIZONS):
        bad.append("줄 수 %d 이 선수 %d명 × %d 과 다릅니다" % (len(rows), len(players), len(wf.HORIZONS)))
    for r in rows:
        if not (LOW <= r.wrc_plus <= HIGH and r.lo < r.wrc_plus < r.hi):
            bad.append("값이 이상합니다: 선수 %s, %s년, %s (%s~%s)" % (r.player_id, r.season, r.wrc_plus, r.lo, r.hi))
    if not rmse[0] < MAX_RMSE:
        bad.append("1년 뒤 오차가 %.2f 입니다(%d 아래여야 함)" % (rmse[0], MAX_RMSE))
    return bad


def write(con, rows, base):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(DDL)
        con.execute("DELETE FROM batter_wrc_forecast")
        con.executemany("INSERT INTO batter_wrc_forecast (%s) VALUES (%s)" % (", ".join(COLS), ", ".join("?" * len(COLS))),
                        [(r.season, r.player_id, base, r.wrc_plus, r.lo, r.hi, r.m_marcel, r.m_similar, r.m_ridge,
                          r.wpa, json.dumps(r.comps)) for r in rows])
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    return len(rows)


def main(argv, today=None):
    con = sqlite3.connect(DB)
    try:
        base = base_season(con, today)
        stats, born, gaps, gone = load(con, base)
        rows, rmse = wf.forecast(stats, born, gaps, base, gone)
        print("마지막 시즌 %d, 예측 %d줄, 복무로 빠진 시즌 %d개, 은퇴·해외 %d명 제외" % (base, len(rows), len(gaps), len(gone)))
        print("과거 예측 오차(RMSE) " + ", ".join("%d년 뒤 %.2f" % x for x in zip(wf.HORIZONS, rmse)))
        for r in sorted((r for r in rows if r.season == base + 1), key=lambda r: -r.wrc_plus)[:5]:
            print("  %d %.1f (%.1f~%.1f)" % (r.player_id, r.wrc_plus, r.lo, r.hi))
        bad = check(rows, rmse)
        if bad:
            print("\n검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
            return 1
        if "--write" not in argv:
            print("\n[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            return 0
        print("\n반영 완료: %d줄" % write(con, rows, base))
        return 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
