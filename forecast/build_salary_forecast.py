# -*- coding: utf-8 -*-
"""다음 시즌 연봉 예상 표(salary_forecast)를 만듭니다. 겨울에 한 번 손으로 돌립니다.

    py -X utf8 -m forecast.build_salary_forecast            # 시험하고 미리 봅니다(운영 DB 는 읽기만 함)
    py -X utf8 -m forecast.build_salary_forecast --write    # 넣기(evan 허락을 받은 뒤)

식은 forecast/salary_forecast.py, 설계는 docs/superpowers/specs/2026-12-31-salary-forecast-design.md 입니다.
배우는 데 쓰는 지난해 연봉은 운영 DB 에 없어 ~/.bstats/salary_forecast/ 의 파일에서 읽습니다(저장소에 올리지 않음).
시험 기준을 지키지 못하면 쓰지 않습니다. 이미 넣은 시즌은 다시 쓰지 않습니다. 발표를 보고 예상을 고치지 않기 위해서입니다.
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

import numpy as np

from forecast import salary_forecast as sf

HOME = Path.home() / ".bstats" / "salary_forecast"
OUT_TEAMS = ("은퇴", "해외")
UNIT = 100   # 금액은 백만 원 단위로 맞춥니다

# 만들지 말지 가르는 기준입니다(설계 3-3). 결과를 보고 바꾸지 않습니다.
MAX_MEDIAN, MIN_WITHIN20, COVERED = .12, .70, (.75, .85)

SQL = {
    "pay": "SELECT player_id, salary_manwon FROM player_salary_season WHERE season = %d",
    "bat": "SELECT player_id, season, pa, war FROM batter_war_season WHERE season >= %d - 2",
    "pit": "SELECT player_id, season, ip_sp + ip_rp, war FROM pitcher_war_season WHERE season >= %d - 2",
    "first": "SELECT player_id, MIN(season) FROM (SELECT player_id, season FROM batter_war_season "
             "UNION ALL SELECT player_id, season FROM pitcher_war_season) t GROUP BY player_id",
    "people": "SELECT player_id, player_name, draft_year FROM players",
    "contracts": "SELECT player_id, first_season, last_season FROM fa_contracts WHERE voided = 0 AND player_id IS NOT NULL",
    "fa": "SELECT player_id FROM depth_roster WHERE kind = 'FA' AND player_id IS NOT NULL AND season = %d + 1",
    "moves": "SELECT player_id, to_team FROM player_moves WHERE player_id IS NOT NULL AND season > %d ORDER BY announced, move_id",
}


def least_pay(season):
    """최저 연봉(만원)입니다. src/routes/payvalue.js 의 minSalary 와 같습니다."""
    return 3300 if season >= 2027 else 3000


def under_contract(contracts, *seasons):
    """그 시즌들 가운데 하나라도 다년 계약이 걸린 선수입니다."""
    return {p for p, a, b in contracts if any(a <= s <= b for s in seasons)}


def records(d):
    """{(선수, 시즌): (타석, 타자 WAR, 이닝, 투수 WAR)}"""
    out = {}
    for p, s, pa, war in d["bat"]:
        out[p, s] = (pa or 0, war or 0, 0, 0)
    for p, s, ip, war in d["pit"]:
        out[p, s] = out.get((p, s), sf.NONE)[:2] + (ip or 0, war or 0)
    return out


def sort_out(d, base, released):
    """(예상할 선수, {까닭: 뺀 선수})입니다. 선수는 이름이 아니라 번호로 맞춥니다."""
    rec, last_move = records(d), dict(d["moves"])
    gone = {p for p, to in last_move.items() if to in OUT_TEAMS}
    free = {p for p in released if last_move.get(p, OUT_TEAMS[0]) in OUT_TEAMS}
    rules = (("다년 계약", under_contract(d["contracts"], base, base + 1)), ("미계약 FA", {p for p, in d["fa"]}),
             ("은퇴·해외", gone), ("방출 뒤 새 구단 없음", free),
             ("1군 기록 없음", {p for p, _ in d["pay"] if (p, base) not in rec}))
    keep, out = [], {why: [] for why, _ in rules}
    for p, _ in sorted(d["pay"]):
        why = next((w for w, group in rules if p in group), None)
        (out[why] if why else keep).append(p)
    return keep, out


def table(d, pay, players, base):
    """식에 넣는 값입니다. pay 는 base 시즌 연봉이고, base 와 그 앞 시즌 기록을 씁니다."""
    rec, first, draft = records(d), dict(d["first"]), {p: y for p, _, y in d["people"]}
    return np.array([sf.features(pay[p], rec.get((p, base), sf.NONE), rec.get((p, base - 1), sf.NONE),
                                 sf.years_of(draft.get(p), first.get(p), base + 1)) for p in players])


def build(d, base, old_pay, ended, released):
    """(시험 결과, 저장할 줄, 뺀 선수)입니다. old_pay 는 base 앞 시즌의 연봉, ended 는 그 시즌에 끝난 다년 계약 선수입니다."""
    now, known = dict(d["pay"]), {p for p, _, _ in d["people"]}
    learn = sorted((set(old_pay) & set(now) & known) - under_contract(d["contracts"], base - 1, base) - set(ended))
    X, y = table(d, old_pay, learn, base - 1), np.array([float(now[p]) for p in learn])
    guess = sf.cross_predict(X, y, least_pay(base))
    result = sf.test(guess, y, least_pay(base))
    keep, out = sort_out(d, base, released)
    least = least_pay(base + 1)
    money = sf.spread(sf.bands(guess, y), sf.predict(sf.fit(X, y), table(d, now, keep, base), least), least)
    money = (np.round(money / UNIT) * UNIT).astype(int)
    return result, [(base + 1, p, base, *map(int, m)) for p, m in zip(keep, money)], out


def failed(t):
    """지키지 못한 기준입니다. 모두 지켰으면 빈 목록입니다."""
    bad = []
    if t.median > MAX_MEDIAN:
        bad.append("오차 중앙값 %.1f%% (%.0f%% 이하여야 함)" % (t.median * 100, MAX_MEDIAN * 100))
    if t.within20 < MIN_WITHIN20:
        bad.append("오차 20%% 안 %.1f%% (%.0f%% 이상이어야 함)" % (t.within20 * 100, MIN_WITHIN20 * 100))
    if not COVERED[0] <= t.covered <= COVERED[1]:
        bad.append("범위에 든 비율 %.1f%% (%.0f~%.0f%% 여야 함)" % (t.covered * 100, COVERED[0] * 100, COVERED[1] * 100))
    return bad


def fetch(cur, base):
    out = {}
    for key, q in SQL.items():
        cur.execute(q % base if "%d" in q else q)
        out[key] = [tuple(float(v) if key in ("bat", "pit") and i > 1 and v is not None else v for i, v in enumerate(r))
                    for r in cur.fetchall()]
    return out


def write(db, rows):
    """한 트랜잭션에서 넣고 다시 읽어 견줍니다. 그 시즌이 이미 있으면 멈춥니다."""
    cur, season = db.cursor(), rows[0][0]
    db.rollback()
    db.begin()
    try:
        cur.execute("SELECT COUNT(*) FROM salary_forecast WHERE season = %d" % season)
        if cur.fetchone()[0]:
            raise SystemExit("%d년 예상이 이미 있습니다. 넣은 예상은 고치지 않습니다" % season)
        cur.executemany("INSERT INTO salary_forecast (season, player_id, base_season, salary_lo, salary_mid, salary_hi) "
                        "VALUES (%s, %s, %s, %s, %s, %s)", rows)
        cur.execute("SELECT season, player_id, base_season, salary_lo, salary_mid, salary_hi FROM salary_forecast "
                    "WHERE season = %d ORDER BY player_id" % season)
        if [tuple(map(int, r)) for r in cur.fetchall()] != sorted(rows):
            raise RuntimeError("넣은 뒤 다시 읽은 값이 다릅니다")
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) SELECT 'salary_forecast', COUNT(*), '%s' FROM salary_forecast "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)"
                    % dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S"))
        db.commit()
    except BaseException:
        db.rollback()
        raise


def main(argv=None):
    from scripts.contracts import apply as link
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base", type=int, default=2026, help="마지막으로 끝난 시즌")
    ap.add_argument("--write", action="store_true")
    a = ap.parse_args(argv)
    read = lambda name: json.loads((HOME / name).read_text(encoding="utf-8"))
    old = {int(p): v for p, v in read("salary_%d.json" % (a.base - 1)).items()}
    ended = {c["player_id"] for c in read("ended_%d.json" % (a.base - 1))}
    released = {p["player_id"] for p in read("released_%d.json" % (a.base + 1))["players"]}
    with link.proxy():
        db = link.connect()
        try:
            cur = db.cursor()
            cur.execute("SET SESSION max_execution_time=10000")
            d = fetch(cur, a.base)
            t, rows, out = build(d, a.base, old, ended, released)
            print("시험 %d명: 오차 중앙값 %.1f%%, 20%% 안 %.1f%%, 범위에 든 비율 %.1f%%"
                  % (t.count, t.median * 100, t.within20 * 100, t.covered * 100))
            print("예상 %d명, 뺀 선수 %s" % (len(rows), {k: len(v) for k, v in out.items()}))
            names, pay = {p: n for p, n, _ in d["people"]}, dict(d["pay"])
            for r in sorted(rows, key=lambda r: -pay[r[1]])[:10]:
                print("  %s %d -> %d ~ %d (가운데 %d)" % (names[r[1]], pay[r[1]], r[3], r[5], r[4]))
            bad = failed(t)
            if bad:
                print("기준을 지키지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad))
                return 1
            if a.write:
                write(db, rows)
                print("넣었습니다: %d줄" % len(rows))
            else:
                print("확인만 했습니다. 넣으려면 --write 를 붙입니다")
        finally:
            db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
