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
- rel_x_cm·rel_z_cm: 홈플레이트 뒤 꼭짓점에서 50ft 지점의 공 위치(원천 ft × 30.48).
  실제 손을 떠나는 곳보다 1m 남짓 앞입니다. 익스텐션은 데이터에 없습니다.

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

from data_collection.pitch_run_value import NON_REGULAR, seasons_from_args  # noqa: E402

KST = datetime.timezone(datetime.timedelta(hours=9))
IN2CM = 2.54
FT2CM = 30.48

# 원천 구종 이름 → 코드입니다. 화면 이름(포심 패스트볼·싱커·스플리터 등)은
# dashboard_js/js/player-analytics/movement.js 의 pitchName 이 정합니다.
CODES = {"직구": "FF", "투심": "SI", "싱커": "SI", "커터": "FC", "슬라이더": "SL",
         "스위퍼": "ST", "커브": "CU", "체인지업": "CH", "포크": "FS", "너클볼": "KN",
         "슬러브": "SV"}

READ_COLS = ("pitcher_ID", "pitch_type", "speed", "pfx_x", "pfx_z", "x0", "z0", "vaa")
COLS = ("season", "pitcher_ID", "pitch_code", "n", "n_trk", "speed", "pfx_x_cm", "pfx_z_cm",
        "vaa", "rel_x_cm", "rel_z_cm", "updated_at")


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


def aggregate(season, rows):
    """PBP 행(READ_COLS 키의 dict)을 (투수, 구종 코드)마다 한 줄로 묶습니다.

    투수 ID 가 빈 공은 누구 공인지 이을 수 없어 뺍니다(skipped_rows 로 셉니다).
    """
    acc = {}
    for r in rows:
        if r["pitcher_ID"] is None:
            continue
        key = (int(r["pitcher_ID"]), code_of(r["pitch_type"]))
        a = acc.get(key)
        if a is None:
            a = acc[key] = {"n": 0, "trk": 0, "spd": [0.0, 0], "mx": [0.0, 0], "mz": [0.0, 0],
                            "vaa": [0.0, 0], "rx": [0.0, 0], "rz": [0.0, 0]}
        a["n"] += 1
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
        out.append({
            "season": season, "pitcher_ID": pid, "pitch_code": code, "n": a["n"], "n_trk": a["trk"],
            "speed": _avg(*a["spd"]),
            "pfx_x_cm": _avg(*a["mx"], IN2CM), "pfx_z_cm": _avg(*a["mz"], IN2CM),
            "vaa": _avg(*a["vaa"]),
            "rel_x_cm": _avg(*a["rx"], FT2CM), "rel_z_cm": _avg(*a["rz"], FT2CM),
            "updated_at": now,
        })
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
        con.commit()
    except Exception:
        con.rollback()
        raise


def compute(con, season):
    cur = con.cursor()
    cur.execute(fetch_sql(), (season * 10000, (season + 1) * 10000))
    rows = [dict(zip(READ_COLS, r)) for r in cur.fetchall()]
    return rows, aggregate(season, rows)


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
