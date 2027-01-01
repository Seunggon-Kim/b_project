# -*- coding: utf-8 -*-
"""선수의 정규시즌 경기별 기록 표(game_log_pitcher·game_log_batter)를 만듭니다(2026-12-31).

선수 분석 '게임 로그' 탭(GET /players/:id/game_log)이 읽습니다. 원천은 naver_boxscore.py 가
받아 둔 박스스코어 파일이고, 도루만 문자중계(play_by_play)로 보탭니다.

    py data_collection/game_log.py --from 2008 --to 2026 --dry-run
    py data_collection/game_log.py --season 2026
    py data_collection/game_log.py --current --box-dir <폴더>          # daily

- 승·패·세이브·홀드는 pitchingResult 로 정합니다(투수 줄의 w·l·s 는 시즌 누적).
- 순위결정전(2021·2024)은 공식 시즌 기록에 들지 않아 뺍니다.
- 선발은 박스에 처음 나온 투수입니다(naver_box_stats.season 과 같음).
- 투수 줄이 없는 경기(2022년 10경기)는 문자중계의 등판 투수로 줄만 만들고 값은 비웁니다.
  2011 년은 모든 경기에 투수 줄이 없어 투수 표를 만들지 않습니다.
- 투구 수는 투수 줄의 bf, 상대한 타자 수는 pa 입니다. 점수는 점수판(scoreBoard)에서 옵니다(게임 카드용, 2027-01-01).
- 타석·2루타·3루타·사구·희생플라이는 이닝 칸의 약어로 셉니다. 이닝 칸이 빈 경기
  (2017-09-23 삼성·한화)는 그 칸을 비웁니다.
- 도루는 박스에 있으면(2024년 일부부터) 그 값, 없으면 문자중계로 셉니다
  (batter_season_extra.steals 와 같은 규칙).
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for p in (str(ROOT), str(ROOT / "data_collection")):
    if p not in sys.path:
        sys.path.insert(0, p)

from data_collection import naver_box_stats as nbx  # noqa: E402
from data_collection.batter_season_extra import _reg, steals  # noqa: E402
from data_collection.mysql_sink import refresh_counts  # noqa: E402
from data_collection.naver_boxscore import DEFAULT_OUT  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
FIRST_SEASON = 2008
NO_PITCHER_SEASONS = (2011,)

HEAD = ("player_id", "season", "game_id", "game_date", "home", "away", "side")
P_COLS = HEAD + ("w", "l", "sv", "hld", "gs", "outs", "h", "r", "er", "hr", "bb", "so", "np", "tbf", "home_r", "away_r")
B_COLS = HEAD + ("pa", "ab", "r", "h", "b2", "b3", "hr", "rbi", "sb", "bb", "so", "hbp", "sf")
SIDES = (("away", "A"), ("home", "H"))


def steal_sql():
    return ("SELECT gameID, description, on_1b_id, on_2b_id, on_3b_id FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + _reg() +
            " AND description LIKE '%%도루%%'")


def steals_by_game(rows):
    """설명 글 행 → {경기 ID: {주자 ID: 도루 수}}."""
    games = {}
    for r in rows:
        games.setdefault(r["gameID"], []).append(r)
    return {g: {pid: n[0] for pid, n in steals(rs).items()} for g, rs in games.items()}


def appeared_sql(n):
    """투수 줄이 없는 경기의 등판 투수. 초(원정 공격)에 던진 투수가 홈 팀입니다."""
    return ("SELECT gameID, inning_topbot, pitcher_ID, MIN(pbp_id) AS first FROM play_by_play "
            "WHERE gameID IN (%s) AND pitcher_ID IS NOT NULL "
            "GROUP BY gameID, inning_topbot, pitcher_ID ORDER BY first" % ", ".join(["%s"] * n))


def appeared(rows):
    """[(gameID, 초·말, 투수 ID, 첫 공)] → {(경기 ID, 'home'·'away'): [투수 ID, 나온 순서]}."""
    out = {}
    for gid, half, pid, _ in sorted(rows, key=lambda r: r[3]):
        if int(pid) > 0:
            out.setdefault((gid, "home" if half == "초" else "away"), []).append(int(pid))
    return out


def outs_of(inn):
    """이닝 글자 → 아웃 수. 2017-09-23 삼성·한화만 '6.1' 모양이고 나머지는 '6 ⅓' 모양입니다."""
    whole, dot, part = str(inn).partition(".")
    return int(whole) * 3 + int(part) if dot else nbx.inn_outs(inn)


def final_score(box):
    """(홈 점수, 원정 점수). 점수판이 없으면 둘 다 None 입니다."""
    r = (box.get("scoreBoard") or {}).get("rheb") or {}
    return tuple((r.get(s) or {}).get("r") for s in ("home", "away"))


def pitcher_rows(head, box, seqs=None):
    """한 경기의 투수 줄들입니다. seqs 는 박스에 투수 줄이 없을 때 쓸 {side: [투수 ID]} 입니다."""
    res = {int(x["pCode"]): x.get("wls") for x in box.get("pitchingResult") or []}
    out, score = [], final_score(box)
    for side, mark in SIDES:
        seq = (box.get("pitchersBoxscore") or {}).get(side) or []
        blank = not seq
        if blank:
            seq = [{"pcode": p} for p in (seqs or {}).get(side, [])]
        for i, p in enumerate(seq):
            pid = int(p["pcode"])
            got = res.get(pid)
            out.append((pid,) + head + (mark, int(got == "W"), int(got == "L"), int(got == "S"), int(got == "H"), int(i == 0))
                       + ((None,) * 9 if blank else
                          (outs_of(p["inn"]), p["hit"], p["r"], p["er"], p["hr"], p["bb"], p["kk"], p.get("bf"), p.get("pa")))
                       + score)
    return out


def batter_rows(head, box, stolen):
    """한 경기의 타자 줄들입니다. stolen 은 문자중계로 센 {주자 ID: 도루 수} 입니다."""
    out = []
    for side, mark in SIDES:
        for b in (box.get("battersBoxscore") or {}).get(side) or []:
            pid = int(b["playerCode"])
            k = nbx.batter_game(b)
            seen = (lambda *ks: None if k["gap"] else sum(k[x] for x in ks))  # noqa: B023
            sb = b.get("sb")
            out.append((pid,) + head + (mark, seen("pa"), b["ab"], b["run"], b["hit"], seen("h2"), seen("h3"), b["hr"],
                                        b["rbi"], stolen.get(pid, 0) if sb is None else sb, b["bb"], b["kk"],
                                        seen("hbp"), seen("sf")))
    return out


def game_head(season, game_id, box):
    g = box["gameInfo"]
    return (season, game_id, int(g["gdate"]), g["hCode"], g["aCode"])


def build(season, boxes, stolen, seqs):
    """boxes = [(경기 ID, 박스)] → (투수 줄, 타자 줄)."""
    pit, bat = [], []
    for gid, box in boxes:
        head = game_head(season, gid, box)
        if season not in NO_PITCHER_SEASONS:
            pit += pitcher_rows(head, box, {s: seqs.get((gid, s), []) for s, _ in SIDES})
        bat += batter_rows(head, box, stolen.get(gid, {}))
    return pit, bat


def load_season(box_dir, season):
    """순위결정전(경기 ID 가 6666 으로 시작)은 공식 시즌 기록에 들지 않아 뺍니다."""
    files = [f for f in nbx.season_files(box_dir, season) if not f.name.startswith("6666")]
    return [(f.name.split(".")[0], nbx.load(f)) for f in files]


def missing_pitchers(boxes):
    return [g for g, b in boxes if any(not (b.get("pitchersBoxscore") or {}).get(s) for s, _ in SIDES)]


def compute(con, season, box_dir):
    boxes = load_season(box_dir, season)
    cur = con.cursor()
    cur.execute(steal_sql(), (season * 10000, (season + 1) * 10000))
    names = ("gameID", "description", "on_1b_id", "on_2b_id", "on_3b_id")
    stolen = steals_by_game([dict(zip(names, r)) for r in cur.fetchall()])
    seqs, blank = {}, [] if season in NO_PITCHER_SEASONS else missing_pitchers(boxes)
    if blank:
        cur.execute(appeared_sql(len(blank)), blank)
        seqs = appeared(cur.fetchall())
    return build(season, boxes, stolen, seqs)


def write_season(con, season, pit, bat):
    cur = con.cursor()
    try:
        con.begin()
        for table, cols, rows in (("game_log_pitcher", P_COLS, pit), ("game_log_batter", B_COLS, bat)):
            cur.execute("DELETE FROM %s WHERE season = %%s" % table, (season,))
            if rows:
                cur.executemany("INSERT INTO %s (%s) VALUES (%s)" % (table, ", ".join(cols), ", ".join(["%s"] * len(cols))), rows)
        refresh_counts(cur, ("game_log_pitcher", "game_log_batter"))
        con.commit()
    except Exception:
        con.rollback()
        raise


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    ap.add_argument("--from", dest="from_", type=int)
    ap.add_argument("--to", type=int)
    ap.add_argument("--box-dir", default=str(DEFAULT_OUT))
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--pause", type=float, default=0.0, help="시즌 사이 쉬는 초(DB 부담을 나눔)")
    args = ap.parse_args(argv)
    if args.season is not None:
        seasons = [args.season]
    elif args.current:
        seasons = [datetime.datetime.now(KST).year]
    elif args.from_ is not None and args.to is not None:
        seasons = list(range(args.from_, args.to + 1))
    else:
        raise SystemExit("--season, --current, --from/--to 중 하나가 필요합니다")
    if min(seasons) < FIRST_SEASON:
        raise SystemExit("%d 년부터만 만듭니다" % FIRST_SEASON)

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for i, season in enumerate(seasons):
            if i and args.pause:
                time.sleep(args.pause)
            t = time.time()
            pit, bat = compute(con, season, args.box_dir)
            if not bat:
                print("%d: 박스스코어 파일이 없어 건너뜁니다" % season, flush=True)
                continue
            print("%d: 투수 %d줄, 타자 %d줄, %.1f초" % (season, len(pit), len(bat), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, pit, bat)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
