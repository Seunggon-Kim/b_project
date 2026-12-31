# -*- coding: utf-8 -*-
"""타자·시즌 PBP 보탬 기록 표(batter_season_extra)를 만듭니다(2026-12-20).

선수 분석 타자 Standard·Advanced 표가 읽습니다(GET /players/:id/bat_extra). 공식 시즌
기록(kbo_official_batter_stats)에 없는 칸을 정규시즌 play_by_play 에서 셉니다. 시즌
전체 PBP 를 화면이 열릴 때 훑으면 운영 MySQL 에서 너무 오래 걸려 미리 셉니다.
그 시즌 행을 한 트랜잭션에서 바꿉니다(pitch_arsenal_season.py 와 같은 방식).

    py data_collection/batter_season_extra.py --season 2024 --dry-run
    py data_collection/batter_season_extra.py --current          # daily
    py data_collection/batter_season_extra.py --from 2008 --to 2026

## 칸

- sb·cs: 도루·도루 실패. 설명 글 "1루주자 이름 : 도루로 2루까지 진루" 를 읽고, 누구인지는
  같은 행의 주자 칸(on_1b_id 등, 그 플레이 전 주자)으로 정합니다(동명이인 구분).
  도루 = 도루로·이중도루로·삼중도루로 … 진루/홈인. 도루 실패 = 도루실패아웃·도루실패 기록하며 진루.
  무관심도루·이중도루 실패시 진루(다른 주자가 잡힘)는 도루가 아닙니다.
- np: 본 공 수(투구 결과가 있는 행, 고의 볼 포함). 도루처럼 공이 아닌 행은 뺍니다.
- pa: PBP 타석 수(타석 결과가 있는 행). P/PA 의 분모입니다.
- roe: 실책으로 출루한 타석(타석 결과 '실책'). 희생번트·희생플라이 실책은 넣지 않습니다.
- gidpo: 병살 기회. 타석이 끝난 행 기준으로 1루 주자가 있고 2아웃 전인 타석입니다.
  리그 병살타가 모두 이 안에 듭니다(2024 1,011개 확인).

2024 빅쿼리 사본으로 도루를 맞춰 보면 김도영 40·정수빈 52·황성빈 51·김지찬 42 는 공식과
같고, 조수행 63·박해민 42 는 1개씩 적습니다(원천 글 차이로 봄).
"""
import argparse
import datetime
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection.mysql_sink import refresh_counts  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
FIRST_SEASON = 2008  # play_by_play 가 있는 첫 해

# 2019 까지는 콜론 뒤가 두 칸("이종욱 :  도루로")이라 \s+ 로 받습니다.
SB_RE = re.compile(r"^([123])루주자 \S+ :\s+(?:도루로|이중도루로|삼중도루로) .*(?:진루|홈인)")
CS_RE = re.compile(r"^([123])루주자 \S+ :\s+도루실패")

COUNT_KEYS = ("sb", "cs", "np", "pa", "roe", "gidpo")
COLS = ("season", "player_id") + COUNT_KEYS + ("updated_at",)


def _reg():
    return " AND ".join("gameID NOT LIKE '%s%%%%'" % p for p in NON_REGULAR)


def pitch_sql():
    return ("SELECT batter_ID, pitch_result, pa_result, on_1b_id IS NOT NULL AS on_1b, outs "
            "FROM play_by_play WHERE game_date >= %s AND game_date < %s AND " + _reg())


def steal_sql():
    return ("SELECT description, on_1b_id, on_2b_id, on_3b_id FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + _reg() +
            " AND description LIKE '%%도루%%'")  # 질의 인자 자리(%s)와 함께 보내므로 % 는 %% 로 씁니다


def steals(desc_rows):
    """설명 글 행(description, on_1b_id, on_2b_id, on_3b_id)에서 주자 ID → [도루, 도루 실패] 입니다.

    주자 칸이 빈 행·0 이하 ID(누구인지 모름)는 셀 수 없어 뺍니다.
    """
    out = {}
    for r in desc_rows:
        runners = {"1": r["on_1b_id"], "2": r["on_2b_id"], "3": r["on_3b_id"]}
        for part in (r["description"] or "").split(";"):
            p = part.strip()
            for k, rx in ((0, SB_RE), (1, CS_RE)):
                m = rx.match(p)
                if not m:
                    continue
                pid = runners[m.group(1)]
                if pid is None or int(pid) <= 0:
                    continue
                out.setdefault(int(pid), [0, 0])[k] += 1
    return out


def aggregate(season, pitch_rows, desc_rows):
    """PBP 행을 타자마다 한 줄로 묶습니다. 도루만 있는 주자(대주자)도 한 줄을 받습니다."""
    acc = {}

    def row(pid):
        a = acc.get(pid)
        if a is None:
            a = acc[pid] = dict.fromkeys(COUNT_KEYS, 0)
        return a

    for r in pitch_rows:
        # ID 가 비었거나 자리 채움 값(-1, 2026 에 1행)이면 누구인지 몰라 뺍니다.
        if r["batter_ID"] is None or int(r["batter_ID"]) <= 0:
            continue
        a = row(int(r["batter_ID"]))
        if r["pitch_result"]:
            a["np"] += 1
        pa = r["pa_result"]
        if pa:
            a["pa"] += 1
            a["roe"] += pa == "실책"
            outs = r["outs"]
            a["gidpo"] += bool(r["on_1b"]) and outs is not None and int(outs) < 2
    for pid, (sb, cs) in steals(desc_rows).items():
        a = row(pid)
        a["sb"] += sb
        a["cs"] += cs
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for pid, a in sorted(acc.items()):
        r = {"season": season, "player_id": pid, "updated_at": now}
        r.update({k: int(v) for k, v in a.items()})
        out.append(r)
    return out


def insert_rows(out):
    return [tuple(r[c] for c in COLS) for r in out]


def write_season(con, season, out):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM batter_season_extra WHERE season = %s", (season,))
        cur.executemany("INSERT INTO batter_season_extra (%s) VALUES (%s)"
                        % (", ".join(COLS), ", ".join(["%s"] * len(COLS))), insert_rows(out))
        refresh_counts(cur, ("batter_season_extra",))
        con.commit()
    except Exception:
        con.rollback()
        raise


def compute(con, season):
    cur = con.cursor()
    rng = (season * 10000, (season + 1) * 10000)
    cur.execute(pitch_sql(), rng)
    pitch_rows = [dict(zip(("batter_ID", "pitch_result", "pa_result", "on_1b", "outs"), r))
                  for r in cur.fetchall()]
    cur.execute(steal_sql(), rng)
    desc_rows = [dict(zip(("description", "on_1b_id", "on_2b_id", "on_3b_id"), r)) for r in cur.fetchall()]
    return pitch_rows, aggregate(season, pitch_rows, desc_rows)


def seasons_from_args(args, today):
    if args.season is not None:
        seasons = [args.season]
    elif args.current:
        seasons = [today.year]
    elif args.from_ is not None and args.to is not None:
        seasons = list(range(args.from_, args.to + 1))
    else:
        raise SystemExit("--season, --current, --from/--to 중 하나가 필요합니다")
    if min(seasons) < FIRST_SEASON:
        raise SystemExit("%d 년부터만 만듭니다" % FIRST_SEASON)
    return seasons


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--season", type=int)
    ap.add_argument("--current", action="store_true")
    ap.add_argument("--from", dest="from_", type=int)
    ap.add_argument("--to", type=int)
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--pause", type=float, default=0.0, help="시즌 사이 쉬는 초(DB 부담을 나눔)")
    args = ap.parse_args(argv)
    seasons = seasons_from_args(args, datetime.datetime.now(KST).date())

    from migration.mysql import conn as myconn
    con = myconn.connect()
    try:
        for i, season in enumerate(seasons):
            if i and args.pause:
                time.sleep(args.pause)
            t = time.time()
            rows, out = compute(con, season)
            if not rows:
                print("%d: 정규시즌 PBP 가 없어 건너뜁니다" % season, flush=True)
                continue
            print("%d: PBP %d행, 타자 %d명, 도루 %d, 도루 실패 %d, 실책 출루 %d, %.1f초"
                  % (season, len(rows), len(out), sum(r["sb"] for r in out), sum(r["cs"] for r in out),
                     sum(r["roe"] for r in out), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, out)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
