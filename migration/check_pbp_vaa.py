# -*- coding: utf-8 -*-
"""운영 play_by_play.vaa 가 파이썬 식과 같은지 봅니다(읽기만, 2026-12-18).

    BSTATS_MYSQL_SETTINGS=~/.bstats/mysql_proxy.json py -m migration.check_pbp_vaa

vaa 는 MySQL 이 계산하는 생성 칸입니다(migration/mysql/pbp_vaa.sql). 표본 행의
값을 같은 식(FanGraphs)으로 다시 계산해 대조하고, 2024 구종별 평균을 보입니다.
빅쿼리 사본으로 미리 잰 2024 평균은 직구 -4.93, 투심 -5.70, 커브 -9.52 입니다.
"""
import math
import sys

from migration.mysql.conn import connect


def vaa_of(y0, vy0, vz0, ay, az):
    """한 공의 VAA(도)입니다. 계산할 수 없으면 None 입니다."""
    if None in (y0, vy0, vz0, ay, az) or vy0 >= 0 or ay == 0:
        return None
    k = vy0 * vy0 - 2 * ay * (y0 - 17 / 12)
    if k <= 0:
        return None
    vyf = -math.sqrt(k)
    vzf = vz0 + az * (vyf - vy0) / ay
    return round(-math.degrees(math.atan(vzf / vyf)), 3)


def differs(row):
    """(y0, vy0, vz0, ay, az, vaa) 행의 vaa 가 식과 다르면 True 입니다."""
    want, got = vaa_of(*row[:5]), row[5]
    if want is None or got is None:
        return (want is None) != (got is None)
    return abs(want - got) > 0.001


def main():
    con = connect()
    with con.cursor() as cur:
        cur.execute("SELECT y0, vy0, vz0, ay, az, vaa FROM play_by_play "
                    "WHERE game_date BETWEEN 20240101 AND 20241231 ORDER BY pbp_id LIMIT 20000")
        rows = cur.fetchall()
        bad = [r for r in rows if differs(r)]
        print("표본 %d 행 중 식과 다른 행: %d" % (len(rows), len(bad)))
        for r in bad[:5]:
            print("  ", r, "식:", vaa_of(*r[:5]))
        cur.execute("SELECT pitch_type, COUNT(vaa), ROUND(AVG(vaa), 2) FROM play_by_play "
                    "WHERE game_date BETWEEN 20240101 AND 20241231 "
                    "AND pitch_type IN ('직구', '투심', '커브') GROUP BY pitch_type")
        for t, n, a in cur.fetchall():
            print("2024 %s: %d구, 평균 %s도" % (t, n, a))
    return 1 if bad or not rows else 0


if __name__ == "__main__":
    sys.exit(main())
