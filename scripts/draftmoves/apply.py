# -*- coding: utf-8 -*-
"""검사를 통과한 지명·이적을 운영 DB 에 넣습니다. 세 표를 한 트랜잭션에서 통째로 바꿉니다.

    py -m scripts.draftmoves.apply --snapshot         ~/.bstats/draft/known.json 새로 쓰기(읽기만 함)
    py -m scripts.draftmoves.apply 파일.sql            운영 DB 로 다시 검사만(쓰지 않음)
    py -m scripts.draftmoves.apply 파일.sql --apply    넣기(매번 evan 허락을 받은 뒤)

SQL 파일을 그대로 돌리지 않습니다. 운영 DB 의 지금 값으로 다시 검사해 만든 SQL 이 파일과 글자까지
같을 때만 넣습니다. 프록시와 접속은 scripts/contracts/apply.py 의 것을 씁니다.
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

from scripts.contracts.apply import BSTATS, connect, proxy, same_text
from scripts.contracts.entry import Bad
from scripts.contracts.news import write_text
from scripts.draftmoves import entry

TEXT = {"held_on", "announced", "source_date"}          # 드라이버가 날짜로 돌려주는 칸입니다
PLAYER_SQL = "SELECT player_id, player_name, team_id, position, career, draft_year, draft_order FROM players ORDER BY player_id"
WAR_SQL = "SELECT season, player_id, team_id, war FROM player_war_team_season ORDER BY season, player_id, team_id"
MOVE_SQL = "SELECT move_id, player_name, from_team, to_team, move_type, season, announced FROM player_moves ORDER BY move_id"


def load_known(cur):
    cur.execute(PLAYER_SQL)
    keys = ("player_id", "name", "team", "position", "school", "draft_year", "draft_order")
    players = [dict(zip(keys, (int(r[0]),) + tuple(r[1:]))) for r in cur.fetchall()]
    cur.execute(WAR_SQL)
    war = [[int(a), int(b), c, float(d)] for a, b, c, d in cur.fetchall()]
    cur.execute(MOVE_SQL)
    keys = ("move_id", "player_name", "from_team", "to_team", "move_type", "season", "announced")
    moves = [dict(zip(keys, (int(r[0]),) + tuple(r[1:5]) + (int(r[5]), r[6] and str(r[6])))) for r in cur.fetchall()]
    if len(players) < 1000 or len(war) < 1000 or not moves:
        raise SystemExit("players, player_war_team_season, player_moves 가운데 비었거나 너무 작은 표가 있습니다")
    return {"players": players, "war": war, "moves": moves}


def read_tables(cur):
    out = {}
    for t, cols in entry.TABLES.items():
        cur.execute("SELECT %s FROM `%s` ORDER BY %s" % (
            ", ".join("`%s`" % c for c in cols), t, "`deal_id`, `item_no`" if t == "roster_deal_items" else "`%s`" % cols[0]))
        out[t] = [{c: str(v) if c in TEXT and v is not None else v for c, v in zip(cols, r)} for r in cur.fetchall()]
    return out


def refresh_counts(cur):
    """데이터 탐색이 보여 주는 행 수를 맞춥니다(src/lib/counts.js)."""
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    for t in entry.TABLES:
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) SELECT '%s', COUNT(*), '%s' FROM `%s` "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)" % (t, now, t))


def apply(db, files, sql_text, write, backups=BSTATS / "backups"):
    cur = db.cursor()
    try:
        rows = entry.make_rows(files, load_known(cur))
    except Bad as e:
        raise SystemExit("멈춤. 운영 DB 로 다시 검사하니 걸립니다.\n%s" % e)
    print(entry.render_table(rows))
    if not same_text(entry.render_sql(rows), sql_text):
        raise SystemExit("멈춤. SQL 파일이 지금 운영 DB 로 만든 것과 다릅니다. entry.py 부터 다시 합니다")
    before = read_tables(cur)
    print("\n".join("%s: %d줄 -> %d줄" % (t, len(before[t]), len(rows[t])) for t in entry.TABLES))
    if not write:
        differ = [t for t, cols in entry.TABLES.items() if before[t] != [{c: r[c] for c in cols} for r in rows[t]]]
        # COMMIT 의 답을 못 받았을 때 이 줄로 들어갔는지 가립니다.
        print("운영 표가 입력과 다릅니다: %s" % ", ".join(differ) if differ else "운영 표가 입력과 같습니다(모든 칸)")
        print("\n확인만 했습니다. 넣으려면 --apply 를 붙입니다")
        return False
    backup = backups / ("draft_moves_before_%s.json" % dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
    write_text(backup, json.dumps(before, ensure_ascii=False))
    print("\n백업", backup.name)
    db.rollback()  # 읽느라 열린 트랜잭션을 닫고 새로 시작합니다
    db.begin()
    committing = False
    try:
        for sql, want in entry.statements(rows):
            n = cur.execute(sql)
            if want is not None and n != want:
                raise RuntimeError("%d줄이 들어가야 하는데 %s줄입니다: %s" % (want, n, sql[:120]))
        after = read_tables(cur)
        for t, cols in entry.TABLES.items():
            if after[t] != [{c: r[c] for c in cols} for r in rows[t]]:
                raise RuntimeError("넣은 뒤 다시 읽은 %s 의 값이 입력과 다릅니다" % t)
        refresh_counts(cur)
        committing = True
        db.commit()
    except BaseException:
        undone = not committing          # COMMIT 의 답을 못 받으면 들어갔는지 알 수 없습니다
        try:
            db.rollback()
        except BaseException:            # 되돌리기의 오류 대신 처음 오류를 냅니다
            undone = False
        print("되돌렸습니다. 바뀐 것이 없습니다" if undone else
              "접속이 끊겨 결과를 알 수 없습니다. 같은 명령을 --apply 없이 다시 실행합니다. "
              "'운영 표가 입력과 같습니다' 가 나오면 들어간 것입니다")
        raise
    print("넣었습니다")
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("sql", type=Path, nargs="?")
    ap.add_argument("--data", type=Path, default=entry.DATA)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--snapshot", action="store_true")
    a = ap.parse_args(argv)
    if a.snapshot == bool(a.sql):
        ap.error("--snapshot 과 SQL 파일 가운데 하나만 적습니다")
    if a.sql:                            # 입력이 잘못됐으면 접속하기 전에 멈춥니다
        try:
            files = entry.load(a.data)
        except Bad as e:
            raise SystemExit("멈춤. %s" % e)
        sql_text = a.sql.read_text(encoding="utf-8")
    with proxy():
        db = connect()
        try:
            if a.snapshot:
                known = load_known(db.cursor())
                write_text(entry.HOME / "known.json", json.dumps(known, ensure_ascii=False))
                print("선수 %d명, 팀별 WAR %d줄, 이적 %d줄" % tuple(len(known[k]) for k in ("players", "war", "moves")))
            else:
                apply(db, files, sql_text, a.apply)
        finally:
            db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
