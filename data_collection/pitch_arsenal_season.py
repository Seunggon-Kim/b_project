# -*- coding: utf-8 -*-
"""투수·시즌·구종 집계 표(pitch_arsenal_season)를 만듭니다(2026-12-19).

선수 통계 투구 탭 '구종' 묶음이 읽습니다(GET /stats/pitch_arsenal). 시즌 전체
play_by_play 를 화면이 열릴 때 묶으면 운영 MySQL 에서 2분을 넘어서 미리 셉니다.
MySQL 에서 한 시즌 정규시즌 PBP 를 읽어 계산하고, 그 시즌 행을 한 트랜잭션에서
바꿉니다(pitch_run_value.py 와 같은 방식).

    py data_collection/pitch_arsenal_season.py --season 2024 --dry-run
    py data_collection/pitch_arsenal_season.py --current          # daily
    py data_collection/pitch_arsenal_season.py --from 2016 --to 2026

## 칸

- n: 그 구종 공 수(정규시즌, 구종이 있는 공). 구사율 분모는 그 투수의 n 합입니다.
- n_trk: 구속·무브먼트·릴리스가 모두 잡힌 공 수입니다(2016 은 절반쯤).
- speed: 평균 구속(km/h, 0 은 잰 값이 아니라 뺌).
- pfx_x_cm·pfx_z_cm: 중력을 뺀 무브먼트(원천 인치 × 2.54). 포수 시점, 수평 + 는 1루 쪽.
- vaa: 수직 진입각(도, play_by_play.vaa 생성 칸). 모든 구종을 두고 화면이 포심·싱커만 씁니다.
- rel_x_cm·rel_z_cm: 추적 시작점의 공 위치(원천 ft × 30.48). 시작점은 홈플레이트 뒤 꼭짓점에서
  50ft, 2026-07-16 경기부터 55ft 라 2026 은 두 거리가 섞여 있습니다. 실제 손을 떠나는 곳이
  아니고, 익스텐션은 데이터에 없습니다.

평균 칸은 그 칸 값이 있는 공으로만 내고 소수 셋째 자리로 둡니다. 공이 없으면 NULL.
"""
import argparse
import datetime
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from data_collection import pitch_value_calc as pv  # noqa: E402
from data_collection.mysql_sink import refresh_counts  # noqa: E402
from data_collection.pitch_run_value import NON_REGULAR, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
IN2CM = 2.54
FT2CM = 30.48

# 원천 구종 이름 → 코드입니다. 화면 이름(포심 패스트볼·싱커·스플리터 등)은
# dashboard_js/js/player-analytics/movement.js 의 pitchName 이 정합니다.
CODES = {"직구": "FF", "투심": "SI", "싱커": "SI", "커터": "FC", "슬라이더": "SL",
         "스위퍼": "ST", "커브": "CU", "체인지업": "CH", "포크": "FS", "너클볼": "KN",
         "슬러브": "SV"}

READ_COLS = ("pitcher_ID", "pitch_type", "speed", "pfx_x", "pfx_z", "x0", "z0", "vaa",
             "pa_result", "pitch_result", "balls", "strikes", "px", "pz", "sz_top", "sz_bot")

# 타석·공 결과 분류입니다. 선수 분석 '시즌별 구종 추이'(src/routes/pitchTrend.js)와
# 글자 그대로 같아야 합니다(tests/test_pitch_arsenal_season.py 가 대조, 2026-12-19).
B1 = ("안타", "내야안타", "번트 안타")
BB = ("볼넷", "고의4구", "자동 고의4구", "고의 4구", "자동 고의 4구")
SO = ("삼진", "낫아웃 출루", "낫아웃 다른 주자 수비")
HBP = ("몸에 맞는 볼", "몸에 맞는 공")
SF = ("희생플라이", "희생플라이 실책")
SAC = ("희생번트", "희생번트 실책", "희생번트 야수선택", "희생플라이", "희생플라이 실책")
CI = ("타격방해",)
HIT = B1 + ("2루타", "3루타", "홈런")
SWING = ("타격", "파울", "헛스윙", "번트파울", "번트헛스윙")
WHIFF = ("헛스윙", "번트헛스윙")
LOOK = ("스트라이크",)
BALL = ("볼",)
NOT_AB = set(BB + HBP + SAC + CI)
PD = set(SWING + LOOK + BALL)

# 결과 칸(Savant 구종별 성적, 2026-12-19). 타석 칸은 그 구종 공으로 끝난 타석입니다.
# o_n·o_sw 는 존 밖 공·존 밖 스윙입니다(Chase%, 선수 통계 투수 백분위 탭, 2026-12-20). 존은 타자
# Chase%(batter_run_value)와 같은 pitch_value_calc 의 20인치 존이고, 위치 없는 공은 세지 않습니다.
COUNT_KEYS = ("pa", "ab", "h", "b1", "b2", "b3", "hr", "bb", "hbp", "sf", "so",
              "pd_n", "sw", "wh", "ts_n", "ts_so", "o_n", "o_sw")
COLS = ("season", "pitcher_ID", "pitch_code", "n", "n_trk", "speed", "pfx_x_cm", "pfx_z_cm",
        "vaa", "rel_x_cm", "rel_z_cm") + COUNT_KEYS + ("rv", "rv_n", "updated_at")


def code_of(raw):
    return CODES.get(raw, "OT")


def fetch_sql():
    reg = " AND ".join("gameID NOT LIKE '%s%%%%'" % p for p in NON_REGULAR)
    return ("SELECT " + ", ".join(READ_COLS) + " FROM play_by_play "
            "WHERE game_date >= %s AND game_date < %s AND " + reg +
            " AND pitch_type IS NOT NULL AND pitch_type NOT IN ('', '-', 'null')")


def _avg(s, n, k=1.0):
    return None if n == 0 else round(s / n * k, 3)


def skipped_rows(rows):
    """투수 ID 가 빈 공 수입니다. 원천에 이름만 있고 ID 가 빈 공이 있습니다(2019 1구·2020 11구)."""
    return sum(1 for r in rows if r["pitcher_ID"] is None)


def outside_zone(r):
    """위치가 있고 20인치 존 밖이면 True 입니다(pitch_value_calc.add_discipline 과 같은 존)."""
    px, pz = r.get("px"), r.get("pz")
    if px is None or pz is None:
        return False
    top, bot = pv._box(r)
    return not (abs(px) <= pv.HALF_W and bot <= pz <= top)


def count_outcomes(c, r):
    """한 공의 타석 결과·선구·2스트라이크를 c(COUNT_KEYS 셈)에 더합니다. pitchTrend.js 와 같은 규칙입니다."""
    pa, pr = r.get("pa_result"), r.get("pitch_result")
    if pa:
        c["pa"] += 1
        if pa not in NOT_AB:
            c["ab"] += 1
        if pa in HIT:
            c["h"] += 1
        if pa in B1:
            c["b1"] += 1
        c["b2"] += pa == "2루타"
        c["b3"] += pa == "3루타"
        c["hr"] += pa == "홈런"
        c["bb"] += pa in BB
        c["hbp"] += pa in HBP
        c["sf"] += pa in SF
        c["so"] += pa in SO
    if pr in PD:
        c["pd_n"] += 1
    if pr in SWING:
        c["sw"] += 1
    if pr in WHIFF:
        c["wh"] += 1
    if pr in PD and outside_zone(r):
        c["o_n"] += 1
        c["o_sw"] += pr in SWING
    # 던지기 전 2스트라이크(볼 3·스트라이크 3 은 3·2 로 봄, 선수 분석 bc 의 '-2' 와 같음).
    b, s = r.get("balls"), r.get("strikes")
    if b is not None and s is not None and min(int(s), 2) == 2:
        c["ts_n"] += 1
        c["ts_so"] += bool(pa) and pa in SO


def run_values(rv_rows):
    """pitch_run_value 행(L·R 따로)을 (투수, 구종 코드) → (공 수, 가치 합)으로 묶습니다."""
    out = {}
    for r in rv_rows:
        key = (int(r["pitcher_ID"]), code_of(r["pitch_type"]))
        n, v = out.get(key, (0, 0.0))
        out[key] = (n + int(r["n"]), v + float(r["rv"]))
    return out


def aggregate(season, rows, rv=None):
    """PBP 행(READ_COLS 키의 dict)을 (투수, 구종 코드)마다 한 줄로 묶습니다.

    투수 ID 가 빈 공은 누구 공인지 이을 수 없어 뺍니다(skipped_rows 로 셉니다).
    rv 는 run_values() 결과입니다(없으면 구종 가치 칸이 NULL).
    """
    acc = {}
    for r in rows:
        if r["pitcher_ID"] is None:
            continue
        key = (int(r["pitcher_ID"]), code_of(r["pitch_type"]))
        a = acc.get(key)
        if a is None:
            a = acc[key] = {"n": 0, "trk": 0, "spd": [0.0, 0], "mx": [0.0, 0], "mz": [0.0, 0],
                            "vaa": [0.0, 0], "rx": [0.0, 0], "rz": [0.0, 0],
                            "c": dict.fromkeys(COUNT_KEYS, 0)}
        a["n"] += 1
        count_outcomes(a["c"], r)
        spd, px, pz, x0, z0, vaa = (r["speed"], r["pfx_x"], r["pfx_z"], r["x0"], r["z0"], r["vaa"])
        has_spd = spd is not None and spd > 0
        has_mov = px is not None and pz is not None
        has_rel = x0 is not None and z0 is not None
        if has_spd:
            a["spd"][0] += spd
            a["spd"][1] += 1
        if has_mov:
            a["mx"][0] += px
            a["mx"][1] += 1
            a["mz"][0] += pz
            a["mz"][1] += 1
        if has_rel:
            a["rx"][0] += x0
            a["rx"][1] += 1
            a["rz"][0] += z0
            a["rz"][1] += 1
        if vaa is not None:
            a["vaa"][0] += vaa
            a["vaa"][1] += 1
        if has_spd and has_mov and has_rel:
            a["trk"] += 1
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for (pid, code), a in sorted(acc.items()):
        rv_n, rv_sum = (rv or {}).get((pid, code), (None, None))
        row = {
            "season": season, "pitcher_ID": pid, "pitch_code": code, "n": a["n"], "n_trk": a["trk"],
            "speed": _avg(*a["spd"]),
            "pfx_x_cm": _avg(*a["mx"], IN2CM), "pfx_z_cm": _avg(*a["mz"], IN2CM),
            "vaa": _avg(*a["vaa"]),
            "rel_x_cm": _avg(*a["rx"], FT2CM), "rel_z_cm": _avg(*a["rz"], FT2CM),
            "rv": None if rv_sum is None else round(rv_sum, 3), "rv_n": rv_n,
            "updated_at": now,
        }
        row.update({k: int(v) for k, v in a["c"].items()})
        out.append(row)
    return out


def insert_rows(out):
    return [tuple(r[c] for c in COLS) for r in out]


def write_season(con, season, out):
    cur = con.cursor()
    try:
        con.begin()
        cur.execute("DELETE FROM pitch_arsenal_season WHERE season = %s", (season,))
        cur.executemany("INSERT INTO pitch_arsenal_season (%s) VALUES (%s)"
                        % (", ".join(COLS), ", ".join(["%s"] * len(COLS))), insert_rows(out))
        refresh_counts(cur, ("pitch_arsenal_season",))
        con.commit()
    except Exception:
        con.rollback()
        raise


RV_SQL = "SELECT pitcher_ID, pitch_type, n, rv FROM pitch_run_value WHERE season = %s"


def compute(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    rows = [dict(zip(READ_COLS, r)) for r in cur.fetchall()]
    # 구종 가치는 pitch_run_value.py 가 매일 먼저 만듭니다(daily 순서: 구종 가치 → 구종 집계).
    cur.execute(RV_SQL, (season,))
    rv = run_values([dict(zip(("pitcher_ID", "pitch_type", "n", "rv"), r)) for r in cur.fetchall()])
    return rows, aggregate(season, rows, rv)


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
            pitchers = len({r["pitcher_ID"] for r in out})
            print("%d: PBP %d행, 투수 %d명, 줄 %d, 추적 %d구, 투수 ID 없어 뺀 공 %d, %.1f초"
                  % (season, len(rows), pitchers, len(out), sum(r["n_trk"] for r in out),
                     skipped_rows(rows), time.time() - t), flush=True)
            if not args.dry_run:
                write_season(con, season, out)
                print("%d: 썼습니다" % season, flush=True)
    finally:
        con.close()


if __name__ == "__main__":
    main()
