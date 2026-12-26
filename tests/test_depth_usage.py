# -*- coding: utf-8 -*-
"""뎁스차트의 자리별 기용을 셉니다(2026-12-26). 경기와 선수 번호는 지어낸 것입니다."""
import pandas as pd

from forecast import depth_usage as u

GAME = "20260401LGHH02026"      # LG 가 원정, 한화가 홈입니다


def line(pbp, topbot, pa, batter, pitcher, field, game=GAME, inning=1):
    return dict(gameID=game, inning=inning, inning_topbot=topbot, pa_number=pa, pbp_id=pbp, batter_ID=batter, pitcher_ID=pitcher,
                **{"pos_%d_id" % (i + 2): p for i, p in enumerate(field)})


HOME, AWAY = list(range(12, 20)), list(range(22, 30))      # 두 팀의 포수~우익수


def game():
    """초에는 LG(22~29 와 지명타자 30)가, 말에는 한화(12~19 와 지명타자 20)가 칩니다."""
    out = [line(i, "초", i + 1, b, 11, HOME) for i, b in enumerate(AWAY + [30])]
    return out + [line(100 + i, "말", i + 1, b, 21, AWAY) for i, b in enumerate(HOME + [20])]


def table(rows):
    return {(t, p, pos): n for t, p, pos, n in u.count(pd.DataFrame(rows))}


def test_수비_투수_지명타자를_나눠_셉니다():
    g = table(game())
    assert g[("HH", 12, 2)] == 9 and g[("HH", 11, 1)] == 9 and g[("LG", 21, 1)] == 9
    assert g[("HH", 20, 10)] == 1 and ("HH", 20, 0) not in g
    assert g[("HH", 12, 0)] == 1 and ("HH", 12, 10) not in g


def test_한_타석의_여러_공은_한_번만_셉니다():
    rows = game()
    assert table(rows + [dict(r, pbp_id=r["pbp_id"] + 1000) for r in rows]) == table(rows)


def test_대타는_지명타자로_세지_않습니다():
    g = table(game() + [line(50, "초", 10, 31, 11, HOME)])
    assert not [k for k in g if k[1] == 31]


def test_대타로_들어와_수비한_선수의_타석은_수비한_경기로_셉니다():
    late = [31] + AWAY[1:]
    g = table(game() + [line(50, "초", 10, 31, 11, HOME), line(150, "말", 10, 12, 21, late)])
    assert g[("LG", 31, 0)] == 1 and g[("LG", 31, 2)] == 1 and g[("LG", 22, 2)] == 9


def test_같은_타석_번호라도_이닝이_다르면_다른_타석입니다():
    g = table(game() + [line(60, "초", 1, 22, 11, HOME, inning=2)])
    assert g[("HH", 12, 2)] == 10 and g[("LG", 22, 0)] == 2


def test_수비_칸이_비면_건너뜁니다():
    rows = game()
    rows[0]["pos_2_id"] = None
    assert table(rows)[("HH", 12, 2)] == 8


def full():
    return [(2026, t, i * 100 + pos, pos, 5800, 0) for i, t in enumerate(u.TEAMS.values()) for pos in range(1, 11)]


def test_검사는_구단과_자리와_합을_봅니다():
    assert u.check(full()) == []
    assert "구단이 다릅니다" in u.check([r for r in full() if r[1] != "KT"])[0]
    assert u.check([r for r in full() if not (r[1] == "KT" and r[3] == 10)]) == ["KT: 기록이 없는 자리 [10]"]
    short = [(*r[:4], 5000, 0) if r[1] == "KT" and r[3] == 6 else r for r in full()]
    assert u.check(short) == ["KT: 수비 자리의 합이 5000~5800 로 벌어졌습니다"]
