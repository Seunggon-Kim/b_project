# -*- coding: utf-8 -*-
"""롤링 순위표(rolling_leaderboard)를 만듭니다(2026-12-20).

선수 통계 '롤링' 묶음(Savant Rolling Windows 모양, GET /stats/rolling)이 읽습니다. 선수마다
정규시즌 타석을 순서대로(pbp_id) 놓고, 시즌 마지막 50·100·250타석(투수는 마지막 50·100·250타자, NOW)과
그 바로 앞 같은 수의 타석(THEN, t_*, 2026-12-21)의 wOBA·타율·장타율, 시즌 전체 값을 둡니다. 타석은 시즌을
넘어 잇지 않습니다(evan). 시즌 타석이 2N 보다 적으면 THEN 은 비웁니다. 리그 전체 선수의 타석을 화면을 열 때마다 훑으면
Worker 계산 한도를 넘어 미리 셉니다. 그 시즌 행을 한 트랜잭션에서 바꿉니다.

    py data_collection/rolling_leaderboard.py --season 2024 --dry-run
    py data_collection/rolling_leaderboard.py --current          # daily
    py data_collection/rolling_leaderboard.py --from 2016 --to 2026

## 계산(선수 분석 '타격 흐름' js/player-analytics/rolling.js 와 같음)

타석 결과 분류는 src/routes/palog.js 와 글자 그대로 같습니다(tests 가 대조).
글자: 1·2·3 루타 · H 홈런 · B 볼넷(고의4구 포함) · P 몸에 맞는 볼 · F 희생플라이 · K 삼진 ·
O 그 밖의 타수 · X 희생번트·타격방해(타석에는 들지만 값에는 안 듦).
- wOBA = (wBB·B + wHBP·P + w1B·1 + w2B·2 + w3B·3 + wHR·H) ÷ (타수 + B + F + P), 가중치는 그 시즌
  kbo_woba_weights_by_season(fg_w*) 입니다(선수 통계와 같은 값).
- 타율 = 안타 ÷ 타수, 장타율 = 루타 ÷ 타수. 타수 = 1·2·3·H·K·O.
role: B 타자(그 타자의 타석), P 투수(그 투수가 상대한 타석).
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection.mysql_sink import refresh_counts  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
FIRST_SEASON = 2016
WINDOWS = (50, 100, 250)

# src/routes/palog.js 와 같은 목록입니다.
B1 = ("안타", "내야안타", "번트 안타")
BB = ("볼넷", "고의4구", "자동 고의4구", "고의 4구", "자동 고의 4구")
SO = ("삼진", "낫아웃 출루", "낫아웃 다른 주자 수비")
HBP = ("몸에 맞는 볼", "몸에 맞는 공")
SF = ("희생플라이", "희생플라이 실책")
SAC = ("희생번트", "희생번트 실책", "희생번트 야수선택", "희생플라이", "희생플라이 실책")
CI = ("타격방해",)

CODE = {}
for _r in B1:
    CODE[_r] = "1"
CODE["2루타"] = "2"
CODE["3루타"] = "3"
CODE["홈런"] = "H"
for _r in BB:
    CODE[_r] = "B"
for _r in HBP:
    CODE[_r] = "P"
for _r in SAC + CI:
    CODE[_r] = "X"
for _r in SF:
    CODE[_r] = "F"
for _r in SO:
    CODE[_r] = "K"

AB_CODES = "123HKO"
TB = {"1": 1, "2": 2, "3": 3, "H": 4}
W_KEY = {"B": "fg_wBB", "P": "fg_wHBP", "1": "fg_w1B", "2": "fg_w2B", "3": "fg_w3B", "H": "fg_wHR"}
# 끝 세 칸(t_*)은 표를 만든 뒤 ALTER 로 더했습니다(migration/mysql/rolling_leaderboard_v2.sql).
COLS = ("season", "role", "player_id", "win", "woba", "ba", "slg", "s_pa", "s_woba", "s_ba", "s_slg",
        "last_date", "updated_at", "t_woba", "t_ba", "t_slg")


def code_of(result):
    return CODE.get(result, "O")


def stats(codes, w):
    """글자 목록의 (wOBA, 타율, 장타율)입니다. 분모가 0 이면 None. w 가 없으면 wOBA 는 None."""
    ab = sum(1 for c in codes if c in AB_CODES)
    h = sum(1 for c in codes if c in TB)
    tb = sum(TB.get(c, 0) for c in codes)
    den = ab + sum(1 for c in codes if c in "BFP")
    woba = None
    if w and den > 0:
        num = sum(float(w.get(W_KEY[c]) or 0) for c in codes if c in W_KEY)
        woba = round(num / den, 4)
    ba = round(h / ab, 4) if ab else None
    slg = round(tb / ab, 4) if ab else None
    return woba, ba, slg


def aggregate(season, rows, w, windows=WINDOWS):
    """타석 행(batter_ID, pitcher_ID, pa_result, game_date, pbp_id 순)을 줄로 묶습니다."""
    seqs = {"B": {}, "P": {}}
    last = {"B": {}, "P": {}}
    for r in rows:
        c = code_of(r["pa_result"])
        for role, key in (("B", "batter_ID"), ("P", "pitcher_ID")):
            pid = r.get(key)
            if pid is None or int(pid) <= 0:
                continue
            seqs[role].setdefault(int(pid), []).append(c)
            last[role][int(pid)] = r.get("game_date")
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for role in ("B", "P"):
        for pid, codes in sorted(seqs[role].items()):
            s_woba, s_ba, s_slg = stats(codes, w)
            for win in windows:
                if len(codes) < win:
                    continue
                woba, ba, slg = stats(codes[-win:], w)
                # THEN: NOW 바로 앞 win 타석(끝에서 win+1 ~ 2·win 번째)입니다.
                t_woba, t_ba, t_slg = (stats(codes[-2 * win:-win], w) if len(codes) >= 2 * win
                                       else (None, None, None))
                out.append({"season": season, "role": role, "player_id": pid, "win": win,
                            "woba": woba, "ba": ba, "slg": slg, "s_pa": len(codes),
                            "s_woba": s_woba, "s_ba": s_ba, "s_slg": s_slg,
                            "last_date": int(last[role][pid]) if last[role][pid] is not None else None,
                            "updated_at": now, "t_woba": t_woba, "t_ba": t_ba, "t_slg": t_slg})
    return out


def fetch_sql():
    reg = " AND ".join("gameID NOT LIKE '%s%%%%'" % p for p in NON_REGULAR)
    return ("SELECT batter_ID, pitcher_ID, pa_result, game_date FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + reg +
            " AND pa_result IS NOT NULL AND pa_result <> '' ORDER BY pbp_id")


WEIGHT_SQL = ("SELECT fg_wBB, fg_wHBP, fg_w1B, fg_w2B, fg_w3B, fg_wHR "
              "FROM kbo_woba_weights_by_season WHERE season = %s")


def compute(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    rows = [dict(zip(("batter_ID", "pitcher_ID", "pa_result", "game_date"), r)) for r in cur.fetchall()]
    cur.execute(WEIGHT_SQL, (season,))
    wr = cur.fetchone()
    w = dict(zip(("fg_wBB", "fg_wHBP", "fg_w1B", "fg_w2B", "fg_w3B", "fg_wHR"), wr)) if wr else None
    return rows, w, aggregate(season, rows, w)


def write_season(con, season, out):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM rolling_leaderboard WHERE season = %s", (season,))
        cur.executemany("INSERT INTO rolling_leaderboard (%s) VALUES (%s)"
                        % (", ".join(COLS), ", ".join(["%s"] * len(COLS))),
                        [tuple(r[c] for c in COLS) for r in out])
        refresh_counts(cur, ("rolling_leaderboard",))
        con.commit()
    except Exception:
        con.rollback()
        raise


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
            rows, w, out = compute(con, season)
            if not rows:
                print("%d: 정규시즌 타석이 없어 건너뜁니다" % season, flush=True)
                continue
            print("%d: 타석 %d, 줄 %d(타자 %d·투수 %d), 가중치 %s, %.1f초"
                  % (season, len(rows), len(out), sum(r["role"] == "B" for r in out),
                     sum(r["role"] == "P" for r in out), "있음" if w else "없음", time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, out)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
