# -*- coding: utf-8 -*-
"""뎁스차트의 자리별 기용입니다. 한 시즌 문자중계에서 구단·선수·자리마다 타석을 셉니다.

설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 2-1

pos 마다 n 의 뜻이 다릅니다.
  1      투수로 상대한 타석
  2~9    그 자리에서 수비한 타석(포수~우익수)
  10     지명타자로 들어선 타석. 그 경기에서 수비하지 않은 선발 타자입니다
  0      수비도 한 경기에서 들어선 타석. 지명타자의 몫을 구할 때만 씁니다
"""
import pandas as pd

TEAMS = {"HH": "한화", "HT": "KIA", "KT": "KT", "LG": "LG", "LT": "롯데", "NC": "NC", "OB": "두산", "SK": "SSG",
         "SS": "삼성", "WO": "키움"}
PITCHER, FIELD, DH, FIELDED_BAT = 1, tuple(range(2, 10)), 10, 0
STARTERS = 9
MAX_GAP = .05            # 한 구단에서 수비 자리 여덟 개의 합이 이보다 많이 다르면 자료가 이상합니다

SQL = """SELECT p.gameID, p.inning, p.inning_topbot, p.pa_number, p.pbp_id, p.batter_ID, p.pitcher_ID, %s
  FROM play_by_play p JOIN games g ON g.game_id = p.gameID
  WHERE g.game_type = '정규시즌' AND g.season = ?""" % ", ".join("p.pos_%d_id" % i for i in FIELD)
SIDE = ["gameID", "inning_topbot"]
PA = SIDE + ["inning", "pa_number"]


def count(p):
    """[(구단 코드, 선수, pos, 타석)] 입니다. p 는 SQL 의 칸을 가진 표이고 한 타석이 여러 줄이어도 됩니다."""
    top = p.inning_topbot == "초"
    # 경기 번호 9~10번째 글자가 원정, 11~12번째 글자가 홈 팀입니다.
    away, home = p.gameID.str[8:10], p.gameID.str[10:12]
    p = p.assign(bat_team=away.where(top, home), field_team=home.where(top, away))
    parts = []
    for pos, col in [(PITCHER, "pitcher_ID")] + [(i, "pos_%d_id" % i) for i in FIELD]:
        d = p[["field_team", col] + PA].dropna().drop_duplicates().rename(columns={"field_team": "team", col: "player"})
        parts.append(d.assign(pos=pos))
    defense = pd.concat(parts, ignore_index=True)

    b = p[p.batter_ID > 0].groupby(SIDE + ["bat_team", "batter_ID"]).agg(first=("pbp_id", "min")).reset_index()
    n = p[p.batter_ID > 0][["bat_team", "batter_ID"] + PA].drop_duplicates().groupby(SIDE + ["batter_ID"]).size()
    b["n"] = n.reindex(pd.MultiIndex.from_frame(b[SIDE + ["batter_ID"]])).to_numpy()
    b["order"] = b.groupby(SIDE)["first"].rank()
    fielded = set(zip(*(defense[defense.pos != PITCHER][c] for c in ("gameID", "team", "player"))))
    b["fielded"] = [k in fielded for k in zip(b.gameID, b.bat_team, b.batter_ID)]
    b = b[b.fielded | (b.order <= STARTERS)]
    b = b.assign(pos=b.fielded.map({True: FIELDED_BAT, False: DH}))

    got = {}
    for team, player, pos, k in list(defense.groupby(["team", "player", "pos"]).size().reset_index().itertuples(index=False)) \
            + list(b.groupby(["bat_team", "batter_ID", "pos"]).n.sum().reset_index().itertuples(index=False)):
        got[(team, int(player), int(pos))] = int(k)
    return [(*k, v) for k, v in sorted(got.items())]


def rows(con, season, foreign):
    """저장할 줄 (시즌, 구단, 선수, pos, n, 외국인 여부)입니다. foreign 은 외국인 선수 번호 집합입니다."""
    p = pd.read_sql(SQL, con, params=(season,))
    return [(season, TEAMS.get(team, team), player, pos, n, int(player in foreign)) for team, player, pos, n in count(p)]


def check(got):
    """저장해도 되는지 봅니다. 문제가 없으면 빈 목록입니다."""
    total = {}
    for _, team, _, pos, n, _ in got:
        total[(team, pos)] = total.get((team, pos), 0) + n
    teams = {t for t, _ in total}
    bad = []
    if teams != set(TEAMS.values()):
        bad.append("구단이 다릅니다: %s" % ", ".join(sorted(teams)))
    for t in sorted(teams):
        empty = [p for p in (PITCHER, *FIELD, DH) if not total.get((t, p))]
        if empty:
            bad.append("%s: 기록이 없는 자리 %s" % (t, empty))
            continue
        v = [total[(t, p)] for p in FIELD]
        if max(v) - min(v) > MAX_GAP * max(v):
            bad.append("%s: 수비 자리의 합이 %d~%d 로 벌어졌습니다" % (t, min(v), max(v)))
    return bad
