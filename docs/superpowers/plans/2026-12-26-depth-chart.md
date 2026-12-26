# 뎁스차트 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 팀 통계에 '뎁스차트' 탭을 만들어, 구단마다 어느 자리를 누가 맡는지 구장 그림 위에 보여 줍니다. 2027년 예상과 2026년 실제 기용을 단추로 바꿔 봅니다.

**Architecture:** 주간 작업이 문자중계에서 자리별 기용(`depth_usage_season`)과 외국인 예측(`foreign_war_forecast`)을 계산해 표에 씁니다. 외국인 계약과 미계약 FA 는 기사를 보고 `depth_roster` 에 손으로 넣습니다. Worker 의 `GET /stats/depth_chart` 가 이 표들과 이미 있는 예측·이적·병역 표를 읽어 요청 때 계산합니다. 화면은 자료(`parks.js`), 그림(`depth-field.js`), 문자열 조립(`depth.js`)으로 나누고 상태와 이벤트는 `page.js` 가 맡습니다.

**Tech Stack:** Python(pandas, numpy, SQLite), Cloudflare Workers(JavaScript), Cloud SQL MySQL 8.4, 브라우저 JavaScript 와 SVG, `node --test`, pytest

설계: `docs/superpowers/specs/2026-12-26-depth-chart-design.md`

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/depth-chart`(`docs/depth-chart-design` 에서 만듦)입니다. 명령은 worktree 루트에서 Git Bash 로 돌리고 Python 에는 `PYTHONUTF8=1` 을 줍니다(`python` 명령은 없고 `py` 를 씁니다).
- 그 자리 한 시즌의 3% 이상을 맡은 선수만 올립니다. 재계약 외국인 타자의 둘째 자리는 몫이 30% 이상일 때만 올립니다.
- 예측 WAR 에 가능성을 곱하지 않습니다. 2026년 화면에는 WAR 을 쓰지 않습니다. 순위 숫자는 적지 않습니다.
- **병역:** 표는 뺄 선수를 가릴 때만 읽습니다. 응답과 화면에 상태·기간·출처, 빠진 선수의 이름·인원·까닭을 내보내지 않습니다. 저장소, 커밋 메시지, 이 문서에 병역이 걸린 선수의 이름을 적지 않습니다. 입력 파일은 `~/.bstats/military/` 에만 둡니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 기록만 씁니다.
- koreabaseball.com 은 코드·손 실행·웹 조사 어디서도 열지 않습니다. 기사는 그 사이트의 robots.txt 를 먼저 확인하고 엽니다.
- 여백은 `--sp-1`..`--sp-16` 변수만 씁니다. 글꼴은 사이트 글꼴 그대로입니다. 파일 내려받기는 만들지 않습니다.
- 화면 글과 주석은 한국어 '~습니다' 체이고 줄표를 쓰지 않습니다.
- 줄 끝은 파일마다 그대로 둡니다(작업 폴더 CRLF, 저장소 LF). `sed -i` 와 `git stash` 를 쓰지 않습니다.
- **운영 표 만들기와 입력, push, 주간 작업, Worker 배포, Pages 배포는 한 건마다 evan 허락을 받습니다.** 앞 단계의 성공을 확인한 뒤 다음을 시작합니다.
- 커밋 작성자는 `git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit` 이고, 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` 을 붙입니다.

코드 블록의 `file=` 은 새 파일 전체이고, `edit=` 은 있는 파일의 `<<<<` 아래 글을 `====` 아래 글로 바꾸는 것입니다. `<<<<` 아래 글은 그 파일에 한 번만 나옵니다. `C:/tmp/bstats19/apply_plan.py` 가 블록을 그대로 옮깁니다(아래 '블록 옮기기').

## 파일

| 파일 | 하는 일 |
|---|---|
| `data_collection/player_flags.py` | (고침) 외국인으로 잘못 분류된 국내 선수 6명 |
| `forecast/depth_usage.py` | 문자중계에서 구단·선수·자리마다 타석을 셈 |
| `forecast/foreign_forecast.py` | 외국인의 1년 뒤 타석·이닝과 WAR |
| `forecast/build_depth.py` | 표 두 개 계산, 검사, 저장 |
| `migration/mysql/depth_chart.sql`, `depth_roster.sql` | 새 표 세 개와 2027년 명단 |
| `.github/workflows/weekly.yml` | (고침) '뎁스차트 계산' 단계와 '뎁스차트 판정' |
| `src/routes/depthchart.js` | `GET /stats/depth_chart` |
| `dashboard_js/js/team-stats/parks.js` | 구장 윤곽, 구단별 구장과 색. 자료만 있음 |
| `dashboard_js/js/team-stats/depth-field.js` | 구장 그림(SVG) |
| `dashboard_js/js/team-stats/depth.js` | 자료 받기, 설명, 두 표, 도움말 |

## 미리 확인한 것

이 계획의 코드는 2026-12-26 에 저장소 밖 사본(`C:/tmp/bstats19/repo`, main `0430b1d` 위)에서 먼저 돌려 봤습니다. 마지막 상태에서 전체 테스트를 돌렸습니다: JS 747개 통과, Python 1,273개 통과·2개 건너뜀입니다.

- **계산:** 실제 자료로 자리별 기용 1,289줄이 나왔고 승인받은 시안의 자료와 다른 줄이 없습니다. 외국인 예측은 53명입니다. 시안과 견준 22명 가운데 21명이 같고, 한 명은 예측 타석만 1 다르고 WAR 은 같습니다.
- **국내 선수 6명:** 고치기 전후를 다시 쟀습니다. 투수 예측은 110명에서 112명이 되고, 다른 투수의 WAR 은 2027년 최대 0.02, 2028·2029년 최대 0.01 바뀝니다. 타자 140명은 그대로입니다.
- **API:** 시안과 220칸을 견줬습니다. 남은 차이는 반올림, 값이 같은 선수의 순서, 그리고 규칙 차이 하나입니다. 2026년 두산의 외국인 타자 한 명의 주 위치가 시안은 지명타자, 새 코드는 1루수입니다. 두 해 모두 같은 방법으로 정한다는 설계 3-1 을 따른 결과입니다.
- **그림:** 시안의 그리기 코드와 함께 돌려 글자 1,262개의 위치, 크기, 내용이 모두 같았습니다.
- **화면:** 10개 구단 × 두 해 × 밝은·다크 모드를 너비 360·390·768·861·1000·1001·1100 에서 자동으로 검사했습니다(280가지). 글자 겹침, 잘림, 윤곽 이탈, 칸 넘침, 가로 넘침, 콘솔 오류가 없었습니다. 사진으로는 KT·두산·롯데의 다크 모드와 이름이 같은 두 쌍의 태어난 해 표시를 봤습니다.
- **시안에서 바꾼 것 두 가지:** 시안은 너비 860 까지 휴대폰용 그림을 썼는데, 861~1000 에서 그림의 작은 글자가 7px 까지 작아져 1000 까지로 넓히고 그림 폭을 600px 로 제한했습니다. 휴대폰에서는 탭 여섯 개가 세 줄이 되어 양옆 여백을 줄여 두 줄로 만들었습니다.
- **화면 테스트:** 코드를 15가지로 틀리게 바꿔 봤고 모두 잡았습니다.
- **기존 탭:** 고치기 전 화면과 나란히 띄워 다섯 탭의 요소 위치, 크기, 색, 글자를 너비 1100 과 360 에서 견줬습니다. 네 탭은 다른 것이 없습니다. 연봉 효율 탭은 1100 에서 선택 칸 높이가 2px 다르게 잡힐 때가 있었고, 다시 잰 세 번 중 두 번은 같았습니다. 글꼴이 뜨는 시점의 차이로 봅니다.
- **이 문서의 블록:** 설계 커밋 위의 빈 사본에 작업 순서대로 옮겨, 작업마다 테스트가 먼저 실패하고 코드를 넣으면 통과하는지 봤습니다. 마지막 파일은 시험한 사본과 모두 같았습니다.

가장 작은 글자는 너비 360 에서 7.9px(이름 옆의 FA, 태어난 해)이고 승인받은 시안과 같은 크기입니다.

아직 돌려 보지 않은 것은 운영 표 만들기와 입력(`ddl.py --apply`, `military.py`), 주간 작업, Worker·Pages 배포, `after.py`, `api_check.mjs` 입니다.

### 블록 옮기기

```bash
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-26-depth-chart.md <작업 번호> tests   # 그 작업의 테스트만
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-26-depth-chart.md <작업 번호> code    # 나머지
```

바꿀 글이 정확히 한 번 나오지 않으면 아무 파일도 쓰지 않고 멈춥니다. 이 도구가 없으면 블록을 손으로 옮깁니다.

---

### Task 0: 브랜치

- [ ] **Step 1: 확인하고 브랜치 만들기**

```bash
git fetch origin && git status --short && git log --oneline origin/main..HEAD
git switch -c feat/depth-chart
```

Expected: `status` 는 비어 있고 앞선 커밋은 모두 `docs:` 입니다. origin/main 이 `0430b1d` 가 아니면 새 커밋이 이 계획의 파일을 바꿨는지 먼저 봅니다.

### Task 1: 국내 선수 6명의 분류

**Files:**
- Modify: `data_collection/player_flags.py`
- Test: `tests/test_player_flags_season.py`

**Interfaces:**
- Consumes: `classify_player(선수 번호, 경력) -> (…, 외국인 여부)`(이미 있음)
- Produces: `KOREAN_OVERRIDES` 에 여섯 명. Task 2·3 의 외국인 집합이 이 함수를 거칩니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```text edit=tests/test_player_flags_season.py
<<<<

def test_부르는_곳이_시즌을_박지_않습니다():
====

def test_외국에서_학교를_다닌_한국_선수는_국내입니다():
    # 여섯 명의 경력은 나라 이름으로 시작합니다. 번호로 바로잡지 않으면 외국인이 됩니다.
    for pid in ("68092", "68260", "62022", "63295", "79720", "63077"):
        assert pf.classify_player(pid, "일본 고교")[1] == 0
    assert pf.classify_player("99998", "일본 고교")[1] == 1


def test_부르는_곳이_시즌을_박지_않습니다():
>>>>
```

- [ ] **Step 2: 실패 확인** `py -m pytest -q tests/test_player_flags_season.py` → 새 테스트 하나가 실패

- [ ] **Step 3: 고치기**

```text edit=data_collection/player_flags.py
<<<<
    "50202": "안권수(재일교포, 한국선수)",
====
    "50202": "안권수(재일교포, 한국선수)",
    # 외국에서 학교를 다녀 career 가 나라 이름으로 시작하는 한국 선수입니다(2026-12-26, 선수 2,172명을 모두 확인).
    "68092": "한두솔",
    "68260": "현도훈",
    "62022": "오두철",
    "63295": "유창준",
    "79720": "강병수",
    "63077": "황목치승",
>>>>
```

- [ ] **Step 4: 통과 확인** `py -m pytest -q tests/test_player_flags_season.py`

- [ ] **Step 5: 커밋** `fix: classify six more Korean players as domestic`

### Task 2: 자리별 기용

**Files:**
- Create: `forecast/depth_usage.py`
- Test: `tests/test_depth_usage.py`

**Interfaces:**
- Produces: `count(p) -> [(구단 코드, 선수, pos, 타석)]`, `rows(con, season, foreign) -> [(season, team_id, player_id, pos, n, is_foreign)]`, `check(rows) -> [문제]`. `pos` 의 뜻은 설계 2-1 의 표입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```python file=tests/test_depth_usage.py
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
```

- [ ] **Step 2: 실패 확인** `py -m pytest -q tests/test_depth_usage.py` → `forecast.depth_usage` 가 없어 실패

- [ ] **Step 3: 구현**

```python file=forecast/depth_usage.py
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
```

- [ ] **Step 4: 통과 확인** `py -m pytest -q tests/test_depth_usage.py`

- [ ] **Step 5: 커밋** `feat: count depth chart usage by position`

### Task 3: 외국인 예측과 저장

**Files:**
- Create: `forecast/foreign_forecast.py`, `forecast/build_depth.py`
- Test: `tests/test_build_depth.py`

**Interfaces:**
- Consumes: Task 2 의 `rows`·`check`, `build_war_forecast` 의 `foreigners`·`load_bat`·`load_pit`·`KINDS`, `build_wrc_forecast` 의 `DB`·`base_season`
- Produces: `foreign_forecast.forecast(kind, data, base, skip) -> [Row(player_id, role, vol_mix, war_mix, vol_dom, war_dom)]`, `build_depth.USAGE`·`FOREIGN`(표 이름)·`COLS`, `build_depth.main(argv, today=None) -> 0 또는 1`

- [ ] **Step 1: 실패하는 테스트 쓰기**

```python file=tests/test_build_depth.py
# -*- coding: utf-8 -*-
"""뎁스차트 표 두 개를 만들고 저장합니다(2026-12-26). 자료는 지어낸 것입니다."""
import datetime as dt

import numpy as np
import pytest

from forecast import build_depth as b
from forecast import build_war_forecast as war_build
from forecast import foreign_forecast as f
from tests.test_build_war_forecast import db  # noqa: F401
from tests.test_war_forecast import league_arms, league_war

TODAY = dt.date(2026, 12, 26)
USAGE_ROWS = [(2026, "한화", 1, 3, 5000, 1)]


def bats(foreign):
    return league_war()._replace(foreign=set(foreign))


def test_국내로_학습한_값은_사이트_식에_외국인_줄만_더한_값입니다():
    data = bats(range(1, 40))
    rows = f.forecast("bat", data, 2026)
    assert rows and {r.player_id for r in rows} <= data.foreign and {r.role for r in rows} == {"BAT"}
    # 외국인의 기록을 바꿔도 다른 외국인의 dom 은 그대로이고 mix 는 바뀝니다.
    who = rows[0].player_id
    wars = {k: (x._replace(war=x.war + 5) if k[0] in data.foreign - {who} else x) for k, x in data.wars.items()}
    again = next(r for r in f.forecast("bat", data._replace(wars=wars), 2026) if r.player_id == who)
    assert again.vol_dom == rows[0].vol_dom
    assert again.war_mix != rows[0].war_mix


def test_mix_는_식과_평균의_가운데입니다(monkeypatch):
    monkeypatch.setattr(f, "average", lambda *a: 3.0)
    low = {r.player_id: r.war_mix for r in f.forecast("bat", bats(range(1, 40)), 2026)}
    monkeypatch.setattr(f, "average", lambda *a: 5.0)
    high = {r.player_id: r.war_mix for r in f.forecast("bat", bats(range(1, 40)), 2026)}
    assert low and all(high[p] - low[p] == pytest.approx(1, abs=.011) for p in low)


def test_사례가_적으면_mix_를_비웁니다():
    rows = f.forecast("bat", bats([1]), 2026)
    assert all(r.vol_mix is None and r.war_mix is None and r.war_dom is not None for r in rows)
    assert f.forecast("bat", bats([]), 2026) == []


def test_평균은_다음_해에도_뛴_외국인만_셉니다():
    n = 20
    t = f.w.Table([(1, 2020)] * n, np.ones(n, int), np.full(n, 2021), None, np.array([300.0] * 15 + [0.0] * 5),
                  np.array([2.0] * 15 + [0.0] * 5))
    every = np.ones(n, bool)
    assert f.average(t, 2026, every, every) == 2.0
    assert f.average(t, 2020, every, every) is None        # 아직 오지 않은 해는 쓰지 않습니다


def test_투수는_역할마다_나눕니다():
    rows = f.forecast("pit", league_arms()._replace(foreign=set(range(1, 120, 3))), 2026)
    assert {r.role for r in rows} == {"SP", "RP"}


def fake(monkeypatch, usage=None, foreign=None):
    monkeypatch.setattr(b, "DB", war_build.DB)
    monkeypatch.setattr(b, "usage", usage or (lambda con, base: (USAGE_ROWS, [])))
    monkeypatch.setattr(b, "foreign", foreign or (lambda con, base: ([(2027, 1, 2026, "BAT", None, None, 400.0, 1.5)], [])))


def has(con, table):
    return bool(con.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (table,)).fetchone())


def test_저장은_write_를_줄_때만_하고_옛_줄을_모두_바꿉니다(db, monkeypatch):  # noqa: F811
    fake(monkeypatch)
    assert b.main([], TODAY) == 0 and not has(db, b.USAGE)
    assert b.main(["--write"], TODAY) == 0 and b.main(["--write"], TODAY) == 0
    assert db.execute("SELECT * FROM depth_usage_season").fetchall() == USAGE_ROWS
    for t in (b.USAGE, b.FOREIGN):
        assert tuple(c[1] for c in db.execute("PRAGMA table_info(%s)" % t)) == b.COLS[t]


def test_한_표가_실패해도_다른_표는_저장하고_1_로_끝냅니다(db, monkeypatch):  # noqa: F811
    def boom(con, base):
        raise ValueError("x")
    fake(monkeypatch, usage=boom)
    assert b.main(["--write"], TODAY) == 1
    assert not has(db, b.USAGE) and has(db, b.FOREIGN)
    fake(monkeypatch, foreign=lambda con, base: ([], ["문제"]))
    assert b.main(["--write"], TODAY) == 1
    assert has(db, b.USAGE) and db.execute("SELECT COUNT(*) FROM foreign_war_forecast").fetchone() == (1,)


def test_외국인_검사는_인원과_범위를_봅니다():
    ok = [f.Row(i, "BAT", 400.0, 3.0, 400.0, 2.0) for i in range(6)]
    assert b.check_foreign("bat", ok) == []
    assert "외국인이 2명" in b.check_foreign("bat", ok[:2])[0]
    assert "이상합니다" in b.check_foreign("bat", ok + [f.Row(9, "BAT", 400.0, 30.0, 400.0, 2.0)])[0]
    assert b.check_foreign("bat", ok + [f.Row(9, "BAT", None, None, 400.0, 2.0)]) == []


def test_실제_읽기와_이어집니다(db):  # noqa: F811
    rows, bad = b.foreign(db, 2026)
    assert {r[1] for r in rows} <= {1, 1001} and any("외국인이" in x for x in bad)
```

- [ ] **Step 2: 실패 확인** `py -m pytest -q tests/test_build_depth.py` → `forecast.build_depth` 가 없어 실패

- [ ] **Step 3: 구현**

```python file=forecast/build_depth.py
# -*- coding: utf-8 -*-
"""뎁스차트가 읽는 표 두 개(자리별 기용 depth_usage_season, 외국인 예측 foreign_war_forecast)를 만듭니다.

주간 작업에서 타석·WAR 예측 다음에 돕니다. 계산은 forecast/depth_usage.py 와 forecast/foreign_forecast.py 에 있습니다.
설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md

    py forecast/build_depth.py            # 미리보기
    py forecast/build_depth.py --write    # 반영

두 표는 따로 저장합니다. 계산이 실패하거나 검사를 통과하지 못한 표는 쓰지 않고, 하나라도 그러면 1 로 끝냅니다.
"""
import argparse
import sqlite3
import sys
import traceback
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
for _p in (ROOT, ROOT / "data_collection"):
    if str(_p) not in sys.path:
        sys.path.insert(0, str(_p))

from forecast import build_war_forecast as war_build  # noqa: E402
from forecast import build_wrc_forecast as wrc_build  # noqa: E402
from forecast import depth_usage, foreign_forecast  # noqa: E402

DB = wrc_build.DB
MIN_FOREIGN = {"bat": 5, "pit": 10}      # 외국인이 이보다 적으면 자료가 빠진 것입니다

USAGE, FOREIGN = "depth_usage_season", "foreign_war_forecast"
COLS = {USAGE: ("season", "team_id", "player_id", "pos", "n", "is_foreign"),
        FOREIGN: ("season", "player_id", "base_season", "role", "vol_mix", "war_mix", "vol_dom", "war_dom")}
DDL = {USAGE: """CREATE TABLE IF NOT EXISTS depth_usage_season (
    season INTEGER NOT NULL, team_id TEXT NOT NULL, player_id INTEGER NOT NULL, pos INTEGER NOT NULL,
    n INTEGER NOT NULL, is_foreign INTEGER NOT NULL, PRIMARY KEY (season, team_id, player_id, pos))""",
       FOREIGN: """CREATE TABLE IF NOT EXISTS foreign_war_forecast (
    season INTEGER NOT NULL, player_id INTEGER NOT NULL, base_season INTEGER NOT NULL, role TEXT NOT NULL,
    vol_mix REAL, war_mix REAL, vol_dom REAL NOT NULL, war_dom REAL NOT NULL, PRIMARY KEY (season, player_id))"""}


def usage(con, base):
    """(줄, 문제)입니다."""
    rows = depth_usage.rows(con, base, war_build.foreigners(con))
    return rows, depth_usage.check(rows)


def check_foreign(kind, rows):
    bad, (lo, hi) = [], war_build.KINDS[kind].limits
    if len(rows) < MIN_FOREIGN[kind]:
        bad.append("%s 외국인이 %d명입니다(%d명 이상이어야 함)" % (war_build.KINDS[kind].name, len(rows), MIN_FOREIGN[kind]))
    for r in rows:
        for vol, war in ((r.vol_mix, r.war_mix), (r.vol_dom, r.war_dom)):
            if vol is not None and not (lo <= vol <= hi and war_build.WAR_LOW <= war <= war_build.WAR_HIGH):
                bad.append("값이 이상합니다: %s" % (tuple(r),))
    return bad


def foreign(con, base):
    """(줄, 문제)입니다. 타자와 투수를 한 표에 담습니다."""
    rows, bad = [], []
    for kind, load in (("bat", war_build.load_bat), ("pit", war_build.load_pit)):
        data, gone = load(con, base)
        got = foreign_forecast.forecast(kind, data, base, gone)
        bad += check_foreign(kind, got)
        rows += [(base + 1, r.player_id, base, *r[1:]) for r in got]
    return rows, bad


def write(con, table, rows):
    """표를 한 트랜잭션에서 통째로 바꿉니다."""
    con.commit()
    con.isolation_level = None
    con.execute("BEGIN")
    try:
        con.execute(DDL[table])
        con.execute("DELETE FROM %s" % table)
        con.executemany("INSERT INTO %s VALUES (%s)" % (table, ", ".join("?" * len(COLS[table]))), rows)
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise


def main(argv, today=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args(argv)
    con, failed = sqlite3.connect(DB), []
    try:
        base = wrc_build.base_season(con, today)
        for table, make in ((USAGE, usage), (FOREIGN, foreign)):
            try:
                rows, bad = make(con, base)
                print("\n[%s] 시즌 %d, %d줄" % (table, base, len(rows)))
                if bad:
                    print("검사를 통과하지 못해 쓰지 않습니다.\n  " + "\n  ".join(bad[:20]))
                elif args.write:
                    write(con, table, rows)
                    print("반영 완료")
                else:
                    print("[DRY RUN] 반영하지 않았습니다. --write 를 주십시오.")
            except Exception:  # 한 표가 실패해도 다른 표는 이어서 합니다.
                traceback.print_exc()
                bad = ["오류"]
            if bad:
                failed.append(table)
        if failed:
            print("\n실패: %s" % ", ".join(failed))
        return 1 if failed else 0
    finally:
        con.close()


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
```

```python file=forecast/foreign_forecast.py
# -*- coding: utf-8 -*-
"""외국인 선수의 1년 뒤 타석·이닝과 WAR 입니다. DB 를 모르는 계산 함수만 둡니다. 뎁스차트가 씁니다.

설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 2-2

값이 두 벌입니다.
  mix   재계약 외국인. 외국인도 넣어 학습한 사이트 식과, 과거에 다음 해에도 뛴 외국인의 평균 WAR 을 반씩 섞습니다
  dom   아시아쿼터. 국내 선수로 학습한 사이트 식 그대로입니다
식은 war_forecast.py 의 것을 그대로 부릅니다. 국내 선수의 예측은 바꾸지 않습니다.
"""
from collections import namedtuple

import numpy as np

from forecast import war_forecast as w
from forecast import wrc_forecast as wf

Row = namedtuple("Row", "player_id role vol_mix war_mix vol_dom war_dom")
MIN_CASES = 12           # 과거 사례가 이보다 적으면 평균을 내지 않고 mix 를 비웁니다


def average(table, base, foreign, group):
    """과거에 다음 해에도 뛴 외국인의 평균 WAR 입니다. group 은 같은 역할의 줄입니다."""
    k = group & foreign & (table.h == 1) & (table.vol > 0) & (table.end >= wf.FIRST_TEST) & (table.end <= base)
    return float(table.war[k].mean()) if k.sum() >= MIN_CASES else None


def bat_model(d, table, train, test, base):
    vol = w.fit(table, train, test, w.BAT_LIMITS)[0]
    return vol, w.bat_war(d, table, test, vol, base)[0]


def pit_model(t, train, test):
    vol, _, a, b = w.pit_fit(t, train, test)
    return vol[test], ((a + b) / 2)[test]


def forecast(kind, data, base, skip=()):
    """base 시즌에 100타석(투수 30이닝) 이상인 외국인의 줄입니다. kind 는 bat 이나 pit 입니다."""
    every = data._replace(foreign=set())      # 표에 외국인도 넣습니다
    if kind == "bat":
        table = w.bat_table(every, base)
        groups = {"BAT": np.ones(len(table.keys), bool)}
        model = lambda train, test: bat_model(every, table, train, test, base)  # noqa: E731
    else:
        t = w.pit_table(every, base)
        table, groups = t.table, {"SP": t.start, "RP": ~t.start}
        model = lambda train, test: pit_model(t, train, test)  # noqa: E731
    foreign = np.array([p in data.foreign for p, _ in table.keys])
    past = table.end <= base
    test = foreign & (table.h == 1) & np.array([s == base and p not in skip for p, s in table.keys])
    if not test.any():
        return []
    vol_all, war_all = model(past, test)
    vol_dom, war_dom = model(past & ~foreign, test)
    mean = {role: average(table, base, foreign, g) for role, g in groups.items()}
    out = []
    for n, i in enumerate(np.where(test)[0]):
        role = next(r for r, g in groups.items() if g[i])
        m = mean[role]
        out.append(Row(table.keys[i][0], role, None if m is None else round(float(vol_all[n]), 1),
                       None if m is None else round((float(war_all[n]) + m) / 2, 2),
                       round(float(vol_dom[n]), 1), round(float(war_dom[n]), 2)))
    return sorted(out)
```

- [ ] **Step 4: 통과 확인** `py -m pytest -q tests/test_build_depth.py tests/test_depth_usage.py`

- [ ] **Step 5: 커밋** `feat: build depth chart usage and foreign forecasts`

### Task 4: 표 등록, 명단, 주간 작업

**Files:**
- Create: `migration/mysql/depth_chart.sql`, `migration/mysql/depth_roster.sql`
- Modify: `migration/mysql/schema.sql`, `migration/mysql/schema_types.json`, `database/column_descriptions.json`, `database/lineage_writes.json`, `migration/sqlite_to_d1.py`, `.github/workflows/weekly.yml`, `dashboard_js/data/table_lineage.json`(만드는 파일)
- Test: `tests/test_depth_roster.py`, `tests/test_forecast_pipeline.py`, `tests/test_workflow_deps.py`

**Interfaces:**
- Consumes: Task 3 의 `build_depth.USAGE`·`FOREIGN`·`COLS`
- Produces: 표 `depth_usage_season`, `foreign_war_forecast`, `depth_roster`. 칸은 설계 2장과 같습니다. 주간 두 표는 올리는 목록에만 넣고 받는 목록에는 넣지 않습니다.

명단은 2026-12-26 에 기사 원문으로 이름과 구단을 확인한 외국인 37명과 미계약 FA 7명입니다. 새 외국인 타자 하인즈의 자리(우익수)는 기사에 없어 evan 이 정한 값입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```python file=tests/test_depth_roster.py
# -*- coding: utf-8 -*-
"""뎁스차트 명단(외국인 계약과 미계약 FA)의 입력 파일을 봅니다(2026-12-26). SQLite 에 넣어 줄마다 검사합니다."""
import re
import sqlite3
from collections import Counter
from pathlib import Path

import pytest

from forecast.depth_usage import TEAMS

SQL = (Path(__file__).resolve().parent.parent / "migration/mysql/depth_roster.sql").read_text(encoding="utf-8")
LIMIT = {"외국인": 3, "아시아쿼터": 1}


@pytest.fixture(scope="module")
def rows():
    con = sqlite3.connect(":memory:")
    con.row_factory = sqlite3.Row
    cols = re.findall(r"^  (`\w+`)", SQL, re.M)
    con.execute("CREATE TABLE depth_roster (%s, UNIQUE (`roster_id`))" % ", ".join(cols))
    con.executescript(re.search(r"INSERT INTO.*?;\n", SQL, re.S).group(0))
    return con.execute("SELECT * FROM depth_roster").fetchall()


def test_구분은_외국인과_FA_둘입니다(rows):
    assert {r["kind"] for r in rows} == {"외국인", "FA"}


def test_외국인은_구단마다_정원_안입니다(rows):
    foreign = [r for r in rows if r["kind"] == "외국인"]
    assert {r["team_id"] for r in foreign} <= set(TEAMS.values())
    for (_, _, quota), n in Counter((r["season"], r["team_id"], r["quota"]) for r in foreign).items():
        assert n <= LIMIT[quota]


def test_신규는_번호가_없고_자리가_있으며_재계약은_번호가_있습니다(rows):
    for r in rows:
        if r["kind"] == "FA":
            assert r["player_id"] and (r["team_id"], r["quota"], r["is_new"], r["pos"]) == (None,) * 4, r["player_name"]
        elif r["is_new"]:
            assert r["player_id"] is None and r["pos"] in {"SP", "RP", *map(str, range(2, 11))}, r["player_name"]
        else:
            assert r["player_id"] and r["pos"] in {"SP", "RP", None}, r["player_name"]


def test_한_시즌에_같은_선수가_두_번_없습니다(rows):
    keys = Counter((r["season"], r["player_id"] or (r["player_name"], r["team_id"])) for r in rows)
    assert max(keys.values()) == 1


def test_출처는_기사입니다(rows):
    for r in rows:
        assert r["source_title"] and re.match(r"https?://", r["source_url"]) and "koreabaseball" not in r["source_url"]
        assert re.fullmatch(r"20\d\d-\d\d-\d\d", r["source_date"])
```

```text edit=tests/test_forecast_pipeline.py
<<<<

from forecast import build_war_forecast as bw
====

from forecast import build_depth as bd
from forecast import build_war_forecast as bw
>>>>
<<<<
          "pitcher_war_forecast": ("pitcher_war_forecast.sql", bw.KINDS["pit"].cols)}
====
          "pitcher_war_forecast": ("pitcher_war_forecast.sql", bw.KINDS["pit"].cols),
          "depth_usage_season": ("depth_chart.sql", bd.COLS[bd.USAGE]), "foreign_war_forecast": ("depth_chart.sql", bd.COLS[bd.FOREIGN]),
          "depth_roster": ("depth_roster.sql", ("roster_id", "season", "kind", "player_id", "player_name", "team_id", "quota", "is_new", "pos",
                                                "source_title", "source_url", "source_date"))}
>>>>
<<<<

def test_병역_표는_빅쿼리에_복사하지_않습니다():
====

def test_뎁스차트_표는_올리기만_하고_내려받지_않습니다():
    tables = {bd.USAGE, bd.FOREIGN}
    assert tables <= set(sqlite_to_d1.DERIVED_TABLES) and not tables & set(mysql_to_sqlite.PIPELINE_TABLES)
    # 명단은 손으로 넣으므로 주간 작업이 건드리지 않습니다.
    assert "depth_roster" not in sqlite_to_d1.DERIVED_TABLES


def test_뎁스차트_계산이_실패해도_다른_결과는_올리고_실행은_빨갛게_끝냅니다():
    run, judge = step("뎁스차트 계산"), step("뎁스차트 판정")
    assert "if: steps.war.outcome == 'success'" in run and "continue-on-error: true" in run
    assert "python forecast/build_depth.py --write" in run
    assert "steps.depth.outcome == 'failure'" in judge and "exit 1" in judge
    text = (ROOT / ".github/workflows/weekly.yml").read_text(encoding="utf-8")
    assert text.index("타석·WAR 예측 계산\n") < text.index("뎁스차트 계산\n") < text.index("결과 표 적재\n")


def test_병역_표는_빅쿼리에_복사하지_않습니다():
>>>>
```

```text edit=tests/test_workflow_deps.py
<<<<
        "forecast/build_war_forecast.py",
====
        "forecast/build_war_forecast.py",
        "forecast/build_depth.py",
>>>>
```

- [ ] **Step 2: 실패 확인** `py -m pytest -q tests/test_depth_roster.py tests/test_forecast_pipeline.py tests/test_workflow_deps.py` → SQL 파일과 주간 작업 단계가 없어 실패

- [ ] **Step 3: 표와 등록**

```text edit=.github/workflows/weekly.yml
<<<<

      # 계산 결과를 MySQL 에 씁니다(sqlite_to_d1 의 mirror).
====

      # 뎁스차트의 자리별 기용과 외국인 예측입니다(2026-12-26). 이번에 계산한 WAR 표를 읽습니다.
      # 두 표를 따로 저장하고, 실패한 쪽은 MySQL 의 옛 값이 남으며 "뎁스차트 판정"이 실행을 빨갛게 끝냅니다.
      - name: 뎁스차트 계산
        id: depth
        if: steps.war.outcome == 'success'
        continue-on-error: true
        timeout-minutes: 15
        run: python forecast/build_depth.py --write

      # 계산 결과를 MySQL 에 씁니다(sqlite_to_d1 의 mirror).
>>>>
<<<<
            echo "| 타석·WAR 예측 | ${{ steps.war_forecast.outcome }} |"
====
            echo "| 타석·WAR 예측 | ${{ steps.war_forecast.outcome }} |"
            echo "| 뎁스차트 | ${{ steps.depth.outcome }} |"
>>>>
<<<<

      - name: 빅쿼리 복사 판정
====

      - name: 뎁스차트 판정
        if: ${{ always() && steps.depth.outcome == 'failure' }}
        run: |
          echo "뎁스차트 계산이 실패했습니다. 다른 표는 올라갔고 실패한 표는 옛 값입니다. 뎁스차트 계산 단계 기록을 보십시오."
          exit 1

      - name: 빅쿼리 복사 판정
>>>>
```

```text edit=database/column_descriptions.json
<<<<
        "fa_contracts"
====
        "fa_contracts",
        "depth_usage_season",
        "depth_roster"
>>>>
<<<<
        "batter_war_forecast"
====
        "batter_war_forecast",
        "foreign_war_forecast"
>>>>
<<<<
      }
    }
====
      }
    },
    "depth_usage_season": {
      "category": "공식 통계",
      "table_desc": "마지막으로 끝난 정규시즌에 구단·선수·자리마다 맡은 타석입니다. 문자중계에서 셉니다. 팀 통계 뎁스차트 탭이 씁니다.",
      "update_freq": "매주 화 05:47 (weekly)",
      "columns": {
        "season": "시즌 연도(PK)",
        "team_id": "그 경기에서 뛴 구단(PK, players.team_id와 같은 표기 예: SSG, 키움)",
        "player_id": "선수 ID(PK)",
        "pos": "자리(PK). 1 투수, 2~9 포수~우익수, 10 지명타자, 0 수비도 한 경기의 타석",
        "n": "타석. pos 1은 상대한 타석, 2~9는 수비한 타석, 10은 지명타자로 들어선 타석, 0은 수비도 한 경기에서 들어선 타석",
        "is_foreign": "외국인 선수면 1"
      }
    },
    "foreign_war_forecast": {
      "category": "세이버메트릭스 분석",
      "table_desc": "마지막 시즌에 100타석이나 30이닝을 넘긴 외국인 선수의 1년 뒤 타석·이닝과 수비 제외 WAR 예측입니다. 팀 통계 뎁스차트 탭이 씁니다. 계약 구분에 따라 mix나 dom 가운데 하나를 고릅니다.",
      "update_freq": "매주 화 05:47 (weekly)",
      "columns": {
        "season": "예측하는 시즌",
        "player_id": "선수 ID",
        "base_season": "예측의 출발점인 마지막 시즌",
        "role": "마지막 시즌의 역할. BAT(타자), SP(선발), RP(구원)",
        "vol_mix": "외국인도 넣어 학습한 식의 타석이나 이닝. 과거 사례가 12건보다 적으면 NULL",
        "war_mix": "외국인도 넣어 학습한 식의 WAR과 과거에 다음 해에도 뛴 외국인의 평균 WAR을 반씩 섞은 값(재계약 외국인). 사례가 적으면 NULL",
        "vol_dom": "국내 선수로 학습한 식의 타석이나 이닝",
        "war_dom": "국내 선수로 학습한 식의 WAR(아시아쿼터)"
      }
    },
    "depth_roster": {
      "category": "공식 통계",
      "table_desc": "다음 시즌 외국인 선수 계약과 아직 계약하지 않은 FA 명단입니다. 기사를 사람이 확인해 옮겨 넣으며 자동 수집은 없습니다. 팀 통계 뎁스차트 탭이 씁니다.",
      "update_freq": "수동(새 계약 발표 때)",
      "columns": {
        "roster_id": "번호(PK)",
        "season": "계약이 걸린 시즌",
        "kind": "외국인 또는 FA(미계약)",
        "player_id": "선수 ID. 새로 온 외국인은 NULL",
        "player_name": "선수 이름(기사 표기)",
        "team_id": "계약한 구단. FA는 NULL",
        "quota": "외국인 또는 아시아쿼터. FA는 NULL",
        "is_new": "새로 온 외국인이면 1, 재계약이면 0. FA는 NULL",
        "pos": "자리. 타자 2~10, 투수 SP·RP. 재계약 타자와 FA는 NULL",
        "source_title": "근거 기사 제목",
        "source_url": "근거 기사 주소",
        "source_date": "기사 날짜"
      }
    }
>>>>
```

```text edit=database/lineage_writes.json
<<<<
    },
    "data_collection/pitch_run_value.py": {
====
    },
    "forecast/build_depth.py": {
      "sources": [],
      "writes": [
        "depth_usage_season",
        "foreign_war_forecast"
      ],
      "reads": [
        "batter_war_season",
        "pitcher_war_season",
        "war_constants",
        "wrc_plus_comparison",
        "kbo_official_batter_stats",
        "kbo_official_pitcher_stats",
        "futures_season_stats",
        "play_by_play",
        "games",
        "players",
        "player_military",
        "player_moves"
      ],
      "status_keys": {
        "weekly": "park_factors"
      },
      "desc": "마지막으로 끝난 정규시즌의 문자중계에서 구단·선수·자리마다 타석을 세고(depth_usage_season), 외국인 선수의 1년 뒤 타석·이닝과 WAR을 예측합니다(foreign_war_forecast). 팀 통계 뎁스차트 탭이 씁니다. 검사를 통과하지 못한 표는 바꾸지 않습니다."
    },
    "data_collection/pitch_run_value.py": {
>>>>
<<<<
    "player_moves": "선수 이적입니다. 기사·구단 발표를 사람이 확인해 migration/mysql/player_moves.sql로 넣었습니다. 새 이적이 발표되면 같은 방식으로 한 줄씩 더합니다.",
====
    "player_moves": "선수 이적입니다. 기사·구단 발표를 사람이 확인해 migration/mysql/player_moves.sql로 넣었습니다. 새 이적이 발표되면 같은 방식으로 한 줄씩 더합니다.",
    "depth_roster": "다음 시즌 외국인 계약과 미계약 FA 명단입니다. 기사를 사람이 확인해 migration/mysql/depth_roster.sql로 넣었습니다. 새 계약이 발표되면 같은 방식으로 한 줄씩 더합니다.",
>>>>
```

```sql file=migration/mysql/depth_chart.sql
-- 뎁스차트가 읽는 표 두 개입니다(2026-12-26).
-- 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md
-- forecast/build_depth.py 가 주간 작업에서 채웁니다.
CREATE TABLE `depth_usage_season` (
  `season` SMALLINT NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `pos` TINYINT NOT NULL,
  `n` INT NOT NULL,
  `is_foreign` TINYINT NOT NULL,
  PRIMARY KEY (`season`, `team_id`, `player_id`, `pos`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `foreign_war_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `role` VARCHAR(3) NOT NULL,
  `vol_mix` DOUBLE,
  `war_mix` DOUBLE,
  `vol_dom` DOUBLE NOT NULL,
  `war_dom` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `depth_usage_season`;
-- DROP TABLE `foreign_war_forecast`;
```

```sql file=migration/mysql/depth_roster.sql
-- 뎁스차트의 2027년 외국인 계약과 미계약 FA 명단입니다(2026-12-26).
-- 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 2-3
-- 기사를 열어 이름과 구단을 확인한 뒤 한 줄씩 더하거나 고칩니다. 구단마다 외국인 3명과 아시아쿼터 1명까지입니다.
--   외국인  신규(is_new = 1)는 player_id 를 비우고 pos 를 적습니다(타자 2~10, 투수 SP·RP). 재계약 투수도 pos 를 적습니다
--   FA      player_id 만 씁니다. 계약(fa_contracts)이나 이적(player_moves)을 넣으면 화면의 FA 표시가 저절로 사라집니다
CREATE TABLE `depth_roster` (
  `roster_id` INT NOT NULL,
  `season` SMALLINT NOT NULL,
  `kind` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `team_id` VARCHAR(8),
  `quota` VARCHAR(8),
  `is_new` TINYINT,
  `pos` VARCHAR(2),
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`roster_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `depth_roster` (`roster_id`, `season`, `kind`, `player_id`, `player_name`, `team_id`, `quota`, `is_new`, `pos`, `source_title`, `source_url`, `source_date`) VALUES
(1, 2027, '외국인', 53123, '오스틴', 'LG', '외국인', 0, NULL, '[오피셜] "KBO리그 최고 외국인 타자와 동행, 만족스럽다" LG, 오스틴에게 ''외국인 타자 역대 최고액'' 200만 달러 안겼다', 'https://www.spotvnews.co.kr/news/articleView.html?idxno=1019374', '2026-11-12'),
(2, 2027, '외국인', 55130, '톨허스트', 'LG', '외국인', 0, 'SP', 'LG, 검증된 외인투수 톨허스트와 2027년에도 함께 간다', 'https://www.seoul.co.kr/news/sport/baseball/2026/12/07/20261207500199', '2026-12-07'),
(3, 2027, '외국인', NULL, '벡', 'LG', '외국인', 1, 'SP', 'LG, 검증된 외인투수 톨허스트와 2027년에도 함께 간다', 'https://www.seoul.co.kr/news/sport/baseball/2026/12/07/20261207500199', '2026-12-07'),
(4, 2027, '외국인', 56168, '케네디', 'LG', '아시아쿼터', 0, 'RP', '프로야구 10개 구단, 2027시즌 아시아쿼터 선수 구성 완료', 'http://www.civilreporter.co.kr/news/articleView.html?idxno=550045', '2026-12-09'),
(5, 2027, '외국인', NULL, '수아레즈', '두산', '외국인', 1, 'SP', '두산, 새 외국인 투수 호세 수아레스 100만달러 영입…MLB 23승 경력 좌완', 'https://www.mediapen.com/news/view/1139732', '2026-11-24'),
(6, 2027, '외국인', 56212, '타카다', '두산', '아시아쿼터', 0, 'RP', '프로야구 10개 구단, 2027시즌 아시아쿼터 선수 구성 완료', 'http://www.civilreporter.co.kr/news/articleView.html?idxno=550045', '2026-12-09'),
(7, 2027, '외국인', 54640, '네일', 'KIA', '외국인', 0, 'SP', 'KIA, ''외인 3인방'' 네일·올러·카스트로와 모두 재계약', 'https://www.segye.com/newsView/20261211509673', '2026-12-11'),
(8, 2027, '외국인', 55633, '올러', 'KIA', '외국인', 0, 'SP', 'KIA, ''외인 3인방'' 네일·올러·카스트로와 모두 재계약', 'https://www.segye.com/newsView/20261211509673', '2026-12-11'),
(9, 2027, '외국인', 56626, '카스트로', 'KIA', '외국인', 0, NULL, 'KIA, ''외인 3인방'' 네일·올러·카스트로와 모두 재계약', 'https://www.segye.com/newsView/20261211509673', '2026-12-11'),
(10, 2027, '외국인', 54843, '시라카와', 'KIA', '아시아쿼터', 0, 'SP', 'KIA, ''외인 3인방'' 네일·올러·카스트로와 모두 재계약', 'https://www.segye.com/newsView/20261211509673', '2026-12-11'),
(11, 2027, '외국인', 54400, '디아즈', '삼성', '외국인', 0, NULL, '후라도ㆍ디아즈 이어 마타까지⋯삼성, 외국인 선수 구성 완료', 'https://www.etoday.co.kr/news/view/2662844', '2026-12-20'),
(12, 2027, '외국인', 53375, '후라도', '삼성', '외국인', 0, 'SP', '후라도ㆍ디아즈 이어 마타까지⋯삼성, 외국인 선수 구성 완료', 'https://www.etoday.co.kr/news/view/2662844', '2026-12-20'),
(13, 2027, '외국인', NULL, '마타', '삼성', '외국인', 1, 'SP', '후라도ㆍ디아즈 이어 마타까지⋯삼성, 외국인 선수 구성 완료', 'https://www.etoday.co.kr/news/view/2662844', '2026-12-20'),
(14, 2027, '외국인', 56464, '오러클린', '삼성', '아시아쿼터', 0, 'SP', '후라도ㆍ디아즈 이어 마타까지⋯삼성, 외국인 선수 구성 완료', 'https://www.etoday.co.kr/news/view/2662844', '2026-12-20'),
(15, 2027, '외국인', 56801, '아빌라', 'SSG', '외국인', 0, 'SP', 'SSG, 에레디아와 결별하고 새 외국인 타자 하인즈 영입…2027 외국인 선수 구성 완료', 'https://www.mediapen.com/news/view/1141906', '2026-12-02'),
(16, 2027, '외국인', NULL, '리처드슨', 'SSG', '외국인', 1, 'SP', 'SSG, 에레디아와 결별하고 새 외국인 타자 하인즈 영입…2027 외국인 선수 구성 완료', 'https://www.mediapen.com/news/view/1141906', '2026-12-02'),
(17, 2027, '외국인', NULL, '하인즈', 'SSG', '외국인', 1, '9', 'SSG, 에레디아와 결별하고 새 외국인 타자 하인즈 영입…2027 외국인 선수 구성 완료', 'https://www.mediapen.com/news/view/1141906', '2026-12-02'),
(18, 2027, '외국인', NULL, '이와시타', 'SSG', '아시아쿼터', 1, 'RP', 'SSG, 에레디아와 결별하고 새 외국인 타자 하인즈 영입…2027 외국인 선수 구성 완료', 'https://www.mediapen.com/news/view/1141906', '2026-12-02'),
(19, 2027, '외국인', 54529, '레이예스', '롯데', '외국인', 0, NULL, '롯데, 로드리게스 130만-비슬리 110만 달러 계약…아시아쿼터 포함 외국인선수 전원 재계약', 'https://www.mediapen.com/news/view/1144208', '2026-12-11'),
(20, 2027, '외국인', 56531, '로드리게스', '롯데', '외국인', 0, 'SP', '롯데, 로드리게스 130만-비슬리 110만 달러 계약…아시아쿼터 포함 외국인선수 전원 재계약', 'https://www.mediapen.com/news/view/1144208', '2026-12-11'),
(21, 2027, '외국인', 56523, '비슬리', '롯데', '외국인', 0, 'SP', '롯데, 로드리게스 130만-비슬리 110만 달러 계약…아시아쿼터 포함 외국인선수 전원 재계약', 'https://www.mediapen.com/news/view/1144208', '2026-12-11'),
(22, 2027, '외국인', 56503, '이이무라', '롯데', '아시아쿼터', 0, 'RP', '롯데, 로드리게스 130만-비슬리 110만 달러 계약…아시아쿼터 포함 외국인선수 전원 재계약', 'https://www.mediapen.com/news/view/1144208', '2026-12-11'),
(23, 2027, '외국인', NULL, '왓슨', '한화', '외국인', 1, 'SP', '"올해 MLB서 5승 거둔 투수가 87만 불에?" 한화, 탬파베이 출신 숄턴스 전격 영입', 'https://www.fnnews.com/news/202611221055529143', '2026-11-22'),
(24, 2027, '외국인', NULL, '숄턴스', '한화', '외국인', 1, 'SP', '"올해 MLB서 5승 거둔 투수가 87만 불에?" 한화, 탬파베이 출신 숄턴스 전격 영입', 'https://www.fnnews.com/news/202611221055529143', '2026-11-22'),
(25, 2027, '외국인', NULL, '페어차일드', '한화', '외국인', 1, '8', '한화, 새 외국인 타자로 ''WBC 한국전 역전 투런포'' 페어차일드 영입…페라자와는 결별', 'https://www.mediapen.com/news/view/1146743', '2026-12-23'),
(26, 2027, '외국인', 56719, '왕옌청', '한화', '아시아쿼터', 0, 'SP', '"올해 MLB서 5승 거둔 투수가 87만 불에?" 한화, 탬파베이 출신 숄턴스 전격 영입', 'https://www.fnnews.com/news/202611221055529143', '2026-11-22'),
(27, 2027, '외국인', NULL, '알렉산더', 'NC', '외국인', 1, 'SP', 'NC, 한꺼번에 외인 2명 계약완료... 우완투수·좌타자 영입', 'https://www.stnsports.co.kr/news/articleView.html?idxno=326796', '2026-12-18'),
(28, 2027, '외국인', NULL, '줄리엔', 'NC', '외국인', 1, '3', 'NC, 한꺼번에 외인 2명 계약완료... 우완투수·좌타자 영입', 'https://www.stnsports.co.kr/news/articleView.html?idxno=326796', '2026-12-18'),
(29, 2027, '외국인', 56911, '토다', 'NC', '아시아쿼터', 0, 'SP', 'NC, 한꺼번에 외인 2명 계약완료... 우완투수·좌타자 영입', 'https://www.stnsports.co.kr/news/articleView.html?idxno=326796', '2026-12-18'),
(30, 2027, '외국인', 56034, '힐리어드', 'KT', '외국인', 0, NULL, 'KT 새 외국인투수 ''MLB 57승'' 마이클 로렌젠 100만달러 영입…시즌 중 MLB 복귀 가능 조건', 'https://www.mediapen.com/news/view/1146579', '2026-12-22'),
(31, 2027, '외국인', 56002, '대니엘', 'KT', '외국인', 0, 'SP', 'KT 새 외국인투수 ''MLB 57승'' 마이클 로렌젠 100만달러 영입…시즌 중 MLB 복귀 가능 조건', 'https://www.mediapen.com/news/view/1146579', '2026-12-22'),
(32, 2027, '외국인', NULL, '로렌젠', 'KT', '외국인', 1, 'SP', 'KT 새 외국인투수 ''MLB 57승'' 마이클 로렌젠 100만달러 영입…시즌 중 MLB 복귀 가능 조건', 'https://www.mediapen.com/news/view/1146579', '2026-12-22'),
(33, 2027, '외국인', NULL, '소프', 'KT', '아시아쿼터', 1, 'RP', 'KT 새 외국인투수 ''MLB 57승'' 마이클 로렌젠 100만달러 영입…시즌 중 MLB 복귀 가능 조건', 'https://www.mediapen.com/news/view/1146579', '2026-12-22'),
(34, 2027, '외국인', 69045, '알칸타라', '키움', '외국인', 0, 'SP', '키움, 2027년도 2용타···알칸타라+데이비슨+히우라 전원 재계약, 아쿼는 유토 내보내고 ‘NPB 1라운더’ 우완 후쿠타니 코지 영입', 'https://sports.khan.co.kr/article/202611190926013/', '2026-11-19'),
(35, 2027, '외국인', 54944, '데이비슨', '키움', '외국인', 0, NULL, '키움, 2027년도 2용타···알칸타라+데이비슨+히우라 전원 재계약, 아쿼는 유토 내보내고 ‘NPB 1라운더’ 우완 후쿠타니 코지 영입', 'https://sports.khan.co.kr/article/202611190926013/', '2026-11-19'),
(36, 2027, '외국인', 56305, '히우라', '키움', '외국인', 0, NULL, '키움, 2027년도 2용타···알칸타라+데이비슨+히우라 전원 재계약, 아쿼는 유토 내보내고 ‘NPB 1라운더’ 우완 후쿠타니 코지 영입', 'https://sports.khan.co.kr/article/202611190926013/', '2026-11-19'),
(37, 2027, '외국인', NULL, '후쿠타니', '키움', '아시아쿼터', 1, 'RP', '키움, 2027년도 2용타···알칸타라+데이비슨+히우라 전원 재계약, 아쿼는 유토 내보내고 ‘NPB 1라운더’ 우완 후쿠타니 코지 영입', 'https://sports.khan.co.kr/article/202611190926013/', '2026-11-19'),
(38, 2027, 'FA', 78288, '최재훈', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(39, 2027, 'FA', 63963, '권희동', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(40, 2027, 'FA', 67266, '박치국', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(41, 2027, 'FA', 61666, '한승혁', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(42, 2027, 'FA', 65048, '김민수', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(43, 2027, 'FA', 64004, '김민혁', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23'),
(44, 2027, 'FA', 64504, '오윤석', NULL, NULL, NULL, NULL, '‘7인의 집토끼’ 더 주기도, 놔주기도 애매합니다', 'https://sports.khan.co.kr/article/202612230540006/', '2026-12-23');

-- 되돌리기(화면과 Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `depth_roster`;
```

```text edit=migration/mysql/schema.sql
<<<<
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_group`, `count_state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
====
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_group`, `count_state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 뎁스차트의 자리별 기용과 외국인 예측(2026-12-26, migration/mysql/depth_chart.sql). 주간 작업이 채웁니다.
CREATE TABLE `depth_usage_season` (
  `season` SMALLINT NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `pos` TINYINT NOT NULL,
  `n` INT NOT NULL,
  `is_foreign` TINYINT NOT NULL,
  PRIMARY KEY (`season`, `team_id`, `player_id`, `pos`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `foreign_war_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `role` VARCHAR(3) NOT NULL,
  `vol_mix` DOUBLE,
  `war_mix` DOUBLE,
  `vol_dom` DOUBLE NOT NULL,
  `war_dom` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 뎁스차트의 외국인 계약과 미계약 FA 명단(2026-12-26, migration/mysql/depth_roster.sql). 손으로 넣습니다.
CREATE TABLE `depth_roster` (
  `roster_id` INT NOT NULL,
  `season` SMALLINT NOT NULL,
  `kind` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `team_id` VARCHAR(8),
  `quota` VARCHAR(8),
  `is_new` TINYINT,
  `pos` VARCHAR(2),
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`roster_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
>>>>
```

```text edit=migration/mysql/schema_types.json
<<<<
  "renumber": null
 }
====
  "renumber": null
 },
 "depth_usage_season": {
  "columns": [
   [
    "season",
    "int"
   ],
   [
    "team_id",
    "text"
   ],
   [
    "player_id",
    "int"
   ],
   [
    "pos",
    "int"
   ],
   [
    "n",
    "int"
   ],
   [
    "is_foreign",
    "int"
   ]
  ],
  "renumber": null
 },
 "foreign_war_forecast": {
  "columns": [
   [
    "season",
    "int"
   ],
   [
    "player_id",
    "int"
   ],
   [
    "base_season",
    "int"
   ],
   [
    "role",
    "text"
   ],
   [
    "vol_mix",
    "double"
   ],
   [
    "war_mix",
    "double"
   ],
   [
    "vol_dom",
    "double"
   ],
   [
    "war_dom",
    "double"
   ]
  ],
  "renumber": null
 },
 "depth_roster": {
  "columns": [
   [
    "roster_id",
    "int"
   ],
   [
    "season",
    "int"
   ],
   [
    "kind",
    "text"
   ],
   [
    "player_id",
    "int"
   ],
   [
    "player_name",
    "text"
   ],
   [
    "team_id",
    "text"
   ],
   [
    "quota",
    "text"
   ],
   [
    "is_new",
    "int"
   ],
   [
    "pos",
    "text"
   ],
   [
    "source_title",
    "text"
   ],
   [
    "source_url",
    "text"
   ],
   [
    "source_date",
    "text"
   ]
  ],
  "renumber": null
 }
>>>>
```

```text edit=migration/sqlite_to_d1.py
<<<<
    "pitcher_war_forecast",
====
    "pitcher_war_forecast",
    "depth_usage_season",
    "foreign_war_forecast",
>>>>
```

- [ ] **Step 4: 계보 다시 만들기** `py scripts/build_lineage.py`

- [ ] **Step 5: 통과 확인** `py -m pytest -q tests/test_depth_roster.py tests/test_forecast_pipeline.py tests/test_workflow_deps.py tests/test_lineage.py`

- [ ] **Step 6: 커밋** `feat: register depth chart tables and weekly step`

### Task 5: API

**Files:**
- Create: `src/routes/depthchart.js`
- Modify: `src/index.js`, `dashboard_js/data/table_lineage.json`(만드는 파일)
- Test: `test/depthchart.test.js`, `test/forecast.test.js`

**Interfaces:**
- Consumes: Task 4 의 표, `forecast.js` 의 `isAway`, `players.js` 의 `applyMove`·`currentTeam`·`loadMoves`
- Produces: `GET /stats/depth_chart`. 응답은 설계 4장의 모양입니다. 테스트가 쓰는 순수 함수는 `tally`, `shares`, `actualOf`, `nextOf`, `sameNames` 입니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

`test/forecast.test.js` 는 병역 표를 읽는 API 목록에 이 API 를 더합니다.

```javascript file=test/depthchart.test.js
// 뎁스차트 계산과 응답을 봅니다(2026-12-26). 이름과 기록은 모두 지어낸 것입니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOTS, actualOf, depthChart, nextOf, sameNames, shares, tally } from '../src/routes/depthchart.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const U = (player_id, team_id, pos, n, is_foreign = 0) => ({ season: 2026, player_id, team_id, pos, n, is_foreign });
// 두 구단의 자리마다 붙박이 선수를 한 명씩 둡니다. 번호는 LG 100번대, KT 200번대이고 끝자리가 자리입니다.
const REGULARS = ['LG', 'KT'].flatMap((t, i) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((pos) => U((i + 1) * 100 + pos, t, pos, pos === 10 ? 600 : 5000)));
const P = (player_id, team_id, player_name = `선수${player_id}`, birthday = '19950101') => ({ player_id, team_id, player_name, birthday });
const F = (player_id, vol, war) => ({ player_id, base_season: 2026, vol, war });
const people = (usage) => [...new Map(usage.map((u) => [u.player_id, P(u.player_id, u.team_id)])).values()];

/** 붙박이에 usage 를 더해 다음 시즌을 계산합니다. */
function next(usage = [], opt = {}) {
  const rows = [...REGULARS, ...usage], base = tally(rows), arms = { LG: { SP: [], RP: [] }, KT: { SP: [], RP: [] } };
  return nextOf({
    season: 2026, base, arms, players: people(rows), moves: [], bat: [], pit: [], wrc: [], foreign: [], roster: [], military: [], contracts: [], ...opt,
  });
}
const at = (r, team, spot, id) => r.teams[team][spot].players.find((x) => x.player_id === id);
const spotsOf = (r, id) => Object.entries(r.teams).flatMap(([t, s]) => SPOTS.filter((p) => s[p].players.some((x) => x.player_id === id)).map((p) => `${t}${p}`));

test('3% 기준: 수비 자리는 구단 평균 수비 타석, 지명타자는 구단 평균 지명타자 타석으로 정합니다', () => {
  const base = tally(REGULARS);
  near(base.leastField, 150);
  near(base.leastDh, 18);
  assert.deepEqual(shares({ 3: 149, 4: 150 }, base).map((x) => x.pos), [4]);
  assert.deepEqual(shares({ 3: 149, 10: 17 }, base), []);
  assert.deepEqual(shares({ 0: 300 }, base), [], '수비도 한 경기의 타석만으로는 올리지 않습니다');
});

test('몫: 지명타자 몫을 먼저 떼고 나머지를 수비 타석 비율로 나눕니다. 합은 1입니다', () => {
  const base = tally(REGULARS), r = shares({ 3: 900, 4: 300, 6: 100, 10: 50, 0: 150 }, base);
  assert.deepEqual(r.map((x) => [x.pos, x.main]), [[3, true], [4, false], [10, false]]);
  near(r[0].part, 0.75 * 0.75);
  near(r[2].part, 0.25);
  near(r.reduce((a, x) => a + x.part, 0), 1);
  assert.deepEqual(shares({ 10: 40, 0: 5 }, base), [{ pos: 10, part: 1, main: true }], '수비 자리가 기준에 못 미치면 지명타자가 전부입니다');
});

test('지난 시즌: 시즌 중에 옮긴 야수는 두 팀에 나눠 올리고 기준도 팀마다 봅니다', () => {
  const base = tally([...REGULARS, U(1, 'LG', 3, 1000), U(1, 'KT', 3, 500), U(1, 'KT', 4, 100)]);
  const r = actualOf(base, { LG: { SP: [], RP: [] }, KT: { SP: [], RP: [] } });
  const x = r.LG[3].find((q) => q.player_id === 1);
  assert.deepEqual([x.n, x.share, x.main], [1000, 1000 / 6000, true]);
  assert.equal(r.KT[3].find((q) => q.player_id === 1).n, 500);
  assert.ok(!r.KT[4].some((q) => q.player_id === 1));
  assert.deepEqual(r.LG[3].map((q) => q.player_id), [103, 1], '많이 나온 순서입니다');
});

test('다음 시즌: 예측 타석과 WAR 을 맡은 몫대로 나누고, 합계에는 모두 넣습니다', () => {
  const r = next([U(1, 'LG', 3, 900), U(1, 'LG', 4, 300)], { bat: [F(1, 400, 2), F(103, 500, 1.5)], wrc: [{ player_id: 1, base_season: 2026, wrc_plus: 120 }] });
  const a = at(r, 'LG', 3, 1), b = at(r, 'LG', 4, 1);
  assert.deepEqual([a.vol, a.war, a.main, a.wrc], [300, 1.5, true, 120]);
  assert.deepEqual([b.vol, b.war, b.main], [100, 0.5, false]);
  near(a.share, 900 / 5900);
  near(r.teams.LG[3].war, 3);
  assert.equal(r.teams.LG[3].plus, false);
});

test('다음 시즌: 예측이 없는 타자는 숫자를 비우고 지난 시즌 타석 순으로 뒤에 둡니다. +는 붙지 않습니다', () => {
  const r = next([U(1, 'LG', 3, 200), U(2, 'LG', 3, 900)], { bat: [F(1, 100, 0.2)] });
  assert.deepEqual(r.teams.LG[3].players.map((x) => [x.player_id, x.war]), [[1, 0.2], [103, null], [2, null]]);
  assert.equal(r.teams.LG[3].plus, false);
});

test('소속: 이적한 구단으로 옮기고, 은퇴·해외·무소속은 뺍니다', () => {
  const usage = [1, 2, 3, 4].map((id) => U(id, 'LG', 5, 1000));
  const move = (move_id, player_id, to_team, season = 2027) => ({ move_id, player_id, season, from_team: 'LG', to_team, announced: '2026-12-01' });
  const players = [...people(REGULARS), P(1, 'LG'), P(2, 'LG'), P(3, 'LG'), P(4, null)];
  const r = next(usage, { players, moves: [move(1, 1, 'KT'), move(2, 2, '은퇴'), move(3, 3, '해외')] });
  assert.deepEqual([1, 2, 3, 4].map((id) => spotsOf(r, id)), [['KT5'], [], [], []]);
  near(at(r, 'KT', 5, 1).share, 1000 / 9000, '지금 팀 기록이 없으면 그 자리를 맡았던 팀의 비율입니다');
});

test('군 복무로 빠지는 시즌이면 예측이 없는 타자도 뺍니다', () => {
  const usage = [1, 2, 3].map((id) => U(id, 'LG', 5, 1000));
  const military = [{ player_id: 1, out_from: 2027, out_to: 2028 }, { player_id: 2, out_from: 2024, out_to: 2026 }, { player_id: 3, out_from: null, out_to: null }];
  const pit = [{ ...F(1, 60, 1), role: 'RP' }];
  const r = next(usage, { military, pit });
  assert.deepEqual([1, 2, 3].map((id) => spotsOf(r, id)), [[], ['LG5'], ['LG5']]);
});

test('국내 투수는 예측이 있는 선수만, 예측의 역할 한 곳에 전부 올립니다', () => {
  const r = next([], { pit: [{ ...F(101, 120, 2.5), role: 'SP' }] });
  assert.deepEqual(spotsOf(r, 101), ['LGSP']);
  assert.deepEqual(spotsOf(r, 201), []);
  assert.deepEqual([at(r, 'LG', 'SP', 101).vol, r.teams.LG.SP.war], [120, 2.5]);
});

const HIRE = (player_id, team_id, more = {}) => ({ kind: '외국인', player_id, player_name: `외국인${player_id ?? more.pos}`, team_id, quota: '외국인', is_new: 0, pos: null, ...more });
const ABROAD = (player_id, role, more = {}) => ({ player_id, base_season: 2026, role, vol_mix: 500, war_mix: 3, vol_dom: 400, war_dom: 2, ...more });

test('외국인: 명단에 있는 선수만 올리고 자리의 맨 위에 둡니다', () => {
  const r = next([U(1, 'LG', 3, 2000, 1), U(2, 'LG', 3, 2000, 1)], { roster: [HIRE(1, 'KT')], foreign: [ABROAD(1, 'BAT'), ABROAD(2, 'BAT')], bat: [F(203, 600, 1)] });
  assert.deepEqual(r.teams.KT[3].players.map((x) => [x.player_id, x.foreign, x.war]), [[1, true, 3], [203, false, 1]]);
  assert.deepEqual(spotsOf(r, 2), []);
});

test('외국인 타자의 둘째 자리는 몫이 30% 이상일 때만 올리고, 남은 자리의 합은 예측 전체입니다', () => {
  const opt = { roster: [HIRE(1, 'LG')], foreign: [ABROAD(1, 'BAT')] };
  const small = next([U(1, 'LG', 3, 2000, 1), U(1, 'LG', 7, 800, 1)], opt);
  assert.deepEqual(spotsOf(small, 1), ['LG3']);
  assert.deepEqual([at(small, 'LG', 3, 1).vol, at(small, 'LG', 3, 1).war], [500, 3]);
  const big = next([U(1, 'LG', 3, 2000, 1), U(1, 'LG', 7, 1000, 1)], opt);
  assert.deepEqual(spotsOf(big, 1), ['LG3', 'LG7']);
  near(at(big, 'LG', 3, 1).war + at(big, 'LG', 7, 1).war, 3);
});

test('외국인: 아시아쿼터는 dom, 예측이 없거나 새로 온 선수는 이름만 두고 합계에 +를 붙입니다', () => {
  const roster = [HIRE(1, 'LG', { pos: 'SP' }), HIRE(2, 'LG', { pos: 'RP', quota: '아시아쿼터' }), HIRE(3, 'KT', { pos: 'RP', quota: '아시아쿼터' }), HIRE(null, 'KT', { pos: '8', is_new: 1 }),
    HIRE(4, 'KT', { pos: 'SP' })];
  const r = next([], { roster, foreign: [ABROAD(1, 'SP'), ABROAD(2, 'SP'), ABROAD(4, 'RP', { vol_mix: null, war_mix: null })] });
  assert.equal(at(r, 'LG', 'SP', 1).war, 3);
  assert.equal(at(r, 'LG', 'SP', 2).war, 2, '예측이 있으면 자리는 예측의 역할을 따릅니다');
  assert.deepEqual([r.teams.LG.SP.plus, r.teams.KT.RP.plus, r.teams.KT[8].plus], [false, true, true]);
  assert.deepEqual([at(r, 'KT', 'RP', 4).war, at(r, 'KT', 'RP', 3).vol, at(r, 'KT', 8, null).name], [null, null, '외국인8']);
});

test('발표되지 않은 외국인 자리가 있는 구단을 셉니다', () => {
  const full = ['SP', 'SP', 'RP'].map((pos) => HIRE(null, 'LG', { pos })).concat(HIRE(null, 'LG', { pos: 'RP', quota: '아시아쿼터' }));
  assert.deepEqual(next([], { roster: full }).open, ['KT']);
  assert.deepEqual(next([], { roster: full.slice(1) }).open, ['LG', 'KT']);
  assert.deepEqual(next([], { roster: full.slice(0, 3) }).open, ['LG', 'KT']);
});

test('FA 표시: 명단에 있으면 붙고, 계약이나 이적이 들어오면 사라집니다. 소속이 비어도 뛰던 팀에 둡니다', () => {
  const usage = [U(1, 'LG', 5, 1000)], roster = [{ kind: 'FA', player_id: 1, player_name: '선수1' }], players = [...people(REGULARS), P(1, null)];
  const a = next(usage, { roster, players });
  assert.deepEqual([spotsOf(a, 1), at(a, 'LG', 5, 1).fa, at(a, 'LG', 5, 105).fa], [['LG5'], true, false]);
  assert.equal(at(next(usage, { roster, contracts: [{ player_id: 1 }] }), 'LG', 5, 1).fa, false);
  const moved = next(usage, { roster, moves: [{ move_id: 1, player_id: 1, season: 2027, from_team: 'LG', to_team: 'KT' }] });
  assert.deepEqual([spotsOf(moved, 1), at(moved, 'KT', 5, 1).fa], [['KT5'], false]);
});

test('같은 이름: 태어난 해, 해가 같으면 월, 월도 같으면 일까지 적습니다', () => {
  const tag = (...days) => { const r = sameNames(days.map((birthday, i) => ({ player_id: i + 1, name: '가나다', birthday }))); return days.map((_, i) => r[i + 1]?.tag); };
  assert.deepEqual(tag('20020305', '20030305'), ['02년생', '03년생']);
  assert.deepEqual(tag('20020305', '20021105'), ['02년 3월생', '02년 11월생']);
  assert.deepEqual(tag('20020305', '20020309', '19990101'), ['02년 3월 5일생', '02년 3월 9일생', '99년생']);
  assert.deepEqual(tag('20020305'), [undefined]);
  assert.equal(sameNames([{ player_id: 1, name: '가', birthday: '20020305' }, { player_id: 2, name: '가', birthday: '20030305' }])[1].birth, '2002.03.05');
  assert.deepEqual(sameNames([1, 1].map((player_id) => ({ player_id, name: '가', birthday: '20020305' }))), {}, '두 자리에 올린 한 선수는 겹친 것이 아닙니다');
});

// ---- 경로 ----
const TABLES = {
  usage: [...REGULARS, U(1, 'LG', 3, 1000), U(2, 'LG', 5, 1000), U(3, 'LG', 1, 300), U(3, 'KT', 1, 100)],
  players: [...people(REGULARS), P(1, 'LG', '홍길동', '20020305'), P(2, 'LG', '홍길동', '19990101'), P(3, 'KT', '임꺽정')],
  innings: [{ player_id: 3, ip_sp: 80, ip_rp: 0 }, { player_id: 101, ip_sp: 940, ip_rp: 0 }],
  bat: [F(1, 401.26, 1.23456)], pit: [{ ...F(3, 90.4, 1), role: 'SP' }], wrc: [{ player_id: 1, base_season: 2026, wrc_plus: 99.6 }], foreign: [ABROAD(9, 'BAT')],
  roster: [], military: [{ player_id: 102, out_from: 2027, out_to: 2028, status: '복무 중', source_url: 'https://x.test/a' }], contracts: [], moves: [],
};
const KEY = [[/FROM player_moves/, 'moves'], [/^SELECT player_id, player_name/, 'players'], [/^SELECT season, team_id/, 'usage'], [/FROM pitcher_war_season/, 'innings'],
  [/FROM batter_war_forecast/, 'bat'], [/FROM pitcher_war_forecast/, 'pit'], [/FROM batter_wrc_forecast/, 'wrc'], [/FROM foreign_war_forecast/, 'foreign'],
  [/FROM depth_roster/, 'roster'], [/FROM player_military/, 'military'], [/FROM fa_contracts/, 'contracts']];
const get = (t) => depthChart(new Request('https://x.test/stats/depth_chart'), { MYSQL: { prepare(sql) {
  const key = KEY.find(([re]) => re.test(sql))[1];
  return { bind() { return this; }, async all() { if (t[key] instanceof Error) throw t[key]; return { results: t[key] }; } };
} } });

test('응답: 이름을 붙이고 수를 맞춥니다. 두 팀에서 던진 투수의 이닝은 상대한 타석으로 나눕니다', async () => {
  const b = await (await get(TABLES)).json();
  assert.deepEqual([b.season, b.next_season, b.open], [2026, 2027, ['LG', 'KT']]);
  assert.deepEqual(Object.keys(b.actual.LG), SPOTS.slice().sort((x, y) => (Number(x) || 99) - (Number(y) || 99)));
  assert.deepEqual(b.actual.LG[3][1], { player_id: 1, name: '홍길동', tag: '02년생', birth: '2002.03.05', main: true, n: 1000, share: 17 });
  assert.deepEqual(b.actual.LG.SP.map((x) => [x.player_id, x.n, x.share]), [[101, 940, 94], [3, 60, 6]]);
  assert.deepEqual(b.actual.KT.SP.map((x) => [x.player_id, x.n, x.share]), [[3, 20, 100]]);
  assert.deepEqual(b.next.LG[3].players[0], {
    player_id: 1, name: '홍길동', tag: '02년생', birth: '2002.03.05', main: true, foreign: false, fa: false, vol: 401, war: 1.2346, wrc: 100, share: 17,
  });
  assert.deepEqual(b.next.KT.SP.players.map((x) => [x.player_id, x.vol, x.share, x.tag]), [[3, 90, 100, null]]);
});

test('병역의 상태·기간·출처와 빠진 선수는 나가지 않습니다', async () => {
  const text = await (await get(TABLES)).text(), b = JSON.parse(text);
  assert.doesNotMatch(text, /out_from|out_to|status|복무|x\.test|military/);
  assert.ok(b.actual.LG[2].some((x) => x.player_id === 102));
  assert.doesNotMatch(JSON.stringify(b.next), /"player_id":102\b/);
  assert.deepEqual(b.next.LG[2], { war: 0, plus: false, players: [] });
});

test('예측·명단·병역을 못 읽거나 기준 시즌이 다르면 next 만 비웁니다', async () => {
  for (const k of ['bat', 'pit', 'wrc', 'foreign', 'roster', 'military', 'contracts']) {
    const r = await get({ ...TABLES, [k]: new Error('no table') }), b = await r.json();
    assert.deepEqual([r.status, b.next, b.open, b.actual.LG[3].length], [200, null, [], 2], k);
  }
  for (const k of ['bat', 'pit', 'wrc', 'foreign']) {
    assert.equal((await (await get({ ...TABLES, [k]: [] })).json()).next, null, k);
    assert.equal((await (await get({ ...TABLES, [k]: TABLES[k].map((x) => ({ ...x, base_season: 2025 })) })).json()).next, null, k);
  }
  assert.ok((await (await get({ ...TABLES, moves: new Error('x') })).json()).next, '이적을 못 읽으면 이적 없이 보입니다');
});

test('기용 기록을 못 읽으면 오류이고, 비었으면 빈 응답입니다', async () => {
  for (const k of ['usage', 'players', 'innings']) assert.ok((await get({ ...TABLES, [k]: new Error('x') })).status >= 500, k);
  assert.deepEqual(await (await get({ ...TABLES, usage: [] })).json(), { season: null, next_season: null, open: [], actual: {}, next: null });
});
```

```text edit=test/forecast.test.js
<<<<
test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 네 개와 연봉 효율뿐입니다', () => {
====
test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 네 개와 연봉 효율, 뎁스차트뿐입니다', () => {
>>>>
<<<<
  assert.deepEqual([...t.routes].sort(), ['/players/:id/forecast', '/players/:id/war-forecast', '/stats/forecast', '/stats/pay_value', '/stats/war-forecast']);
====
  assert.deepEqual([...t.routes].sort(), ['/players/:id/forecast', '/players/:id/war-forecast', '/stats/depth_chart', '/stats/forecast', '/stats/pay_value', '/stats/war-forecast']);
>>>>
```

- [ ] **Step 2: 실패 확인** `node --test test/depthchart.test.js test/forecast.test.js` → 파일이 없고 목록이 달라 실패

- [ ] **Step 3: 구현**

```text edit=src/index.js
<<<<
import { payValue } from './routes/payvalue.js';
====
import { payValue } from './routes/payvalue.js';
import { depthChart } from './routes/depthchart.js';
>>>>
<<<<
router.add('GET', '/stats/pay_value', payValue);
====
router.add('GET', '/stats/pay_value', payValue);
// 뎁스차트. 자리별 기용과 예측 표를 읽어 요청 때 계산합니다.
router.add('GET', '/stats/depth_chart', depthChart);
>>>>
```

```javascript file=src/routes/depthchart.js
// 뎁스차트입니다(2026-12-26). 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md
//
//     GET /stats/depth_chart    팀 통계 화면의 '뎁스차트' 탭
//     → { season, next_season, open: [구단],
//         actual: { 구단: { 자리: [{ player_id, name, tag, birth, main, n, share }] } },
//         next: { 구단: { 자리: { war, plus, players: [{ player_id, name, tag, birth, main, foreign, fa, vol, war, wrc, share }] } } } | null }
//
// 자리는 '2'~'10'(포수~우익수, 지명타자), 'SP', 'RP' 입니다. actual 은 마지막으로 끝난 시즌의 기용, next 는 그다음 시즌의 예상입니다.
// 병역 표는 뺄 선수를 가릴 때만 읽습니다. 빠진 선수의 이름·인원·까닭은 보내지 않습니다.
import { json, dbError } from '../lib/respond.js';
import { isAway } from './forecast.js';
import { applyMove, currentTeam, loadMoves } from './players.js';

const FIELD = [2, 3, 4, 5, 6, 7, 8, 9], DH = 10, PITCHER = 1, FIELDED_BAT = 0;
const BAT = [...FIELD, DH].map(String), PIT = ['SP', 'RP'];
export const SPOTS = [...BAT, ...PIT];
const LEAST = 0.03;          // 그 자리 한 시즌의 3% 이상을 맡은 선수만 올립니다
const SECOND = 0.3;          // 재계약 외국인 타자의 둘째 자리는 몫이 30% 이상일 때만 올립니다
const FOREIGN = '외국인', QUOTA = { 외국인: 3, 아시아쿼터: 1 };

const SQL_USAGE = `SELECT season, team_id, player_id, pos, n, is_foreign FROM depth_usage_season
  WHERE season = (SELECT MAX(season) FROM depth_usage_season)`;
const SQL_PLAYERS = `SELECT player_id, player_name, team_id, birthday FROM players
  WHERE player_id IN (SELECT player_id FROM depth_usage_season)`;
const SQL_INNINGS = 'SELECT player_id, ip_sp, ip_rp FROM pitcher_war_season WHERE season = ?';
const SQL_BAT = 'SELECT player_id, base_season, pa AS vol, war FROM batter_war_forecast WHERE season = ?';
const SQL_PIT = 'SELECT player_id, base_season, role, ip AS vol, war FROM pitcher_war_forecast WHERE season = ?';
const SQL_WRC = 'SELECT player_id, base_season, wrc_plus FROM batter_wrc_forecast WHERE season = ?';
const SQL_FOREIGN = 'SELECT player_id, base_season, role, vol_mix, war_mix, vol_dom, war_dom FROM foreign_war_forecast WHERE season = ?';
const SQL_ROSTER = 'SELECT kind, player_id, player_name, team_id, quota, is_new, pos FROM depth_roster WHERE season = ?';
const SQL_MILITARY = 'SELECT player_id, out_from, out_to FROM player_military';
const SQL_CONTRACTS = 'SELECT player_id FROM fa_contracts WHERE voided = 0 AND player_id IS NOT NULL AND first_season <= ? AND last_season >= ?';

const num = (v) => (v === null || v === undefined ? null : Number(v));
const sum = (rows, f) => rows.reduce((a, r) => a + f(r), 0);
const blank = (value) => Object.fromEntries(SPOTS.map((p) => [p, value()]));
const byId = (rows) => new Map(rows.map((r) => [Number(r.player_id), r]));

/** 기용 줄을 선수마다, 구단마다 묶고 자리의 기준을 구합니다. */
export function tally(usage) {
  const total = {}, players = new Map();
  for (const r of usage) {
    const id = Number(r.player_id), pos = Number(r.pos), n = Number(r.n), t = r.team_id;
    (total[t] ??= {})[pos] = (total[t][pos] || 0) + n;
    if (!players.has(id)) players.set(id, { foreign: false, all: {}, teams: {} });
    const p = players.get(id);
    p.foreign = p.foreign || Number(r.is_foreign) === 1;
    p.all[pos] = (p.all[pos] || 0) + n;
    (p.teams[t] ??= {})[pos] = (p.teams[t][pos] || 0) + n;
  }
  const teams = Object.keys(total);
  return {
    total, players, teams,
    leastField: (LEAST * sum(teams, (t) => sum(FIELD, (p) => total[t][p] || 0))) / FIELD.length / teams.length,
    leastDh: (LEAST * sum(teams, (t) => total[t][DH] || 0)) / teams.length,
  };
}

/**
 * 한 타자가 자리마다 맡은 몫입니다(순수 함수). c 는 { pos: 타석 } 입니다.
 * 기준에 못 미친 자리는 빼고 남은 몫의 합이 1입니다. 몫이 가장 큰 자리가 주 위치입니다.
 */
export function shares(c, { leastField, leastDh }) {
  const kept = FIELD.filter((p) => (c[p] || 0) >= leastField && c[p]);
  const dh = (c[DH] || 0) >= leastDh && c[DH] ? c[DH] : 0;
  const dhPart = !dh ? 0 : kept.length ? dh / (dh + (c[FIELDED_BAT] || 0)) : 1;
  const all = sum(kept, (p) => c[p]);
  const out = kept.map((p) => ({ pos: p, part: ((1 - dhPart) * c[p]) / all }));
  if (dh) out.push({ pos: DH, part: dhPart });
  const top = Math.max(...out.map((x) => x.part));
  return out.map((x) => ({ ...x, main: x.part === top }));
}

/** 투수의 이닝을 팀별로 나눕니다. 시즌 중에 옮긴 투수는 팀마다 상대한 타석의 비율로 나눕니다. */
function inningsByTeam(innings, base) {
  const out = Object.fromEntries(base.teams.map((t) => [t, { SP: [], RP: [] }]));
  for (const r of innings) {
    const p = base.players.get(Number(r.player_id));
    if (!p || !p.all[PITCHER]) continue;
    for (const [t, c] of Object.entries(p.teams)) {
      const part = (c[PITCHER] || 0) / p.all[PITCHER];
      for (const [role, ip] of [['SP', r.ip_sp], ['RP', r.ip_rp]]) {
        if (part && Number(ip)) out[t][role].push({ player_id: Number(r.player_id), n: Number(ip) * part });
      }
    }
  }
  return out;
}

/** 마지막으로 끝난 시즌의 기용입니다(순수 함수, 반올림하지 않음). */
export function actualOf(base, arms) {
  const out = Object.fromEntries(base.teams.map((t) => [t, blank(() => [])]));
  for (const [id, p] of base.players) {
    for (const [t, c] of Object.entries(p.teams)) {
      for (const { pos, main } of shares(c, base)) out[t][pos].push({ player_id: id, main, n: c[pos], share: c[pos] / base.total[t][pos] });
    }
  }
  for (const t of base.teams) {
    for (const role of PIT) {
      const all = sum(arms[t][role], (x) => x.n), other = byId(arms[t][role === 'SP' ? 'RP' : 'SP']);
      for (const x of arms[t][role]) {
        if (x.n >= LEAST * all) out[t][role].push({ ...x, main: x.n >= (other.get(x.player_id)?.n || 0), share: x.n / all });
      }
    }
    for (const p of SPOTS) out[t][p].sort((a, b) => b.n - a.n || a.player_id - b.player_id);
  }
  return out;
}

/** 지난 시즌에 그 자리에서 맡은 비율입니다. 지금 팀 기록이 없으면 그 자리를 가장 많이 맡은 팀의 비율입니다. */
function lastShare(base, arms, id, team, spot) {
  const at = (t) => {
    if (PIT.includes(spot)) {
      const n = arms[t][spot].find((x) => x.player_id === id)?.n || 0;
      return { n, share: n / sum(arms[t][spot], (x) => x.n) };
    }
    const n = base.players.get(id)?.teams[t]?.[spot] || 0;
    return { n, share: n / base.total[t][spot] };
  };
  const here = base.teams.includes(team) ? at(team) : { n: 0 };
  const best = here.n ? here : base.teams.map(at).reduce((a, b) => (b.n > a.n ? b : a));
  return best.n ? best.share : null;
}

/** 다음 시즌의 예상입니다(순수 함수, 반올림하지 않음). */
export function nextOf({ season, base, arms, players, moves, bat, pit, wrc, foreign, roster, military, contracts }) {
  const next = season + 1;
  const lists = Object.fromEntries(base.teams.map((t) => [t, blank(() => [])]));
  const known = byId(players), wrcs = byId(wrc), abroad = byId(foreign);
  const signed = new Set(contracts.map((c) => Number(c.player_id)));
  const listed = new Set(roster.filter((r) => r.kind === 'FA').map((r) => Number(r.player_id)));
  const away = new Set(military.filter((m) => isAway({ ...m, season: next })).map((m) => Number(m.player_id)));

  /** 지금 소속과 FA 표시입니다. 은퇴·해외·무소속이면 null 입니다. */
  const place = (id) => {
    const m = applyMove({ player_id: id }, moves, season);
    if (m.move && !m.is_active) return null;
    const fa = listed.has(id) && !signed.has(id) && !m.move;
    let team = m.team_id || currentTeam(known.get(id));
    if (!team && listed.has(id)) {
      // 소속 칸이 빈 FA 는 지난 시즌에 많이 뛴 팀에 둡니다.
      const c = Object.entries(base.players.get(id)?.teams || {}).map(([t, x]) => [t, sum(Object.values(x), Number)]);
      team = c.sort((a, b) => b[1] - a[1])[0]?.[0];
    }
    return base.teams.includes(team) ? { team, fa } : null;
  };
  const add = (team, spot, row) => lists[team][spot].push({
    foreign: false, fa: false, main: true, wrc: null, n: 0, ...row, share: row.player_id ? lastShare(base, arms, row.player_id, team, spot) : null,
  });

  const forecast = byId(bat);
  for (const [id, p] of base.players) {
    if (p.foreign || away.has(id)) continue;
    const spots = shares(p.all, base), at = spots.length ? place(id) : null;
    if (!at) continue;
    const f = forecast.get(id), w = wrcs.get(id);
    for (const { pos, part, main } of spots) {
      add(at.team, pos, {
        player_id: id, main, fa: at.fa, n: p.all[pos], vol: f ? Number(f.vol) * part : null, war: f ? Number(f.war) * part : null,
        wrc: w ? Number(w.wrc_plus) : null,
      });
    }
  }
  for (const f of pit) {
    const id = Number(f.player_id), at = away.has(id) ? null : place(id);
    if (at) add(at.team, f.role, { player_id: id, fa: at.fa, vol: Number(f.vol), war: Number(f.war) });
  }
  const hired = roster.filter((r) => r.kind === FOREIGN && base.teams.includes(r.team_id));
  for (const r of hired) {
    const id = num(r.player_id), f = id ? abroad.get(id) : null, asian = r.quota === '아시아쿼터';
    const vol = f ? num(asian ? f.vol_dom : f.vol_mix) : null, war = f ? num(asian ? f.war_dom : f.war_mix) : null;
    const row = { player_id: id, name: r.player_name, foreign: true };
    const value = (part) => (war === null ? { vol: null, war: null } : { vol: vol * part, war: war * part });
    if (r.pos) {
      add(r.team_id, f && PIT.includes(f.role) ? f.role : r.pos, { ...row, ...value(1) });
      continue;
    }
    const p = base.players.get(id), w = wrcs.get(id);
    const spots = (p ? shares(p.all, base) : []).filter((x) => x.main || x.part >= SECOND), all = sum(spots, (x) => x.part);
    for (const { pos, part, main } of spots) {
      add(r.team_id, pos, { ...row, main, n: p.all[pos], ...value(part / all), wrc: w ? Number(w.wrc_plus) : null });
    }
  }

  const teams = {};
  for (const t of base.teams) {
    teams[t] = blank(() => null);
    for (const p of SPOTS) {
      // 외국인이 맨 위이고, 예측이 많은 순, 예측이 없으면 지난 시즌 타석이 많은 순입니다.
      const rows = lists[t][p].sort((a, b) => b.foreign - a.foreign || (b.vol ?? -1) - (a.vol ?? -1) || b.n - a.n || a.player_id - b.player_id);
      teams[t][p] = { war: sum(rows, (x) => x.war || 0), plus: rows.some((x) => x.foreign && x.war === null), players: rows };
    }
  }
  const open = base.teams.filter((t) => Object.entries(QUOTA).some(([q, n]) => hired.filter((r) => r.team_id === t && r.quota === q).length < n));
  return { teams, open };
}

/**
 * 한 구단의 한 해에 같은 이름이 둘이면 태어난 해를 붙입니다. 해가 같으면 월, 월도 같으면 일까지 적습니다.
 * { 선수 번호: { tag: '02년생', birth: '2002.03.05' } } 입니다. people 은 [{ player_id, name, birthday }] 입니다.
 */
export function sameNames(people) {
  const out = {}, groups = new Map();
  for (const p of new Map(people.map((x) => [x.player_id ?? x.name, x])).values()) groups.set(p.name, [...(groups.get(p.name) || []), p]);
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    const parts = g.map((p) => {
      const d = String(p.birthday || '').replace(/\D/g, '');
      return d.length === 8 ? [d.slice(0, 4), d.slice(4, 6), d.slice(6)] : null;
    });
    parts.forEach((d, i) => {
      if (!d) return;
      const clash = (n) => parts.some((o, j) => o && j !== i && o.slice(0, n).join() === d.slice(0, n).join());
      const year = `${d[0].slice(2)}년`, month = `${Number(d[1])}월`, day = `${Number(d[2])}일`;
      out[g[i].player_id] = { tag: `${!clash(1) ? year : !clash(2) ? `${year} ${month}` : `${year} ${month} ${day}`}생`, birth: d.join('.') };
    });
  }
  return out;
}

const whole = (v) => (v === null ? null : Math.round(v));
const four = (v) => (v === null ? null : Math.round(v * 1e4) / 1e4);

/** 내보낼 모양으로 바꿉니다. 이름을 붙이고 수를 맞춥니다. 합계는 반올림하지 않은 값으로 이미 더했습니다. */
function present(spots, known, shape) {
  const named = (x) => ({ player_id: x.player_id, name: x.name ?? known.get(x.player_id)?.player_name ?? '', birthday: known.get(x.player_id)?.birthday });
  const lists = SPOTS.map((p) => [p, Array.isArray(spots[p]) ? spots[p] : spots[p].players]);
  const tags = sameNames(lists.flatMap(([, l]) => l.map(named)));
  return Object.fromEntries(lists.map(([p, l]) => {
    const players = l.map((x) => ({
      player_id: x.player_id, name: named(x).name, tag: tags[x.player_id]?.tag ?? null, birth: tags[x.player_id]?.birth ?? null, main: x.main,
      ...shape(x), share: x.share === null ? null : Math.round(x.share * 100),
    }));
    return [p, Array.isArray(spots[p]) ? players : { war: four(spots[p].war), plus: spots[p].plus, players }];
  }));
}
const presentAll = (teams, known, shape) => Object.fromEntries(Object.entries(teams).map(([t, s]) => [t, present(s, known, shape)]));

export async function depthChart(request, env) {
  try {
    const db = env.MYSQL;
    const all = async (sql, ...args) => (await (args.length ? db.prepare(sql).bind(...args) : db.prepare(sql)).all()).results || [];
    const [usage, players] = await Promise.all([all(SQL_USAGE), all(SQL_PLAYERS)]);
    if (!usage.length) return json({ season: null, next_season: null, open: [], actual: {}, next: null });
    const season = Number(usage[0].season), next = season + 1;
    const base = tally(usage), arms = inningsByTeam(await all(SQL_INNINGS, season), base), known = byId(players);
    const actual = presentAll(actualOf(base, arms), known, (x) => ({ n: whole(x.n) }));
    // 예측·명단·병역 가운데 하나라도 못 읽거나 예측의 기준 시즌이 다르면 다음 시즌을 보이지 않습니다.
    // 병역을 못 읽은 채로 보이면 빠져야 할 선수가 나옵니다.
    let plan = null;
    try {
      const [bat, pit, wrc, foreign, roster, military, contracts] = await Promise.all([
        all(SQL_BAT, next), all(SQL_PIT, next), all(SQL_WRC, next), all(SQL_FOREIGN, next), all(SQL_ROSTER, next), all(SQL_MILITARY),
        all(SQL_CONTRACTS, next, next)]);
      if ([bat, pit, wrc, foreign].every((rows) => rows.length && rows.every((r) => Number(r.base_season) === season))) {
        const moves = await loadMoves(db, players.map((p) => p.player_id));
        plan = nextOf({ season, base, arms, players, moves, bat, pit, wrc, foreign, roster, military, contracts });
      }
    } catch (e) { plan = null; }
    return json({
      season, next_season: next, open: plan ? plan.open : [], actual,
      next: plan && presentAll(plan.teams, known, (x) => ({ foreign: x.foreign, fa: x.fa, vol: whole(x.vol), war: four(x.war), wrc: whole(x.wrc) })),
    });
  } catch (err) {
    return dbError(err);
  }
}
```

- [ ] **Step 4: 계보 다시 만들기** `py scripts/build_lineage.py`

- [ ] **Step 5: 통과 확인** `node --test test/depthchart.test.js test/forecast.test.js test/payvalue.test.js` 와 `py -m pytest -q tests/test_lineage.py -k "not 등록된_GET_주소는"`(뺀 한 건은 새 주소를 부르는 화면이 있어야 통과합니다. Task 6 에서 모두 돌립니다)

- [ ] **Step 6: 커밋** `feat: add depth chart API`

### Task 6: 화면

**Files:**
- Create: `dashboard_js/js/team-stats/parks.js`, `dashboard_js/js/team-stats/depth-field.js`, `dashboard_js/js/team-stats/depth.js`
- Modify: `dashboard_js/js/team-stats/page.js`, `dashboard_js/pages/team-stats.html`, `dashboard_js/css/stats.css`, `dashboard_js/data/table_lineage.json`(만드는 파일)
- Test: `test/depth_view.test.js`

**Interfaces:**
- Consumes: Task 5 의 응답, `TeamStats.table.esc`
- Produces: `TeamStats.parks = { TEAMS, COLOR, park(team, season) }`, `TeamStats.depthField = { svg, war, guessOutline, shown }`, `TeamStats.depth = { load, html, teams, teamOf, isNext, subject, TIPS, CAVEAT }`. 주소는 `?tab=depth&team=KT&view=last` 이고 `view` 가 없으면 다음 시즌입니다. 구단을 고르지 않으면 첫 구단을 보이고 주소의 `team` 은 비워 둡니다.

- [ ] **Step 1: 실패하는 테스트 쓰기**

```javascript file=test/depth_view.test.js
// 팀 통계 '뎁스차트' 탭 화면(dashboard_js/js/team-stats/ 의 parks·depth-field·depth.js, 2026-12-26). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/parks.js', 'team-stats/depth-field.js', 'team-stats/depth.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { parks, depthField, depth, page } = ctx.TeamStats;

const SPOTS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'SP', 'RP'];
let id = 0;
const A = (name, n, share, more = {}) => ({ player_id: ++id, name, tag: null, birth: null, main: true, n, share, ...more });
const N = (name, vol, war, more = {}) => ({ player_id: ++id, name, tag: null, birth: null, main: true, foreign: false, fa: false, vol, war, wrc: 100, share: 50, ...more });
const actual = () => Object.fromEntries(SPOTS.map((p) => [p, [A(`지난${p}`, 3000, 60)]]));
const next = () => Object.fromEntries(SPOTS.map((p) => [p, { war: 1.25, plus: false, players: [N(`다음${p}`, p.length > 1 && p !== '10' ? 60 : 400, 1.25)] }]));
/** 열 구단 자료입니다. edit 로 고칩니다. */
function data(edit) {
  const d = { season: 2026, next_season: 2027, open: [], actual: {}, next: {} };
  for (const t of parks.TEAMS) { d.actual[t] = actual(); d.next[t] = next(); }
  if (edit) edit(d);
  return d;
}
const html = (d, team = '', look = 'next') => depth.html(d, { team, look });
const lines = (h) => [...h.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);

// ---- 구장 ----
test('구장: LG와 두산만 해에 따라 다르고, 윤곽이나 어림 거리 가운데 하나는 있습니다', () => {
  for (const t of ['LG', '두산']) {
    assert.equal(parks.park(t, 2026).name, '잠실야구장');
    assert.ok(parks.park(t, 2026).outline);
    assert.equal(parks.park(t, 2027).name, '잠실주경기장');
    assert.equal(parks.park(t, 2027).outline, null);
  }
  assert.equal(parks.TEAMS.length, 10);
  for (const t of parks.TEAMS) for (const y of [2026, 2027]) {
    const p = parks.park(t, y);
    assert.ok(p.name && !!p.outline !== !!p.guess, `${t} ${y}`);
    if (!['LG', '두산'].includes(t)) assert.equal(p.key, parks.park(t, 2026).key);
  }
});

test('색: 윤곽 위의 흰 글자와 다크 모드의 이름이 배경에서 읽힙니다', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const css = readFileSync('dashboard_js/css/style.css', 'utf8');
  const card = /\[data-theme="dark"\][^{]*\{[^}]*--bg-secondary:\s*(#[0-9a-f]{6})/i.exec(css)[1];
  for (const t of parks.TEAMS) {
    const [light, dark, name] = parks.COLOR[t];
    assert.ok(ratio('#ffffff', light) >= 4, `${t} 밝은 ${ratio('#ffffff', light)}`);
    assert.ok(ratio('#ffffff', dark) >= 4.5, `${t} 다크 ${ratio('#ffffff', dark)}`);
    assert.ok(ratio(name, card) >= 4.5, `${t} 이름 ${ratio(name, card)}`);
  }
});

// ---- 그림 ----
const draw = (spots, more = {}) => depthField.svg({ park: parks.park('LG', 2027), spots, isNext: true, narrow: false, id: 'x', label: 'LG', ...more });
const texts = (s, pos) => [...s.matchAll(new RegExp(`<text class="[^"]*" data-p="${pos}"[^>]*font-size="([\\d.]+)"[^>]*>(.*?)</text>`, 'g'))].map((m) => [m[2].replace(/<[^>]+>/g, '|'), Number(m[1])]);

test('그림: 다음 시즌은 외국인과 국내 세 명, 지난 시즌은 세 명을 적고 합계는 한 번 적습니다', () => {
  const s = next();
  s[3] = { war: 3.04, plus: true, players: [N('외인', null, null, { foreign: true }), ...['가', '나', '다', '라'].map((x) => N(x, 300, 1))] };
  assert.deepEqual(texts(draw(s), 3).map((x) => x[0]), ['외인*', '가', '나', '다', '3.0+']);
  const a = actual();
  a[3] = ['가', '나', '다', '라'].map((x, i) => A(x, 100, 40 - i * 10));
  assert.deepEqual(texts(draw(a, { isNext: false }), 3).map((x) => x[0]), ['가|40%|', '나|30%|', '다|20%|']);
});

test('그림: 이름 크기는 예측 타석이나 기용 비율을 따르고 위아래 한계가 있습니다', () => {
  const s = next();
  s[8].players = [N('많음', 600, 3), N('중간', 270, 1), N('적음', 10, 0)];
  const size = texts(draw(s), 8).map((x) => x[1]);
  assert.equal(size[0], 24);
  assert.ok(size[1] < 24 && size[1] > 12);
  assert.equal(size[2], 12);
});

test('그림: 휴대폰에서는 외야수를 윤곽 밖에 두고 선으로 잇습니다', () => {
  const out = (s) => [...s.matchAll(/<text class="(\w*)" data-p="([789])"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(out(draw(next())))], ['in']);
  assert.deepEqual([...new Set(out(draw(next(), { narrow: true })))], ['']);
});

test('그림: 윤곽 자료가 없으면 점선이고, 사람이 없는 자리는 비웁니다. 깨진 숫자는 없습니다', () => {
  const s = next();
  s[4] = { war: 0, plus: false, players: [] };
  for (const [t, y] of parks.TEAMS.flatMap((x) => [[x, 2026], [x, 2027]])) for (const narrow of [false, true]) {
    const park = parks.park(t, y), g = draw(s, { park, narrow });
    assert.equal(g.includes('dc-guess'), !park.outline, t);
    assert.doesNotMatch(g, /NaN|undefined|Infinity/);
    assert.doesNotMatch(g, /data-p="4"/);
  }
});

test('그림: 이름 옆에 태어난 해와 FA 를 작게 적고, 글자는 모두 이스케이프합니다', () => {
  const s = next();
  s[2].players = [N('<b>가</b>', 300, 1, { tag: '02년생', fa: true })];
  const g = draw(s, { label: '"><script>' });
  assert.equal(texts(g, 2)[0][0], '&lt;b&gt;가&lt;/b&gt;|02년생||FA|');
  assert.doesNotMatch(g, /<b>|<script>/);
});

test('WAR 은 한 자리로 적고, 0 으로 반올림되는 음수에는 부호를 붙이지 않습니다', () => {
  assert.deepEqual([1.25, -0.04, -0.06, -1.26, 0].map(depthField.war), ['1.3', '0.0', '−0.1', '−1.3', '0.0']);
});

// ---- 화면 ----
test('구단을 고르지 않았거나 없는 구단이면 목록의 첫 구단을 보입니다', () => {
  const d = data();
  assert.equal(depth.teamOf(d, { team: '' }), 'LG');
  assert.equal(depth.teamOf(d, { team: '현대' }), 'LG');
  assert.match(html(d), /LG 2027년 예상/);
  assert.match(html(d, 'KT', 'last'), /KT 2026년 실제 기용/);
  assert.match(html(d, 'KT'), new RegExp(`--dc-light:${parks.COLOR.KT[0]};--dc-dark:${parks.COLOR.KT[1]};--dc-dark-name:${parks.COLOR.KT[2]}`));
});

test('구단별 합계 표는 다음 시즌에만 있고, 고른 구단의 줄을 강조하며 순위는 적지 않습니다', () => {
  const h = html(data((d) => { d.next.KT[9] = { ...d.next.KT[9], war: -0.31, plus: true }; }), 'KT');
  assert.match(h, /구단별 예측 WAR 합계/);
  // 넓은 화면의 표 하나와 좁은 화면의 타자·투수 표 둘입니다.
  assert.equal((h.match(/<tr class="dc-on"><th scope="row">KT</g) || []).length, 3);
  assert.equal((h.match(/−0\.3<i>\+<\/i>/g) || []).length, 2);
  assert.doesNotMatch(h, /순위/);
  assert.doesNotMatch(html(data(), 'KT', 'last'), /구단별 예측 WAR 합계|WAR 합계입니다/);
});

test('발표되지 않은 외국인 자리: 구단 이름에 맞는 조사를 붙이고, 없으면 적지 않습니다', () => {
  const line = (open) => lines(html(data((d) => { d.open = open; }))).find((x) => x.includes('발표되지 않은'));
  assert.match(line(['NC', '두산']), /^두산과 NC는 아직/);
  assert.match(line(['KT']), /^KT는 아직/);
  assert.equal(line([]), undefined);
  assert.equal(depth.subject(['LG', '삼성', '키움']), 'LG, 삼성과 키움은');
  assert.equal(depth.subject(['KIA', '한화']), 'KIA와 한화는');
});

test('설명: *, +, FA 줄은 그 구단에 해당하는 선수가 있을 때만 나옵니다', () => {
  const has = (h) => ['* 표시는', '숫자를 비웠습니다', 'FA는 아직'].map((w) => lines(h).some((x) => x.includes(w)));
  const d = data((x) => {
    x.next.KT.SP.players.push(N('재계약', 150, 3, { foreign: true }));
    x.next.NC.RP.players.push(N('새얼굴', null, null, { foreign: true, player_id: null }));
    x.next.한화[2].players.push(N('자유', 200, 1, { fa: true }));
  });
  assert.deepEqual(has(html(d, 'LG')), [false, false, false]);
  assert.deepEqual(has(html(d, 'KT')), [true, false, false]);
  assert.deepEqual(has(html(d, 'NC')), [true, true, false]);
  assert.deepEqual(has(html(d, '한화')), [false, false, true]);
  assert.deepEqual(has(html(d, 'KT', 'last')), [false, false, false]);
});

test('설명: 구장 자료를 구장마다 다르게 밝힙니다', () => {
  const park = (t, look) => lines(html(data(), t, look))[0];
  assert.match(park('LG', 'last'), /^잠실야구장: .*© OpenStreetMap contributors 자료를 .*고친 것입니다/);
  assert.match(park('LG'), /^잠실주경기장: .*점선/);
  assert.match(park('한화'), /© OpenStreetMap contributors 자료입니다\.$/);
  assert.doesNotMatch(park('삼성'), /OpenStreetMap/);
  for (const t of parks.TEAMS) assert.equal(/점선/.test(park(t)), !parks.park(t, 2027).outline, t);
});

test('설명: 군 복무는 빠진 선수가 있는지와 관계없이 같은 문장 하나입니다', () => {
  for (const t of parks.TEAMS) assert.equal(lines(html(data(), t)).filter((x) => x === '군 복무로 2027년에 뛰지 못하는 선수는 뺐습니다.').length, 1);
});

test('다음 시즌 자료가 없으면 지난 시즌을 보입니다', () => {
  const d = data((x) => { x.next = null; });
  assert.equal(depth.isNext(d, { look: 'next' }), false);
  assert.match(html(d, 'KT', 'next'), /KT 2026년 실제 기용/);
});

test('선수 표: 새 외국인은 링크가 없고, 값이 없으면 줄표, 주 위치는 채운 점입니다', () => {
  const h = html(data((d) => {
    d.next.KT[8] = { war: 1, plus: true, players: [N('새얼굴', null, null, { foreign: true, player_id: null, wrc: null, share: null }),
      N('홍<길동', 120, 0.4, { player_id: 77, main: false, birth: '2002.03.05', fa: true })] };
  }), 'KT');
  const card = h.slice(h.indexOf('<h5>중견수</h5>'), h.indexOf('<h5>우익수</h5>'));
  assert.match(card, /class="dc-dot on"[^>]*><\/i>새얼굴\*<\/th><td>–<\/td><td>–<\/td><td>–<\/td><td>–<\/td>/);
  assert.match(card, /class="dc-dot" role="img" aria-label="다른 위치가 주 위치"><\/i><a class="player-link" href="player-analytics\?id=77">홍&lt;길동<\/a>/);
  assert.match(card, /2002\.03\.05/);
  assert.match(card, />FA</);
  assert.match(card, /예측 타석.*예측 WAR.*예측 wRC\+.*2026년 비율/);
});

test('선수 표: 지난 시즌은 타석이나 이닝과 비율이고, 비어 있는 자리는 문장으로 알립니다', () => {
  const h = html(data((d) => { d.actual.KT[5] = []; }), 'KT', 'last');
  assert.match(h, /<h5>지명타자<\/h5>.*?지명타자 타석/);
  assert.match(h, /<h5>포수<\/h5>.*?수비 타석.*?<td>3,000<\/td><td>60%<\/td>/);
  assert.match(h, /<h5>3루수<\/h5>.*?해당하는 선수가 없습니다/);
  assert.match(h, /<h5>선발투수<\/h5>.*?이닝/);
});

test('구원: 다음 시즌은 합계 하나만, 지난 시즌은 투수마다 이닝을 적습니다', () => {
  assert.equal((html(data(), 'KT').match(/class="dc-pen"/g) || []).length, 1);
  assert.equal((html(data(), 'KT').match(/class="dc-arm"/g) || []).length, 1);
  assert.equal((html(data(), 'KT', 'last').match(/class="dc-arm"/g) || []).length, 2);
});

test('도움말은 다섯 가지이고, 병역의 형태나 사유는 화면 글자에 없습니다', () => {
  assert.equal((depth.TIPS.help.html.match(/<li>/g) || []).length, 5);
  for (const f of ['depth.js', 'depth-field.js', 'parks.js']) {
    assert.doesNotMatch(readFileSync(`dashboard_js/js/team-stats/${f}`, 'utf8'), /상무|현역|공익|면제|사회복무/);
  }
});

// ---- 주소와 자료 ----
test('주소: 구단과 해를 남기고, 다른 탭의 주소는 그대로입니다', () => {
  const go = (q) => page.toSearch(page.parseState(q));
  assert.equal(go('?tab=depth&team=KT&view=last'), '?tab=depth&team=KT&view=last');
  assert.equal(go('?tab=depth&view=next&season=2025&group=adv&sort=war&dir=asc&start=2025-04-01&end=2025-04-30'), '?tab=depth');
  assert.equal(page.parseState('?tab=depth').team, '');
  assert.equal(page.parseState('?tab=depth').look, 'next');
  assert.equal(go('?tab=pay&view=last'), '?tab=pay');
  assert.equal(go('?tab=pay&view=next'), '?tab=pay&view=next');
  assert.equal(go('?tab=bat&view=last'), '?tab=bat&group=dash');
  assert.equal(page.dataReady({ tab: 'depth' }, { depth: null }), false);
  assert.equal(page.dataReady({ tab: 'depth' }, { depth: { ok: false } }), true);
});

test('자료 받기: 응답 모양이 다르거나 실패하면 까닭을 줍니다', async () => {
  const f = (status, b) => async () => ({ ok: status === 200, status, json: async () => b });
  assert.equal((await depth.load('b', f(200, data()))).ok, true);
  assert.equal((await depth.load('b', f(500, {}))).error, 'HTTP 500');
  assert.equal((await depth.load('b', f(200, {}))).ok, false);
  assert.equal((await depth.load('b', async () => { throw new Error('끊김'); })).error, '끊김');
});
```

- [ ] **Step 2: 실패 확인** `node --test test/depth_view.test.js` → 파일이 없어 실패

- [ ] **Step 3: 구현**

```text edit=dashboard_js/css/stats.css
<<<<
.pv-help li + li { margin-top: var(--sp-1); }
====
.pv-help li + li { margin-top: var(--sp-1); }
/* 팀 통계 '뎁스차트' 탭(2026-12-26, js/team-stats/depth.js). 팀 색은 depth.js 가 --dc-light·--dc-dark·--dc-dark-name 으로 넣습니다. */
.dc { --dc-fill: var(--dc-light); --dc-name: var(--dc-light); --dc-ink: #10233f; font-variant-numeric: tabular-nums; }
[data-theme="dark"] .dc { --dc-fill: var(--dc-dark); --dc-name: var(--dc-dark-name); --dc-ink: var(--text-primary); }
.dc h4 { margin: 0 0 var(--sp-2); font-size: 1.1rem; text-align: center; }
.dc h5 { margin: 0 0 var(--sp-1); font-size: 0.95rem; }
.dc-narrow { display: none; }
.dc-chart { display: grid; grid-template-columns: 170px minmax(0, 1fr) 170px; gap: var(--sp-2); align-items: center; }
.dc-field svg { display: block; width: 100%; height: auto; }
.dc-field text { font-weight: 700; }
.dc-guess { stroke: var(--dc-fill); stroke-width: 4; stroke-dasharray: 10 6; fill-opacity: 0.9; }
/* 다크 모드에서는 어두운 팀 색이 배경에 묻히지 않게 윤곽을 밝은 선으로 두릅니다. */
[data-theme="dark"] .dc-park { stroke: var(--dc-name); stroke-width: 2; }
[data-theme="dark"] .dc-guess { stroke-width: 4; }
.dc-note { margin-left: var(--sp-1); font-size: 0.7rem; font-weight: 600; color: var(--text-muted); white-space: nowrap; }
.dc-arm { display: grid; grid-template-columns: 1fr 44px; column-gap: var(--sp-2); align-items: center; line-height: 1.45; text-align: right; }
.dc-arm span, .dc-names span { font-weight: 700; color: var(--dc-name); white-space: nowrap; }
.dc-arm b { font-size: 1.2rem; text-align: left; }
.dc-pen { display: flex; align-items: stretch; gap: var(--sp-2); }
.dc-names { line-height: 1.5; }
.dc-brace { width: 10px; border: 5px solid var(--dc-ink); border-left: 0; }
.dc-pen b { align-self: center; font-size: 1.4rem; }
.dc-notes { margin: var(--sp-4) 0 0; padding-left: var(--sp-4); font-size: 0.78rem; line-height: 1.5; color: var(--text-muted); word-break: keep-all; }
.dc-notes li + li { margin-top: var(--sp-1); }
.dc-table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
.dc-table th, .dc-table td { padding: var(--sp-2) var(--sp-1); text-align: right; white-space: nowrap; border-bottom: 1px solid var(--border-color); }
.dc-table thead th { font-size: 0.8rem; font-weight: 600; color: var(--text-muted); vertical-align: bottom; }
.dc-table th:first-child { text-align: left; font-weight: 600; }
.dc-table td.dc-none { text-align: left; color: var(--text-muted); }
.dc-sums { table-layout: fixed; }
.dc-sums th:first-child { width: 64px; }
.dc-sums td, .dc-sums thead th:not(:first-child) { padding-right: var(--sp-3); }
.dc-sums .dc-sep { border-left: 1px solid var(--border-color); }
/* + 는 숫자의 줄을 흩뜨리지 않게 자리를 차지하지 않습니다. */
.dc-sums i { display: inline-block; width: 0; overflow: visible; font-style: normal; }
.dc-sums tr.dc-on > * { background: var(--bg-tertiary); font-weight: 700; }
.dc-sums tr.dc-on th { color: var(--dc-name); }
.dc-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--sp-6) var(--sp-8); align-items: start; }
.dc-first { grid-column-start: 1; }
.dc-legend { margin: 0 0 var(--sp-4); font-size: 0.78rem; color: var(--text-muted); }
.dc-dot { display: inline-block; width: 8px; height: 8px; margin-right: var(--sp-1); border: 1.5px solid var(--text-muted); border-radius: 50%; }
.dc-dot.on { background: var(--dc-name); border-color: var(--dc-name); }
.dc-legend .dc-dot + .dc-dot { margin-left: var(--sp-3); }
/* 좁은 화면: 외야수를 담장 밖에 둔 그림을 쓰고 선발과 구원은 그 아래에 둡니다. 구단 비교는 타자와 투수 표로 나눕니다.
   세 칸 배치는 1000px 보다 좁으면 그림의 작은 글자가 9px 아래로 내려가 읽기 어렵습니다. */
@media (max-width: 1000px) {
    .dc-wide { display: none; }
    .dc-narrow { display: block; }
    span.dc-narrow { display: inline; }
    .dc-chart { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
    .dc-field { grid-column: 1 / 3; order: -1; }
    .dc-field svg { max-width: 600px; margin: 0 auto; }
    .dc-cards { grid-template-columns: minmax(0, 1fr); }
    .dc-table { font-size: 0.8rem; }
    .dc-table thead th { font-size: 0.75rem; }
    .dc-sums th, .dc-sums td { padding-left: 0; padding-right: 0; }
    .dc-sums td, .dc-sums thead th:not(:first-child) { padding-right: var(--sp-2); }
    .dc-sums th:first-child { width: 38px; }
    .dc-few { width: 64%; }
    .dc h5 { margin-top: var(--sp-4); }
}
/* 휴대폰에서 탭 여섯 개가 두 줄에 들어가게 합니다. */
@media (max-width: 640px) { #ts-tabs .fs-tab { padding-left: var(--sp-3); padding-right: var(--sp-3); } }
/* 휴대폰에서는 카드의 양옆 여백을 줄여 그림의 글자가 읽히는 폭을 만듭니다. */
@media (max-width: 640px) { .dc .card { margin-left: calc(-1 * var(--sp-6)); margin-right: calc(-1 * var(--sp-6)); padding-left: var(--sp-2); padding-right: var(--sp-2); } }
>>>>
```

```javascript file=dashboard_js/js/team-stats/depth-field.js
/*
 * 뎁스차트의 구장 그림(SVG)을 만듭니다(2026-12-26). 문자열만 만들고 화면은 건드리지 않습니다.
 * parks.js 와 table.js 가 먼저 로드되어야 합니다.
 *
 * 색은 CSS 변수로 받습니다(stats.css): --dc-fill 윤곽, --dc-name 윤곽 밖의 이름, --dc-ink 윤곽 밖의 숫자와 선.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const UNIT = 3;                           // 1m 가 그림에서 3 입니다
  const FIELD = ['2', '3', '4', '5', '6', '7', '8', '9', '10'];
  const PEOPLE = 3;                         // 자리마다 적는 인원. 외국인은 따로 셉니다
  const INK = '#10233f', ON_FILL = '#ffe9a8';
  // 자리마다 이름을 두는 곳과 베이스(m)입니다.
  const LABEL = { 2: [0, -31], 3: [74, 20], 4: [26, 61], 5: [-74, 20], 6: [-24, 61], 7: [-37, 80], 8: [2, 102], 9: [38, 80], 10: [-74, -24] };
  const BASE = { 2: [0, -4], 3: [20, 22], 4: [12, 34], 5: [-20, 22], 6: [-12, 34] };
  // 휴대폰에서 담장 밖에 두는 외야수의 이름 자리(그림 단위)와 선이 닿는 곳(m)입니다.
  const OUTER = { 7: { at: [-198, -350], to: [-50, 85] }, 8: { at: [0, -440], to: [0, 101] }, 9: { at: [198, -350], to: [50, 85] } };
  const DIRT = 'M0,12 L88,-76 L82.5,-82.5 A87,87 0 0 0 -82.5,-82.5 L-88,-76 Z';

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const px = p => [p[0] * UNIT, -p[1] * UNIT];

  /** WAR 한 자리입니다. 음수 부호는 − 로 적고, 0 으로 반올림되면 부호를 뗍니다. */
  function war(v) {
    const t = v.toFixed(1);
    return t === '-0.0' ? '0.0' : t.replace('-', '−');
  }

  /** 윤곽 자료가 없는 구장의 모양입니다. 발표된 거리를 부드럽게 잇습니다(단조 3차 보간). */
  function guessOutline(dist) {
    const v = dist.slice(), at = [-45, -22.5, 0, 22.5, 45], out = [];
    [1, 3].forEach(i => { if (!v[i]) v[i] = v[2] - (v[2] - v[i < 2 ? 0 : 4]) * 0.25; });
    const slope = function (j) {
      if (j <= 0) return v[1] - v[0];
      if (j >= 4) return v[4] - v[3];
      const a = v[j] - v[j - 1], b = v[j + 1] - v[j];
      return a * b <= 0 ? 0 : 2 * b * a / (v[j + 1] - v[j - 1]);
    };
    for (let deg = -45; deg <= 45; deg += 3) {
      const i = Math.min(3, Math.floor((deg + 45) / 22.5)), t = (deg - at[i]) / 22.5, h = 2 * t ** 3 - 3 * t * t + 1;
      const r = h * v[i] + (t ** 3 - 2 * t * t + t) * slope(i) + (1 - h) * v[i + 1] + (t ** 3 - t * t) * slope(i + 1);
      const rad = deg * Math.PI / 180;
      out.push([r * Math.sin(rad), r * Math.cos(rad)]);
    }
    return out.concat([[36, 20], [24, 0], [12, -15], [-12, -15], [-24, 0], [-36, 20]]);
  }

  /** 점이 다각형 안에 있는지 보는 함수를 만듭니다. */
  function insideOf(poly) {
    return function (x, y) {
      let r = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [a, b] = poly[i], [c, d] = poly[j];
        if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) r = !r;
      }
      return r;
    };
  }

  /** 이름의 글자 크기입니다. 다음 시즌은 예측 타석, 지난 시즌은 기용 비율을 따릅니다. */
  function nameSize(x, isNext, narrow) {
    const lo = narrow ? 18 : 12, hi = narrow ? 27 : 24;
    if (!isNext) return clamp(lo + (hi - lo) * (x.share - 10) / 60, lo, hi);
    if (x.vol === null) return x.foreign ? (narrow ? 22 : 19) : lo;
    return clamp(lo + (hi - lo) * (x.vol - 60) / 420, lo, hi);
  }
  const smallSize = (size, narrow) => Math.max(narrow ? 15 : 11, size * 0.62);
  const tagWidth = (tag, size) => 3 + [...tag].reduce((a, c) => a + (c > '\u00ff' ? 1 : 0.6), 0) * size;

  /** 한 자리에 적을 사람입니다. 다음 시즌에는 외국인을 세 명과 따로 적습니다. */
  function shown(rows, isNext) {
    if (!isNext) return rows.slice(0, PEOPLE);
    return rows.filter(x => x.foreign).concat(rows.filter(x => !x.foreign).slice(0, PEOPLE));
  }

  /**
   * 구장 그림입니다. o = { park, spots, isNext, narrow, id, label }
   *   spots  다음 시즌이면 { 자리: { war, plus, players } }, 지난 시즌이면 { 자리: [선수] }
   *   id     한 화면에 그림이 둘 있어 clipPath 이름을 나눌 때 씁니다
   */
  function svg(o) {
    const esc = TS.table.esc, m = o.narrow, isNext = o.isNext, real = !!o.park.outline;
    const poly = (o.park.outline || guessOutline(o.park.guess)).map(px), inside = insideOf(poly);
    const d = 'M' + poly.map(p => p.map(v => v.toFixed(1)).join(',')).join('L') + 'Z';
    const park = `${o.id}-park`, dirt = `${o.id}-dirt`;
    const s = [`<path d="${d}" fill="var(--dc-fill)" class="dc-park${real ? '' : ' dc-guess'}"/>`
      + `<clipPath id="${dirt}"><path d="${DIRT}"/></clipPath><clipPath id="${park}"><path d="${d}"/></clipPath>`
      + `<g clip-path="url(#${park})"><path d="M0,0L-230,-230M0,0L230,-230" stroke="#fff" stroke-width="1.6" opacity=".75"/><path d="${DIRT}" fill="#fff"/>`
      + '<path d="M0,-11 L49,-58 L0,-107 L-49,-58 Z" fill="var(--dc-fill)"/><circle cy="-55" r="6" fill="#fff"/><circle r="13" cy="-2" fill="#fff"/></g>'];
    let top = -402;

    for (const pos of FIELD) {
      const spot = o.spots[pos], rows = isNext ? spot.players : spot;
      if (!rows.length) continue;
      const list = shown(rows, isNext), out = m && ['7', '8', '9'].includes(pos), inner = ['4', '6', '7', '8', '9'].includes(pos) && !out;
      let [x, y] = out ? OUTER[pos].at : px(LABEL[pos]);
      if (m && (pos === '6' || pos === '4')) { x += pos === '6' ? -14 : 14; y -= 18; }

      // 글자 크기에서 자리의 너비와 높이를 어림합니다. 이름 폭은 글자 크기의 0.93배입니다.
      let scale = 1, sizes, h, w, total;
      const sum = isNext ? war(spot.war) + (spot.plus ? '+' : '') : '';
      const measure = function () {
        sizes = list.map(q => nameSize(q, isNext, m) * scale);
        h = sizes.reduce((a, z) => a + z * 1.06, 0);
        w = Math.max(...list.map((q, i) => (q.name.length + (q.foreign ? 0.5 : 0) + (q.fa ? 1 : 0)) * sizes[i] * 0.93
          + (q.tag ? tagWidth(q.tag, smallSize(sizes[i], m)) : 0) + (isNext ? 0 : 6 + `${q.share}%`.length * sizes[i] * 0.62)));
        total = isNext ? w + 8 + sum.length * 15.5 : w;
      };
      measure();

      // 야수 이름은 윤곽 안에, 담장 밖에 두는 외야수와 포수는 윤곽 밖에 들어가도록 조금씩 옮깁니다.
      const fits = () => [[-1, -1], [1, -1], [-1, 1], [1, 1]].every(([i, j]) => inside(x + i * (total / 2 + 3), y + j * (h / 2 + 3)));
      if (inner) for (let n = 0; n < 40 && !fits(); n++) { x -= Math.sign(x) * 1.5; if (pos === '8') y += 1.5; }
      const across = [0, 1, 2, 3, 4, 5, 6, 7, 8];
      if (out) {
        const hit = () => across.some(i => [-1, 0, 1].some(j => inside(x - total / 2 - 4 + (total + 8) * i / 8, y + j * (h / 2 + 7))));
        for (let n = 0; n < 90 && hit(); n++) y -= 2;
      }
      if (m && pos === '2') for (let n = 0; n < 20 && across.some(i => inside(x - total / 2 + total * i / 8, y - h / 2 - 2)); n++) y += 2;
      if (m && ['3', '5', '10'].includes(pos)) while (total > 150 && scale > 0.7) { scale -= 0.03; measure(); }
      if (m && !inner && pos !== '2') x = clamp(x, -300 + total / 2, 300 - total / 2);

      const mid = x - total / 2 + w / 2;
      let line = y - h / 2;
      if (out) {
        top = Math.min(top, y - h / 2);
        const to = px(OUTER[pos].to), from = [pos === '8' ? x : x + (pos === '7' ? 18 : -18), y + h / 2 + 5], path = `M${from}L${to}`;
        s.push(`<path d="${path}" stroke="var(--dc-ink)" stroke-width="2"/><g clip-path="url(#${park})"><path d="${path}" stroke="var(--dc-fill)" stroke-width="5"/>`
          + `<path d="${path}" stroke="#fff" stroke-width="2"/></g><circle cx="${to[0]}" cy="${to[1]}" r="5" fill="#fff"/>`);
      }
      if (BASE[pos]) {
        const to = px(BASE[pos]), from = pos === '5' ? [x + total / 2 + 5, y] : pos === '3' ? [x - total / 2 - 4, y] : pos === '2' ? [x, y - h / 2 - 4]
          : [x + (pos === '6' ? 10 : -10), y + h / 2 + 3];
        const path = `M${from}L${to}`, mid2 = pos === '4' || pos === '6';
        // 흙 위에서는 늘 어두운 선입니다. 다크 모드에서 윤곽 밖의 선은 밝습니다.
        s.push(`<path d="${path}" stroke="${mid2 ? '#fff' : 'var(--dc-ink)'}" stroke-width="${mid2 ? 2 : 1.8}"/>`
          + `<g clip-path="url(#${dirt})"><path d="${path}" stroke="${INK}" stroke-width="${mid2 ? 2.4 : 1.8}"/></g>`);
      }
      if (pos === '10') s.push(`<text x="${mid}" y="${line - 6}" font-size="${m ? 22 : 20}" text-anchor="middle" fill="var(--dc-ink)">지명타자</text>`);
      const nameFill = inner ? '#fff' : 'var(--dc-name)', numFill = inner ? ON_FILL : 'var(--dc-ink)', noteFill = inner ? ON_FILL : 'var(--text-muted)';
      list.forEach(function (q, i) {
        line += sizes[i] * 1.06;
        const note = t => `<tspan dx="3" font-size="${smallSize(sizes[i], m)}" fill="${noteFill}">${esc(t)}</tspan>`;
        s.push(`<text class="${inner ? 'in' : ''}" data-p="${pos}" x="${mid}" y="${line - sizes[i] * 0.18}" font-size="${sizes[i]}" text-anchor="middle" fill="${nameFill}">`
          + `${esc(q.name)}${q.foreign && isNext ? '*' : ''}${q.tag ? note(q.tag) : ''}${q.fa ? note('FA') : ''}`
          + `${isNext ? '' : `<tspan dx="6" font-size="${sizes[i] * 0.9}" fill="${numFill}">${q.share}%</tspan>`}</text>`);
      });
      if (isNext) s.push(`<text class="${inner ? 'in' : ''}" data-p="${pos}" x="${mid + w / 2 + 8}" y="${y + 9}" font-size="27" fill="${numFill}">${sum}</text>`);
    }
    const box = m ? [Math.floor(top - 10), Math.ceil(148 - top)] : [-402, 540];
    return `<svg viewBox="-305 ${box[0]} 610 ${box[1]}" role="img" aria-label="${esc(o.label)}">${s.join('')}</svg>`;
  }

  TS.depthField = { svg, war, guessOutline, shown };
  if (typeof module === 'object' && module.exports) module.exports = TS.depthField;
})(typeof window !== 'undefined' ? window : globalThis);
```

```javascript file=dashboard_js/js/team-stats/depth.js
/*
 * 팀 통계 '뎁스차트' 탭입니다(2026-12-26). 자료 받기와 HTML 문자열 만들기만 합니다.
 * 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md 5장
 * 상태·이벤트는 page.js 가 맡습니다. table.js, parks.js, depth-field.js 가 먼저 로드되어야 합니다.
 *
 * 자료는 GET /stats/depth_chart 한 번입니다. 두 해와 모든 구단이 함께 옵니다.
 *   actual: 지난 시즌의 실제 기용,  next: 다음 시즌 예상(예측을 못 읽으면 null)
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};
  const esc = s => TS.table.esc(s);
  const war = v => TS.depthField.war(v);

  const BAT = ['2', '3', '4', '5', '6', '7', '8', '9', '10'], PIT = ['SP', 'RP'];
  const SHORT = { 2: '포수', 3: '1루', 4: '2루', 5: '3루', 6: '유격', 7: '좌익', 8: '중견', 9: '우익', 10: '지명타자', SP: '선발', RP: '구원' };
  const FULL = { 2: '포수', 3: '1루수', 4: '2루수', 5: '3루수', 6: '유격수', 7: '좌익수', 8: '중견수', 9: '우익수', 10: '지명타자', SP: '선발투수', RP: '구원투수' };

  const HELP = [
    '타자의 예측 타석과 WAR은 지난 시즌에 맡은 자리의 비율대로 나눕니다. 지명타자로 나온 몫을 먼저 떼고, 나머지를 수비한 타석의 비율로 나눕니다.',
    '예측 WAR은 100타석(투수는 30이닝) 이상 뛰었을 때의 값입니다. 연봉 효율 탭의 \'계약의 앞날\'은 여기에 1군에서 뛸 가능성을 곱하므로 숫자가 더 작습니다.',
    'WAR에는 수비가 들어 있지 않습니다. 수비로 기여하는 선수는 실제보다 낮게 나옵니다.',
    '재계약한 외국인 선수는 외국인 기록도 넣어 계산한 예측과, 과거에 다음 해에도 뛴 외국인 선수의 평균 WAR을 반씩 섞습니다. 아시아쿼터 선수는 국내 선수와 같은 방법으로 예측합니다.',
    '그 자리 한 시즌의 3% 이상을 맡은 선수만 올립니다. 예상에 나오는 투수는 지난 시즌에 30이닝 이상 던진 선수입니다. 지난 시즌 1군 기록으로 만들기 때문에 신인과 2군에서만 뛴 선수, 부상 등으로 1군에서 뛰지 않은 선수는 없습니다.',
  ];
  const TIPS = { help: { html: `<b>뎁스차트를 만드는 방법</b><ul class="pv-help">${HELP.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` } };
  const CAVEAT = '자리별 기용은 정규시즌 경기 기록(PBP)에서 셉니다. 외국인 선수 계약과 아직 계약하지 않은 FA는 기사로 확인해 넣습니다.';

  const isNext = (d, st) => st.look !== 'last' && !!d.next;
  const teamOf = (d, st) => (d.actual[st.team] ? st.team : teams(d)[0]);
  /** 자료에 있는 구단을 화면 순서로 줍니다. */
  function teams(d) {
    const all = Object.keys(d.actual), T = TS.parks.TEAMS;
    return T.filter(t => all.includes(t));
  }

  // 받침이 있는 구단입니다. 영문 구단은 읽는 소리로 정합니다(엘지, 기아, 엔씨).
  const FINAL = ['두산', '삼성', '키움'];
  const withParticle = (t, a, b) => t + (FINAL.includes(t) ? a : b);
  /** ['두산', 'NC'] → '두산과 NC는' */
  function subject(list) {
    const last = withParticle(list[list.length - 1], '은', '는');
    if (list.length === 1) return last;
    return `${list.slice(0, -2).map(t => `${t}, `).join('')}${withParticle(list[list.length - 2], '과', '와')} ${last}`;
  }

  const small = t => (t ? `<small class="dc-note">${esc(t)}</small>` : '');
  const personOf = x => esc(x.name) + (x.foreign ? '*' : '');
  const clampSize = (v, a, b) => Math.max(12, Math.min(21, 12 + 9 * (v - a) / (b - a)));
  const listOf = (spots, p) => (Array.isArray(spots[p]) ? spots[p] : spots[p].players);

  // ---- 그림 ----
  function arms(spots, next, role) {
    const rows = listOf(spots, role), range = role === 'SP' ? [40, 140] : next ? [25, 65] : [20, 75];
    const size = x => { const v = next ? x.vol : x.n; return v === null ? 16 : clampSize(v, range[0], range[1]); };
    const name = x => `<span style="font-size:${size(x).toFixed(1)}px">${personOf(x)}${small(x.tag)}${small(x.fa ? 'FA' : '')}</span>`;
    const title = `<h4>${SHORT[role]}${next ? '' : '<small class="dc-note">이닝</small>'}</h4>`;
    if (next && role === 'RP') {
      return `<div class="dc-arms">${title}<div class="dc-pen"><div class="dc-names">${rows.map(x => `<div>${name(x)}</div>`).join('')}</div>`
        + `<div class="dc-brace"></div><b>${war(spots.RP.war)}${spots.RP.plus ? '+' : ''}</b></div></div>`;
    }
    return `<div class="dc-arms">${title}${rows.map(x => `<div class="dc-arm">${name(x)}<b>${next ? (x.war === null ? '' : war(x.war)) : x.n}</b></div>`).join('')}</div>`;
  }

  function notes(d, park, spots, next) {
    const all = BAT.concat(PIT).flatMap(p => (next ? spots[p].players : []));
    const shape = !park.outline ? '윤곽 자료가 없어 발표된 거리로 어림해 그렸습니다(점선).'
      : park.key === '대구' ? '구장 모양은 발표된 거리로 그렸습니다.'
        : park.key === '대전' ? '구장 윤곽은 © OpenStreetMap contributors 자료입니다.'
          : '구장 윤곽은 © OpenStreetMap contributors 자료를 발표된 거리에 맞춰 고친 것입니다.';
    const list = next ? [
      '자리 옆 숫자는 그 자리의 예측 WAR 합계입니다. 이름은 3명까지 적고, 합계에는 아래 표의 모든 선수를 넣습니다.',
      '이름 크기는 예측 타석과 이닝에 비례합니다.',
      all.some(x => x.foreign) && '* 표시는 외국인 선수입니다. 재계약한 선수의 예측 오차는 국내 선수의 약 1.4~1.6배입니다.',
      all.some(x => x.foreign && x.war === null) && 'KBO 기록이 없거나 적은 외국인은 숫자를 비웠습니다. 이들이 합계에서 빠진 자리에는 +를 붙였습니다.',
      all.some(x => x.fa) && 'FA는 아직 계약하지 않은 선수입니다. 지난 소속에 두었고 합계에도 넣었습니다.',
      `군 복무로 ${d.next_season}년에 뛰지 못하는 선수는 뺐습니다.`,
    ] : [
      '이름 옆 숫자는 그 자리의 팀 수비 타석 가운데 이 선수가 맡은 비율입니다. 지명타자는 지명타자 타석으로 셉니다.',
      '자리마다 많이 나온 순서로 3명을 적습니다. 투수는 팀 선발 이닝이나 구원 이닝의 3% 이상을 던진 선수입니다.',
      `${d.season}년 정규시즌 기록입니다. 시즌 중에 팀을 옮긴 선수는 두 팀에 나눠 적습니다.`,
    ];
    return `<ul class="dc-notes">${[`${park.name}: ${shape}`].concat(list.filter(Boolean)).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  function chart(d, team, next) {
    const spots = (next ? d.next : d.actual)[team], season = next ? d.next_season : d.season, park = TS.parks.park(team, season);
    const field = narrow => `<div class="${narrow ? 'dc-narrow' : 'dc-wide'}">${TS.depthField.svg({
      park, spots, isNext: next, narrow, id: narrow ? 'dcn' : 'dcw', label: `${team} ${season}년 뎁스차트, ${park.name}` })}</div>`;
    return `<div class="dc-chart">${arms(spots, next, 'SP')}<div class="dc-field">${field(false)}${field(true)}</div>${arms(spots, next, 'RP')}</div>`
      + notes(d, park, spots, next);
  }

  // ---- 구단 비교 ----
  function sumTable(d, team, cols, cls) {
    const sep = p => (p === 'SP' && cols.length > 2 ? ' class="dc-sep"' : '');
    const head = p => (p === '10' ? '<span class="dc-wide">지명타자</span><span class="dc-narrow">지명<br>타자</span>' : SHORT[p]);
    const row = t => `<tr${t === team ? ' class="dc-on"' : ''}><th scope="row">${esc(t)}</th>`
      + cols.map(p => { const s = d.next[t][p]; return `<td${sep(p)}>${war(s.war)}${s.plus ? '<i>+</i>' : ''}</td>`; }).join('') + '</tr>';
    return `<table class="dc-table dc-sums ${cls}"><thead><tr><th scope="col">구단</th>${cols.map(p => `<th scope="col"${sep(p)}>${head(p)}</th>`).join('')}</tr></thead>`
      + `<tbody>${teams(d).map(row).join('')}</tbody></table>`;
  }
  function compare(d, team) {
    const list = ['+ 표시는 숫자를 비운 외국인이 합계에서 빠진 칸입니다. 실제 전력은 적힌 숫자와 다를 수 있습니다.'];
    const open = teams(d).filter(t => d.open.includes(t));
    if (open.length) list.push(`${subject(open)} 아직 발표되지 않은 외국인 자리가 있습니다. 이 자리에는 +를 붙이지 않았습니다.`);
    return sumTable(d, team, BAT.concat(PIT), 'dc-wide') + `<div class="dc-narrow"><h5>타자</h5>${sumTable(d, team, BAT, '')}<h5>투수</h5>${sumTable(d, team, PIT, 'dc-few')}</div>`
      + `<ul class="dc-notes">${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  // ---- 자리별 선수 ----
  function people(d, team, next) {
    const spots = (next ? d.next : d.actual)[team], or = (v, f) => (v === null ? '–' : f ? f(v) : String(v));
    const name = function (x, bat) {
      const t = personOf(x), link = x.player_id ? `<a class="player-link" href="player-analytics?id=${encodeURIComponent(x.player_id)}">${t}</a>` : t;
      return `${bat ? `<i class="dc-dot${x.main ? ' on' : ''}" role="img" aria-label="${x.main ? '주 위치' : '다른 위치가 주 위치'}"></i>` : ''}${link}${small(x.birth)}${small(x.fa ? 'FA' : '')}`;
    };
    const card = function (p) {
      const bat = !PIT.includes(p);
      const heads = next ? (bat ? ['예측 타석', '예측 WAR', '예측 wRC+', `${d.season}년 비율`] : ['예측 이닝', '예측 WAR'])
        : [bat ? (p === '10' ? '지명타자 타석' : '수비 타석') : '이닝', '비율'];
      const cells = x => (next ? [or(x.vol), or(x.war, war)].concat(bat ? [or(x.wrc), or(x.share, v => `${v}%`)] : []) : [x.n.toLocaleString('ko-KR'), `${x.share}%`]);
      const rows = listOf(spots, p).map(x => `<tr><th scope="row">${name(x, bat)}</th>${cells(x).map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
      return `<div class="dc-card${p === 'SP' ? ' dc-first' : ''}"><h5>${FULL[p]}</h5><table class="dc-table"><thead><tr><th scope="col">선수</th>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>`
        + `<tbody>${rows || `<tr><td class="dc-none" colspan="${heads.length + 1}">해당하는 선수가 없습니다.</td></tr>`}</tbody></table></div>`;
    };
    return '<p class="dc-legend"><i class="dc-dot on"></i>주 위치 <i class="dc-dot"></i>다른 위치가 주 위치</p>'
      + `<div class="dc-cards">${BAT.concat(PIT).map(card).join('')}</div>`;
  }

  const section = (title, body, help) => `<div class="card ts-card mt-3"><div class="card-header"><div class="ts-head"><h3 class="card-title">${title}</h3>`
    + `${help ? '<button type="button" class="fc-help" data-tip="help" aria-label="뎁스차트를 만드는 방법">?</button>' : ''}</div></div><div class="card-body">${body}</div></div>`;

  /** 화면 전체입니다. st 는 { team, look } 이고, 구단을 고르지 않았으면 목록의 첫 구단입니다. */
  function html(d, st) {
    const team = teamOf(d, st), next = isNext(d, st), c = TS.parks.COLOR[team];
    return `<div class="dc" style="--dc-light:${c[0]};--dc-dark:${c[1]};--dc-dark-name:${c[2]}">`
      + section(`${esc(team)} ${next ? `${d.next_season}년 예상` : `${d.season}년 실제 기용`}`, chart(d, team, next), true)
      + (next ? section('구단별 예측 WAR 합계', compare(d, team)) : '') + section('자리별 선수', people(d, team, next)) + '</div>';
  }

  /** GET /stats/depth_chart 를 받습니다. { ok, data } 또는 { ok:false, error }. */
  async function load(base, fetchImpl) {
    const f = fetchImpl || root.fetch.bind(root);
    try {
      const res = await f(`${base}/stats/depth_chart`);
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const data = await res.json();
      if (!data || typeof data.actual !== 'object' || !Array.isArray(data.open)) return { ok: false, error: '응답 모양이 다릅니다' };
      return { ok: true, data: data };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  const api = { load, html, teams, teamOf, isNext, subject, TIPS, CAVEAT };
  TS.depth = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
```

```text edit=dashboard_js/js/team-stats/page.js
<<<<
 * table.js, 상대 전적·월별은 record.js, 샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js 가 합니다. 위쪽 순수 함수는 Node
 * 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
====
 * table.js, 상대 전적·월별은 record.js, 샐러리캡 탭은 cap.js, 연봉 효율 탭은 pay.js, 뎁스차트 탭은 depth.js 가
 * 합니다. 위쪽 순수 함수는 Node 로 검증하고, 아래 화면 부분은 브라우저에서만 돕니다.
>>>>
<<<<
  const TABS = ['bat', 'pit', 'rec', 'cap', 'pay'];
  // 지표 묶음(대시보드·표준·고급·사용자 지정)이 없는 탭입니다.
  const NO_GROUP = ['rec', 'cap', 'pay'];
  // 자료와 시즌을 따로 갖고 자기 자리(ts-cap·ts-pay)에 그리는 탭입니다. 기간은 고르지 않습니다.
  const OWN = ['cap', 'pay'];
====
  const TABS = ['bat', 'pit', 'rec', 'cap', 'pay', 'depth'];
  // 지표 묶음(대시보드·표준·고급·사용자 지정)이 없는 탭입니다.
  const NO_GROUP = ['rec', 'cap', 'pay', 'depth'];
  // 자료와 시즌을 따로 갖고 자기 자리(ts-cap·ts-pay·ts-depth)에 그리는 탭입니다. 기간은 고르지 않습니다.
  const OWN = ['cap', 'pay', 'depth'];
  // 시즌을 고르지 않는 탭입니다.
  const NO_SEASON = ['pay', 'depth'];
>>>>
<<<<
      all: g('all') === '1',
====
      all: g('all') === '1',
      // 뎁스차트 탭의 보기입니다. 기본은 다음 시즌 예상이고, 연봉 효율 탭과 같은 주소 칸(view)을 씁니다.
      look: g('view') === 'last' ? 'last' : 'next',
>>>>
<<<<
    if (s.season && s.tab !== 'pay') p.set('season', String(s.season));
====
    if (s.season && !NO_SEASON.includes(s.tab)) p.set('season', String(s.season));
>>>>
<<<<
    if (s.start && s.end && !OWN.includes(s.tab)) { p.set('start', s.start); p.set('end', s.end); }
    if (s.sort && s.tab !== 'cap') { p.set('sort', s.sort); p.set('dir', s.dir || 'desc'); }
====
    if (s.tab === 'depth' && s.look === 'last') p.set('view', 'last');
    if (s.start && s.end && !OWN.includes(s.tab)) { p.set('start', s.start); p.set('end', s.end); }
    if (s.sort && s.tab !== 'cap' && s.tab !== 'depth') { p.set('sort', s.sort); p.set('dir', s.dir || 'desc'); }
>>>>
<<<<
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, pay: null,
====
    seasonErrors: [], seq: 0, last: null, pbpMax: 0, cap: null, pay: null, depth: null,
>>>>
<<<<
    }
    const need = { season: false, games: false, range: false };
====
    }
    if (st.tab === 'depth') {
      if (!S.depth || !S.depth.ok) S.depth = await TS.depth.load(base);
      return;
    }
    const need = { season: false, games: false, range: false };
>>>>
<<<<
    const own = OWN.includes(st.tab), pay = st.tab === 'pay';
====
    const own = OWN.includes(st.tab), pay = st.tab === 'pay', depth = st.tab === 'depth';
>>>>
<<<<
    $('ts-season-ctrl').hidden = pay;
====
    $('ts-depth').hidden = $('ts-depth-view').hidden = !depth;
    $('ts-season-ctrl').hidden = NO_SEASON.includes(st.tab);
    if (depth) document.querySelectorAll('#ts-depth-view [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === st.look));
>>>>
<<<<
    if (st.tab === 'pay') return !!store.pay;
====
    if (st.tab === 'pay') return !!store.pay;
    if (st.tab === 'depth') return !!store.depth;
>>>>
<<<<
    if (S.st.tab === 'pay') { renderPay(); return; }
====
    if (S.st.tab === 'pay') { renderPay(); return; }
    if (S.st.tab === 'depth') { renderDepth(); return; }
>>>>
<<<<

  /** 주소를 쓰고, 필요한 데이터를 받은 뒤 그립니다. 늦게 온 이전 응답은 버립니다. */
====

  /** 뎁스차트 탭을 그립니다. 구단을 고르지 않았으면 목록의 첫 구단을 보이고, 이 탭에는 '전체'가 없습니다. */
  function renderDepth() {
    const st = S.st, c = S.depth, box = $('ts-depth'), D = TS.depth;
    syncTabs();
    $('caveat-note').textContent = D.CAVEAT;
    if (!c.ok || !c.data.season) {
      renderAlerts(c.ok ? [] : [{ kind: 'warn', text: `뎁스차트 자료를 받지 못했습니다 (${c.error}).` }]);
      box.innerHTML = c.ok ? createEmptyState('뎁스차트 자료가 없습니다.') : createErrorMessage('뎁스차트 자료를 불러오지 못했습니다.');
      return;
    }
    const d = c.data, next = D.isNext(d, st);
    renderAlerts(d.next ? [] : [{ kind: 'warn', text: `${d.next_season}년 예상에 필요한 자료를 받지 못해 ${d.season}년 실제 기용만 보입니다.` }]);
    document.querySelectorAll('#ts-depth-view [data-view]').forEach(function (b) {
      const last = b.dataset.view === 'last';
      b.textContent = last ? `${d.season}년 실제 기용` : `${d.next_season}년 예상`;
      b.disabled = !last && !d.next;
      b.classList.toggle('active', last !== next);
    });
    const sel = $('team-select');
    sel.innerHTML = D.teams(d).map(t => `<option value="${TS.table.esc(t)}">${TS.table.esc(t)}</option>`).join('');
    sel.value = D.teamOf(d, st);
    box.innerHTML = D.html(d, st);
  }

  /** 주소를 쓰고, 필요한 데이터를 받은 뒤 그립니다. 늦게 온 이전 응답은 버립니다. */
>>>>
<<<<
      const own = S.st.tab === 'pay' ? TS.pay : TS.cap;
====
      const own = TS[S.st.tab] || TS.cap;
>>>>
<<<<
      }
    });
====
      }
    });
    $('ts-depth-view').addEventListener('click', function (e) {
      const b = e.target.closest('[data-view]');
      if (!b || b.dataset.view === S.st.look) return;
      S.st.look = b.dataset.view;
      writeUrl();
      render();
    });
>>>>
```

```javascript file=dashboard_js/js/team-stats/parks.js
/*
 * 뎁스차트의 구장 자료입니다(2026-12-26). 자료만 있고 그리기는 depth-field.js 가 합니다.
 *
 * 좌표는 홈플레이트가 (0, 0) 이고 y 가 투수 쪽인 미터 값입니다. 파울 지역까지 도는 윤곽입니다.
 *   잠실·인천·수원·광주·창원  OpenStreetMap 윤곽을 발표된 거리에 맞게 늘리고 좌우를 같게 맞췄습니다
 *   대전                      OpenStreetMap 윤곽 그대로입니다. 실제로 좌우가 다릅니다
 *   대구                      지도 자료가 틀려 발표된 거리로 다시 그렸습니다
 * OpenStreetMap 자료는 ODbL 로 공개됩니다(© OpenStreetMap contributors, https://www.openstreetmap.org/copyright).
 * GUESS 는 윤곽 자료가 없는 구장의 발표된 거리 [왼쪽, 좌중간, 중앙, 우중간, 오른쪽] 입니다. 0 은 모르는 값입니다.
 */
(function (root) {
  'use strict';
  const TS = root.TeamStats = root.TeamStats || {};

  const OUTLINE = {
    잠실: [
      [0, 125.1], [12, 124.4], [23.7, 121.9], [39.6, 115.1], [45.9, 110.9], [50.1, 107.4], [56.8, 100.3], [62.2, 92.1], [65.5, 85.4], [68.2, 78.4],
      [69.7, 73.4], [70.3, 69.1], [69.7, 67.3], [61.3, 55.2], [50.3, 41.5], [42.3, 29.1], [40.9, 22.7], [16.8, -12.6], [12.9, -15.1], [8.6, -16.5],
      [0, -17.6], [-8.6, -16.5], [-12.9, -15.1], [-16.8, -12.6], [-40.9, 22.7], [-42.3, 29.1], [-50.3, 41.5], [-61.3, 55.2], [-69.7, 67.3],
      [-70.3, 69.1], [-69.7, 73.4], [-68.2, 78.4], [-65.5, 85.4], [-62.2, 92.1], [-56.8, 100.3], [-50.1, 107.4], [-45.9, 110.9], [-39.6, 115.1],
      [-23.7, 121.9], [-12, 124.4],
    ],
    인천: [
      [-66.6, 67.8], [-16.1, -3.4], [-11.7, -9.4], [-9.3, -11.7], [-6.5, -13.5], [-3.2, -14.6], [0, -15], [3.2, -14.6], [6.5, -13.5], [9.3, -11.7],
      [11.7, -9.4], [16.1, -3.4], [66.6, 67.8], [63.1, 77.9], [58.3, 88], [51.9, 97.5], [44, 106.2], [35.3, 112], [24.9, 117], [15.7, 119.3],
      [0, 120.3], [-15.7, 119.3], [-24.9, 117], [-35.3, 112], [-44, 106.2], [-51.9, 97.5], [-58.3, 88], [-63.1, 77.9],
    ],
    수원: [
      [0, 120], [11.5, 119.1], [22.7, 116.7], [34.3, 112.3], [42.3, 107.5], [50.3, 100.9], [59.4, 89.7], [66.6, 76.6], [68.7, 69.9], [66, 63.7],
      [16.3, -12.5], [11, -16.6], [6, -18.9], [0, -19.9], [-6, -18.9], [-11, -16.6], [-16.3, -12.5], [-66, 63.7], [-68.7, 69.9], [-66.6, 76.6],
      [-59.4, 89.7], [-50.3, 100.9], [-42.3, 107.5], [-34.3, 112.3], [-22.7, 116.7], [-11.5, 119.1],
    ],
    광주: [
      [0, 122], [14.8, 120.7], [26.1, 117.9], [33, 115], [45.6, 107.4], [55.2, 97.6], [62.4, 87.5], [67.3, 77.4], [70.2, 66.6], [68.3, 63.7],
      [37.2, 29], [36.6, 28.1], [38.3, 18.3], [31.1, 5.2], [11.6, -13.8], [5.8, -16.5], [0, -17], [-5.8, -16.5], [-11.6, -13.8], [-31.1, 5.2],
      [-38.3, 18.3], [-36.6, 28.1], [-37.2, 29], [-68.3, 63.7], [-70.2, 66.6], [-67.3, 77.4], [-62.4, 87.5], [-55.2, 97.6], [-45.6, 107.4],
      [-33, 115], [-26.1, 117.9], [-14.8, 120.7],
    ],
    창원: [
      [0, 122.1], [13.9, 122], [22.3, 120.1], [27.7, 115.3], [70.8, 72], [59, 59], [59.8, 54.8], [49, 43.4], [46.4, 36.3], [32.3, 12.7], [13.7, -6.1],
      [12, -9], [9.7, -11.4], [5.3, -14.1], [0, -15], [-5.3, -14.1], [-9.7, -11.4], [-12, -9], [-13.7, -6.1], [-32.3, 12.7], [-46.4, 36.3],
      [-49, 43.4], [-59.8, 54.8], [-59, 59], [-70.8, 72], [-27.7, 115.3], [-22.3, 120.1], [-13.9, 122],
    ],
    대구: [
      [0, 122.5], [14.9, 122.5], [70.4, 70.4], [66.5, 63.5], [41, 34], [37, 11], [15, -14], [4, -20], [0, -20], [-4, -20], [-15, -14], [-37, 11],
      [-41, 34], [-66.5, 63.5], [-70.4, 70.4], [-14.9, 122.5],
    ],
    대전: [
      [-68.5, 73.2], [-72.2, 66.8], [-67.4, 62.8], [-66.3, 61.7], [-57, 52.5], [-48.9, 44.5], [-40.2, 36], [-38.6, 34.4], [-36.7, 30], [-33.1, 21.6],
      [-30, 14.2], [-28, 9.6], [-11.3, -10.1], [-5.6, -13.8], [-1.7, -15], [0.2, -15.1], [1.6, -15.2], [5.6, -14.5], [10.9, -10.3], [28.1, 10.5],
      [40.1, 36.5], [49.1, 44.3], [59.8, 53.4], [67.1, 59.4], [69.4, 61.7], [64.2, 71.7], [45.7, 101.4], [21.7, 122], [-18.4, 123.2], [-53.1, 99.6],
      [-65.4, 78.7],
    ],
  };
  const GUESS = { 주경기장: [95, 0, 124, 0, 95], 사직: [95.8, 113, 121, 113, 95.8], 고척: [99, 0, 122, 0, 99] };
  const NAME = {
    잠실: '잠실야구장', 주경기장: '잠실주경기장', 광주: '광주-KIA 챔피언스 필드', 대구: '대구 삼성 라이온즈파크', 인천: '인천 SSG 랜더스필드',
    사직: '사직야구장', 대전: '대전 한화생명 볼파크', 창원: '창원NC파크', 수원: '수원 KT 위즈파크', 고척: '고척스카이돔',
  };
  const HOME = { LG: '주경기장', 두산: '주경기장', KIA: '광주', 삼성: '대구', SSG: '인천', 롯데: '사직', 한화: '대전', NC: '창원', KT: '수원', 키움: '고척' };
  // 화면에 두는 구단 순서입니다.
  const TEAMS = Object.keys(HOME);
  /**
   * 그림의 색입니다. 다른 화면의 팀 색보다 조금 어두워 흰 글자가 읽힙니다.
   * [윤곽, 다크 모드의 윤곽, 다크 모드에서 윤곽 밖에 적는 이름]. 밝은 모드의 이름은 윤곽과 같은 색입니다.
   */
  const COLOR = {
    LG: ['#a50034', '#a50034', '#ff7d9f'], 두산: ['#1b2a5b', '#34509e', '#a3b8f5'], KIA: ['#c8102e', '#c8102e', '#ff8291'],
    삼성: ['#1259a8', '#1259a8', '#7db8f7'], SSG: ['#b5121b', '#b5121b', '#ff8a8f'], 롯데: ['#0b2f63', '#1f559e', '#8fbcf5'],
    한화: ['#d9480f', '#c9410c', '#ff9d6e'], NC: ['#1d467f', '#28609f', '#8dbdf0'], KT: ['#26262b', '#565662', '#d4d4dc'], 키움: ['#6d1a36', '#8f2a4c', '#f59ab6'],
  };

  /** 그해의 홈구장입니다. LG 와 두산은 2026년까지 잠실야구장입니다. { key, name, outline 또는 null, guess } */
  function park(team, season) {
    const key = HOME[team] === '주경기장' && season <= 2026 ? '잠실' : HOME[team];
    return { key, name: NAME[key], outline: OUTLINE[key] || null, guess: GUESS[key] || null };
  }

  TS.parks = { TEAMS, COLOR, park };
  if (typeof module === 'object' && module.exports) module.exports = TS.parks;
})(typeof window !== 'undefined' ? window : globalThis);
```

```text edit=dashboard_js/pages/team-stats.html
<<<<
        <p class="text-secondary mb-3">KBO 팀별 기록입니다. 묶음 탭으로 지표 묶음을 바꿉니다. 샐러리캡 탭에서는 구단별 연봉 상위 40명 합계와 상한액을, 연봉 효율 탭에서는 보수와 WAR을 견줍니다. <span class="ts-term">점선 밑줄</span>이 있는 지표에 마우스를 올리면 뜻과 계산식이 나오고, 누르면 정렬됩니다.</p>
====
        <p class="text-secondary mb-3">KBO 팀별 기록입니다. 묶음 탭으로 지표 묶음을 바꿉니다. 샐러리캡 탭에서는 구단별 연봉 상위 40명 합계와 상한액을, 연봉 효율 탭에서는 보수와 WAR을 견줍니다. 뎁스차트 탭에서는 구단마다 어느 자리를 누가 맡는지 봅니다. <span class="ts-term">점선 밑줄</span>이 있는 지표에 마우스를 올리면 뜻과 계산식이 나오고, 누르면 정렬됩니다.</p>
>>>>
<<<<
            <button type="button" class="fs-tab" data-tab="pay">연봉 효율</button>
====
            <button type="button" class="fs-tab" data-tab="pay">연봉 효율</button>
            <button type="button" class="fs-tab" data-tab="depth">뎁스차트</button>
>>>>
<<<<
            <button type="button" class="tabbtn" data-view="next">계약의 앞날</button>
====
            <button type="button" class="tabbtn" data-view="next">계약의 앞날</button>
        </div>

        <div class="ts-groups" id="ts-depth-view" hidden>
            <button type="button" class="tabbtn active" data-view="next">다음 시즌 예상</button>
            <button type="button" class="tabbtn" data-view="last">지난 시즌 실제 기용</button>
>>>>
<<<<
            <div id="ts-pay" hidden></div>
====
            <div id="ts-pay" hidden></div>
            <div id="ts-depth" hidden></div>
>>>>
<<<<
    <script src="../js/team-stats/pay.js"></script>
====
    <script src="../js/team-stats/pay.js"></script>
    <script src="../js/team-stats/parks.js"></script>
    <script src="../js/team-stats/depth-field.js"></script>
    <script src="../js/team-stats/depth.js"></script>
>>>>
```

- [ ] **Step 4: 계보 다시 만들기** `py scripts/build_lineage.py`(화면이 읽는 표가 늘었습니다. 빠뜨리면 `tests/test_lineage.py` 가 실패합니다)

- [ ] **Step 5: 통과 확인** `node --test test/depth_view.test.js test/payvalue_view.test.js test/salarycap_view.test.js test/spacing_rule.test.js test/html.test.js` 와 `py -m pytest -q tests/test_lineage.py`

- [ ] **Step 6: 커밋** `feat: add depth chart tab`

---

### Task 7: 전체 확인과 미리보기

- [ ] **Step 1: 전체 테스트** `C:/tmp/bstats19/pt.sh` 의 폴더를 `C:/tmp/b_project_weekly` 로 바꿔 `node --test` 와 동시에 돌립니다(pytest 는 다섯 묶음).

Expected: JS 747개 통과, Python 1,273개 통과·2개 건너뜀입니다. 그 사이 main 에 새 테스트가 들어왔으면 그만큼 늘어납니다.

- [ ] **Step 2: 실제 자료** `mkprev.py`, `cmp_api.mjs`, `cmp_usage.py`, `cmp_foreign.py`(모두 `C:/tmp/bstats19`)의 저장소 경로를 worktree 로 바꿔 돌립니다. '미리 확인한 것'의 결과와 같아야 합니다.

- [ ] **Step 3: 화면** `preview.mjs` 를 worktree 로 바꿔 띄웁니다(화면 8791, API 8792, 운영 API 는 읽기만). 밝은 모드를 끝낸 뒤 다크 모드를 돌리고, 테스트와 동시에 돌리지 않습니다.

```bash
cd C:/tmp/bstats19
for m in light dark; do p=(); for w in 360 390 768 1000 1001 1100; do node shot2.mjs shots_final $w $m all & p+=($!); done; wait ${p[@]}; done
```

Expected: 너비와 모드마다 `오류 0`, `검사한 화면 20` 이고 구단 이름으로 시작하는 줄(문제가 있는 화면)이 없습니다. 끝나면 직접 띄운 서버를 끕니다.

- [ ] **Step 4: 새 문구 검사** 새로 생긴 화면 글자(탭 소개 문장, 설명, 도움말, 표 머리글, 오류 문장)를 humanize-korean 과 조사 검사(`C:/tmp/bstats14/josa.py all`, `josa2.py`, `josa3.py`, `josa_json.py`)로 봅니다. 전후 표를 evan 에게 먼저 보이고, 고치면 테스트의 문구도 함께 고친 뒤 사진을 다시 찍습니다.

- [ ] **Step 5: 미리보기** 사진을 바탕화면 폴더와 대화창에 보이고 evan 확인을 받습니다.

### Task 8: 배포 전 자료 확인(설계 7-1)

- [ ] **Step 1: 명단** 계약 알림(`~/.bstats/contract_news/latest.txt`)과 기사로 미계약 FA 7명, 두산과 NC 의 빈 외국인 자리를 다시 봅니다. 바뀌었으면 `depth_roster.sql` 을 고치고 `tests/test_depth_roster.py` 를 돌립니다. FA 가 계약했으면 명단은 두고 계약이나 이적을 입력합니다.
- [ ] **Step 2: 군 복무** 2026년 12월과 2027년 3월에 입대하는 선수의 기사 원문을 열어 확인합니다. 병역 표에 없는 9명을 넣은 전체 목록을 `~/.bstats/military/entries_all_depth.json` 에 씁니다. `entries_all_src14.json`(운영 표 217줄과 같음)에서 시작하고 모양은 `scripts/military/entry.py` 머리글에 있습니다. 확인하지 못한 선수는 넣지 않고 evan 에게 알립니다.
- [ ] **Step 3: 방출 선수** 11월 30일 보류선수 명단을 기사로 대조해 `player_moves` 에 없는 방출 선수를 찾습니다. 있으면 evan 에게 보이고 이적 입력 절차(`scripts/contracts/`)를 따릅니다.
- [ ] **Step 4: 구장 자료의 이용 조건** OpenStreetMap 의 ODbL 에서 고쳐 쓴 좌표를 밝히는 방법을 확인하고, 필요하면 설명 문구나 `parks.js` 머리글을 고칩니다. 대구의 파울 지역은 Esri World Imagery 에서 쟀습니다. 재어서 그린 모양을 쓸 수 없으면 대구를 `GUESS` 로 옮겨 점선 어림 모양으로 바꿉니다.

### Task 9: 운영 반영(단계마다 evan 허락)

순서를 바꾸지 않습니다. 표를 만들지 않고 push 하면 다음 주간 작업이 결과를 올리다 멈춥니다. 아래 도구는 저장소에 올리지 않고 `C:/tmp/bstats19/ops/` 에 둡니다.

- [ ] **Step 1: 표 세 개와 명단(허락 1)**

`C:/tmp/bstats19/ops/ddl.py`

```python
"""뎁스차트 표 세 개를 운영 MySQL 에 만들고 명단을 넣습니다. 허락 없이 --apply 를 붙이지 않습니다.

    py ddl.py            # 돌릴 문장만 보여 줌(연결하지 않음)
    py ddl.py --apply    # 만들기와 명단 입력
"""
import re
import sqlite3
import sys
from pathlib import Path

REPO = Path("C:/tmp/b_project_weekly")
sys.path.insert(0, str(REPO))
TABLES = ["depth_usage_season", "foreign_war_forecast", "depth_roster"]
stmts, text = [], ""
for name in ("depth_chart.sql", "depth_roster.sql"):
    for line in (REPO / "migration/mysql" / name).read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith("--"):
            continue
        text += line + "\n"
        if sqlite3.complete_statement(text):      # 따옴표 안의 ; 에서는 끊지 않습니다
            stmts.append(text.strip().rstrip(";"))
            text = ""
assert not text.strip()
assert [re.match(r"(CREATE TABLE|INSERT INTO) `(\w+)`", s).groups() for s in stmts] == \
    [("CREATE TABLE", t) for t in TABLES] + [("INSERT INTO", "depth_roster")]
LINES = len(re.findall(r"^\(\d+, ", stmts[-1], re.M))
print("\n\n".join(stmts))
print("\n표 %d개, 명단 %d줄" % (len(TABLES), LINES))
if "--apply" in sys.argv:
    from migration.mysql import conn
    from scripts.contracts.apply import BSTATS, proxy
    with proxy():
        con = conn.connect(conn.load_settings(BSTATS / "mysql_proxy.json"))
        cur = con.cursor()
        cur.execute("SHOW TABLES")
        have = {r[0] for r in cur.fetchall()} & set(TABLES)
        if have:
            sys.exit("이미 있습니다(멈춤): %s" % sorted(have))
        for s in stmts:
            cur.execute(s)
        con.commit()
        got = {}
        for t in TABLES:
            cur.execute("SELECT COUNT(*) FROM `%s`" % t)
            got[t] = cur.fetchone()[0]
        print("운영:", got)
        con.close()
        sys.exit(got != {TABLES[0]: 0, TABLES[1]: 0, TABLES[2]: LINES})
```

`py -X utf8 C:/tmp/bstats19/ops/ddl.py` 로 문장을 evan 에게 보이고, 허락을 받으면 `--apply` 를 붙입니다.
Expected: 주간 두 표는 0줄, `depth_roster` 는 44줄입니다.

- [ ] **Step 2: 병역 9명(허락 2)**

`C:/tmp/bstats19/ops/military.py`

```python
"""병역 입력 파일 전체를 운영 표와 견주고 넣습니다. 이름과 병역 값은 출력하지 않습니다. 파일은 ~/.bstats/military/ 에만 둡니다.

    py military.py --known     # known.json 새로 쓰기. 운영 DB 는 읽기만 함
    py military.py             # 검사와 비교만(쓰지 않음)
    py military.py --apply     # 넣기. evan 허락을 받은 뒤에만
"""
import datetime as dt
import json
import sys

sys.path.insert(0, "C:/tmp/b_project_weekly")
from scripts.contracts.apply import BSTATS, connect, proxy  # noqa: E402
from scripts.military import entry  # noqa: E402

HOME, ADDED = BSTATS / "military", 9
FILE = HOME / "entries_all_depth.json"


def read_known(cur):
    cur.execute("SELECT player_id, player_name FROM players")
    names = {str(p): n for p, n in cur.fetchall()}
    cur.execute("SELECT player_id, season, plate_appearance FROM kbo_official_batter_stats")
    pa = {"%s:%s" % (p, y): int(n or 0) for p, y, n in cur.fetchall()}
    if len(names) < 1000 or len(pa) < 3000:
        raise SystemExit("표가 비었거나 너무 작습니다")
    return {"names": names, "pa": pa}


def table(cur):
    cur.execute("SELECT %s FROM player_military ORDER BY player_id" % ", ".join(entry.COLS))
    return {int(r[0]): tuple(None if v is None else str(v) for v in r) for r in cur.fetchall()}


with proxy():
    con = connect()
    cur = con.cursor()
    known = read_known(cur)
    if "--known" in sys.argv:
        (HOME / "known.json").write_text(json.dumps(known, ensure_ascii=False), encoding="utf-8")
        sys.exit("known.json 을 썼습니다")
    rows = entry.make_rows(json.loads(FILE.read_text(encoding="utf-8")), known)
    want = {int(r["player_id"]): tuple(None if r[c] is None else str(r[c]) for c in entry.COLS) for r in rows}
    before = table(cur)
    new, gone = set(want) - set(before), set(before) - set(want)
    # checked 는 확인한 날이라 견주지 않습니다. 나머지 칸이 다른 기존 선수가 있으면 왜 바뀌는지 먼저 봅니다.
    changed = [p for p in set(want) & set(before) if want[p][:-1] != before[p][:-1]]
    print("지금 %d줄 → %d줄, 새 선수 %d명, 사라지는 선수 %d명, 바뀌는 선수 %d명" % (len(before), len(want), len(new), len(gone), len(changed)))
    if gone or len(new) + len(changed) != ADDED:
        sys.exit("멈춤. 새로 넣거나 바꿀 선수는 %d명이어야 합니다" % ADDED)
    if "--apply" not in sys.argv:
        sys.exit("확인만 했습니다. 넣으려면 --apply 를 붙입니다")
    backup = BSTATS / "backups" / ("military_before_%s.json" % dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
    backup.write_text(json.dumps(list(before.values()), ensure_ascii=False), encoding="utf-8")
    con.rollback()
    con.begin()
    try:
        for s in entry.statements(rows):
            cur.execute(s)
        if table(cur) != want:
            raise RuntimeError("넣은 뒤 다시 읽은 값이 입력과 다릅니다")
        con.commit()
    except BaseException:
        con.rollback()
        print("되돌렸습니다. 바뀐 것이 없습니다")
        raise
    print("넣었습니다: %d줄, 백업 %s" % (len(want), backup.name))
```

```bash
export PYTHONUTF8=1
py C:/tmp/bstats19/ops/military.py            # 검사와 비교만
py C:/tmp/bstats19/ops/military.py --apply    # 허락을 받은 뒤
```

Expected: `사라지는 선수 0명` 이고 새로 넣거나 바꾸는 선수가 9명입니다. Task 8 에서 인원이 달라졌으면 `ADDED` 를 고칩니다.

- [ ] **Step 3: push(허락 3)**

```bash
git fetch origin && git log --oneline origin/main..HEAD && git diff --stat origin/main..HEAD | tail -1
git push origin HEAD:refs/heads/main
gh api repos/Seunggon-Kim/b_project/commits/main --jq .sha
```

origin/main 이 움직였으면 rebase 하고 Task 7 Step 1 을 다시 돌린 뒤 올립니다.

- [ ] **Step 4: 주간 작업(허락 4)**

```bash
export GH_TOKEN=$(gh auth token --user Seunggon-Kim)
gh workflow run weekly.yml -R Seunggon-Kim/b_project --ref main
gh run list -R Seunggon-Kim/b_project --workflow weekly.yml --limit 1
```

Expected: '뎁스차트 계산', '결과 표 적재', '빅쿼리 복사'가 모두 성공입니다. 로그에서 `depth_usage_season` 과 `foreign_war_forecast` 의 '반영 완료'를 봅니다.

- [ ] **Step 5: 운영 값 확인(읽기만)**

`C:/tmp/bstats19/ops/after.py`

```python
"""운영 MySQL 의 뎁스차트 표를 시험용 DB 와 견줍니다. 읽기만 합니다.  py after.py"""
import sqlite3
import sys

sys.path.insert(0, "C:/tmp/b_project_weekly")
from scripts.contracts.apply import connect, proxy  # noqa: E402

LOCAL = sqlite3.connect("file:C:/tmp/bstats19/prev_depth.db?mode=ro", uri=True)
Q = {"depth_usage_season": ("SELECT team_id, player_id, pos, season, n, is_foreign FROM depth_usage_season", 3, 0),
     "foreign_war_forecast": ("SELECT player_id, role, season, base_season, vol_mix, war_mix, vol_dom, war_dom FROM foreign_war_forecast", 2, .5)}


def rows(cur, sql, k):
    cur.execute(sql)
    return {tuple(map(str, r[:k])): tuple(-99.0 if v is None else float(v) for v in r[k:]) for r in cur.fetchall()}


bad = 0
with proxy():
    con = connect()
    for name, (sql, k, limit) in Q.items():
        a, b = rows(con.cursor(), sql, k), rows(LOCAL.cursor(), sql, k)
        gap = max((abs(x - y) for key in set(a) & set(b) for x, y in zip(a[key], b[key])), default=0)
        print("%s: 운영 %d줄, 시험 %d줄, 한쪽에만 %d줄, 가장 큰 차이 %.2f" % (name, len(a), len(b), len(set(a) ^ set(b)), gap))
        bad += not a or bool(set(a) ^ set(b)) or gap > limit
    con.close()
sys.exit(bool(bad))
```

Run: `py -X utf8 C:/tmp/bstats19/ops/after.py`
Expected: 두 표 모두 '한쪽에만 0줄'이고 기용은 차이 0, 외국인 예측은 0.5 이하입니다. 투수 예측 표에는 새 두 명이 들어와 112명입니다.

- [ ] **Step 6: Worker 배포(허락 5)**

지금 운영 버전 ID(`npx wrangler@4 deployments list`)를 `~/.bstats/notes/kbo-api-rollback-version.txt` 에 적은 뒤 `npx wrangler@4 deploy` 를 돌립니다. 지난번 띄어쓰기 수정이 들어간 데이터 탐색의 표·칸 설명도 함께 반영됩니다.

`C:/tmp/bstats19/ops/api_check.mjs`

```javascript
// 운영 응답을 시험용 DB 로 만든 응답(api.json)과 견줍니다. 읽기만 합니다.  node api_check.mjs
import fs from 'node:fs';
const res = await fetch('https://kbo-api.bstats-baseball.workers.dev/stats/depth_chart', { headers: { 'User-Agent': 'curl/8.0' } });
const text = await res.text(), a = JSON.parse(text), b = JSON.parse(fs.readFileSync('C:/tmp/bstats19/api.json', 'utf8'));
let n = 0, bad = 0;
for (const y of ['actual', 'next']) for (const t of Object.keys(b[y])) for (const p of Object.keys(b[y][t])) {
  const f = (d) => { const s = d[y]?.[t]?.[p]; return JSON.stringify(((s?.players ?? s) || []).map((x) => [x.name, x.tag, x.fa, x.foreign, x.n, x.vol, x.war === undefined || x.war === null ? x.war : Math.round(x.war * 10)])); };
  n++; if (f(a) !== f(b)) { bad++; if (bad <= 20) console.log(y, t, p, '\n  운영', f(a), '\n  시험', f(b)); }
}
console.log(res.status, '칸', n, '다름', bad, '미발표', a.open, '병역 글자', /out_from|out_to|status|source|복무|입대/.test(text) ? '있음(멈춤)' : '없음');
```

Run: `node C:/tmp/bstats19/ops/api_check.mjs`
Expected: `200`, `다름 0`, 미발표는 Task 8 에서 확인한 구단, 병역 글자 '없음'입니다. 그 사이 이적·계약·명단을 고쳤으면 다른 칸이 그 선수인지 봅니다. 기존 `/stats/pay_value` 와 `/stats/war-forecast` 도 200 인지 봅니다.

- [ ] **Step 7: Pages 배포(허락 6)**

```bash
npx wrangler@4 pages deploy dashboard_js --project-name bstats --branch main --commit-hash $(git rev-parse HEAD) --commit-message "feat: add depth chart tab"
```

- [ ] **Step 8: 운영 화면 확인** 1분쯤은 옛 파일이 섞여 나옵니다. 새 파일로 바뀐 뒤 두 해, 밝은·다크 모드, 휴대폰 너비를 보고 다른 다섯 탭도 엽니다.

### 되돌리기

나중에 한 것부터, 단계마다 evan 허락을 받습니다.

1. Pages: 직전 배포로 되돌립니다.
2. Worker: `npx wrangler@4 rollback <적어 둔 버전 ID>`
3. 코드: Task 1~6 커밋을 `git revert` 로 되돌려 push 합니다. 6명의 분류는 주간 작업을 다시 돌려야 옛 예측으로 돌아갑니다.
4. 병역: `~/.bstats/backups/` 의 직전 백업으로 되돌립니다. 다른 화면의 '군 복무' 표시에도 쓰이므로 화면만 되돌릴 때는 그대로 둡니다.
5. 표: 새 표 세 개는 이 API 만 읽으므로 남겨 두어도 됩니다. 지우려면 코드를 되돌린 뒤 두 SQL 파일 끝의 `DROP TABLE` 을 돌립니다.
