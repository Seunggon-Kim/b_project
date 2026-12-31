# -*- coding: utf-8 -*-
"""검사를 통과한 계약·이적을 운영 DB 에 넣고 선수·계약 사본(known.json)을 새로 씁니다.

    py -m scripts.contracts.apply --snapshot                  known.json 만 새로 쓰기(읽기만 함)
    py -m scripts.contracts.apply 입력.json 파일.sql           운영 DB 로 다시 검사만(쓰지 않음)
    py -m scripts.contracts.apply 입력.json 파일.sql --apply   넣기(매번 evan 허락을 받은 뒤)
    py -m scripts.contracts.apply --cap-check                 넣기 전후의 구단 추정 합계 비교

SQL 파일을 그대로 돌리지 않습니다. 운영 DB 의 지금 값으로 입력을 다시 검사해 만든 SQL 이
evan 이 본 파일과 글자까지 같을 때만 넣습니다. 그 사이 표가 바뀌었으면 멈춥니다.
"""
import argparse
import contextlib
import datetime as dt
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from scripts.contracts import entry
from scripts.contracts.news import HOME, read_json, write_text

BSTATS = Path.home() / ".bstats"
SETTINGS = BSTATS / "mysql_loader_proxy.json"
INSTANCE = "bstats-kbo:asia-northeast3:bstats-mysql"
ACCOUNT_FILE = BSTATS / "gcloud_account.txt"
CAP_URL = "https://kbo-api.bstats-baseball.workers.dev/stats/salary_cap"
INT_COLS = {"contract_id", "move_id", "player_id", "first_season", "last_season", "years", "total_manwon",
            "bonus_manwon", "salary_manwon", "option_max_manwon", "option_years", "salary_years", "guaranteed_manwon",
            "voided", "season"}


# ---- 프록시 ----

def port_open(port=3307):
    with socket.socket() as s:
        s.settimeout(1)
        return s.connect_ex(("127.0.0.1", port)) == 0


@contextlib.contextmanager
def proxy(popen=subprocess.Popen, is_open=port_open, sleep=time.sleep):
    """Cloud SQL 프록시를 띄우고, 성공하든 실패하든 자기가 띄운 것만 끕니다."""
    if is_open():
        raise SystemExit("3307 포트를 다른 프로그램이 쓰고 있습니다")
    env = dict(os.environ, CLOUDSDK_CORE_ACCOUNT=ACCOUNT_FILE.read_text(encoding="utf-8").strip())
    px = popen([str(BSTATS / "bin" / "cloud-sql-proxy.exe"), "--gcloud-auth", "--address", "127.0.0.1",
                "--port", "3307", INSTANCE], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(30):
            if is_open():
                break
            if px.poll() is not None:
                raise SystemExit("프록시가 바로 꺼졌습니다. gcloud 로그인을 확인합니다")
            sleep(1)
        else:
            raise SystemExit("프록시가 30초 안에 열리지 않았습니다")
        yield
    finally:
        px.terminate()
        px.wait(10)


def connect():
    from migration.mysql import conn
    return conn.connect(conn.load_settings(SETTINGS))


# ---- 읽기 ----

def select(cur, table, cols, key):
    cur.execute("SELECT %s FROM `%s` ORDER BY `%s`" % (", ".join("`%s`" % c for c in cols), table, key))
    return [{c: v if v is None else int(v) if c in INT_COLS else str(v) for c, v in zip(cols, r)}
            for r in cur.fetchall()]


def load_known(cur):
    cur.execute("SELECT player_id, player_name, team_id, position FROM players ORDER BY player_id")
    players = [{"player_id": int(a), "name": b, "team": c or None, "position": d} for a, b, c, d in cur.fetchall()]
    known = {"players": players,
             "contracts": select(cur, "fa_contracts", entry.CONTRACT_COLS, "contract_id"),
             "moves": select(cur, "player_moves", entry.MOVE_COLS, "move_id")}
    if len(players) < 1000 or not known["contracts"] or not known["moves"]:
        raise SystemExit("표가 비었거나 너무 작습니다. known.json 을 바꾸지 않았습니다")
    return known


def save_known(known, home=HOME):
    made = dt.datetime.now().isoformat(timespec="seconds")
    write_text(home / "known.json", json.dumps(dict(known, made=made), ensure_ascii=False))


# ---- 넣기 ----

def same_text(a, b):
    return a.replace("\r\n", "\n") == b.replace("\r\n", "\n")


def expected(live, plan):
    """다 넣은 뒤 두 표에 있어야 할 줄입니다."""
    changed = {o["contract_id"]: n for o, n in plan["updates"]}
    contracts = [dict(c, **changed.get(c["contract_id"], {})) for c in live["contracts"]]
    contracts += [{k: r[k] for k in entry.CONTRACT_COLS} for r in plan["contracts"]]
    return contracts, live["moves"] + plan["moves"]


def refresh_counts(cur):
    """데이터 탐색기가 보여 주는 행 수를 맞춥니다(src/lib/counts.js)."""
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    for t in ("fa_contracts", "player_moves"):
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) SELECT '%s', COUNT(*), '%s' FROM `%s` "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)" % (t, now, t))


def apply(db, entries, sql_text, write, home=HOME, backups=BSTATS / "backups"):
    cur = db.cursor()
    live = load_known(cur)
    try:
        plan = entry.make_plan(entries, live)
    except entry.Bad as e:
        raise SystemExit("멈춤. 운영 DB 로 다시 검사하니 걸립니다.\n%s" % e)
    print(entry.render_table(plan))
    if not same_text(entry.render_sql(plan), sql_text):
        raise SystemExit("멈춤. SQL 파일이 지금 운영 DB 로 만든 것과 다릅니다. entry.py 부터 다시 합니다")
    if not write:
        print("\n확인만 했습니다. 넣으려면 --apply 를 붙입니다")
        return False
    stamp = dt.datetime.now().strftime("%Y%m%d_%H%M%S")
    backup = backups / ("contracts_moves_before_%s.json" % stamp)
    write_text(backup, json.dumps({k: live[k] for k in ("contracts", "moves")}, ensure_ascii=False))
    print("\n백업", backup.name)
    db.rollback()  # 읽느라 열린 트랜잭션을 닫고 새로 시작합니다
    db.begin()
    try:
        for s in entry.statements(plan):
            n = cur.execute(s)
            if n != 1:
                raise RuntimeError("한 줄이 바뀌어야 하는데 %s 줄입니다: %s" % (n, s[:120]))
        after = load_known(cur)
        if (after["contracts"], after["moves"]) != expected(live, plan):
            raise RuntimeError("넣은 뒤 다시 읽은 값이 입력과 다릅니다")
        refresh_counts(cur)
        db.commit()
    except BaseException:
        db.rollback()
        print("되돌렸습니다. 바뀐 것이 없습니다")
        raise
    save_known(after, home)
    print("넣었습니다. 계약 %d줄, 이적 %d줄" % (len(after["contracts"]), len(after["moves"])))
    return True


# ---- 구단 추정 합계 ----

def fetch_cap(opener=urllib.request.urlopen):
    """({구단: 추정 합계}, 응답이 만들어진 지 몇 초인지)"""
    req = urllib.request.Request(CAP_URL, headers={"User-Agent": "curl/8.0"})
    with opener(req, timeout=60) as r:
        age = int(r.headers.get("Age") or 0)
        data = json.loads(r.read())
    return {t["team"]: t["total"] for t in data["estimate"]["teams"]}, age


def cap_check(home=HOME, fetch=fetch_cap, now=time.time):
    before = read_json(home / "cap_before.json")
    totals, age = fetch()
    if now() - age < before["applied"]:
        print("아직 넣기 전 응답이 캐시에 있습니다. 길면 한 시간 뒤에 다시 봅니다")
        return None
    diff = {t: (before["totals"].get(t), v) for t, v in totals.items() if before["totals"].get(t) != v}
    print("\n".join("%s: %s -> %s" % (t, entry.eok(a), entry.eok(b)) for t, (a, b) in diff.items())
          or "구단별 추정 합계가 모두 그대로입니다")
    return diff


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("entries", type=Path, nargs="?")
    ap.add_argument("sql", type=Path, nargs="?")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--snapshot", action="store_true")
    ap.add_argument("--cap-check", action="store_true")
    a = ap.parse_args(argv)
    if a.cap_check:
        cap_check()
        return 0
    if not a.snapshot and not (a.entries and a.sql):
        ap.error("입력 JSON 과 SQL 파일을 모두 적습니다")
    totals = fetch_cap()[0] if a.apply else None
    with proxy():
        db = connect()
        try:
            if a.snapshot:
                known = load_known(db.cursor())
                save_known(known)
                print("선수 %d명, 계약 %d줄, 이적 %d줄" % tuple(len(known[k]) for k in ("players", "contracts", "moves")))
                return 0
            done = apply(db, json.loads(a.entries.read_text(encoding="utf-8")), a.sql.read_text(encoding="utf-8"), a.apply)
        finally:
            db.close()
    if done:
        write_text(HOME / "cap_before.json", json.dumps({"applied": time.time(), "totals": totals}, ensure_ascii=False))
        print("한 시간 뒤 --cap-check 로 구단 추정 합계를 봅니다")
    return 0


if __name__ == "__main__":
    sys.exit(main())
