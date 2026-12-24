# -*- coding: utf-8 -*-
"""수비 제외 WAR 의 식입니다. DB 를 모르는 계산 함수입니다.

설계: docs/superpowers/specs/2026-12-24-war-design.md 3장.
점수 단위의 항목을 더해 승당 득점(RPW)으로 나눕니다.
"""
LEAGUE_WINS = 300.0       # 720경기 시즌의 리그 WAR 합
LEAGUE_GAMES = 720.0
BAT_SHARE, PIT_SHARE = 0.57, 0.43
RUN_SB = 0.2
REPLACEMENT = {"sp": 0.12, "rp": 0.03}
# 팬그래프 포지션 값입니다(수비 162경기당 점수). 투수는 0 입니다.
POSITION_RUNS = {2: 12.5, 3: -12.5, 4: 2.5, 5: 2.5, 6: 7.5, 7: -7.5, 8: 2.5, 9: -7.5}
DH_RUNS = -17.5
POSITION_GAMES = 162.0

WOBA_KEYS = ("ab", "h", "d2", "d3", "hr", "bb", "ibb", "hbp", "sf")


def runs_per_win(runs, outs):
    return 9 * (runs / (outs / 3)) * 1.5 + 3


def war_pools(games):
    """(타자 몫, 투수 몫) 입니다. 720경기면 171승, 129승입니다."""
    total = LEAGUE_WINS * games / LEAGUE_GAMES
    return total * BAT_SHARE, total * PIT_SHARE


def woba_parts(b, w):
    """고의4구를 뺀 wOBA 의 (분자, 분모) 입니다. h 는 전체 안타입니다."""
    ubb = b["bb"] - b["ibb"]
    single = b["h"] - b["d2"] - b["d3"] - b["hr"]
    num = (w["bb"] * ubb + w["hbp"] * b["hbp"] + w["b1"] * single + w["d2"] * b["d2"]
           + w["d3"] * b["d3"] + w["hr"] * b["hr"])
    return num, b["ab"] + ubb + b["sf"] + b["hbp"]


def steal_chances(b):
    """도루 기회입니다: 1루타 + 볼넷 + 사구 − 고의4구."""
    return b["h"] - b["d2"] - b["d3"] - b["hr"] + b["bb"] + b["hbp"] - b["ibb"]


def position_runs(field_outs, dh_pa, pa_per_slot):
    """field_outs 는 {자리 번호: 그 자리에서 잡은 아웃 수} 입니다."""
    runs = sum(POSITION_RUNS.get(p, 0.0) * o / 27 for p, o in field_outs.items())
    return (runs + DH_RUNS * dh_pa / pa_per_slot) / POSITION_GAMES


def batter_war(rows, lg):
    """타자 줄마다 {id, pa, pf, bat, sb_runs, gdp_runs, pos, lg, rep, war} 와 상수를 돌려줍니다.

    rows: id, pa, WOBA_KEYS, gdp, sb, cs, gdp_chances, pf(1 이 중립), field_outs, dh_pa
    lg:   weights(b1·d2·d3·hr·bb·hbp·scale), runs, outs, games, run_gdp, pa_per_slot
    """
    w, pa = lg["weights"], sum(b["pa"] for b in rows)
    rpw = runs_per_win(lg["runs"], lg["outs"])
    parts = [woba_parts(b, w) for b in rows]
    lg_woba = sum(n for n, _ in parts) / sum(d for _, d in parts)
    per_pa = lg["runs"] / pa
    run_cs = -(2 * lg["runs"] / lg["outs"] + 0.075)
    steal = lambda b: b["sb"] * RUN_SB + b["cs"] * run_cs  # noqa: E731
    lg_steal = sum(map(steal, rows)) / sum(map(steal_chances, rows))
    lg_gdp = sum(b["gdp"] for b in rows) / sum(b["gdp_chances"] for b in rows)
    bat_wins = war_pools(lg["games"])[0]

    out = []
    for b, (num, den) in zip(rows, parts):
        woba = num / den if den else lg_woba
        out.append({
            "id": b["id"], "pa": b["pa"], "pf": b["pf"],
            "bat": (woba - lg_woba) / w["scale"] * b["pa"] + (1 - b["pf"]) * per_pa * b["pa"],
            "sb_runs": steal(b) - lg_steal * steal_chances(b),
            "gdp_runs": (b["gdp"] - b["gdp_chances"] * lg_gdp) * lg["run_gdp"],
            "pos": position_runs(b["field_outs"], b["dh_pa"], lg["pa_per_slot"]),
            "rep": bat_wins * rpw * b["pa"] / pa,
        })
    parts4 = ("bat", "sb_runs", "gdp_runs", "pos")
    adjust = -sum(o[k] for o in out for k in parts4) / pa
    for o in out:
        o["lg"] = adjust * o["pa"]
        o["war"] = (sum(o[k] for k in parts4) + o["lg"] + o["rep"]) / rpw
    return out, {"rpw": rpw, "run_cs": run_cs, "bat_wins": bat_wins}


def fip_league(rows, runs, outs):
    """리그 평균 투수의 9이닝당 항목 {hr, bb, k, const} 입니다. 넷을 더하면 리그 RA9 입니다."""
    nine = outs / 27
    lg = {"hr": 13 * sum(p["hr"] for p in rows) / (outs / 3),
          "bb": 3 * sum(p["bb"] + p["hbp"] for p in rows) / (outs / 3),
          "k": -2 * sum(p["so"] for p in rows) / (outs / 3)}
    lg["const"] = runs / nine - sum(lg.values())
    return lg


def split_roles(p):
    """시즌 기록을 문자중계의 역할별 비율로 나눕니다. {역할: (아웃, HR, BB+HBP, K, 경기)}

    아웃을 하나도 못 잡은 역할의 기록은 다른 역할에 붙입니다. 그래야 시즌 합계가 공식
    기록과 같습니다. 문자중계에 없는 투수는 공식 선발 수로 역할을 정합니다.
    """
    seen = p["roles"]
    season = (p["outs"], p["hr"], p["bb"] + p["hbp"], p["so"])
    live = [r for r in ("sp", "rp") if r in seen and seen[r][0] > 0]
    if len(live) < 2:
        role = live[0] if live else ("sp" if p["gs"] else "rp")
        return {role: season + (max(1, sum(v[4] for v in seen.values())),)}
    out = {}
    share_outs = {r: seen[r][0] / sum(seen[x][0] for x in live) for r in live}
    for r in live:
        parts = []
        for i, total in enumerate(season):
            both = sum(seen[x][i] for x in live)
            parts.append(total * (seen[r][i] / both if both else share_outs[r]))
        out[r] = tuple(parts) + (max(1, seen[r][4]),)
    return out


def pitcher_war(rows, lg):
    """투수 줄마다 {id, ip_sp, ip_rp, fipr9, pf, gmli, war_sp, war_rp, war} 와 상수를 돌려줍니다.

    rows: id, outs, hr, bb, hbp, so, gs, roles({역할: (아웃, HR, BB+HBP, K, 경기)}), pf, gmli
    lg:   runs, outs, games, const(fip_league 의 const)
    """
    ra9 = lg["runs"] * 27 / lg["outs"]
    pit_wins = war_pools(lg["games"])[1]
    out = []
    for p in rows:
        o = {"id": p["id"], "pf": p["pf"], "gmli": p["gmli"], "ip_sp": 0.0, "ip_rp": 0.0,
             "war_sp": 0.0, "war_rp": 0.0}
        o["fipr9"] = (13 * p["hr"] + 3 * (p["bb"] + p["hbp"]) - 2 * p["so"]) / (p["outs"] / 3) + lg["const"]
        for role, (outs, hr, bb, k, games) in split_roles(p).items():
            ip = outs / 3
            park_ra9 = ((13 * hr + 3 * bb - 2 * k) / ip + lg["const"]) / p["pf"]
            per_game = min(9.0, ip / games)
            rpw = max(1.0, (((18 - per_game) * ra9 + per_game * park_ra9) / 18 + 2) * 1.5)
            war = ((ra9 - park_ra9) / rpw + REPLACEMENT[role]) * ip / 9
            if role == "rp" and p["gmli"] is not None:
                war *= (1 + p["gmli"]) / 2
            o["ip_" + role], o["war_" + role] = ip, war
        out.append(o)
    corr = (pit_wins - sum(o["war_sp"] + o["war_rp"] for o in out)) / sum(o["ip_sp"] + o["ip_rp"] for o in out)
    for o in out:
        for role in ("sp", "rp"):
            o["war_" + role] += corr * o["ip_" + role]
        o["war"] = o["war_sp"] + o["war_rp"]
    return out, {"lg_ra9": ra9, "pit_wins": pit_wins, "pit_corr": corr}
