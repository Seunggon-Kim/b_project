# -*- coding: utf-8 -*-
"""2026-07-16 이후 투구의 위치·무브먼트를 시작점 55ft 로 다시 계산합니다(2026-12-24).

수집기가 추적값의 시작점(y0)을 50ft 로 고정해 두어 그날부터 px·pz·pfx_* 가 어긋났습니다.
수집기는 crawler/game_parse.py 의 pitch_start_y 로 고쳤고, 이 스크립트는 이미 쌓인 줄을 같은
계산 함수로 고칩니다. vaa 는 y0 를 쓰는 생성 칸이라 저절로 바뀝니다.

    py -m migration.fix_pitch_start_55ft --dry-run          # 읽기만 하고 바뀔 값을 보여 줍니다
    py -m migration.fix_pitch_start_55ft --apply            # 백업한 뒤 고칩니다
    py -m migration.fix_pitch_start_55ft --restore 백업파일   # 백업한 값으로 되돌립니다

- y0 가 50 인 줄만 고칩니다. 두 번 돌리면 두 번째는 고칠 줄이 없습니다.
- 지금 값이 50ft 계산과 맞지 않는 줄이 하나라도 있으면 아무것도 쓰지 않고 멈춥니다.
- 원천 값(x0·z0·속도·가속도)은 건드리지 않습니다.
- 백업은 ~/.bstats/backups 에 쓰고 다시 읽어 확인합니다. 고치기는 한 트랜잭션이라, 바뀐 줄 수가
  다르면 모두 취소합니다.
- 고친 뒤 집계표를 다시 만들어야 합니다. 순서는 docs/2026-12-24-pitch-start-55ft.md 에 있습니다.
"""
import argparse
import datetime
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "crawler"))

from game_parse import LOCATION_COLS, START_Y, pitch_location_break, pitch_start_y  # noqa: E402

OLD_Y = 50
SINCE, NEW_Y = START_Y[0]
TRACK_COLS = ("x0", "z0", "vx0", "vy0", "vz0", "ax", "ay", "az")
SET_COLS = ("y0",) + LOCATION_COLS
READ_COLS = ("pbp_id", "gameID", "game_date") + SET_COLS + TRACK_COLS
BACKUP_COLS = ("pbp_id", "gameID") + SET_COLS
SELECT_SQL = ("SELECT %s FROM play_by_play WHERE game_date >= %d AND px IS NOT NULL AND y0 = %d ORDER BY pbp_id"
              % (", ".join(READ_COLS), SINCE, OLD_Y))
BACKUP_DIR = Path.home() / ".bstats" / "backups"
BATCH = 1000
# 저장할 때 원천 값과 결과를 소수 셋째 자리로 줄여, 다시 계산하면 0.01 까지 다릅니다(2026 전체 최대 0.0096).
TOLERANCE = 0.02


def location(y0, row):
    """추적값으로 다시 계산한 위치·무브먼트입니다(저장하는 자릿수로 반올림)."""
    vals = pitch_location_break(y0, **{k: row[k] for k in TRACK_COLS})
    return {k: round(v, 3) for k, v in zip(LOCATION_COLS, vals)}


def corrected(row):
    y0 = pitch_start_y(row["game_date"])
    return dict(location(y0, row), y0=y0)


def check_rows(rows):
    """고치면 안 되는 줄의 pbp_id 입니다. 추적값이 비었거나, 날짜가 이르거나, 지금 값이 50ft 계산과 다릅니다."""
    bad = []
    for r in rows:
        if any(r[k] is None for k in TRACK_COLS + SET_COLS) or pitch_start_y(r["game_date"]) != NEW_Y:
            bad.append(r["pbp_id"])
            continue
        old = location(OLD_Y, r)
        if any(abs(old[k] - r[k]) > TOLERANCE for k in LOCATION_COLS):
            bad.append(r["pbp_id"])
    return bad


def write_backup(rows, folder):
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / ("pitch_start_50ft_%s.json" % datetime.datetime.now().strftime("%Y%m%d_%H%M%S"))
    keep = [[r[k] for k in BACKUP_COLS] for r in rows]
    path.write_text(json.dumps({"cols": BACKUP_COLS, "count": len(keep), "rows": keep}), encoding="utf-8")
    return path


def read_backup(path):
    d = json.loads(Path(path).read_text(encoding="utf-8"))
    if tuple(d["cols"]) != BACKUP_COLS or len(d["rows"]) != d["count"]:
        raise SystemExit("백업 파일이 온전하지 않습니다: %s" % path)
    return [dict(zip(BACKUP_COLS, r)) for r in d["rows"]]


def write_rows(con, rows, from_y):
    """rows(pbp_id + SET_COLS)의 값을 한 트랜잭션에서 씁니다. y0 가 from_y 인 줄만 바꿉니다."""
    sets = ", ".join("p.%s = v.%s" % (c, c) for c in SET_COLS)
    one = "ROW(" + ", ".join(["%s"] * (1 + len(SET_COLS))) + ")"
    cur, done = con.cursor(), 0
    try:
        con.begin()
        for i in range(0, len(rows), BATCH):
            part = rows[i:i + BATCH]
            cur.execute("UPDATE play_by_play p JOIN (VALUES %s) AS v (pbp_id, %s) ON p.pbp_id = v.pbp_id "
                        "SET %s WHERE p.game_date >= %d AND p.y0 = %d"
                        % (", ".join([one] * len(part)), ", ".join(SET_COLS), sets, SINCE, from_y),
                        [r[k] for r in part for k in ("pbp_id",) + SET_COLS])
            done += cur.rowcount
        if done != len(rows):
            raise SystemExit("바뀐 줄이 %d 인데 %d 이어야 합니다. 모두 취소했습니다." % (done, len(rows)))
        con.commit()
    except BaseException:
        con.rollback()
        raise
    return done


def mean(rows, col):
    return sum(r[col] for r in rows) / len(rows)


def run(con, mode, backup_dir=BACKUP_DIR, restore=None):
    if mode == "restore":
        rows = read_backup(restore)
        print("되돌렸습니다: %d줄" % write_rows(con, rows, NEW_Y), flush=True)
        return
    cur = con.cursor()
    cur.execute(SELECT_SQL)
    rows = [dict(zip(READ_COLS, r)) for r in cur.fetchall()]
    con.rollback()      # 읽기용 스냅샷을 닫습니다.
    if not rows:
        print("고칠 줄이 없습니다(y0 = %d 인 줄이 없음)" % OLD_Y, flush=True)
        return
    bad = check_rows(rows)
    if bad:
        raise SystemExit("지금 값이 %dft 계산과 다른 줄이 %d개라 멈췄습니다. pbp_id %s" % (OLD_Y, len(bad), bad[:10]))
    new = [dict(corrected(r), pbp_id=r["pbp_id"]) for r in rows]
    games = {r["gameID"] for r in rows}
    print("고칠 줄 %d, 경기 %d(포스트시즌 %d), 날짜 %d~%d"
          % (len(rows), len(games), sum(not g.startswith("20") for g in games),
             min(r["game_date"] for r in rows), max(r["game_date"] for r in rows)), flush=True)
    for c in LOCATION_COLS:
        print("  평균 %-9s %8.3f → %8.3f" % (c, mean(rows, c), mean(new, c)), flush=True)
    if mode == "dry-run":
        print("--dry-run 이라 쓰지 않았습니다", flush=True)
        return
    path = write_backup(rows, backup_dir)
    if read_backup(path) != [{k: r[k] for k in BACKUP_COLS} for r in rows]:
        raise SystemExit("백업을 다시 읽은 값이 달라 멈췄습니다: %s" % path)
    print("백업: %s" % path, flush=True)
    print("고쳤습니다: %d줄" % write_rows(con, new, OLD_Y), flush=True)
    print("되돌리기: py -m migration.fix_pitch_start_55ft --restore \"%s\"" % path, flush=True)


def main(argv=None):
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--dry-run", action="store_true")
    g.add_argument("--apply", action="store_true")
    g.add_argument("--restore", metavar="백업파일")
    args = ap.parse_args(argv)
    if args.restore:
        read_backup(args.restore)

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        run(con, "restore" if args.restore else "apply" if args.apply else "dry-run", restore=args.restore)
    finally:
        con.close()


if __name__ == "__main__":
    main()
