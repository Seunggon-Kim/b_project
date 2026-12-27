# 지명·이적 자료 바탕 Implementation Plan (1/2)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** '지명·이적' 탭이 읽을 표 네 개를 만들고 2018~2027년 자료로 채웁니다. 이 계획이 끝나면 데이터 탐색에서 표를 볼 수 있습니다. API 와 화면은 자료가 들어간 뒤 두 번째 계획에서 만듭니다.

**Architecture:** 주간 작업의 WAR 계산이 선수의 시즌 WAR 을 뛴 구단마다 나눠 `player_war_team_season` 에 씁니다. 지명과 이적은 기사를 보고 `scripts/draftmoves/data/*.json` 에 적습니다. `entry.py` 가 검사해 SQL 을 만들고, `apply.py` 가 운영 DB 의 지금 값으로 다시 검사해 같은 SQL 일 때만 세 표를 통째로 바꿉니다.

**Tech Stack:** Python(SQLite, PyMySQL), Cloud SQL MySQL 8.4, GitHub Actions, pytest

설계: `docs/superpowers/specs/2026-12-27-draft-moves-design.md`

계획을 둘로 나눈 까닭: 화면의 숫자와 CPU 시간은 실제 지명자 약 1,100명과 거래로 재야 하고, 자료를 모으는 동안 API 응답의 모양이 바뀔 수 있습니다.

## Global Constraints

- 작업 위치는 worktree `C:/tmp/b_project_weekly`, 브랜치 `feat/draft-moves` 입니다. 명령은 worktree 루트에서 Git Bash 로 돌리고 Python 은 `py -X utf8` 로 부릅니다.
- `players` 와 `player_moves` 는 바꾸지 않습니다. 구단은 지금 이름(`SSG`, `키움`)으로 적습니다.
- koreabaseball.com 과 KBO 이미지 서버는 코드·손 실행·웹 조사 어디서도 열지 않습니다. 웹 검색에서도 뺍니다. 기사는 그 사이트의 robots.txt 를 먼저 확인하고, 막은 곳은 다른 길로 받지 않습니다.
- 나무위키는 빠진 것이 없는지 찾을 때만 봅니다. 출처로 적지 않고 표와 글을 옮기지 않습니다.
- evan 이 준 2022~2024년 지명 표는 `~/.bstats/draft/` 에만 둡니다. 저장소와 운영 DB 에 올리지 않습니다.
- 저장소가 공개이므로 테스트에는 지어낸 이름과 기록만 씁니다. 병역 이야기는 비고, 문서, 커밋 메시지에 적지 않습니다.
- 화면 글과 주석은 한국어 '~습니다' 체이고 줄표를 쓰지 않습니다.
- 줄 끝은 파일마다 그대로 둡니다. `sed -i` 와 `git stash` 를 쓰지 않습니다.
- **운영 표 만들기, push, 주간 작업, 자료 입력은 한 건마다 evan 허락을 받습니다.** 앞 단계의 성공을 확인한 뒤 다음을 시작합니다.
- 커밋은 `git -c user.name=Seunggon-Kim -c user.email=wk120481@gmail.com commit` 이고, 메시지 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` 을 붙입니다.

코드 블록의 `file=` 은 새 파일 전체이고, `edit=` 은 있는 파일의 `<<<<` 아래 글을 `====` 아래 글로 바꾸는 것입니다. `<<<<` 아래 글은 그 파일에 한 번만 나옵니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `park_factors/team_war.py` | 시즌 WAR 을 구단마다 나누고 합을 검사 |
| `park_factors/build_war.py` | (고침) 타자의 팀별 타석을 세고 네 번째 표를 함께 저장 |
| `scripts/draftmoves/link.py` | 지명자와 이적 선수를 선수 표의 번호와 이음 |
| `scripts/draftmoves/entry.py` | 입력 파일 검사, SQL 과 확인표 |
| `scripts/draftmoves/apply.py` | 운영 DB 로 다시 검사하고 넣기 |
| `scripts/draftmoves/data/*.json` | 지명(한 해에 한 파일)과 이적 자료 |
| `migration/mysql/draft_moves.sql` | 새 표 네 개 |
| `migration/mysql/schema.sql`, `schema_types.json`, `database/column_descriptions.json`, `database/lineage_writes.json`, `migration/sqlite_to_d1.py` | (고침) 표 등록과 적재 목록 |

## 설계에서 구체화한 것

1. 입력 JSON 을 저장소에 두고, 거기서 만든 SQL 은 `~/.bstats/draft/` 에만 둡니다. 같은 자료를 두 번 두지 않기 위해서입니다.
2. 넣을 때마다 세 표를 통째로 바꿉니다. 옛 값을 고칠 때도 입력 파일만 고치면 됩니다. 넣기 전 값은 `~/.bstats/backups/` 에 남습니다.
3. `player_moves` 와 맞추는 검사는 SQL 파일이 아니라 운영 DB 의 표와 합니다. 나중에 더한 이적까지 보기 위해서입니다.
4. `pick_id` 는 지명 연도×1000+전체 순위이고, 1차 지명은 900번대입니다. 다시 만들어도 바뀌지 않습니다. `deal_id` 는 발표일 순서라 바뀔 수 있으므로 화면 주소에 쓰지 않습니다.

## 구현하면서 바뀐 것(2026-12-27)

Task 1~4 는 끝났습니다. 검토에서 계획의 코드가 설계보다 느슨한 곳이 나와 고쳤으므로, `scripts/draftmoves/` 와 그 테스트는 아래 블록이 아니라 저장소의 코드가 맞습니다.

- **더 엄격해진 것:** 적용 시즌은 발표한 달로 정해집니다(10월부터 다음 시즌). 두 기사의 주소가 달라야 합니다. 이름이 같은 선수가 둘이면 고르지 않고 번호를 적게 합니다. 학교와 포지션은 꼭 적습니다. 같은 시즌에 앞뒤가 맞지 않는 거래, 보상이나 양도금이 빠진 거래, 1차 지명이 빠진 구단을 알립니다.
- **새로 적을 수 있는 것:** 기사 두 개로 확인하지 못한 지명은 `unverified` 에 적습니다. 표에는 넣지 않고 확인표에 늘 보입니다. 넘겨받은 지명권이면 `round` 와 `from` 도 적습니다.
- **표:** `roster_deal_items` 에 지명권의 원래 구단(`pick_owner`)을 더했습니다.
- **비고 문구:** 퓨처스 FA 는 `퓨처스 FA`, 2차 드래프트는 `N라운드` 로 똑같이 적습니다. 띄어쓰기가 다르면 알림이 꺼집니다.
- **공개 시점:** 데이터 탐색은 운영에 있는 표를 바로 보여 줍니다. 손 입력 표 세 개는 자료를 모두 모은 뒤 만들고 한 번에 넣습니다. Task 6 에서는 `player_war_team_season` 만 만듭니다.

자료를 넣기 전에 고칠 작은 것 세 가지가 남아 있습니다. 확인하지 못했거나 건너뛴 지명의 라운드를 순위와 맞춰 보기, 그런 지명권에 거래가 없으면 알리기, `from` 만 적은 2018~2022년 줄을 1차 지명으로 보지 않기입니다.

## 미리 확인한 것

이 계획의 코드는 2026-12-27 에 저장소 밖 사본(`C:/tmp/bstats21/repo`, `456c458` 위)에서 먼저 돌려 봤습니다.

- **팀별 WAR:** 2008~2026년을 다시 계산했습니다. 기존 WAR 두 표 9,596줄은 하나도 바뀌지 않았습니다. 팀별 표는 9,663줄이고, 선수·시즌 9,504건에서 합이 시즌 WAR 과 같았습니다(최대 차이 0.000000001). 한 시즌에 두 구단 이상에서 뛴 것은 159건입니다.
- **시즌을 일부만 골라 계산하면 투수 WAR 이 달라집니다.** 구장 보정이 여러 시즌을 함께 쓰기 때문입니다. 확인할 때는 2008년부터 모두 넣습니다.
- **선수 잇기:** 선수 표에서 2018년 뒤 지명 정보를 읽은 선수가 484명으로, 설계 때 센 것과 같습니다. evan 의 2022~2024년 표를 넣어 보니 번호를 손으로 확인할 선수가 2022년 7명, 2023년 13명, 2024년 7명 나왔습니다. 이 표에는 1차 지명과 학교가 없어 실제 입력에서는 수가 달라집니다.
- **테스트:** 코드를 32가지로 틀리게 바꿔 봤고 모두 잡았습니다.
- **이 문서의 블록:** 설계 커밋의 새 사본에 작업 순서대로 옮겨, 작업마다 테스트가 먼저 실패하고 코드를 넣으면 통과하는지 봤습니다. 마지막 코드는 시험한 사본과 모두 같았고 전체 테스트는 JS 747개, Python 1,347개 통과(2개 건너뜀)입니다.

아직 돌려 보지 않은 것은 운영 DB 에 붙는 모든 단계(`ddl.py --apply`, `apply.py`, `after.py`)와 주간 작업입니다.

### 블록 옮기기

```bash
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-27-draft-moves-data.md <작업 번호> tests   # 그 작업의 테스트만
py -X utf8 C:/tmp/bstats19/apply_plan.py docs/superpowers/plans/2026-12-27-draft-moves-data.md <작업 번호> code    # 나머지
```

바꿀 글이 정확히 한 번 나오지 않으면 아무 파일도 쓰지 않고 멈춥니다. 이 도구가 없으면 블록을 손으로 옮깁니다.

---

### Task 1: 팀별 WAR

**Files:**
- Create: `park_factors/team_war.py`, `tests/test_team_war.py`
- Modify: `park_factors/build_war.py`, `tests/test_build_war.py`

**Interfaces:**
- Consumes: `build_war.Season.faced`(투수의 팀별 상대 타자), `kbo_official_batter_stats.player_team`, `kbo_official_pitcher_stats.player_team`
- Produces: `team_war.COLS = ("season", "player_id", "team_id", "war")`, `team_war.CODES: {문자중계 코드: 구단}`, `team_war.shares(seen, official) -> {구단: 몫}`, `team_war.rows(season, *groups) -> [(season, player_id, team_id, war)]`, `team_war.check(season, team_rows, *groups) -> [글]`. `build_war.table_rows` 와 `write` 는 네 번째 값으로 팀별 줄과 줄 수를 돌려줍니다.

- [x] **Step 1: 실패하는 테스트**

```python file=tests/test_team_war.py
# -*- coding: utf-8 -*-
"""시즌 WAR 을 뛴 팀마다 나눕니다(park_factors/team_war.py). 선수는 지어낸 것입니다."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "park_factors"))

import team_war as tw  # noqa: E402


def row(pid, war, **teams):
    return {"id": pid, "war": war, "teams": teams}


def test_한_팀에서만_뛰면_시즌_WAR_그대로입니다():
    assert tw.shares({"SK": 300}, "SK") == {"SSG": 1.0}
    assert tw.rows(2020, [row(1, 2.5, SSG=1.0)], []) == [(2020, 1, "SSG", 2.5)]


def test_시즌_중에_옮기면_타석에_비례해_나눕니다():
    share = tw.shares({"HT": 300, "WO": 100}, "키움")
    assert share == {"KIA": 0.75, "키움": 0.25}
    assert tw.rows(2026, [row(1, -2.0, **share)], []) == [(2026, 1, "KIA", -1.5), (2026, 1, "키움", -0.5)]


def test_타자와_투수_기록이_모두_있으면_구단마다_더합니다():
    got = tw.rows(2026, [row(1, 1.0, LG=1.0)], [row(1, 0.4, LG=0.5, KT=0.5)])
    assert got == [(2026, 1, "KT", 0.2), (2026, 1, "LG", 1.2)]


@pytest.mark.parametrize("old,now", [("SK", "SSG"), ("우리", "키움"), ("히어로즈", "키움"), ("넥센", "키움"), ("한화", "한화")])
def test_문자중계가_없으면_공식_기록의_구단에_모두_넣습니다(old, now):
    assert tw.shares({}, old) == tw.shares(None, old) == {now: 1.0}


def test_소속을_모르면_검사에_걸립니다():
    bat = [row(7, 1.0, **tw.shares(None, None)), row(8, 1.0, LG=1.0)]
    assert "1명 [7]" in tw.check(2026, tw.rows(2026, bat, []), bat, [])[0]


def test_저장되는_시즌_WAR_과_합이_같습니다():
    bat = [row(1, 1.23456, **tw.shares({"LG": 1, "KT": 2, "NC": 4}, None))]
    team = tw.rows(2026, bat, [])
    assert sum(r[3] for r in team) == pytest.approx(1.235, abs=1e-8)
    assert tw.check(2026, team, bat, []) == []
    assert tw.check(2026, [r[:3] + (r[3] + 0.00001,) for r in team], bat, [])
```

```python edit=tests/test_build_war.py
<<<<
    assert s.faced[12] == {"LG": 2}                          # 투수의 소속 팀으로 셉니다
====
    assert s.faced[12] == {"LG": 2}                          # 투수의 소속 팀으로 셉니다
    assert s.batted[2] == {"KT": 1}                          # 초에는 원정이 공격합니다
>>>>
<<<<
def result(bat_war=1.0, **const):
    bat = [dict(id=1, pa=100, bat=1.23456, sb_runs=0.0, gdp_runs=0.0, pos=0.0, lg=0.0, rep=0.0, pf=1.0, war=bat_war)]
    pit = [dict(id=2, ip_sp=10.0, ip_rp=0.0, fipr9=4.0, pf=1.0, gmli=None, war_sp=1.0, war_rp=0.0, war=1.0)]
    return bat, pit, dict(CONST, **const)
====
def result(bat_war=1.0, **const):
    bat = [dict(id=1, pa=100, bat=1.23456, sb_runs=0.0, gdp_runs=0.0, pos=0.0, lg=0.0, rep=0.0, pf=1.0, war=bat_war,
                teams={"LG": 0.75, "KT": 0.25})]
    pit = [dict(id=2, ip_sp=10.0, ip_rp=0.0, fipr9=4.0, pf=1.0, gmli=None, war_sp=1.0, war_rp=0.0, war=1.0,
                teams={"LG": 1.0})]
    return bat, pit, dict(CONST, **const)
>>>>
<<<<
    assert "줄이 없습니다" in bw.check(2026, [], [], CONST, EVEN)[0]
====
    assert "줄이 없습니다" in bw.check(2026, [], [], CONST, EVEN)[0]
    bat, pit, const = result()
    assert "팀별 WAR" in bw.check(2026, [dict(bat[0], teams={})], pit, const, EVEN)[0]
>>>>
<<<<
           for t in ("batter_war_season", "pitcher_war_season", "war_constants")]
====
           for t in ("batter_war_season", "pitcher_war_season", "war_constants")]
    got.append([r[0] for r in con.execute("SELECT DISTINCT season FROM player_war_team_season")])
>>>>
<<<<
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, ["2026: 어긋남"]))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 3


====
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, ["2026: 어긋남"]))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 4


>>>>
<<<<
    monkeypatch.setattr(bw, "compute", lambda con, years: ({}, []))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 3


def test_미리보기는_쓰지_않고_write_는_세_표를_함께_바꿉니다(db, monkeypatch):
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, []))
====
    monkeypatch.setattr(bw, "compute", lambda con, years: ({}, []))
    assert bw.main(["--write"]) == 1
    assert seasons(db) == [[2025]] * 4


def test_미리보기는_쓰지_않고_write_는_네_표를_함께_바꿉니다(db, monkeypatch):
    monkeypatch.setattr(bw, "compute", lambda con, years: ({2026: result()}, []))
>>>>
<<<<
    assert bw.main([]) == 0
    assert seasons(db) == [[2025]] * 3
    assert bw.main(["--write"]) == 0
    assert seasons(db) == [[2026]] * 3
    con = sqlite3.connect(str(db))
====
    assert bw.main([]) == 0
    assert seasons(db) == [[2025]] * 4
    assert bw.main(["--write"]) == 0
    assert seasons(db) == [[2026]] * 4
    con = sqlite3.connect(str(db))
>>>>
<<<<
    assert con.execute("SELECT bat, war FROM batter_war_season").fetchone() == (1.235, 1.0)
====
    assert con.execute("SELECT bat, war FROM batter_war_season").fetchone() == (1.235, 1.0)
    assert con.execute("SELECT * FROM player_war_team_season ORDER BY player_id, team_id").fetchall() == [
        (2026, 1, "KT", 0.25), (2026, 1, "LG", 0.75), (2026, 2, "LG", 1.0)]
>>>>
<<<<
    con.close()
    assert seasons(db) == [[2025]] * 3
====
    con.close()
    assert seasons(db) == [[2025]] * 4
>>>>
```

- [x] **Step 2: 실패 확인**

Run: `py -X utf8 -m pytest -q tests/test_team_war.py tests/test_build_war.py`
Expected: `ModuleNotFoundError: No module named 'team_war'`

- [x] **Step 3: 구현**

```python file=park_factors/team_war.py
# -*- coding: utf-8 -*-
"""한 시즌 WAR 을 뛴 팀마다 나눕니다(player_war_team_season). DB 를 읽지 않습니다.

설계: docs/superpowers/specs/2026-12-27-draft-moves-design.md 2-3

타자는 팀별 타석, 투수는 팀별 상대 타자 수에 비례해 나눕니다. 팀은 지금 구단 이름으로 적습니다.
"""
import collections

CODES = {"HH": "한화", "HT": "KIA", "KT": "KT", "LG": "LG", "LT": "롯데", "NC": "NC", "OB": "두산", "SK": "SSG",
         "SS": "삼성", "WO": "키움"}
OLD_NAMES = {"SK": "SSG", "우리": "키움", "히어로즈": "키움", "넥센": "키움"}
COLS = ("season", "player_id", "team_id", "war")
MAX_GAP = 1e-6


def now(name):
    """공식 기록의 구단 이름을 지금 이름으로 바꿉니다."""
    return OLD_NAMES.get(name, name)


def shares(seen, official):
    """{구단: 몫} 입니다. seen 은 문자중계의 {팀 코드: 타석}, official 은 공식 기록의 구단 이름입니다."""
    total = sum(seen.values()) if seen else 0
    if total:
        return {CODES[t]: n / total for t, n in seen.items() if n}
    return {now(official): 1.0} if official else {}


def rows(season, *groups):
    """[(시즌, 선수, 구단, WAR)] 입니다. groups 는 타자 줄과 투수 줄이고, 둘 다 있는 선수는 구단마다 더합니다.

    화면의 시즌 WAR 과 합이 같도록 저장되는 값(소수 셋째 자리)을 나눕니다.
    """
    out = collections.defaultdict(float)
    for group in groups:
        for r in group:
            for team, share in r["teams"].items():
                out[r["id"], team] += round(r["war"], 3) * share
    return [(season, pid, team, round(war, 9)) for (pid, team), war in sorted(out.items())]


def check(season, team_rows, *groups):
    """선수마다 팀별 값의 합이 시즌 WAR 과 같은지 봅니다. 어긋난 것을 글로 돌려줍니다."""
    want, got = collections.defaultdict(float), collections.defaultdict(float)
    for group in groups:
        for r in group:
            want[r["id"]] += round(r["war"], 3)
    for _, pid, _, war in team_rows:
        got[pid] += war
    bad = sorted(pid for pid in want if pid not in got or not abs(want[pid] - got[pid]) <= MAX_GAP)
    return ["%d: 팀별 WAR 의 합이 시즌 WAR 과 다른 선수 %d명 %s" % (season, len(bad), bad[:5])] if bad else []
```

```python edit=park_factors/build_war.py
<<<<
# -*- coding: utf-8 -*-
"""수비 제외 WAR 표 세 개를 만듭니다(batter_war_season, pitcher_war_season, war_constants).

====
# -*- coding: utf-8 -*-
"""수비 제외 WAR 표를 만듭니다(batter_war_season, pitcher_war_season, war_constants, player_war_team_season).

>>>>
<<<<
import fip_park_factor as fpf  # noqa: E402
====
import fip_park_factor as fpf  # noqa: E402
import team_war as tw  # noqa: E402
>>>>
<<<<
        bat_wins REAL NOT NULL, pit_wins REAL NOT NULL, pit_corr REAL NOT NULL)""",
====
        bat_wins REAL NOT NULL, pit_wins REAL NOT NULL, pit_corr REAL NOT NULL)""",
    """CREATE TABLE IF NOT EXISTS player_war_team_season (
        season INTEGER NOT NULL, player_id INTEGER NOT NULL, team_id TEXT NOT NULL, war REAL NOT NULL,
        PRIMARY KEY (season, player_id, team_id))""",
>>>>
<<<<
        self.faced = collections.defaultdict(collections.Counter)        # 투수 → {소속 팀 코드: 상대 타석}
====
        self.faced = collections.defaultdict(collections.Counter)        # 투수 → {소속 팀 코드: 상대 타석}
        self.batted = collections.defaultdict(collections.Counter)       # 타자 → {소속 팀 코드: 타석}
>>>>
<<<<
                s.faced[p.pitcher][home if top else away] += 1
====
                s.faced[p.pitcher][home if top else away] += 1
                s.batted[p.batter][away if top else home] += 1
>>>>
<<<<
RUNS_SQL = "SELECT SUM(run) FROM kbo_official_batter_stats WHERE season = ?"

====
RUNS_SQL = "SELECT SUM(run) FROM kbo_official_batter_stats WHERE season = ?"

# 문자중계에 타석이 없는 선수의 소속입니다.
TEAM_SQL = "SELECT player_id, player_team FROM kbo_official_%s_stats WHERE season = ?"

>>>>
<<<<
    const.update(games=games, fip_const=lg_fip["const"], run_gdp=extra["run_gdp"])
====
    const.update(games=games, fip_const=lg_fip["const"], run_gdp=extra["run_gdp"])
    for rows, kind, seen in ((bat, "batter", s.batted), (pit, "pitcher", s.faced)):
        team = dict(con.execute(TEAM_SQL % kind, (season,)).fetchall())
        for r in rows:
            r["teams"] = tw.shares(seen.get(r["id"]), team.get(r["id"]))
>>>>
<<<<
        bad.append("%d: 투수 합계 보정이 이닝당 %.5f 입니다" % (season, const["pit_corr"]))
    return bad

====
        bad.append("%d: 투수 합계 보정이 이닝당 %.5f 입니다" % (season, const["pit_corr"]))
    return bad + tw.check(season, tw.rows(season, bat, pit), bat, pit)

>>>>
<<<<
    const = [row(CONST_COLS, y, c) for y, (_, _, c) in sorted(result.items())]
    return bat, pit, const

====
    const = [row(CONST_COLS, y, c) for y, (_, _, c) in sorted(result.items())]
    team = [t for y, (b, p, _) in sorted(result.items()) for t in tw.rows(y, b, p)]
    return bat, pit, const, team

>>>>
<<<<
def write(con, result):
    """세 표를 한 트랜잭션에서 바꿉니다."""
    bat, pit, const = table_rows(result)
    ins = lambda cols: "(%s) VALUES (%s)" % (", ".join(cols), ", ".join("?" * len(cols)))  # noqa: E731
====
def write(con, result):
    """네 표를 한 트랜잭션에서 바꿉니다."""
    bat, pit, const, team = table_rows(result)
    ins = lambda cols: "(%s) VALUES (%s)" % (", ".join(cols), ", ".join("?" * len(cols)))  # noqa: E731
>>>>
<<<<
        con.execute("DELETE FROM war_constants")
====
        con.execute("DELETE FROM war_constants")
        con.execute("DELETE FROM player_war_team_season")
>>>>
<<<<
        con.executemany("INSERT INTO war_constants " + ins(CONST_COLS), const)
====
        con.executemany("INSERT INTO war_constants " + ins(CONST_COLS), const)
        con.executemany("INSERT INTO player_war_team_season " + ins(tw.COLS), team)
>>>>
<<<<
        raise
    return len(bat), len(pit), len(const)

====
        raise
    return len(bat), len(pit), len(const), len(team)

>>>>
<<<<
            return 0
        print("\n반영 완료: 타자 %d줄, 투수 %d줄, 상수 %d줄" % write(con, result))
        return 0
====
            return 0
        print("\n반영 완료: 타자 %d줄, 투수 %d줄, 상수 %d줄, 팀별 %d줄" % write(con, result))
        return 0
>>>>
```

- [x] **Step 4: 통과 확인** 같은 명령을 돌립니다. Expected: 모두 통과

- [x] **Step 5: 실제 자료로 확인(1분쯤, 읽기만)**

`C:/tmp/bstats21/full_war.py` 의 첫 줄 경로를 worktree 로 바꿔 돌립니다. 이 도구는 시험용 DB `C:/tmp/pa_war/full.db` 를 읽기 전용으로 엽니다.
Expected: 검사에 걸린 것 `[]`, 두 WAR 표의 '값이 다른 줄' 0, 팀별 줄 9663, 최대 차이 0.000001 미만

- [x] **Step 6: 커밋**

```bash
git add park_factors/team_war.py park_factors/build_war.py tests/test_team_war.py tests/test_build_war.py
git commit -m "feat(war): split season WAR by team"
```

### Task 2: 입력 검사와 선수 잇기

**Files:**
- Create: `scripts/draftmoves/__init__.py`(빈 파일), `scripts/draftmoves/link.py`, `scripts/draftmoves/entry.py`, `tests/test_draftmoves_entry.py`

**Interfaces:**
- Consumes: `scripts.contracts.entry` 의 `TEAMS, Bad, describe, need_date, need_in, need_int, need_note, need_source, parse_money, sql_value`
- Produces: `entry.TABLES: {표: 칸}`, `entry.make_rows({파일 이름: 내용}, known) -> {표: 줄, "warnings": 글}`(걸리면 `Bad`), `entry.statements(rows) -> [(문장, 줄 수 또는 None)]`, `entry.render_sql(rows)`, `entry.render_table(rows)`, `entry.load(folder)`, `entry.HOME`, `entry.DATA`
- `known` 은 `{"players": [{player_id, name, team, position, school, draft_year, draft_order}], "war": [[season, player_id, team_id, war]], "moves": [{move_id, player_name, from_team, to_team, move_type, season, announced}]}` 입니다.

- [x] **Step 1: 실패하는 테스트**

```python file=tests/test_draftmoves_entry.py
# -*- coding: utf-8 -*-
"""지명·이적 입력 검사(scripts/draftmoves)입니다. 이름과 기록은 지어낸 것입니다."""
import json

import pytest

from scripts.contracts.entry import Bad
from scripts.draftmoves import entry

SRC = {"title": "가나일보 지명 결과", "url": "https://news.example/1", "date": "2022-09-15"}
TWO = {"title": "다라일보 지명 결과", "url": "https://news.example/2", "date": "2022-09-16"}


def man(pid, name, team=None, school=None, draft=None, order=None, position="투수"):
    return {"player_id": pid, "name": name, "team": team, "position": position, "school": school,
            "draft_year": draft, "draft_order": order}


PEOPLE = [man(1, "홍길동", "KT", "가나고", "23KT", "1라운드 1순위"), man(2, "김철수", "LG", "다라고"),
          man(3, "이영희", "LG", "마바고"), man(4, "이영희", "KT", "사아고"), man(5, "박새이름", "NC", "자차고"),
          man(6, "최일차", "SSG", "카타고", "22SK", "22 SK 1차")]


def known(players=PEOPLE, war=(), moves=()):
    return {"players": list(players), "war": [list(w) for w in war], "moves": list(moves)}


def pick(overall, team, name, **kw):
    return dict({"kind": "전면", "round": 1, "overall": overall, "team": team, "name": name, "position": "투수",
                 "school": "가나고", "source": "a", "check": "b"}, **kw)


def draft(*picks, year=2023, **kw):
    held = {"전면": "%d-09-15" % (year - 1), "1차": "%d-08-23" % (year - 1), "2차": "%d-09-13" % (year - 1)}
    return dict({"draft": year, "held_on": held, "sources": {"a": SRC, "b": TWO}, "picks": list(picks)}, **kw)


def deal(kind, *items, season=2024, announced="2023-11-20", **kw):
    return dict({"kind": kind, "season": season, "announced": announced, "source": SRC, "items": list(items)}, **kw)


def go(*files, k=None):
    named = {"%02d.json" % i: f for i, f in enumerate(files)}
    return entry.make_rows(named, k or known())


def trade(*items, **kw):
    return {"deals": [deal("트레이드", *items, **kw)]}


BASE = draft(pick(1, "KT", "홍길동"), pick(2, "LG", "없는선수"))
KIM = {"player": "김철수", "from": "LG", "to": "KT"}
HONG = {"player": "홍길동", "from": "KT", "to": "LG"}


# ---- 지명 ----

def test_지명_정보가_같은_선수를_잇고_번호를_매깁니다():
    rows = go(BASE)["draft_picks"]
    assert [(r["pick_id"], r["player_id"], r["signed"], r["check_url"]) for r in rows] == [
        (2023001, 1, 1, TWO["url"]), (2023002, None, 1, TWO["url"])]


def test_1차_지명은_순위가_없고_옛_구단_이름도_잇습니다():
    first = {"kind": "1차", "team": "SSG", "name": "최일차", "source": "a", "check": "b"}
    row = go(draft(first, year=2022))["draft_picks"][0]
    assert (row["pick_id"], row["round"], row["overall"], row["player_id"], row["held_on"]) == (2022905, None, None, 6, "2021-08-23")
    with pytest.raises(Bad, match="2명"):
        go(draft(first, dict(first, name="다른이"), year=2022))
    with pytest.raises(Bad, match="kind 는 전면"):
        go(draft(first))


@pytest.mark.parametrize("picks,kw,why", [
    ([pick(1, "KT", "홍길동"), pick(3, "LG", "가")], {}, "빠진 순위"),
    ([pick(1, "KT", "홍길동"), pick(1, "LG", "가")], {}, "1순위가 2번"),
    ([pick(1, "KT", "홍길동"), pick(2, "KT", "가")], {}, "지명권이 2장"),
    ([pick(1, "KT", "홍길동"), pick(2, "LG", "가", round=2), pick(3, "NC", "나")], {}, "3순위의 라운드가 앞 순위보다 작습니다"),
    ([pick(1, "KT", "홍길동"), pick(2, "LG", "가")], {"skipped": {"2": "넘김"}}, "2순위가 2번"),
    ([pick(1, "KT", "홍길동", held_on="2023-09-15")], {}, "2022년에 열립니다"),
    ([pick(1, "KT", "홍길동"), pick(3, "LG", "가")], {"skipped": {"2": ""}}, "까닭"),
    ([pick(1, "KT", "홍길동", check="a")], {}, "서로 다른 기사"),
    ([pick(1, "KT", "홍길동", bonus="1억")], {}, "모르는 칸"),
    ([pick(1, "SK", "홍길동")], {}, "team"),
])
def test_지명_파일의_잘못을_잡습니다(picks, kw, why):
    with pytest.raises(Bad, match=why):
        go(draft(*picks, **kw))


def test_비운_순위는_까닭이_있으면_넘어갑니다():
    f = draft(pick(1, "KT", "홍길동"), pick(3, "LG", "가"), skipped={"2": "구단이 지명권을 쓰지 않음"})
    assert len(go(f)["draft_picks"]) == 2


@pytest.mark.parametrize("url", ["https://namu.wiki/w/x", "https://ko.wikipedia.org/x", "https://www.koreabaseball.com/x", "http://a.example/x"])
def test_위키와_KBO_주소는_출처로_받지_않습니다(url):
    with pytest.raises(Bad):
        go(draft(pick(1, "KT", "홍길동"), sources={"a": SRC, "b": dict(TWO, url=url)}))


def test_선수_표와_순위가_다르면_멈춥니다():
    f = lambda **kw: draft(pick(1, "LG", "가"), pick(2, "KT", "홍길동", **kw))  # noqa: E731
    with pytest.raises(Bad, match="라운드나 순위가 다릅니다"):
        go(f())
    with pytest.raises(Bad, match="까닭을 note"):
        go(f(player_id=1))
    assert go(f(player_id=1, note="기사 두 개가 모두 2순위"))["draft_picks"][1]["player_id"] == 1


def test_같은_해_파일이_둘이면_멈춥니다():
    with pytest.raises(Bad, match="2023 지명 파일이 2개"):
        go(BASE, BASE)


def test_지명_정보가_있는데_빠진_선수를_알립니다():
    with pytest.raises(Bad, match="이어지지 않았습니다: 1 홍길동"):
        go(draft(pick(1, "KT", "다른이")))


def test_지명_정보가_빈_선수는_이름과_학교가_같을_때만_잇습니다():
    f = lambda **kw: draft(pick(1, "KT", "홍길동"), pick(2, "LG", "김철수", **kw))  # noqa: E731
    assert go(f(school="다라고등학교"))["draft_picks"][1]["player_id"] == 2
    with pytest.raises(Bad, match="player_id 나 no_player_id"):
        go(f(school="다른고"))
    assert go(f(school="다른고", no_player_id=True))["draft_picks"][1]["player_id"] is None
    with pytest.raises(Bad, match="player_id 나 no_player_id"):          # 후보가 둘이면 고르지 않습니다
        go(draft(pick(1, "KT", "홍길동"), pick(2, "LG", "이영희", school="마바고")))


def test_이름을_바꾼_선수는_지금_이름을_함께_적습니다():
    f = lambda **kw: draft(pick(1, "KT", "홍길동"), pick(2, "LG", "박옛이름", player_id=5, **kw))  # noqa: E731
    with pytest.raises(Bad, match="now_name"):
        go(f())
    row = go(f(now_name="박새이름"))["draft_picks"][1]
    assert (row["player_id"], row["player_name"]) == (5, "박옛이름")


def test_입단하지_않은_지명은_자동으로_잇지_않습니다():
    old = draft({"kind": "2차", "round": 1, "overall": 1, "team": "NC", "name": "홍길동", "signed": False, "source": "a", "check": "b"}, year=2020)
    rows = go(old, BASE)["draft_picks"]
    assert [(r["draft_year"], r["player_id"], r["signed"]) for r in rows][:2] == [(2020, None, 0), (2023, 1, 1)]
    old["picks"][0]["player_id"] = 1                                      # 번호를 적어도 입단은 한 번입니다
    assert [r["player_id"] for r in go(old, BASE)["draft_picks"]][:2] == [1, 1]
    with pytest.raises(Bad, match="입단한 지명이 2번"):
        go(draft({"kind": "2차", "round": 1, "overall": 1, "team": "NC", "name": "홍길동", "player_id": 1, "note": "확인",
                  "source": "a", "check": "b"}, year=2020), BASE)


# ---- 이적 ----

def test_트레이드의_선수와_돈과_지명권을_적습니다():
    got = go(BASE, trade(HONG, KIM, {"money": "비공개", "from": "LG", "to": "KT"}, {"pick": [2025, 3], "from": "LG", "to": "KT"}))
    items = got["roster_deal_items"]
    assert [(i["deal_id"], i["item_no"], i["item"], i["player_id"], i["pick_round"], i["amount_manwon"]) for i in items] == [
        (1, 1, "선수", 1, None, None), (1, 2, "선수", 2, None, None), (1, 3, "돈", None, None, None), (1, 4, "지명권", None, 3, None)]


def test_지명권은_그_지명권으로_뽑은_선수와_이어집니다():
    after = draft(pick(1, "KT", "가"), pick(2, "KT", "나", **{"from": "LG"}), year=2025)
    items = [HONG, {"pick": [2025, 1], "from": "LG", "to": "KT"}]
    assert go(BASE, after, trade(*items))["roster_deal_items"][1]["pick_id"] == 2025002
    with pytest.raises(Bad, match="KT 것인데 LG 가 뽑았습니다"):
        go(BASE, draft(pick(1, "KT", "가"), pick(2, "LG", "나"), year=2025), trade(*items))
    with pytest.raises(Bad, match="뽑은 선수가 없습니다"):
        go(BASE, draft(pick(1, "KT", "가"), year=2025), trade(*items))
    assert "거래가 없습니다" in go(BASE, after, trade(HONG, KIM))["warnings"][0]


def test_두_번_거친_지명권은_원래_구단을_적습니다():
    after = draft(pick(1, "NC", "나", **{"from": "LG"}), year=2025)
    first = deal("트레이드", HONG, {"pick": [2025, 1], "from": "LG", "to": "KT"})
    second = lambda **kw: deal("트레이드", dict({"pick": [2025, 1], "from": "KT", "to": "NC"}, **kw),  # noqa: E731
                               {"player": "박새이름", "from": "NC", "to": "KT"}, announced="2023-12-01")
    got = go(BASE, after, {"deals": [first, second(owner="LG")]})
    assert [i["pick_id"] for i in got["roster_deal_items"] if i["item"] == "지명권"] == [2025001, 2025001]
    with pytest.raises(Bad, match="KT 지명권으로 뽑은 선수가 없습니다"):
        go(BASE, after, {"deals": [first, second()]})
    with pytest.raises(Bad, match="그때 KT 것이 아닙니다"):              # 넘겨받기 전에 넘길 수 없습니다
        go(BASE, after, {"deals": [dict(first, announced="2023-12-24"), second(owner="LG")]})


def fa(*items):
    return {"deals": [deal("FA", *items)]}


def test_FA_와_보상은_한_건입니다():
    got = go(BASE, fa({**HONG, "role": "FA", "money": "40억"},
                      {**KIM, "role": "보상선수", "announced": "2023-12-01", "source": dict(TWO, date="2023-12-01")},
                      {"money": "3억", "role": "보상금", "from": "LG", "to": "KT"}))
    assert len(got["roster_deals"]) == 1
    assert [(i["role"], i["amount_manwon"], i["announced"], i["source_url"]) for i in got["roster_deal_items"]] == [
        ("FA", 400000, None, None), ("보상선수", None, "2023-12-01", TWO["url"]), ("보상금", 30000, None, None)]


@pytest.mark.parametrize("file,why", [
    (fa(HONG), "FA 줄이 하나"),
    (fa({**HONG, "role": "FA"}, {"money": "3억", "role": "보상금", "from": "KT", "to": "LG"}), "데려간 구단이 보냅니다"),
    (fa({**HONG, "role": "FA"}, KIM), "보상선수나 보상금"),
    (fa({**HONG, "role": "FA"}, {**KIM, "role": "보상선수", "to": "NC"}), "구단이 둘"),
    (fa({**HONG, "role": "FA"}, *[{"money": m, "role": "보상금", "from": "LG", "to": "KT"} for m in ("3억", "1억")]), "두 줄"),
    (fa({**HONG, "role": "FA"}, {**KIM, "role": "보상선수", "announced": "2023-11-01"}), "빠릅니다"),
    (trade(HONG, KIM, season=2017, announced="2017-05-01"), "2018~2027"),
    (trade(HONG, {"pick": [2023, 1], "from": "LG", "to": "KT"}), "지명 연도, 라운드"),
    (trade({**HONG, "no_player_id": True}, KIM), "선수 표에 있는 이름"),
    (trade({**HONG, "player": "없는선수"}, KIM), "선수 표에 없는 이름"),
    (trade(HONG), "한쪽만"),
    (trade({**HONG, "role": "FA"}, KIM), "role 은 FA 에만"),
    (trade({**HONG, "to": "KT"}, KIM), "같습니다"),
    (trade({**HONG, "money": "1억"}, KIM), "계약 총액"),
    (trade({"from": "KT", "to": "LG"}, KIM), "하나만"),
    (trade(HONG, KIM, season=2026), "season"),
    (trade(HONG, KIM, HONG), "같은 이적이 2번"),
    ({"deals": [deal("2차드래프트", HONG, KIM)]}, "선수 한 명"),
])
def test_이적_파일의_잘못을_잡습니다(file, why):
    with pytest.raises(Bad, match=why):
        go(BASE, file)


def test_2차_드래프트의_양도금은_돈입니다():
    got = go(BASE, {"deals": [deal("2차드래프트", HONG, {"money": "3억", "from": "LG", "to": "KT"})]})
    assert [i["item"] for i in got["roster_deal_items"]] == ["선수", "돈"]


def test_이름이_같은_이적_선수는_그때_그_구단에서_뛴_선수입니다():
    lee = {"player": "이영희", "from": "KT", "to": "LG"}
    war = [(2023, 4, "KT", 0.1), (2023, 3, "LG", 0.1)]
    assert go(BASE, trade(lee, KIM), k=known(war=war))["roster_deal_items"][0]["player_id"] == 4
    with pytest.raises(Bad, match="여럿"):
        go(BASE, trade(lee, KIM))


def test_내보낸_구단이_맞지_않거나_한_시즌에_돌아오면_알립니다():
    got = go(BASE, trade({**HONG, "from": "NC"}, {**KIM, "to": "NC"}), k=known(war=[(2023, 2, "LG", 1.0)]))
    assert ["홍길동" in w for w in got["warnings"]] == [True]
    war = [(2023, 2, "LG", 1.0)]                                         # 앞선 거래로 온 구단에서 다시 떠나면 맞습니다
    on = deal("트레이드", {**HONG, "from": "LG", "to": "NC"}, {"player": "박새이름", "from": "NC", "to": "LG"}, season=2025, announced="2024-11-20")
    assert not [w for w in go(BASE, {"deals": [deal("트레이드", HONG, KIM), on]}, k=known(war=war))["warnings"] if "홍길동" in w]
    back = deal("트레이드", {**HONG, "from": "LG", "to": "KT"}, {**KIM, "from": "KT", "to": "LG"}, season=2024, announced="2024-05-01")
    got = go(BASE, {"deals": [deal("트레이드", HONG, KIM), back]}, k=known(war=[(2023, 2, "LG", 1.0)]))
    assert len([w for w in got["warnings"] if "돌아왔습니다" in w]) == 2


def test_player_moves_와_같은_거래가_있어야_합니다():
    move = {"move_id": 9, "player_name": "홍길동", "from_team": "KT", "to_team": "LG", "move_type": "트레이드", "season": 2024,
            "announced": "2023-11-20"}
    others = [dict(move, move_type="방출후계약"), dict(move, move_type="FA"), dict(move, season=2028, announced="2027-12-01")]
    assert go(BASE, trade(HONG, KIM), k=known(moves=[move] + others))
    with pytest.raises(Bad, match="player_moves 9번"):
        go(BASE, trade(HONG, KIM), k=known(moves=[dict(move, announced="2023-11-21")]))


def test_걸린_것을_한_번에_모두_알립니다():
    with pytest.raises(Bad) as e:
        go(draft(pick(1, "KT", "홍길동", source="z"), pick(2, "LG", "김철수", school="다른고")), trade(HONG))
    assert len(str(e.value).split("\n")) == 3


# ---- SQL ----

def test_같은_입력은_순서가_달라도_같은_SQL_입니다(tmp_path):
    a, b = deal("트레이드", HONG, KIM), deal("트레이드", {"player": "박새이름", "from": "NC", "to": "한화"},
                                       {"money": "1억", "from": "한화", "to": "NC"}, announced="2023-12-24")
    one = entry.render_sql(go(BASE, {"deals": [a, b]}))
    assert one == entry.render_sql(go(BASE, {"deals": [b, a]}))
    assert one.count("DELETE FROM") == 3 and one.count("INSERT INTO") == 3
    for i, f in enumerate((BASE, {"deals": [a, b]})):
        (tmp_path / ("%d.json" % i)).write_text(json.dumps(f, ensure_ascii=False), encoding="utf-8")
    (tmp_path / "k").mkdir()
    (tmp_path / "k/known.json").write_text(json.dumps(known(), ensure_ascii=False), encoding="utf-8")
    assert entry.main(["--data", str(tmp_path), "--known", str(tmp_path / "k/known.json"), "--out", str(tmp_path / "o.sql")]) == 0
    assert (tmp_path / "o.sql").read_text(encoding="utf-8") == one


def test_걸리면_SQL_을_만들지_않습니다(tmp_path):
    (tmp_path / "a.json").write_text(json.dumps(trade(HONG)), encoding="utf-8")
    (tmp_path / "k").mkdir()
    (tmp_path / "k/known.json").write_text(json.dumps(known()), encoding="utf-8")
    with pytest.raises(SystemExit, match="멈춤"):
        entry.main(["--data", str(tmp_path), "--known", str(tmp_path / "k/known.json"), "--out", str(tmp_path / "o.sql")])
    assert not (tmp_path / "o.sql").exists()
```

- [x] **Step 2: 실패 확인**

Run: `py -X utf8 -m pytest -q tests/test_draftmoves_entry.py`
Expected: `ImportError`(scripts.draftmoves 가 없음)

- [x] **Step 3: 구현** 먼저 `mkdir -p scripts/draftmoves && : > scripts/draftmoves/__init__.py` 로 빈 파일을 만듭니다.

```python file=scripts/draftmoves/link.py
# -*- coding: utf-8 -*-
"""지명자와 이적 선수를 선수 표(players)의 번호와 잇습니다. DB 를 읽지 않습니다.

하나로 정해지지 않으면 고르지 않고 Bad 로 알립니다. 입력에 player_id 를 적으면 그 번호를 쓰고,
이름을 바꾼 선수는 now_name 에 선수 표의 지금 이름을 함께 적습니다.
"""
import collections
import re

from scripts.contracts.entry import Bad, describe

OLD_NAMES = {"SK": "SSG", "넥센": "키움"}
YEAR_TEAM = re.compile(r"^(\d\d)(.+)$")
ORDER = re.compile(r"^(\d+)라운드 (\d+)순위$")
FIRST = re.compile(r"^\d+ \S+ 1차$")


def draft_info(p):
    """선수 표의 지명 정보를 (연도, 구단, 라운드, 순위)로 바꿉니다. 지명이 아니면 None, 1차 지명은 라운드와 순위가 None 입니다."""
    year, order = YEAR_TEAM.match(p.get("draft_year") or ""), p.get("draft_order") or ""
    m = ORDER.match(order)
    if not year or not (m or FIRST.match(order)):
        return None
    team = OLD_NAMES.get(year.group(2), year.group(2))
    return (2000 + int(year.group(1)), team) + ((int(m.group(1)), int(m.group(2))) if m else (None, None))


def school(text):
    text = re.sub(r"\s+", "", text or "")
    return text.replace("고등학교", "고").replace("대학교", "대")


class Players:
    def __init__(self, known):
        self.by_id = {p["player_id"]: p for p in known["players"]}
        self.by_name = collections.defaultdict(list)
        for p in known["players"]:
            self.by_name[p["name"]].append(p)
        self.info = {i: draft_info(p) for i, p in self.by_id.items()}
        self.teams = collections.defaultdict(dict)                    # 선수 → {시즌: 구단들}
        for season, pid, team, _ in known["war"]:
            self.teams[pid].setdefault(season, set()).add(team)

    def given(self, e, name):
        """입력에 적힌 번호를 이름과 맞춰 봅니다."""
        p = self.by_id.get(e["player_id"])
        if p is None or p["name"] != e.get("now_name", name):
            raise Bad("번호 %r 의 이름은 %r 입니다. 이름을 바꾼 선수면 now_name 을 적습니다"
                      % (e["player_id"], p and p["name"]))
        return p["player_id"]

    def pick(self, e, year, team, rnd, overall):
        """지명자의 번호입니다. 선수 표에 없으면 None 입니다."""
        want = (year, team, rnd, overall)
        if e.get("player_id") is not None:
            pid = self.given(e, e["name"])
            if self.info[pid] and self.info[pid] != want and e.get("signed", True) and not e.get("note"):
                raise Bad("선수 표의 지명 정보 %s 와 다릅니다. 기사를 다시 보고 까닭을 note 에 적습니다" % (self.info[pid],))
            return pid
        if e.get("no_player_id") or not e.get("signed", True):
            return None
        same = self.by_name[e["name"]]
        exact = [p for p in same if self.info[p["player_id"]] == want]
        if len(exact) == 1:
            return exact[0]["player_id"]
        near = [p for p in same if (self.info[p["player_id"]] or ())[:2] == (year, team)]
        if near:
            raise Bad("선수 표의 지명 정보와 라운드나 순위가 다릅니다: %s" % (self.info[near[0]["player_id"]],))
        blank = [p for p in same if not p.get("draft_year")]
        match = [p for p in blank if school(p.get("school")) and school(p["school"]) == school(e.get("school"))]
        if len(blank) == 1 and match:
            return match[0]["player_id"]
        if blank:
            raise Bad("이름이 같은 선수가 있습니다. player_id 나 no_player_id 를 적습니다: %s" % describe_school(blank))
        return None

    def moved(self, e, frm, season):
        """이적 선수의 번호입니다. 이름이 같은 선수가 여럿이면 그때 그 구단에서 뛴 선수를 고릅니다."""
        name = e["player"]
        if e.get("player_id") is not None:
            return self.given(e, name)
        same = self.by_name[name]
        if e.get("no_player_id"):
            if same:
                raise Bad("선수 표에 있는 이름입니다: %s" % describe(same))
            return None
        if not same:
            raise Bad("선수 표에 없는 이름입니다: %r (정말 없으면 no_player_id 를 true 로)" % name)
        if len(same) > 1:
            same = [p for p in same if frm in self.near(p["player_id"], season)]
            if len(same) != 1:
                raise Bad("이름이 같은 선수가 여럿입니다. player_id 를 적습니다: %s" % describe(self.by_name[name]))
        return same[0]["player_id"]

    def near(self, pid, season):
        """그 시즌과 바로 앞 시즌에 기록을 남긴 구단들입니다."""
        return self.teams[pid].get(season, set()) | self.teams[pid].get(season - 1, set())


def describe_school(players):
    return " / ".join("%s %s %s" % (p["player_id"], p.get("team") or "소속 없음", p.get("school") or "") for p in players)
```

```python file=scripts/draftmoves/entry.py
# -*- coding: utf-8 -*-
"""지명·이적 입력 파일을 검사하고 표 세 개(draft_picks, roster_deals, roster_deal_items)의 SQL 을 만듭니다.

    py -m scripts.draftmoves.entry --out ~/.bstats/draft/draft_moves.sql

DB 에 붙지 않습니다. 입력은 scripts/draftmoves/data/*.json 전부이고 늘 전체 목록입니다. SQL 은 세 표를
통째로 바꿉니다. 하나라도 어긋나면 만들지 않습니다. known.json 은 apply.py --snapshot 이 만듭니다.
설계: docs/superpowers/specs/2026-12-27-draft-moves-design.md 2장, 4장

지명 파일(한 해에 하나)
    {"draft": 2023, "held_on": {"전면": "2022-09-15"},
     "sources": {"a": {"title": "기사 제목", "url": "https://...", "date": "2022-09-15"}, "b": {...}},
     "skipped": {"57": "구단이 넘긴 까닭"},
     "picks": [{"kind": "전면", "round": 1, "overall": 1, "team": "한화", "name": "홍길동", "position": "투수",
                "school": "가나고", "source": "a", "check": "b"}]}
    더 적을 수 있는 칸: from(넘겨받은 지명권의 원래 구단), signed(false 면 입단하지 않음), player_id, now_name,
    no_player_id, held_on, note

이적 파일
    {"deals": [{"kind": "트레이드", "season": 2024, "announced": "2023-11-20", "source": {...}, "note": "...",
                "items": [{"player": "홍길동", "from": "KT", "to": "LG"},
                          {"pick": [2025, 3], "from": "LG", "to": "KT"},
                          {"money": "1억", "from": "LG", "to": "KT"}]}]}
    지명권을 거쳐서 넘겼으면 owner 에 원래 구단을 적습니다. 금액이 공개되지 않았으면 money 를 "비공개" 로 적습니다.
    FA 는 선수마다 role 을 "FA" 나 "보상선수" 로 적고, 계약 총액은 FA 선수 줄의 money 에, 보상금은 role 이
    "보상금" 인 줄에 적습니다. 보상선수의 날짜와 출처가 다르면 그 줄에 announced 와 source 를 적습니다.
"""
import argparse
import collections
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit

from scripts.contracts.entry import TEAMS, Bad, need_date, need_in, need_int, need_note, need_source, parse_money, sql_value
from scripts.draftmoves.link import Players

DATA = Path(__file__).resolve().parent / "data"
HOME = Path.home() / ".bstats" / "draft"
FIRST_YEAR, LAST_YEAR, OPEN_FROM = 2018, 2027, 2023          # OPEN_FROM 부터 전면 드래프트입니다
KINDS = ("트레이드", "2차드래프트", "FA")
WIKI = ("wikipedia.org", "namu.wiki", "namu.moe", "fandom.com")
HIDDEN = "비공개"
CHUNK = 200
TABLES = {
    "draft_picks": ("pick_id", "draft_year", "held_on", "kind", "round", "overall", "team_id", "from_team", "player_id",
                    "player_name", "position", "school", "signed", "note", "source_title", "source_url", "source_date",
                    "check_url"),
    "roster_deals": ("deal_id", "kind", "season", "announced", "note", "source_title", "source_url", "source_date"),
    "roster_deal_items": ("deal_id", "item_no", "item", "role", "from_team", "to_team", "player_id", "player_name",
                          "position", "pick_year", "pick_round", "pick_id", "amount_manwon", "announced", "source_title",
                          "source_url", "source_date"),
}
PICK_KEYS = {"kind", "round", "overall", "team", "from", "name", "position", "school", "source", "check", "signed",
             "player_id", "now_name", "no_player_id", "held_on", "note"}
DEAL_KEYS = {"kind", "season", "announced", "source", "note", "items"}
ITEM_KEYS = {"player", "pick", "money", "from", "to", "owner", "role", "position", "player_id", "now_name", "no_player_id",
             "announced", "source"}


def only(e, keys):
    extra = set(e) - keys
    if extra:
        raise Bad("모르는 칸이 있습니다: %s" % ", ".join(sorted(extra)))


def source(e):
    out = need_source(e)
    host = (urlsplit(out["source_url"]).hostname or "").lower()
    if any(host == w or host.endswith("." + w) for w in WIKI):
        raise Bad("위키는 출처로 쓰지 않습니다. 기사를 찾아 적습니다")
    return out


# ---- 지명 ----

def pick_row(f, e, players):
    only(e, PICK_KEYS)
    year = f["draft"]
    kind = need_in(e, "kind", ("전면",) if year >= OPEN_FROM else ("1차", "2차"))
    team = need_in(e, "team", TEAMS)
    if kind == "1차":
        if e.get("round") is not None or e.get("overall") is not None or e.get("from"):
            raise Bad("1차 지명에는 라운드, 순위, 원래 구단이 없습니다")
        rnd = overall = None
    else:
        rnd, overall = need_int(e, "round", 1, 12), need_int(e, "overall", 1, 130)
    if e.get("from") is not None and need_in(e, "from", TEAMS) == team:
        raise Bad("원래 구단이 뽑은 구단과 같습니다")
    if not (e.get("name") or "").strip():
        raise Bad("이름이 없습니다")
    if e.get("signed", True) not in (True, False):
        raise Bad("signed 는 true 나 false 입니다")
    if e.get("source") == e.get("check"):
        raise Bad("source 와 check 는 서로 다른 기사여야 합니다")
    src, check = (source({"source": f["sources"].get(e.get(k))}) for k in ("source", "check"))
    held = need_date(e if e.get("held_on") else f["held_on"], "held_on" if e.get("held_on") else kind)
    if int(held[:4]) != year - 1:
        raise Bad("%d 지명은 %d년에 열립니다: %s" % (year, year - 1, held))
    # 번호는 다시 만들어도 같습니다. 1차 지명은 900번대에 구단 순서로 둡니다.
    return dict({"pick_id": year * 1000 + (overall or 900 + TEAMS.index(team)), "draft_year": year, "held_on": held,
                 "kind": kind, "round": rnd, "overall": overall, "team_id": team, "from_team": e.get("from"),
                 "player_id": players.pick(e, year, team, rnd, overall), "player_name": e["name"].strip(),
                 "position": e.get("position"), "school": e.get("school"), "signed": int(e.get("signed", True)),
                 "note": need_note(e.get("note"))}, check_url=check["source_url"], **src)


def order_gaps(f, rows):
    """한 해의 전체 순위와 라운드를 봅니다."""
    bad, year = [], f["draft"]
    first = collections.Counter(r["team_id"] for r in rows if r["kind"] == "1차")
    bad += ["%d 1차: %s 이 %d명입니다" % (year, t, n) for t, n in first.items() if n > 1]
    rest = sorted((r for r in rows if r["overall"]), key=lambda r: r["overall"])
    skipped = {int(k): v for k, v in (f.get("skipped") or {}).items()}
    bad += ["%d: %d순위를 비운 까닭이 없습니다" % (year, k) for k, v in skipped.items() if not str(v or "").strip()]
    seen = collections.Counter(r["overall"] for r in rest)
    bad += ["%d: %d순위가 %d번 나옵니다" % (year, k, n + (k in skipped)) for k, n in seen.items() if n + (k in skipped) > 1]
    missing = sorted(set(range(1, max([*seen, *skipped], default=0) + 1)) - set(seen) - set(skipped))
    if missing:
        bad.append("%d: 빠진 순위가 있습니다: %s" % (year, missing))
    bad += ["%d: %d순위의 라운드가 앞 순위보다 작습니다" % (year, b["overall"])
            for a, b in zip(rest, rest[1:]) if b["round"] < a["round"]]
    owners = collections.Counter((r["round"], r["from_team"] or r["team_id"]) for r in rest)
    bad += ["%d: %d라운드에 %s 의 지명권이 %d장입니다. from 을 확인합니다" % (year, rnd, t, n)
            for (rnd, t), n in owners.items() if n > 1]
    return bad


def all_linked(picks, players):
    """입력한 해의 지명 정보가 있는 선수는 모두 이어져야 하고, 한 선수는 한 번만 입단합니다."""
    years = {r["draft_year"] for r in picks}
    signed = collections.Counter(r["player_id"] for r in picks if r["player_id"] and r["signed"])
    lost = [p for i, p in players.by_id.items() if players.info[i] and players.info[i][0] in years and i not in signed]
    return (["선수 표에 지명 정보가 있는데 이어지지 않았습니다: %s %s %s" % (p["player_id"], p["name"], players.info[p["player_id"]])
             for p in lost]
            + ["%s: 입단한 지명이 %d번입니다" % (players.by_id[i]["name"], n) for i, n in signed.items() if n > 1])


# ---- 이적 ----

def item_row(d, e, no, players):
    only(e, ITEM_KEYS)
    frm, to = need_in(e, "from", TEAMS), need_in(e, "to", TEAMS)
    if frm == to:
        raise Bad("보낸 구단과 받은 구단이 같습니다")
    row = dict.fromkeys(TABLES["roster_deal_items"])
    row.update(item_no=no, from_team=frm, to_team=to, role=e.get("role"))
    if ("player" in e) + ("pick" in e) + ("money" in e and "player" not in e) != 1:
        raise Bad("한 줄에는 player, pick, money 가운데 하나만 적습니다")
    if "money" in e:
        if "player" in e and e.get("role") != "FA":
            raise Bad("선수 줄의 money 는 FA 계약 총액에만 씁니다")
        row["amount_manwon"] = None if e["money"] == HIDDEN else parse_money(e["money"])
    if "player" in e:
        pid = players.moved(e, frm, d["season"])
        row.update(item="선수", player_id=pid, player_name=e["player"],
                   position=e.get("position") or (players.by_id[pid].get("position") if pid else None))
    elif "pick" in e:
        year, rnd = e["pick"]
        if type(year) is not int or type(rnd) is not int or not d["season"] <= year <= d["season"] + 4 or not 1 <= rnd <= 12:
            raise Bad("지명권은 [지명 연도, 라운드] 입니다: %r" % (e["pick"],))
        row.update(item="지명권", pick_year=year, pick_round=rnd, owner=need_in(e, "owner", TEAMS) if "owner" in e else frm)
    else:
        row["item"] = "돈"
    if e.get("announced"):
        row["announced"] = need_date(e, "announced")
        if row["announced"] < d["announced"]:
            raise Bad("줄의 날짜가 거래 날짜보다 빠릅니다")
    if e.get("source"):
        row.update(source(e))
    return row


def deal_row(e, players):
    only(e, DEAL_KEYS)
    announced = need_date(e, "announced")
    year = int(announced[:4])
    d = dict({"kind": need_in(e, "kind", KINDS), "season": need_int(e, "season", year, year + 1), "announced": announced,
              "note": need_note(e.get("note"))}, **source(e))
    if not FIRST_YEAR <= d["season"] <= LAST_YEAR:
        raise Bad("적용 시즌이 %d~%d 가 아닙니다" % (FIRST_YEAR, LAST_YEAR))
    items = [item_row(d, x, n, players) for n, x in enumerate(e.get("items") or [], 1)]
    shape(d, items)
    return d, items


def shape(d, items):
    """종류마다 있어야 할 줄이 있는지 봅니다."""
    if not items:
        raise Bad("오간 것이 없습니다")
    people = [i for i in items if i["item"] == "선수"]
    senders, takers = {i["from_team"] for i in items}, {i["to_team"] for i in items}
    if d["kind"] != "FA" and any(i["role"] for i in items):
        raise Bad("role 은 FA 에만 적습니다")
    if d["kind"] == "트레이드":
        if senders != takers and not d["note"]:
            raise Bad("한쪽만 받은 거래입니다. 까닭을 note 에 적습니다")
        return
    if len(senders | takers) != 2:
        raise Bad("구단이 둘이어야 합니다")
    if d["kind"] == "2차드래프트":
        if len(people) != 1 or len(items) > 2 or any(i["item"] == "지명권" for i in items):
            raise Bad("2차 드래프트는 선수 한 명과 양도금만 적습니다")
        back = [i for i in items if i["item"] == "돈"]
    else:
        fa = [i for i in people if i["role"] == "FA"]
        if len(fa) != 1:
            raise Bad("FA 줄이 하나여야 합니다")
        people, back = fa, [i for i in items if i is not fa[0]]
        for i in back:
            if (i["item"], i["role"]) not in (("선수", "보상선수"), ("돈", "보상금")):
                raise Bad("FA 의 다른 줄은 보상선수나 보상금이어야 합니다")
        if max(collections.Counter(i["role"] for i in back).values(), default=0) > 1:
            raise Bad("보상선수나 보상금이 두 줄입니다")
    if any((i["from_team"], i["to_team"]) != (people[0]["to_team"], people[0]["from_team"]) for i in back):
        raise Bad("양도금과 보상은 선수를 데려간 구단이 보냅니다")


def join_picks(deals, picks):
    """거래의 지명권과 그 지명권으로 뽑은 선수를 잇습니다. (걸린 글, 알릴 글)"""
    bad, warn, years = [], [], {r["draft_year"] for r in picks}
    by_owner = {(r["draft_year"], r["round"], r["from_team"] or r["team_id"]): r for r in picks if r["round"]}
    holder = {}
    for d, items in deals:
        for i in items:
            if i["item"] != "지명권":
                continue
            key = (i["pick_year"], i["pick_round"], i.pop("owner"))
            if holder.get(key, key[2]) != i["from_team"]:
                bad.append("%s 거래: %d년 %d라운드 %s 지명권은 그때 %s 것이 아닙니다" % ((d["announced"],) + key + (i["from_team"],)))
            holder[key] = i["to_team"]
            if key in by_owner:
                i["pick_id"] = by_owner[key]["pick_id"]
            elif key[0] in years:
                bad.append("%s 거래: %d년 %d라운드 %s 지명권으로 뽑은 선수가 없습니다" % ((d["announced"],) + key))
    for key, team in holder.items():
        if key in by_owner and by_owner[key]["team_id"] != team:
            bad.append("%d년 %d라운드 %s 지명권: 거래로는 %s 것인데 %s 가 뽑았습니다" % (key + (team, by_owner[key]["team_id"])))
    if any(d["kind"] == "트레이드" for d, _ in deals):
        warn = ["%d년 %d라운드 %s 지명권을 %s 가 썼는데 거래가 없습니다" % (key + (r["team_id"],))
                for key, r in sorted(by_owner.items()) if r["from_team"] and key not in holder]
    return bad, warn


def where_from(deals, picks, players):
    """내보낸 구단이 그때 그 선수의 구단이 맞는지, 한 시즌에 떠났다 돌아왔는지 봅니다. 알릴 글만 냅니다."""
    out, now, left = [], {r["player_id"]: r["team_id"] for r in picks if r["player_id"] and r["signed"]}, set()
    for d, items in deals:
        for i in items:
            pid = i["player_id"]
            if i["item"] != "선수" or pid is None:
                continue
            if i["from_team"] != now.get(pid) and i["from_team"] not in players.near(pid, d["season"]):
                out.append("%s %s: %s 가 내보냈다고 적었는데 그때 기록이나 앞선 거래에 없습니다"
                           % (d["announced"], i["player_name"], i["from_team"]))
            if (pid, d["season"], i["to_team"]) in left:
                out.append("%s %s: 한 시즌 안에 %s 로 돌아왔습니다. WAR 을 어떻게 나눌지 정합니다"
                           % (d["announced"], i["player_name"], i["to_team"]))
            left.add((pid, d["season"], i["from_team"]))
            now[pid] = i["to_team"]
    return out


def same_as_moves(deals, moves):
    """지금 소속을 정하는 player_moves 의 같은 이적이 여기에도 있는지 봅니다. 아직 넣지 않은 종류는 넘어갑니다."""
    have, kinds = set(), {d["kind"] for d, _ in deals}
    for d, items in deals:
        for i in items:
            if i["item"] == "선수":
                have.add((i["role"] or d["kind"], i["player_name"], i["from_team"], i["to_team"], i["announced"] or d["announced"]))
    out = []
    for m in moves:
        kind = m["move_type"]
        if {"보상선수": "FA"}.get(kind, kind) in kinds and m["season"] <= LAST_YEAR:
            key = (kind, m["player_name"], m["from_team"], m["to_team"], m["announced"])
            if key not in have:
                out.append("player_moves %d번과 같은 거래가 없습니다: %s" % (m["move_id"], " ".join(map(str, key))))
    return out


# ---- 모으기 ----

def make_rows(files, known):
    """{표: 줄 목록, "warnings": 알릴 글}. 걸리는 것이 있으면 모두 담아 Bad 를 냅니다. files 는 {파일 이름: 내용} 입니다."""
    players, bad, warn, picks, deals = Players(known), [], [], [], []
    years = collections.Counter(f.get("draft") for f in files.values() if "draft" in f)
    bad += ["%s 지명 파일이 %d개입니다" % x for x in years.items() if x[1] > 1]
    for name, f in sorted(files.items()):
        one = f.get("picks") if "draft" in f else f.get("deals")
        if not one or ("draft" in f and not FIRST_YEAR <= f["draft"] <= LAST_YEAR):
            bad.append("%s: 지명 파일도 이적 파일도 아니거나 비었습니다" % name)
            continue
        rows = []
        for e in one:
            try:
                rows.append(pick_row(f, e, players) if "draft" in f else deal_row(e, players))
            except (Bad, KeyError, TypeError, ValueError, AttributeError) as x:
                who = e.get("name") or [i.get("player") for i in e.get("items") or [] if i.get("player")]
                bad.append("%s %s: %s" % (name, who, x if isinstance(x, Bad) else repr(x)))
        if "draft" in f:
            picks += rows
            if len(rows) == len(one):                            # 걸린 줄이 있으면 빠진 순위로 또 나오므로 건너뜁니다
                bad += order_gaps(f, rows)
        else:
            deals += rows
    if bad:
        raise Bad("\n".join(bad))
    picks.sort(key=lambda r: r["pick_id"])
    deals.sort(key=lambda x: (x[0]["announced"], x[0]["kind"], x[1][0]["from_team"], x[1][0]["player_name"] or ""))
    said = collections.Counter((d["announced"], i["player_name"], i["from_team"], i["to_team"])
                               for d, items in deals for i in items if i["item"] == "선수")
    bad += ["같은 이적이 %d번 나옵니다: %s" % (n, " ".join(k)) for k, n in said.items() if n > 1]
    pick_bad, pick_warn = join_picks(deals, picks)
    bad += pick_bad + all_linked(picks, players) + same_as_moves(deals, known["moves"])
    if bad:
        raise Bad("\n".join(bad))
    for n, (d, items) in enumerate(deals, 1):
        d["deal_id"] = n
        for i in items:
            i["deal_id"] = n
    return {"draft_picks": picks, "roster_deals": [d for d, _ in deals], "roster_deal_items": [i for _, x in deals for i in x],
            "warnings": warn + pick_warn + where_from(deals, picks, players)}


def statements(rows):
    """세 표를 통째로 바꾸는 (문장, 바뀌어야 할 줄 수) 입니다. 지우는 문장은 줄 수를 세지 않습니다."""
    out = [("DELETE FROM `%s`" % t, None) for t in TABLES]
    for t, cols in TABLES.items():
        for i in range(0, len(rows[t]), CHUNK):
            part = rows[t][i:i + CHUNK]
            out.append(("INSERT INTO `%s` (%s) VALUES\n%s" % (
                t, ", ".join("`%s`" % c for c in cols),
                ",\n".join("(%s)" % ", ".join(sql_value(r[c]) for c in cols) for r in part)), len(part)))
    return out


def render_sql(rows):
    head = "-- 지명·이적 표 세 개를 통째로 바꿉니다. scripts/draftmoves/entry.py 가 만들었습니다(손으로 고치지 않습니다).\n\n"
    return head + "".join(s + ";\n\n" for s, _ in statements(rows))


def render_table(rows):
    out, picks = [], rows["draft_picks"]
    for y in sorted({r["draft_year"] for r in picks}):
        one = [r for r in picks if r["draft_year"] == y]
        out.append("%d 지명 %d명: 선수 표와 이은 선수 %d명, 입단하지 않은 선수 %d명, 넘겨받은 지명권 %d장" % (
            y, len(one), sum(r["player_id"] is not None for r in one), sum(not r["signed"] for r in one),
            sum(r["from_team"] is not None for r in one)))
    count = collections.Counter((r["season"], r["kind"]) for r in rows["roster_deals"])
    out += ["%d %s %d건" % (k + (n,)) for k, n in sorted(count.items())]
    return "\n".join(out + ["!! 확인할 것: " + w for w in rows["warnings"]])


def load(folder=DATA):
    files = {p.name: json.loads(p.read_text(encoding="utf-8")) for p in sorted(folder.glob("*.json"))}
    if not files:
        raise Bad("입력 파일이 없습니다: %s" % folder)
    return files


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--data", type=Path, default=DATA)
    ap.add_argument("--known", type=Path, default=HOME / "known.json")
    ap.add_argument("--out", type=Path, required=True)
    a = ap.parse_args(argv)
    try:
        rows = make_rows(load(a.data), json.loads(a.known.read_text(encoding="utf-8")))
    except Bad as e:
        raise SystemExit("멈춤. SQL 을 만들지 않았습니다.\n%s" % e)
    a.out.write_text(render_sql(rows), encoding="utf-8")
    print(render_table(rows))
    print("\nSQL: %s" % a.out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [x] **Step 4: 통과 확인** 같은 명령을 돌립니다. Expected: 모두 통과

- [x] **Step 5: 커밋**

```bash
git add scripts/draftmoves tests/test_draftmoves_entry.py
git commit -m "feat(draft): check draft and deal input files"
```

### Task 3: 표 네 개와 등록

**Files:**
- Create: `migration/mysql/draft_moves.sql`, `tests/test_draftmoves_pipeline.py`
- Modify: `migration/mysql/schema.sql`, `migration/mysql/schema_types.json`, `database/column_descriptions.json`, `database/lineage_writes.json`, `migration/sqlite_to_d1.py`, `dashboard_js/data/table_lineage.json`(스크립트가 만듦)

**Interfaces:**
- Consumes: `entry.TABLES`(Task 2), `team_war.COLS`, `team_war.CODES`(Task 1)
- Produces: 운영에 만들 표 정의와 적재 목록의 `player_war_team_season`

- [x] **Step 1: 실패하는 테스트**

```python file=tests/test_draftmoves_pipeline.py
# -*- coding: utf-8 -*-
"""지명·이적 표와 팀별 WAR 이 등록 파일과 주간 작업에 바르게 이어졌는지 봅니다(2026-12-27)."""
import json
import re
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "park_factors"))

import team_war as tw  # noqa: E402
from migration import sqlite_to_d1  # noqa: E402
from migration.mysql import mysql_to_sqlite  # noqa: E402
from scripts.contracts.entry import TEAMS  # noqa: E402
from scripts.draftmoves import entry  # noqa: E402

TABLES = dict(entry.TABLES, player_war_team_season=tw.COLS)


@pytest.mark.parametrize("table", TABLES)
def test_표_칸이_DDL_과_등록_파일에서_모두_같습니다(table):
    ddl = (ROOT / "migration/mysql/draft_moves.sql").read_text(encoding="utf-8")
    schema = (ROOT / "migration/mysql/schema.sql").read_text(encoding="utf-8")
    body = lambda text: re.search(r"CREATE TABLE `%s` \((.*?)\n\) ENGINE" % table, text, re.S).group(1)  # noqa: E731
    assert body(ddl) == body(schema)
    assert tuple(re.findall(r"^  `(\w+)`", body(ddl), re.M)) == TABLES[table]
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    assert tuple(c for c, _ in types[table]["columns"]) == TABLES[table]
    desc = json.loads((ROOT / "database/column_descriptions.json").read_text(encoding="utf-8"))
    assert tuple(desc["tables"][table]["columns"]) == TABLES[table]
    assert [c["label"] for c in desc["categories"] if table in c["tables"]] == [desc["tables"][table]["category"]]


def test_팀별_WAR_만_주간_작업이_올립니다():
    assert set(TABLES) & set(sqlite_to_d1.DERIVED_TABLES) == {"player_war_team_season"}
    # 내려받으면 계산이 실패한 주에 옛 값을 다시 올립니다.
    assert not set(TABLES) & set(mysql_to_sqlite.PIPELINE_TABLES)


def test_구단_이름은_어디서나_같습니다():
    assert set(tw.CODES.values()) == set(TEAMS)
```

- [x] **Step 2: 실패 확인**

Run: `py -X utf8 -m pytest -q tests/test_draftmoves_pipeline.py`
Expected: `draft_moves.sql` 이 없어 5개 실패, 1개 통과

- [x] **Step 3: 구현**

```sql file=migration/mysql/draft_moves.sql
-- 지명·트레이드 연표의 표 네 개입니다(2026-12-27). 팀 통계 '지명·이적' 탭이 읽습니다.
-- draft_picks, roster_deals, roster_deal_items 는 기사를 사람이 확인해 넣습니다(scripts/draftmoves).
-- KBO 사이트에서 옮기지 않습니다(이용약관 제14조). 구단은 지금 이름(SSG, 키움)으로 적습니다.
-- player_war_team_season 은 주간 작업의 park_factors/build_war.py 가 채웁니다.
-- players 와 player_moves 는 바꾸지 않습니다. player_moves 는 선수의 지금 소속을 정하는 표입니다.
CREATE TABLE `draft_picks` (
  `pick_id` INT NOT NULL,
  `draft_year` SMALLINT NOT NULL,
  `held_on` DATE NOT NULL,
  `kind` VARCHAR(4) NOT NULL,
  `round` TINYINT,
  `overall` SMALLINT,
  `team_id` VARCHAR(8) NOT NULL,
  `from_team` VARCHAR(8),
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `position` VARCHAR(16),
  `school` VARCHAR(64),
  `signed` TINYINT NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  `check_url` VARCHAR(512) NOT NULL,
  PRIMARY KEY (`pick_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deals` (
  `deal_id` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `season` SMALLINT NOT NULL,
  `announced` DATE NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`deal_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deal_items` (
  `deal_id` INT NOT NULL,
  `item_no` TINYINT NOT NULL,
  `item` VARCHAR(8) NOT NULL,
  `role` VARCHAR(8),
  `from_team` VARCHAR(8) NOT NULL,
  `to_team` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32),
  `position` VARCHAR(16),
  `pick_year` SMALLINT,
  `pick_round` TINYINT,
  `pick_id` INT,
  `amount_manwon` INT,
  `announced` DATE,
  `source_title` VARCHAR(256),
  `source_url` VARCHAR(512),
  `source_date` DATE,
  PRIMARY KEY (`deal_id`, `item_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `player_war_team_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `war` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`, `team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `draft_picks`, `roster_deals`, `roster_deal_items`, `player_war_team_season`;
```

```sql edit=migration/mysql/schema.sql
<<<<
  PRIMARY KEY (`roster_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
====
  PRIMARY KEY (`roster_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 지명·이적 표 세 개와 팀별 WAR(2026-12-27, migration/mysql/draft_moves.sql). 앞의 셋은 손으로, 팀별 WAR 은 주간 작업이 채웁니다.
CREATE TABLE `draft_picks` (
  `pick_id` INT NOT NULL,
  `draft_year` SMALLINT NOT NULL,
  `held_on` DATE NOT NULL,
  `kind` VARCHAR(4) NOT NULL,
  `round` TINYINT,
  `overall` SMALLINT,
  `team_id` VARCHAR(8) NOT NULL,
  `from_team` VARCHAR(8),
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `position` VARCHAR(16),
  `school` VARCHAR(64),
  `signed` TINYINT NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  `check_url` VARCHAR(512) NOT NULL,
  PRIMARY KEY (`pick_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deals` (
  `deal_id` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `season` SMALLINT NOT NULL,
  `announced` DATE NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`deal_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deal_items` (
  `deal_id` INT NOT NULL,
  `item_no` TINYINT NOT NULL,
  `item` VARCHAR(8) NOT NULL,
  `role` VARCHAR(8),
  `from_team` VARCHAR(8) NOT NULL,
  `to_team` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32),
  `position` VARCHAR(16),
  `pick_year` SMALLINT,
  `pick_round` TINYINT,
  `pick_id` INT,
  `amount_manwon` INT,
  `announced` DATE,
  `source_title` VARCHAR(256),
  `source_url` VARCHAR(512),
  `source_date` DATE,
  PRIMARY KEY (`deal_id`, `item_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `player_war_team_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `war` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`, `team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
>>>>
```

```json edit=migration/mysql/schema_types.json
<<<<
   ],
   [
    "source_date",
    "text"
   ]
  ],
  "renumber": null
 }
}
====
   ],
   [
    "source_date",
    "text"
   ]
  ],
  "renumber": null
 },
 "draft_picks": {
  "columns": [
   [
    "pick_id",
    "int"
   ],
   [
    "draft_year",
    "int"
   ],
   [
    "held_on",
    "text"
   ],
   [
    "kind",
    "text"
   ],
   [
    "round",
    "int"
   ],
   [
    "overall",
    "int"
   ],
   [
    "team_id",
    "text"
   ],
   [
    "from_team",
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
    "position",
    "text"
   ],
   [
    "school",
    "text"
   ],
   [
    "signed",
    "int"
   ],
   [
    "note",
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
   ],
   [
    "check_url",
    "text"
   ]
  ],
  "renumber": null
 },
 "roster_deals": {
  "columns": [
   [
    "deal_id",
    "int"
   ],
   [
    "kind",
    "text"
   ],
   [
    "season",
    "int"
   ],
   [
    "announced",
    "text"
   ],
   [
    "note",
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
 },
 "roster_deal_items": {
  "columns": [
   [
    "deal_id",
    "int"
   ],
   [
    "item_no",
    "int"
   ],
   [
    "item",
    "text"
   ],
   [
    "role",
    "text"
   ],
   [
    "from_team",
    "text"
   ],
   [
    "to_team",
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
    "position",
    "text"
   ],
   [
    "pick_year",
    "int"
   ],
   [
    "pick_round",
    "int"
   ],
   [
    "pick_id",
    "int"
   ],
   [
    "amount_manwon",
    "int"
   ],
   [
    "announced",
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
 },
 "player_war_team_season": {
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
    "team_id",
    "text"
   ],
   [
    "war",
    "double"
   ]
  ],
  "renumber": null
 }
}
>>>>
```

```json edit=database/column_descriptions.json
<<<<
        "batter_war_forecast",
        "foreign_war_forecast"
      ]
====
        "batter_war_forecast",
        "foreign_war_forecast",
        "player_war_team_season"
      ]
>>>>
<<<<
        "player_moves",
        "player_military"
      ]
====
        "player_moves",
        "player_military",
        "draft_picks",
        "roster_deals",
        "roster_deal_items"
      ]
>>>>
<<<<
        "source_date": "기사 날짜"
      }
====
        "source_date": "기사 날짜"
      }
    },
    "draft_picks": {
      "category": "선수·팀·구장 마스터",
      "table_desc": "2018년 지명부터 신인 드래프트에서 뽑힌 선수입니다. 기사 두 개를 사람이 맞춰 보고 넣으며 자동 수집은 없습니다. 육성선수, 자유선발, 외국인은 없습니다.",
      "update_freq": "수동(지명 뒤)",
      "columns": {
        "pick_id": "지명 번호(PK). 지명 연도×1000+전체 순위이고 1차 지명은 900번대",
        "draft_year": "지명 연도. 입단하는 시즌이라 2017년 9월 지명은 2018",
        "held_on": "지명한 날",
        "kind": "'1차'(연고 지역)·'2차'(모든 구단이 차례로)·'전면'(2023년부터)",
        "round": "라운드. 1차 지명은 NULL",
        "overall": "전체 순위. 1차 지명은 NULL",
        "team_id": "뽑은 구단(지금 이름)",
        "from_team": "넘겨받은 지명권의 원래 구단. 아니면 NULL",
        "player_id": "선수 ID. 선수 표에 없으면 NULL",
        "player_name": "지명 당시 이름",
        "position": "포지션(기사 표기)",
        "school": "출신 학교나 소속(기사 표기)",
        "signed": "입단했으면 1, 하지 않았으면 0",
        "note": "비고",
        "source_title": "출처 기사 제목",
        "source_url": "출처 주소",
        "source_date": "출처 날짜",
        "check_url": "맞춰 본 두 번째 기사 주소"
      }
    },
    "roster_deals": {
      "category": "선수·팀·구장 마스터",
      "table_desc": "2018년 시즌부터 구단이 선수를 옮긴 거래(트레이드, 2차 드래프트, 구단을 옮긴 FA)입니다. 기사를 사람이 확인해 넣으며 자동 수집은 없습니다. 방출 뒤 계약, 은퇴, 해외 진출은 없습니다.",
      "update_freq": "수동(발표 때)",
      "columns": {
        "deal_id": "거래 번호(PK). 발표일 순서로 다시 매기므로 바뀔 수 있음",
        "kind": "트레이드·2차드래프트·FA",
        "season": "적용 시즌. 시즌이 끝난 뒤 거래는 다음 시즌",
        "announced": "발표일",
        "note": "비고",
        "source_title": "출처 기사 제목",
        "source_url": "출처 주소",
        "source_date": "출처 날짜"
      }
    },
    "roster_deal_items": {
      "category": "선수·팀·구장 마스터",
      "table_desc": "거래마다 오간 선수, 지명권, 돈을 한 줄씩 적은 표입니다. roster_deals 와 거래 번호로 잇습니다.",
      "update_freq": "수동(발표 때)",
      "columns": {
        "deal_id": "거래 번호",
        "item_no": "거래 안의 순서",
        "item": "선수·지명권·돈",
        "role": "FA 거래의 FA·보상선수·보상금. 다른 거래는 NULL",
        "from_team": "보낸 구단(지금 이름)",
        "to_team": "받은 구단(지금 이름)",
        "player_id": "선수 ID. 선수 표에 없으면 NULL",
        "player_name": "선수 이름(기사 표기)",
        "position": "포지션",
        "pick_year": "지명권의 지명 연도",
        "pick_round": "지명권의 라운드",
        "pick_id": "그 지명권으로 뽑은 선수(draft_picks). 아직 쓰지 않았으면 NULL",
        "amount_manwon": "금액(만원). FA 선수 줄은 계약 총액, 공개되지 않았으면 NULL",
        "announced": "거래 발표일과 다를 때만 적는 날짜(보상선수)",
        "source_title": "거래와 출처가 다를 때만 적는 기사 제목",
        "source_url": "거래와 출처가 다를 때만 적는 기사 주소",
        "source_date": "거래와 출처가 다를 때만 적는 기사 날짜"
      }
    },
    "player_war_team_season": {
      "category": "세이버메트릭스 분석",
      "table_desc": "선수의 시즌 WAR을 뛴 구단마다 나눈 값입니다(2008~). 타자는 구단별 타석, 투수는 구단별 상대 타자 수에 비례해 나눕니다. 한 선수의 값을 더하면 타자 WAR과 투수 WAR의 합과 같습니다.",
      "update_freq": "매주 화 05:47 (weekly)",
      "columns": {
        "season": "시즌 연도",
        "player_id": "선수 ID",
        "team_id": "구단(지금 이름). 우리·히어로즈·넥센은 키움, SK는 SSG",
        "war": "그 구단에서 낸 WAR(승)"
      }
>>>>
```

```json edit=database/lineage_writes.json
<<<<
        "pitcher_war_season",
        "war_constants"
      ],
====
        "pitcher_war_season",
        "war_constants",
        "player_war_team_season"
      ],
>>>>
<<<<
      },
      "desc": "공식 기록과 누적 PBP로 2008년부터의 수비 제외 WAR(batter_war_season·pitcher_war_season·war_constants)을 다시 계산합니다. 합계 검사를 통과하지 못하면 표를 바꾸지 않습니다. 주 1회 돌고, 결과 표는 MySQL에 올립니다."
    },
====
      },
      "desc": "공식 기록과 누적 PBP로 2008년부터의 수비 제외 WAR(batter_war_season·pitcher_war_season·war_constants)과 구단별로 나눈 WAR(player_war_team_season)을 다시 계산합니다. 합계 검사를 통과하지 못하면 표를 바꾸지 않습니다. 주 1회 돌고, 결과 표는 MySQL에 올립니다."
    },
>>>>
<<<<
    "player_military": "군 복무로 빠진(빠질) 시즌입니다. 기사나 2군 기록으로 확인해 scripts/military/entry.py로 넣습니다. 입력 파일은 저장소에 올리지 않습니다.",
    "good_location_season": "투수·시즌마다 구종 묶음과 카운트로 나눠 좋은 위치에 던진 공을 센 표입니다(2017~2026, 정규시즌). data_collection/good_location_season.py를 손으로 돌려 채우고, 예약 작업은 없습니다."
  },
====
    "player_military": "군 복무로 빠진(빠질) 시즌입니다. 기사나 2군 기록으로 확인해 scripts/military/entry.py로 넣습니다. 입력 파일은 저장소에 올리지 않습니다.",
    "good_location_season": "투수·시즌마다 구종 묶음과 카운트로 나눠 좋은 위치에 던진 공을 센 표입니다(2017~2026, 정규시즌). data_collection/good_location_season.py를 손으로 돌려 채우고, 예약 작업은 없습니다.",
    "draft_picks": "2018년 지명부터의 신인 드래프트 결과입니다. 기사를 사람이 확인해 scripts/draftmoves/data 에 적고, scripts/draftmoves/apply.py 가 표를 통째로 바꿉니다. 정기 작업은 없습니다.",
    "roster_deals": "2018년 시즌부터의 트레이드, 2차 드래프트, 구단을 옮긴 FA 입니다. 기사를 사람이 확인해 scripts/draftmoves/data 에 적고, scripts/draftmoves/apply.py 가 표를 통째로 바꿉니다. 정기 작업은 없습니다.",
    "roster_deal_items": "거래마다 오간 선수, 지명권, 돈입니다. 기사를 사람이 확인해 scripts/draftmoves/data 에 적고, scripts/draftmoves/apply.py 가 표를 통째로 바꿉니다. 정기 작업은 없습니다."
  },
>>>>
```

```python edit=migration/sqlite_to_d1.py
<<<<
    "war_constants",
====
    "war_constants",
    "player_war_team_season",
>>>>
```

그다음 `py -X utf8 scripts/build_lineage.py` 로 계보를 다시 만듭니다.

- [x] **Step 4: 통과 확인**

Run: `py -X utf8 -m pytest -q tests/test_draftmoves_pipeline.py tests/test_lineage.py tests/test_war_pipeline.py tests/test_mysql_ddl.py`
Expected: 모두 통과

- [x] **Step 5: 커밋**

```bash
git add migration database dashboard_js/data/table_lineage.json tests/test_draftmoves_pipeline.py
git commit -m "feat(draft): define draft, deal and team WAR tables"
```

### Task 4: 운영 DB 에 넣는 도구

**Files:**
- Create: `scripts/draftmoves/apply.py`, `tests/test_draftmoves_apply.py`

**Interfaces:**
- Consumes: `entry.make_rows`, `entry.statements`, `entry.render_sql`, `entry.TABLES`(Task 2), `draft_moves.sql`(Task 3), `scripts.contracts.apply` 의 `BSTATS, connect, proxy, same_text`
- Produces: `py -m scripts.draftmoves.apply --snapshot`, `py -m scripts.draftmoves.apply 파일.sql [--apply]`

- [x] **Step 1: 실패하는 테스트**

```python file=tests/test_draftmoves_apply.py
# -*- coding: utf-8 -*-
"""지명·이적을 운영 DB 에 넣는 순서(scripts/draftmoves/apply.py)입니다. 메모리의 SQLite 로 대신합니다."""
import datetime as dt
import json
import re
import sqlite3
from pathlib import Path

import pytest

from scripts.draftmoves import apply as ap
from scripts.draftmoves import entry

SRC = {"title": "홍길동 '이적'", "url": "https://news.example/1", "date": "2023-11-20"}
FILES = {"t.json": {"deals": [{"kind": "트레이드", "season": 2024, "announced": "2023-11-20", "source": SRC, "items": [
    {"player": "선수1", "from": "KT", "to": "LG"}, {"money": "1억", "from": "LG", "to": "KT"}]}]}}


class FakeDB:
    """MySQL 접속처럼 execute 가 줄 수를, 날짜 칸이 날짜를 돌려줍니다."""

    def __init__(self, wrong=None):
        self.con, self.wrong, self.log, self.rows = sqlite3.connect(":memory:", isolation_level=None), wrong, [], []
        ddl = (Path(entry.__file__).resolve().parents[2] / "migration/mysql/draft_moves.sql").read_text(encoding="utf-8")
        for body in re.findall(r"CREATE TABLE.*?\n\)", ddl, re.S):
            self.con.execute(body)
        self.con.executescript("""
            CREATE TABLE players (player_id, player_name, team_id, position, career, draft_year, draft_order);
            CREATE TABLE player_moves (move_id, player_name, from_team, to_team, move_type, season, announced);
            CREATE TABLE meta_table_counts (name PRIMARY KEY, n, updated_at);
            INSERT INTO player_moves VALUES (1, '선수9', 'KT', 'LG', '방출후계약', 2024, '2023-11-20');
            INSERT INTO roster_deals VALUES (7, '트레이드', 2020, '2020-01-01', NULL, '옛 기사', 'https://old', '2020-01-01');""")
        self.con.executemany("INSERT INTO players VALUES (?, ?, 'KT', '투수', '가나고', NULL, NULL)", [(i, "선수%d" % i) for i in range(1, 1201)])
        self.con.executemany("INSERT INTO player_war_team_season VALUES (2023, ?, 'KT', 0.1)", [(i,) for i in range(1, 1201)])

    def cursor(self):
        return self

    def begin(self):
        self.con.execute("BEGIN")

    def commit(self):
        self.log.append("commit")
        self.con.execute("COMMIT")

    def rollback(self):
        self.log.append("rollback")
        if self.con.in_transaction:
            self.con.execute("ROLLBACK")

    def execute(self, sql):
        if "meta_table_counts" in sql:
            self.log.append("counts")
            return 1
        cur = self.con.execute(sql)
        if sql.startswith("SELECT"):
            dates = [i for i, c in enumerate(cur.description) if c[0] in ap.TEXT]
            self.rows = [tuple(dt.date.fromisoformat(v) if i in dates and v else v for i, v in enumerate(r)) for r in cur]
            return len(self.rows)
        if self.wrong == "count" and "INSERT INTO `roster_deal_items`" in sql:
            return 1
        if self.wrong == "value" and "INSERT INTO `roster_deals`" in sql:
            self.con.execute("UPDATE roster_deals SET season = 2023")
        return cur.rowcount

    def fetchall(self):
        return self.rows

    def deals(self):
        return self.con.execute("SELECT deal_id, season, source_title FROM roster_deals").fetchall()


def sql_for(db):
    return entry.render_sql(entry.make_rows(FILES, ap.load_known(db)))


def test_확인만_하면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, FILES, sql_for(db), False, tmp_path) is False
    assert db.deals() == [(7, 2020, "옛 기사")] and list(tmp_path.iterdir()) == []


def test_백업하고_세_표를_통째로_바꿉니다(tmp_path):
    db = FakeDB()
    assert ap.apply(db, FILES, sql_for(db).replace("\n", "\r\n"), True, tmp_path) is True
    assert db.deals() == [(1, 2024, "홍길동 '이적'")]
    assert db.log == ["rollback", "counts", "counts", "counts", "commit"]
    backup = json.loads(next(tmp_path.glob("draft_moves_before_*.json")).read_text(encoding="utf-8"))
    assert backup["roster_deals"][0]["deal_id"] == 7


def test_SQL_파일이_다르면_쓰지_않습니다(tmp_path):
    db = FakeDB()
    with pytest.raises(SystemExit, match="다릅니다"):
        ap.apply(db, FILES, sql_for(db) + "-- 손으로 고침\n", True, tmp_path)
    assert db.deals() == [(7, 2020, "옛 기사")]


@pytest.mark.parametrize("wrong", ["count", "value"])
def test_중간에_어긋나면_모두_되돌립니다(tmp_path, wrong):
    db = FakeDB(wrong)
    with pytest.raises(RuntimeError):
        ap.apply(db, FILES, sql_for(db), True, tmp_path)
    assert db.deals() == [(7, 2020, "옛 기사")] and "commit" not in db.log


def test_팀별_WAR_이_비었으면_멈춥니다():
    db = FakeDB()
    db.con.execute("DELETE FROM player_war_team_season")
    with pytest.raises(SystemExit, match="비었거나"):
        ap.load_known(db)
```

- [x] **Step 2: 실패 확인**

Run: `py -X utf8 -m pytest -q tests/test_draftmoves_apply.py`
Expected: `ImportError: cannot import name 'apply'`

- [x] **Step 3: 구현**

```python file=scripts/draftmoves/apply.py
# -*- coding: utf-8 -*-
"""검사를 통과한 지명·이적을 운영 DB 에 넣습니다. 세 표를 한 트랜잭션에서 통째로 바꿉니다.

    py -m scripts.draftmoves.apply --snapshot         ~/.bstats/draft/known.json 새로 쓰기(읽기만 함)
    py -m scripts.draftmoves.apply 파일.sql            운영 DB 로 다시 검사만(쓰지 않음)
    py -m scripts.draftmoves.apply 파일.sql --apply    넣기(매번 evan 허락을 받은 뒤)

SQL 파일을 그대로 돌리지 않습니다. 운영 DB 의 지금 값으로 다시 검사해 만든 SQL 이 파일과 글자까지
같을 때만 넣습니다. 프록시와 접속은 scripts/contracts/apply.py 의 것을 씁니다.
"""
import argparse
import datetime as dt
import json
import sys
from pathlib import Path

from scripts.contracts.apply import BSTATS, connect, proxy, same_text
from scripts.contracts.entry import Bad
from scripts.contracts.news import write_text
from scripts.draftmoves import entry

TEXT = {"held_on", "announced", "source_date"}          # 드라이버가 날짜로 돌려주는 칸입니다
PLAYER_SQL = "SELECT player_id, player_name, team_id, position, career, draft_year, draft_order FROM players ORDER BY player_id"
WAR_SQL = "SELECT season, player_id, team_id, war FROM player_war_team_season ORDER BY season, player_id, team_id"
MOVE_SQL = "SELECT move_id, player_name, from_team, to_team, move_type, season, announced FROM player_moves ORDER BY move_id"


def load_known(cur):
    cur.execute(PLAYER_SQL)
    keys = ("player_id", "name", "team", "position", "school", "draft_year", "draft_order")
    players = [dict(zip(keys, (int(r[0]),) + tuple(r[1:]))) for r in cur.fetchall()]
    cur.execute(WAR_SQL)
    war = [[int(a), int(b), c, float(d)] for a, b, c, d in cur.fetchall()]
    cur.execute(MOVE_SQL)
    keys = ("move_id", "player_name", "from_team", "to_team", "move_type", "season", "announced")
    moves = [dict(zip(keys, (int(r[0]),) + tuple(r[1:5]) + (int(r[5]), r[6] and str(r[6])))) for r in cur.fetchall()]
    if len(players) < 1000 or len(war) < 1000 or not moves:
        raise SystemExit("players, player_war_team_season, player_moves 가운데 비었거나 너무 작은 표가 있습니다")
    return {"players": players, "war": war, "moves": moves}


def read_tables(cur):
    out = {}
    for t, cols in entry.TABLES.items():
        cur.execute("SELECT %s FROM `%s` ORDER BY %s" % (
            ", ".join("`%s`" % c for c in cols), t, "`deal_id`, `item_no`" if t == "roster_deal_items" else "`%s`" % cols[0]))
        out[t] = [{c: str(v) if c in TEXT and v is not None else v for c, v in zip(cols, r)} for r in cur.fetchall()]
    return out


def refresh_counts(cur):
    """데이터 탐색이 보여 주는 행 수를 맞춥니다(src/lib/counts.js)."""
    now = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    for t in entry.TABLES:
        cur.execute("INSERT INTO meta_table_counts (name, n, updated_at) SELECT '%s', COUNT(*), '%s' FROM `%s` "
                    "ON DUPLICATE KEY UPDATE n=VALUES(n), updated_at=VALUES(updated_at)" % (t, now, t))


def apply(db, files, sql_text, write, backups=BSTATS / "backups"):
    cur = db.cursor()
    try:
        rows = entry.make_rows(files, load_known(cur))
    except Bad as e:
        raise SystemExit("멈춤. 운영 DB 로 다시 검사하니 걸립니다.\n%s" % e)
    print(entry.render_table(rows))
    if not same_text(entry.render_sql(rows), sql_text):
        raise SystemExit("멈춤. SQL 파일이 지금 운영 DB 로 만든 것과 다릅니다. entry.py 부터 다시 합니다")
    before = read_tables(cur)
    print("\n".join("%s: %d줄 -> %d줄" % (t, len(before[t]), len(rows[t])) for t in entry.TABLES))
    if not write:
        print("\n확인만 했습니다. 넣으려면 --apply 를 붙입니다")
        return False
    backup = backups / ("draft_moves_before_%s.json" % dt.datetime.now().strftime("%Y%m%d_%H%M%S"))
    write_text(backup, json.dumps(before, ensure_ascii=False))
    print("\n백업", backup.name)
    db.rollback()  # 읽느라 열린 트랜잭션을 닫고 새로 시작합니다
    db.begin()
    try:
        for sql, want in entry.statements(rows):
            n = cur.execute(sql)
            if want is not None and n != want:
                raise RuntimeError("%d줄이 들어가야 하는데 %s줄입니다: %s" % (want, n, sql[:120]))
        after = read_tables(cur)
        for t, cols in entry.TABLES.items():
            if after[t] != [{c: r[c] for c in cols} for r in rows[t]]:
                raise RuntimeError("넣은 뒤 다시 읽은 %s 의 값이 입력과 다릅니다" % t)
        refresh_counts(cur)
        db.commit()
    except BaseException:
        db.rollback()
        print("되돌렸습니다. 바뀐 것이 없습니다")
        raise
    print("넣었습니다")
    return True


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("sql", type=Path, nargs="?")
    ap.add_argument("--data", type=Path, default=entry.DATA)
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--snapshot", action="store_true")
    a = ap.parse_args(argv)
    if a.snapshot == bool(a.sql):
        ap.error("--snapshot 과 SQL 파일 가운데 하나만 적습니다")
    with proxy():
        db = connect()
        try:
            if a.snapshot:
                known = load_known(db.cursor())
                write_text(entry.HOME / "known.json", json.dumps(known, ensure_ascii=False))
                print("선수 %d명, 팀별 WAR %d줄, 이적 %d줄" % tuple(len(known[k]) for k in ("players", "war", "moves")))
            else:
                apply(db, entry.load(a.data), a.sql.read_text(encoding="utf-8"), a.apply)
        finally:
            db.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

- [x] **Step 4: 통과 확인** 같은 명령을 돌립니다. Expected: 모두 통과

- [x] **Step 5: 커밋**

```bash
git add scripts/draftmoves/apply.py tests/test_draftmoves_apply.py
git commit -m "feat(draft): apply checked draft and deal data"
```

### Task 5: 전체 확인

- [x] **Step 1: 전체 테스트** JS 한 묶음과 Python 다섯 묶음을 동시에 돌립니다.

```bash
list() { py -X utf8 -c "import glob,sys;print(' '.join(sorted(g.replace(chr(92),'/') for g in glob.glob('tests/test_*.py'))[int(sys.argv[1])::5]))" $1; }
node --test > /c/tmp/bstats21/js.txt 2>&1 & for k in 0 1 2 3 4; do py -X utf8 -m pytest -q $(list $k) > /c/tmp/bstats21/py$k.txt 2>&1 & done; wait
grep -aE "(pass|fail) [0-9]" /c/tmp/bstats21/js.txt; tail -qn 1 /c/tmp/bstats21/py?.txt
```

Expected: 실패 0. JS 747개, Python 은 1,347개 통과, 2개 건너뜀

- [x] **Step 2: 검토** `git diff 456c458..HEAD` 를 새 눈으로 검토합니다(superpowers:requesting-code-review). 고칠 것이 있으면 고치고 Step 1 을 다시 돌립니다.

### Task 6: 운영에 표 만들기와 팀별 WAR(단계마다 evan 허락)

순서를 바꾸지 않습니다. 표를 만들지 않고 push 하면 다음 주간 작업이 결과를 올리다 멈춥니다. 도구는 저장소에 올리지 않고 `C:/tmp/bstats21/ops/` 에 둡니다.

- [ ] **Step 1: 팀별 WAR 표(허락 1)**

`C:/tmp/bstats21/ops/ddl.py`

```python
"""지명·이적 표 세 개와 팀별 WAR 표를 운영 MySQL 에 만듭니다. 허락 없이 --apply 를 붙이지 않습니다.

    py ddl.py 표 [표 ...]            # 돌릴 문장만 보여 줌(연결하지 않음)
    py ddl.py 표 [표 ...] --apply    # 만들기

중간에 실패하면 앞의 표는 이미 만들어져 있습니다(MySQL 은 표 만들기를 되돌리지 않습니다). 남은 표만 적어 다시 돌립니다.
"""
import re
import sys
from pathlib import Path

REPO = Path("C:/tmp/b_project_weekly")
sys.path.insert(0, str(REPO))
text = (REPO / "migration/mysql/draft_moves.sql").read_text(encoding="utf-8")
stmts = [s.strip() for s in "\n".join(x for x in text.splitlines() if not x.startswith("--")).split(";") if s.strip()]
ALL = {re.match(r"CREATE TABLE `(\w+)`", s).group(1): s for s in stmts}
assert list(ALL) == ["draft_picks", "roster_deals", "roster_deal_items", "player_war_team_season"]
want = [a for a in sys.argv[1:] if a != "--apply"]
if not want or set(want) - set(ALL):
    sys.exit("만들 표를 적습니다: %s" % " ".join(ALL))
print("\n\n".join(ALL[t] for t in want))
if "--apply" in sys.argv:
    from migration.mysql import conn
    from scripts.contracts.apply import BSTATS, proxy
    with proxy():
        con = conn.connect(conn.load_settings(BSTATS / "mysql_proxy.json"))
        cur = con.cursor()
        cur.execute("SHOW TABLES")
        have = {r[0] for r in cur.fetchall()} & set(want)
        if have:
            sys.exit("이미 있습니다(멈춤): %s" % sorted(have))
        for t in want:
            cur.execute(ALL[t])
            print("만들었습니다:", t)
        con.close()
```

`py -X utf8 C:/tmp/bstats21/ops/ddl.py player_war_team_season` 로 문장을 evan 에게 보이고, 허락을 받으면 `--apply` 를 붙입니다.
Expected: '만들었습니다: player_war_team_season'

- [ ] **Step 2: push(허락 2)**

```bash
git fetch origin && git log --oneline origin/main..HEAD && git diff --stat origin/main..HEAD | tail -1
git push origin HEAD:refs/heads/main
gh api repos/Seunggon-Kim/b_project/commits/main --jq .sha
```

origin/main 이 `834d124` 에서 움직였으면 rebase 하고 Task 5 Step 1 을 다시 돌린 뒤 올립니다.

- [ ] **Step 3: 주간 작업(허락 3)**

```bash
export GH_TOKEN=$(gh auth token --user Seunggon-Kim)
gh workflow run weekly.yml -R Seunggon-Kim/b_project --ref main
gh run list -R Seunggon-Kim/b_project --workflow weekly.yml --limit 1
```

Expected: 'WAR 계산', '결과 표 적재', '빅쿼리 복사'가 모두 성공이고, 적재 로그에 `player_war_team_season` 줄 수가 나옵니다. 세 입력 표는 아직 없습니다.

- [ ] **Step 4: 운영 값 확인(읽기만)**

`C:/tmp/bstats21/ops/after.py`

```python
"""주간 작업 뒤 운영의 팀별 WAR 을 WAR 표, 시험 계산과 견줍니다. 읽기만 합니다.  py after.py"""
import collections
import json
import sys

sys.path.insert(0, "C:/tmp/b_project_weekly")
from scripts.contracts.apply import connect, proxy  # noqa: E402

with proxy():
    con = connect()
    cur = con.cursor()
    cur.execute("SELECT season, player_id, team_id, war FROM player_war_team_season")
    team = {(int(a), int(b), c): float(d) for a, b, c, d in cur.fetchall()}
    want = collections.defaultdict(float)
    for t in ("batter_war_season", "pitcher_war_season"):
        cur.execute("SELECT season, player_id, war FROM %s" % t)
        for a, b, w in cur.fetchall():
            want[int(a), int(b)] += float(w)
    con.close()
got = collections.defaultdict(float)
for (y, p, _), w in team.items():
    got[y, p] += w
test = {(r[0], r[1], r[2]): r[3] for r in json.load(open("C:/tmp/bstats21/team_all.json", encoding="utf-8"))}
gap = max(abs(got.get(k, 99) - want.get(k, -99)) for k in set(got) | set(want))
print("팀별 %d줄, 선수 시즌 %d건, 시즌 WAR 과의 최대 차이 %.9f" % (len(team), len(got), gap))
print("시험 계산과 한쪽에만 있는 줄 %d, 최대 차이 %.4f" % (
    len(set(team) ^ set(test)), max(abs(team[k] - test[k]) for k in set(team) & set(test))))
sys.exit(gap > 1e-6)
```

Expected: 시즌 WAR 과의 최대 차이 0.000001 이하, 시험 계산과 한쪽에만 있는 줄 0

- [ ] **Step 5: 검사용 자료** `py -X utf8 -m scripts.draftmoves.apply --snapshot` 으로 `~/.bstats/draft/known.json` 을 만듭니다(읽기만). 이 단계 전에 Task 7 을 시작하면 `C:/tmp/bstats21/ops/known.py` 가 시험용 DB 로 만든 `~/.bstats/draft/known_test.json` 을 `--known` 으로 줍니다.

### Task 7: 신인지명 자료

**Files:**
- Create: `scripts/draftmoves/data/draft_2018.json` ~ `draft_2027.json`

형식은 `scripts/draftmoves/entry.py` 머리글에 있습니다. 한 해를 끝낼 때마다 검사하고 커밋합니다. Task 6 의 허락을 기다리는 동안 먼저 할 수 있습니다.

- [ ] **Step 1: 기사 찾기** 해마다 전체 명단이 실린 기사 두 개를 찾습니다. 열기 전에 `C:/tmp/bstats21/lists.py` 처럼 robots.txt 를 확인합니다. 아래는 설계와 계획을 쓰면서 찾은 후보이고, '봄'이 아닌 것은 아직 열지 않았습니다.

| 지명 연도 | 후보 기사 | 상태 |
|---|---|---|
| 2018 | namdonews 445068, xportsnews 893028 | |
| 2019 | v.daum.net 20180910154434129 | |
| 2020 | mediapen 457440, spotvnews 312565 | |
| 2021 | anewsa 2226271 | |
| 2022 | 구단별 기사: namdonews 659071(KIA), lg.co.kr/media/release/23855(LG), spotvnews 446474(NC) | mediapen 663088 봄(17/100명) |
| 2023 | gukjenews 2553825, 2551734 | 봄(106/110명) |
| 2024 | xportsnews 1770436, gukjenews 2810051, etoday 2284484 | 봄(109, 11, 21/110명) |
| 2025 | gukjenews 3088757 | |
| 2026 | gukjenews 3379738 | 검색 결과에서 라운드가 섞여 보임. 순위를 특히 확인 |
| 2027 | gukjenews 3702755, etoday 2628143 | |

- [ ] **Step 2: 적기** 1차 지명(2018~2022)은 따로 열리므로 그 기사를 찾아 `held_on` 의 `1차` 에 날짜를 적습니다. 구단마다 날짜가 다르면 그 줄에 `held_on` 을 적습니다. 연고 지역 밖의 선수를 뽑은 1차 지명은 `note` 에 적습니다. 두 번째 기사를 찾지 못한 선수는 넣지 않고 목록에 남깁니다.

- [ ] **Step 3: 검사**

Run: `py -X utf8 -m scripts.draftmoves.entry --known ~/.bstats/draft/known.json --out ~/.bstats/draft/draft_moves.sql`
걸린 줄을 하나씩 고칩니다. '이름이 같은 선수가 있습니다'는 선수 번호, 학교, 태어난 해로 사람을 확인해 `player_id` 나 `no_player_id` 를 적습니다. '라운드나 순위가 다릅니다'는 기사를 다시 보고, 기사 두 개가 같으면 `player_id` 와 까닭(`note`)을 적습니다.

- [ ] **Step 4: 견주기** `py -X utf8 ~/.bstats/draft/ref_check.py` 와 같은 방법으로 2022~2024년을 evan 의 표와 견줍니다. 다른 칸은 기사로 다시 확인합니다. 정해 둔 확인거리는 두 가지입니다.
  - 2024년 키움 6라운드 59순위: 표에는 송진형, 선수 표에는 송지후입니다. 같은 사람이면 `name` 은 지명 당시 이름, `now_name` 은 지금 이름으로 적습니다.
  - 2023년 KT 가 LG 에 넘긴 지명권: 표는 5라운드인데 검색 결과는 10라운드라고 했습니다.

- [ ] **Step 5: 입단하지 않은 선수** 해마다 신인 계약 기사로 확인해 `signed` 를 `false` 로 적습니다.

- [ ] **Step 6: 보고와 커밋** 해마다 지명 수, 이은 선수 수, 입단하지 않은 선수, 확인하지 못한 줄을 evan 에게 보입니다.

```bash
git add scripts/draftmoves/data && git commit -m "data(draft): add 2018-2027 draft results"
```

### Task 8: 이적 자료

**Files:**
- Create: `scripts/draftmoves/data/trades.json`, `second_draft.json`, `fa.json`

트레이드, 2차 드래프트, FA 순서로 한 종류씩 합니다. 종류마다 Step 1~5 를 되풀이합니다.

- [ ] **Step 1: 목록 만들기** 적용 시즌 2018~2027년의 거래를 해마다 찾습니다. 한 해의 거래를 집계한 기사로 건수를 맞춥니다. 검색에서 본 트레이드 집계는 2020·2021·2022년 9건씩, 2023년 8건, 2024년 9건, 2025년 6건입니다. 기사마다 세는 기간과 기준이 다를 수 있으므로 다르면 까닭을 적습니다. 2차 드래프트가 열린 해도 기사로 확인합니다.

- [ ] **Step 2: 한 건씩 기사로 확인** 발표일, 두 구단, 오간 선수, 지명권의 연도와 라운드, 금액을 적습니다. FA 는 구단을 옮긴 계약만 넣고 퓨처스 FA 를 포함합니다. 해외에서 돌아온 선수는 원래 구단에 보상이 생긴 계약만 넣습니다. 계약을 맺고 바로 옮긴 선수는 트레이드 한 건으로 넣습니다.

- [ ] **Step 3: 검사** Task 7 Step 3 의 명령을 돌립니다. '확인할 것'으로 나온 줄은 기사를 다시 봅니다. 한 시즌 안에 돌아온 선수가 나오면 WAR 을 어떻게 나눌지 evan 에게 묻습니다. 손아섭의 한화→두산 트레이드 날짜는 기사로 확인합니다. `fa_contracts` 와 `player_moves` 의 비고를 고치는 일은 따로 허락받습니다.

- [ ] **Step 4: 보고와 커밋** 해마다 건수, 확인하지 못한 거래, 경고를 evan 에게 보이고 커밋합니다.

- [ ] **Step 5: 한 번에 넣기(허락)** 지명과 이적 세 종류를 모두 모으고 검사한 뒤에 합니다. 표를 만들면 바로 데이터 탐색에 보이므로 표 만들기와 넣기를 이어서 합니다.

```bash
py -X utf8 C:/tmp/bstats21/ops/ddl.py draft_picks roster_deals roster_deal_items --apply    # 허락을 받은 뒤
py -X utf8 -m scripts.draftmoves.apply --snapshot
py -X utf8 -m scripts.draftmoves.entry --out ~/.bstats/draft/draft_moves.sql
py -X utf8 -m scripts.draftmoves.apply ~/.bstats/draft/draft_moves.sql            # 확인만
py -X utf8 -m scripts.draftmoves.apply ~/.bstats/draft/draft_moves.sql --apply    # 허락을 받은 뒤
```

- [ ] **Step 6: 마무리** 데이터를 push 하고(허락), 두 번째 계획(API 와 화면)을 씁니다. 빅쿼리 사본에는 다음 주간 작업이 새 표를 넣습니다.
