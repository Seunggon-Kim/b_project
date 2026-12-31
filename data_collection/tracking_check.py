# -*- coding: utf-8 -*-
"""데이터 관리 화면의 '측정 점검' 탭이 읽는 dashboard_js/data/tracking_check.json 을 만듭니다.

계산은 tracking_check_calc.py 입니다. 투구를 MySQL 에서 (경기, 투수, 구종)으로 묶어 읽기만 하고, 표를 만들거나
고치지 않습니다. 예약 작업은 없습니다. 파일을 다시 만들면 화면을 배포해야 보입니다.

    py data_collection/tracking_check.py --dry-run      # 저장된 파일과 다르면 알리고 1 로 끝납니다
    py data_collection/tracking_check.py --to 2026
"""
import argparse
import datetime
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import tracking_check_calc as tc  # noqa: E402

FIRST_SEASON = 2017        # 2016 은 위치가 있는 공이 절반뿐입니다.
KST = datetime.timezone(datetime.timedelta(hours=9))
FILE = ROOT / "dashboard_js" / "data" / "tracking_check.json"
WORST_GAMES = 6
MISSING = ("season", "stadium", "games", "clean", "n", "no_loc", "no_type", "no_speed")
GAMES = ("date", "stadium", "away", "home", "n", "no_loc")
BIAS = ("metric", "stadium", "period", "games", "value")
PITCHERS = ("player_id", "name", "team", "metric", "pitch_type", "last_date", "base", "recent", "diff", "series")
# 고의 볼과 피치클락 위반은 실제로 던진 공이 아닙니다.
_WHERE = ("FROM play_by_play WHERE game_date >= %s AND game_date < %s AND pitch_result <> '' "
          "AND pitch_result <> '고의 볼' AND pitch_result NOT LIKE '피치클락%%' ")
_NO_SPEED = "speed IS NULL OR speed <= 0"
MISSING_SQL = ("SELECT gameID, MIN(game_date), MIN(stadium), MIN(away_alias), MIN(home_alias), COUNT(*), "
               "SUM(CASE WHEN px IS NULL THEN 1 ELSE 0 END), "
               "SUM(CASE WHEN pitch_type IS NULL OR pitch_type = '' THEN 1 ELSE 0 END), "
               "SUM(CASE WHEN " + _NO_SPEED + " THEN 1 ELSE 0 END) " + _WHERE + "GROUP BY gameID")
PITCH_COLS = ("game", "date", "stadium", "pitcher", "type", "n", "nt", "v", "x", "z")
PITCH_SQL = ("SELECT gameID, MIN(game_date), MIN(stadium), pitcher_ID, pitch_type, COUNT(*), COUNT(pfx_x), "
             "AVG(speed), AVG(pfx_x), AVG(pfx_z) " + _WHERE +
             "AND speed > 0 AND pitch_type <> '' AND pitcher_ID > 0 GROUP BY gameID, pitcher_ID, pitch_type")
NAMES_SQL = "SELECT player_id, player_name, player_team FROM kbo_official_pitcher_stats WHERE season = %s"


def date_range(season):
    """셀 경기 날짜 [처음, 끝) 입니다."""
    return season * 10000, (season + 1) * 10000


def pitch_rows(raw):
    return [dict(zip(PITCH_COLS, r)) for r in raw]


def missing_rows(season, raw):
    """구장마다 [시즌, 구장, 경기, 누락 없는 경기, 투구, 위치·구종·구속 누락] 입니다."""
    by = defaultdict(lambda: [0] * 6)
    for _g, _d, stadium, _a, _h, n, loc, kind, speed in raw:
        cell = by[tc.missing_stadium(stadium)]
        for i, v in enumerate((1, not int(loc), n, loc, kind, speed)):
            cell[i] += int(v)
    return [[season, s] + by[s] for s in sorted(by)]


def worst_games(raw):
    """위치가 많이 빠진 경기입니다. 누락이 없는 경기는 넣지 않습니다."""
    games = sorted((g for g in raw if int(g[6])), key=lambda g: (-int(g[6]) / int(g[5]), -int(g[6]), str(g[0])))
    return [[int(d), tc.missing_stadium(s), a, h, int(n), int(loc)]
            for _g, d, s, a, h, n, loc, *_ in games[:WORST_GAMES]]


def bias_rows(bias):
    return [[m, s, p, c["games"], round(c["centered"], 6)] for m in tc.METRICS for (s, p), c in sorted(bias[m].items())]


def pitcher_part(shifts, names):
    """벗어난 투수와 항목입니다. 이름과 팀은 그 시즌 공식 기록에서 붙입니다."""
    who = {int(i): (name, team) for i, name, team in names}
    rows = [[int(s["pitcher"]), *who.get(int(s["pitcher"]), (None, None)), m, s["type"], int(s["last_date"])]
            + [round(v[c], 6) for c in ("base", "recent", "diff")] + [[round(x, 2) for x in v["series"]]]
            for s in shifts for m in tc.METRICS for v in (s["metrics"][m],) if v["flag"]]
    return {"eligible": len({s["pitcher"] for s in shifts}), "cols": PITCHERS,
            "rows": sorted(rows, key=lambda r: (r[0], r[3]))}


def season_part(season, missing_raw, pitch_raw, names):
    rows = pitch_rows(pitch_raw)
    bias = {m: tc.season_bias(rows, m) for m in tc.METRICS}
    return {"change_date": tc.CHANGE_DATE if season == tc.CHANGE_DATE // 10000 else None,
            "games": {"cols": GAMES, "rows": worst_games(missing_raw)},
            "bias": {"cols": BIAS, "rows": bias_rows(bias)},
            "pitchers": pitcher_part(tc.pitcher_shifts(rows, bias), names)}


def build(raw):
    """{시즌: (누락 질의, 투구 질의, 이름 질의)} 의 결과로 파일 내용을 만듭니다."""
    seasons = sorted(raw)
    return {"missing": {"cols": MISSING, "rows": [r for y in seasons for r in missing_rows(y, raw[y][0])]},
            "seasons": {str(y): season_part(y, *raw[y]) for y in seasons}}


def dump(content):
    return json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n"


def read(con, season):
    out = []
    for sql, args in ((MISSING_SQL, date_range(season)), (PITCH_SQL, date_range(season)), (NAMES_SQL, (season,))):
        cur = con.cursor()
        cur.execute(sql, args)
        out.append(cur.fetchall())
    return tuple(out)


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--to", type=int, default=datetime.datetime.now(KST).year)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args(argv)
    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        raw = {}
        for season in range(FIRST_SEASON, args.to + 1):
            t = time.time()
            got = read(con, season)
            if got[0]:                      # 아직 경기가 없는 시즌은 넣지 않습니다.
                raw[season] = got
            print("%d: 경기 %d, %.1f초" % (season, len(got[0]), time.time() - t), flush=True)
    finally:
        con.close()
    text = dump(build(raw))
    if args.dry_run:
        same = FILE.read_text(encoding="utf-8") == text
        print("저장된 파일과 같습니다" if same else "저장된 파일과 다릅니다")
        return int(not same)
    FILE.write_text(text, encoding="utf-8", newline="\n")
    print("썼습니다: %s" % FILE.name)
    return 0


if __name__ == "__main__":
    sys.exit(main())
