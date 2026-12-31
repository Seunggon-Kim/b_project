# -*- coding: utf-8 -*-
"""수집 결과를 Cloud SQL(MySQL)에 씁니다. MySQL 이 유일한 저장소입니다.

각 스크립트가 `mirror(작업, 함수)` 를 한 번 부르면 그 함수가 한 트랜잭션
안에서 씁니다. 실패하면 되돌리고, 실패를 파일에 남긴 뒤 예외를 올려 작업을
실패시킵니다. 워크플로의 "MySQL 적재 실패 확인" 단계가 그 파일을 모아
보여 주고, 마지막 판정이 빨간색으로 끝냅니다.

(이름 mirror 는 D1 과 MySQL 에 같이 쓰던 이중 적재 시절 이름입니다. D1 은
2026-10-04 에 수집 쪽에서 걷어냈습니다.)

    BSTATS_MYSQL_SETTINGS  접속 파일(migration/mysql/conn.py)
    BSTATS_MYSQL_FAIL_LOG  실패 기록 파일(기본 logs/mysql_mirror_failures.jsonl)

## 값 맞추기

''·'-' 를 값 없음(NULL)으로 봅니다(크롤러가 없는 값을 '-' 로 씁니다). 그런
뒤 열 종류(schema_types.json)에 맞춰 1단계 적재와 같은 규칙
(`typemap.normalize`)으로 바꿉니다. 값은 SQL 글자에 붙이지 않고 파라미터로
넘깁니다. MySQL 엄격 모드는 '12345.0' 같은 글자를 정수 열에 넣으면 실패하기
때문입니다.
"""
import datetime
import json
import os
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from migration.mysql import typemap as tm  # noqa: E402

TYPES_PATH = ROOT / "migration" / "mysql" / "schema_types.json"
FAIL_LOG_ENV = "BSTATS_MYSQL_FAIL_LOG"
DEFAULT_FAIL_LOG = ROOT / "logs" / "mysql_mirror_failures.jsonl"
BATCH = 500
# 행 잠금 대기 한도(초)입니다. 수집 단계마다 시간 제한이 있어 오래 기다리지 않습니다.
LOCK_WAIT_SEC = 30

_types = None


def q(name):
    return "`%s`" % str(name).replace("`", "``")


def blank(v):
    """''·'-' 를 값 없음으로 봅니다. 크롤러가 없는 값을 '-' 로 씁니다."""
    if v is None:
        return None
    s = str(v)
    if s == "" or s == "-":
        return None
    return v


def table_spec(table):
    global _types
    if _types is None:
        _types = json.loads(TYPES_PATH.read_text(encoding="utf-8"))
    if table not in _types:
        raise KeyError("schema_types.json 에 없는 표입니다: %s" % table)
    return _types[table]


def table_columns(table):
    """모든 열입니다(읽기·복사용). 생성 칸도 들어 있습니다."""
    return [c for c, _ in table_spec(table)["columns"]]


def writable_columns(table):
    """INSERT 에 넣을 수 있는 열입니다. MySQL 이 계산하는 생성 칸(vaa 등)은 뺍니다."""
    gen = set(table_spec(table).get("generated", []))
    return [c for c in table_columns(table) if c not in gen]


class Sink:
    """한 트랜잭션 안에서 MySQL 에 씁니다. mirror() 가 만들고 커밋합니다."""

    def __init__(self, con):
        self.con = con

    def columns(self, table):
        return writable_columns(table)

    def value(self, table, column, v, raw=False):
        """raw 면 ''·'-' 를 값 없음으로 바꾸지 않습니다(기본 키 열처럼 NULL 을
        못 받는 열에 부르는 쪽이 고릅니다)."""
        kinds = dict(table_spec(table)["columns"])
        if column not in kinds:
            raise KeyError("%s 에 없는 열입니다: %s" % (table, column))
        try:
            return tm.normalize(v if raw else blank(v), kinds[column])
        except ValueError as e:
            raise ValueError("%s.%s: %s" % (table, column, e)) from None

    def execute(self, sql, params=None):
        with self.con.cursor() as cur:
            cur.execute(sql, params)
            return cur.rowcount

    def query(self, sql, params=None):
        with self.con.cursor() as cur:
            cur.execute(sql, params)
            names = [d[0] for d in cur.description]
            return [dict(zip(names, r)) for r in cur.fetchall()]

    def _write(self, table, columns, rows, tail, batch, raw=()):
        rows = list(rows)
        head = "INSERT INTO %s (%s) VALUES " % (q(table), ", ".join(q(c) for c in columns))
        one = "(%s)" % ", ".join(["%s"] * len(columns))
        for i in range(0, len(rows), batch):
            chunk = rows[i:i + batch]
            params = []
            for r in chunk:
                params.extend(self.value(table, c, r.get(c), c in raw) for c in columns)
            self.execute(head + ", ".join([one] * len(chunk)) + tail, params)
        return len(rows)

    def insert(self, table, columns, rows, batch=BATCH):
        return self._write(table, columns, rows, "", batch)

    def upsert(self, table, columns, keys, rows, touch=None, keep=(), batch=BATCH, raw=()):
        """있으면 고치고 없으면 넣습니다.

        열쇠·keep·touch 를 뺀 열을 새 값으로 덮고, touch 열은 지금 UTC 시각으로
        둡니다. keep 열(보통 created_at)은 넣을 때만 쓰고 고칠 때는 두어,
        "언제부터 있던 선수인지"를 잃지 않습니다. raw 열은 빈 글자를 그대로
        넣습니다(Sink.value).
        """
        keyset = set(keys) | set(keep) | ({touch} if touch else set())
        updatable = [c for c in columns if c not in keyset]
        if not updatable:
            raise ValueError("갱신할 컬럼이 없습니다: %s" % table)
        sets = ["%s=new.%s" % (q(c), q(c)) for c in updatable]
        if touch:
            sets.append("%s=UTC_TIMESTAMP()" % q(touch))
        tail = " AS new ON DUPLICATE KEY UPDATE " + ", ".join(sets)
        return self._write(table, columns, rows, tail, batch, raw)

    def insert_missing(self, table, columns, keys, rows, batch=BATCH):
        """없는 행만 넣습니다.

        MySQL 의 INSERT IGNORE 는 값 잘림·외래키 오류까지 경고로 삼키므로
        쓰지 않습니다.
        """
        k = q(keys[0])
        return self._write(table, columns, rows,
                           " ON DUPLICATE KEY UPDATE %s=%s" % (k, k), batch)

    def refresh_count(self, table):
        """meta_table_counts 를 MySQL 표 전체 행 수로 맞춥니다.

        빠뜨리면 데이터 탐색기가 어제 행 수를 계속 보여 줍니다(src/lib/counts.js).
        """
        n = self.query("SELECT COUNT(*) AS n FROM %s" % q(table))[0]["n"]
        now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        self.upsert("meta_table_counts", ["name", "n", "updated_at"], ["name"],
                    [{"name": table, "n": n, "updated_at": now}])
        return n


def refresh_counts(cur, tables):
    """mirror 를 쓰지 않고 제 연결로 쓰는 스크립트가 커밋하기 전에 부릅니다(Sink.refresh_count 와 같은 일)."""
    for t in tables:
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) "
                    "SELECT '%s', COUNT(*), UTC_TIMESTAMP() FROM %s "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)" % (t, q(t)))


def _connect():
    from migration.mysql import conn as myconn
    return myconn.connect()


def one_line(e):
    return ("%s: %s" % (type(e).__name__, e)).replace("\n", " ")[:300]


def record_failure(job, e):
    path = Path(os.environ.get(FAIL_LOG_ENV) or DEFAULT_FAIL_LOG)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps({
            "job": job, "error": one_line(e),
            "at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        }, ensure_ascii=False) + "\n")
    traceback.print_exc()


def mirror(job, fn, connect=None):
    """fn(Sink) 를 한 트랜잭션으로 MySQL 에 씁니다. fn 의 값을 돌려줍니다.

    늘 씁니다. 실패하면 되돌리고 실패 기록을 남긴 뒤 예외를 올립니다.
    조용히 넘기면 그날 수집이 어디에도 남지 않습니다.
    """
    con = None
    try:
        con = (connect or _connect)()
        with con.cursor() as cur:
            cur.execute("SET SESSION innodb_lock_wait_timeout = %d" % LOCK_WAIT_SEC)
        result = fn(Sink(con))
        con.commit()
        print("MySQL 반영: %s" % job, flush=True)
        return result
    except Exception as e:  # noqa: BLE001
        if con is not None:
            try:
                con.rollback()
            except Exception:  # noqa: BLE001
                pass
        record_failure(job, e)
        raise
    finally:
        if con is not None:
            try:
                con.close()
            except Exception:  # noqa: BLE001
                pass
