# -*- coding: utf-8 -*-
"""행 수 기록(meta_table_counts)이 없거나 다른 표를 찾아 맞춥니다.

    py -m scripts.ops.refresh_table_counts            # 비교만 합니다
    py -m scripts.ops.refresh_table_counts --apply    # 다른 것만 고칩니다

데이터 관리 화면이 이 값을 씁니다. 표를 손으로 만들거나 SQL 파일로 채운 뒤에 돌립니다.
play_by_play 는 세는 데 오래 걸리고 수집이 늘 맞추므로 건너뜁니다.
"""
import argparse
import sys

SKIP = {"play_by_play"}


def plan(cur):
    """[(표, 기록된 행 수 또는 None, 실제 행 수)] 가운데 다른 것만 돌려줍니다."""
    cur.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() "
                "AND table_type = 'BASE TABLE'")
    names = sorted(r[0] for r in cur.fetchall() if not r[0].startswith("meta_") and r[0] not in SKIP)
    cur.execute("SELECT name, n FROM meta_table_counts")
    known = dict(cur.fetchall())
    out = []
    for t in names:
        cur.execute("SELECT COUNT(*) FROM `%s`" % t)
        n = cur.fetchone()[0]
        if known.get(t) != n:
            out.append((t, known.get(t), n))
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args(argv)
    from data_collection.mysql_sink import refresh_counts
    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        cur = con.cursor()
        cur.execute("SET SESSION max_execution_time = 10000")
        rows = plan(cur)
        for t, old, n in rows:
            print("%-30s 기록 %s -> 실제 %d" % (t, "없음" if old is None else old, n))
        print("다른 표 %d개" % len(rows))
        if args.apply and rows:
            refresh_counts(cur, [t for t, _, _ in rows])
            con.commit()
            print("고쳤습니다")
    finally:
        con.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
