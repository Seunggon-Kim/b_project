# 투수 이닝·WAR 3년 예측 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2026년 30이닝 이상 던진 국내 투수 110명(선발 38명, 구원 72명)의 2027~2029년 이닝, 수비 제외 WAR, 30이닝을 넘길 가능성을 주간 작업에서 계산해 선수 통계와 선수 분석 화면에 보입니다.

**Architecture:** 타자 때 만든 `forecast/war_forecast.py` 와 `forecast/build_war_forecast.py` 에 투수를 더해 `pitcher_war_forecast` 표를 만듭니다. 타자와 투수는 따로 계산하고 따로 저장합니다. API 는 `src/routes/warforecast.js` 에 `kind=pit` 을 더하고, 화면은 투구 탭의 '예측' 묶음과 선수 분석의 예측 카드를 씁니다.

**Tech Stack:** Python 3.11(러너), numpy, pandas, SQLite, Cloud SQL MySQL 8.4, Cloudflare Workers, 브라우저 JS, pytest, node --test

**설계:** `docs/superpowers/specs/2026-12-25-war-forecast-design.md` 의 11장 가운데 3번(투수)입니다. 2번(투수 병역 입력)은 코드가 이미 있고(792e1da), 운영 DB 에 넣는 일만 남았습니다.

## Global Constraints

- 작업 위치는 `C:/tmp/b_project_weekly`, 브랜치 `feat/wrc-forecast` 입니다. Python 은 `py -X utf8` 로 돌립니다.
- 식은 설계 3-1, 3-2, 3-4, 3-5 대로이고, 결과가 설계 9-4 의 투수 4명과 이닝 2, WAR 0.1, 가능성 2%포인트 안에서 같아야 합니다.
- 타자 예측과 wRC+ 예측의 계산, 표, API 응답, 화면은 바꾸지 않습니다.
- 병역에서 밖으로 나가는 것은 '군 복무'와 '미필'뿐입니다. '군 복무'인 해는 값, 범위, 가능성을 보내지 않습니다. 2군 기록에서 찾은 복무 시즌은 저장하지 않습니다.
- 운영 표 만들기, push, Worker 배포, 주간 작업 실행, Pages 배포는 한 건마다 evan 허락을 받습니다.
- 테스트에는 지어낸 이름과 기록만 씁니다. 글은 '~습니다' 체이고 줄표를 쓰지 않습니다. 여백은 `--sp-*` 변수만 씁니다.
- 파일의 줄바꿈을 그대로 둡니다. `sed -i` 를 쓰지 않습니다. 새 내려받기 기능은 만들지 않습니다.
- 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` 을 붙입니다.

## 계획을 쓰며 확인한 것

- 저장소의 외국인 판정(`player_flags.classify_player`)과 은퇴·해외 제외로 고른 대상이 시험의 110명과 같습니다.
- 설계 3-4 의 '직구 구속'은 시험에서 `pitch_type` 이 `직구` 나 `투심` 인 100~170km/h 투구였습니다. 정규시즌만 세면 시험 값과 3,408줄이 맞고 가장 큰 차이가 0.31km/h 입니다. `직구` 만 세면 4.9km/h 까지 벌어지므로 두 구종을 함께 셉니다.
- 문자중계에는 `pitcher_ID` 가 빈 줄이 있어 빼고 읽습니다.
- 2군 표의 군 팀 이름은 `상무` 와 `경찰` 두 가지입니다. 투수 줄은 `kind = 'pitcher'` 입니다.
- 투수 복무 시즌을 `player_military` 에 더해도 wRC+ 예측 465줄과 타석·WAR 예측 420줄은 하나도 바뀌지 않습니다.
- 검증용 `C:/tmp/pa_war/full.db` 에는 구속 칸과 2군 표가 없습니다. Task 2 에서 투수용 사본을 따로 만듭니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `forecast/war_forecast.py` | (고침) 투수 재료, 비슷했던 투수, 투수 예측 |
| `forecast/build_war_forecast.py` | (고침) 투수 읽기, `--kind`, 종류마다 따로 검사하고 저장 |
| `forecast/build_wrc_forecast.py` | (고침) 생일·복무·은퇴를 읽는 부분을 `people` 함수로 떼어 함께 씀 |
| `migration/mysql/pitcher_war_forecast.sql` | (새) DDL 과 되돌리기 |
| `migration/mysql/schema.sql`, `schema_types.json`, `migration/sqlite_to_d1.py`, `migration/mysql/mysql_to_sqlite.py`, `database/column_descriptions.json`, `database/lineage_writes.json`, `dashboard_js/data/table_lineage.json` | (고침) 표 등록과 내려받기 목록 |
| `.github/workflows/weekly.yml` | (고침) 단계와 판정의 주석·문구. 명령은 그대로 |
| `src/routes/warforecast.js` | (고침) `kind=pit`, 역할, 비슷했던 투수 |
| `dashboard_js/js/stats/warforecast.js` | (고침) 같은 틀로 선발·구원 보기를 만듦 |
| `dashboard_js/js/player-stats/page.js`, `pages/player-stats.html` | (고침) 투구 탭 '예측' |
| `dashboard_js/js/player-analytics/forecast.js`, `pages/player-analytics.html` | (고침) '이닝·WAR 예측' 카드 |

---

### Task 1: 계산 함수

**Files:** Modify `forecast/war_forecast.py`, Test `tests/test_war_forecast.py`

**Interfaces:**
- Consumes: 같은 파일의 `scale, seasons3, rmse, logistic, stack, bands, spread, fit, Table`, `wrc_forecast` 의 `ridge, HORIZONS, FIRST_TEST`
- Produces:
  - `Arm(sp, rp, level, li, war)`: 한 시즌의 선발 이닝, 구원 이닝, 실점 수준(리그 100), 등판 상황의 중요도, WAR. 경기 수로 바꾸기 전의 값
  - `Line(k, bb, hr, games)`: 삼진, 볼넷과 사구, 홈런, 경기 수
  - `Arms(arms, lines, born, gaps, velo, foreign)`: `velo` 는 `{(선수, 시즌): 그해 리그 평균과의 구속 차이}`
  - `run_level(fipr9, lg_ra9, pf)`: `min(fipr9 / lg_ra9 * 100 / max(pf, 0.5), 250)`
  - `similar_arms(S, change, S_new)`: 마할라노비스 거리로 가까운 50명의 변화를 `1 ÷ (거리 + 0.3)` 으로 가중 평균한 값
  - `forecast_pit(data, base, skip=()) -> (Row 목록, {"SP": {"vol": [세 해], "war": [세 해]}, "RP": {...}})`. 투수 `Row.more` 는 `(role, m_ridge, m_similar, comps)` 이고 `comps` 는 `[[선수, 시즌], ...]` 5개
- 상수: `PIT_LIMITS = (30, 200)`, `PIT_EDGES = {"SP": {"vol": (110,), "war": (1.5,)}, "RP": {"vol": (50,), "war": (0.6,)}}`, `PIT_STEPS = (0, 3, 5, 18)`

재료의 순서는 시험(`ref_p/pfin.py` 의 `make`)과 같습니다. 0~2 최근 3년 이닝, 3 나이, 4 나이²/30, 5 실점 수준(5/4/3, 400만큼 100 으로 당김), 6 선발 비율, 7 선발 이닝, 8 중요도, 9~11 최근 3년 WAR, 12 삼진, 13 볼넷과 사구, 14 홈런(9이닝당), 15 경기 수, 16 33세를 넘은 햇수, 17 수준 × 올해 이닝, 18 (200 − 수준) × 3년 평균 이닝, 19 던진 시즌 수입니다. 외국인은 학습에서 빠지므로 외국인 칸 두 개는 두지 않습니다.

대상과 학습 줄은 바꾸지 않은 이닝이 30 이상인 시즌이고, 결과 해의 30이닝은 144경기로 바꾼 값으로 봅니다. 2026년 선발 이닝이 구원 이닝보다 적지 않으면 선발입니다. 비슷했던 투수는 1년 뒤 줄에서 찾고, 같은 투수는 한 번만 넣으며 본인은 뺍니다.

- [ ] 실패하는 테스트를 씁니다: 실점 수준의 상한과 구장 보정, 작은 예제에서 따로 계산한 재료 20칸, `similar_arms` 를 손으로 구한 거리와 견주기, 선발과 구원이 따로 학습됨(구원 자료를 바꿔도 선발 예측이 같음), 외국인과 복무한 결과 해가 학습에 없음, 뒤 시즌을 지워도 과거 예측이 같음, 투수마다 세 줄, 비슷했던 투수에 본인과 중복이 없음
- [ ] `py -X utf8 -m pytest tests/test_war_forecast.py -q` 가 `AttributeError` 로 실패하는지 봅니다
- [ ] 구현합니다. `rows_of` 는 `more` 를 미리 만든 값의 목록으로 받게 하고, 타자는 지금과 같은 값(`round(wRC+, 1)`)을 넘깁니다. 투수는 역할마다 `rows_of` 를 부른 뒤 선수 순서로 합칩니다
- [ ] 새 테스트와 이미 있던 타자 테스트가 모두 통과하는지 봅니다
- [ ] 커밋: `feat(forecast): innings and WAR forecast formulas for pitchers`

### Task 2: 읽기, 검사, 저장

**Files:** Modify `forecast/build_war_forecast.py`, `forecast/build_wrc_forecast.py`, Test `tests/test_build_war_forecast.py`, `tests/test_forecast_pipeline.py`(`bw.COLS` 를 쓰는 줄)

**Interfaces:**
- Consumes: Task 1 의 `Arm, Line, Arms, run_level, forecast_pit`
- Produces:
  - `build_wrc_forecast.people(con, base) -> (born, gaps, gone)`. `load` 가 이것을 부르며 돌려주는 값은 그대로입니다
  - `KINDS = {"bat": Kind(...), "pit": Kind(...)}`, `Kind(table, cols, ddl, load, forecast, line, limits, min_players, max_rmse, name, unit)`
  - `load_bat(con, base)`, `load_pit(con, base) -> (Arms, 뺄 선수)`
  - `service_seasons(con, base, arms)`: 2군 `상무`·`경찰` 투수이면서 그해 1군 이닝이 10 미만인 `{(선수, 시즌)}`
  - `run(con, kind, base, write) -> bool`, `main(argv, today=None)`: `--kind` 가 없으면 둘 다 돌립니다
- `pitcher_war_forecast` 의 칸: `season, player_id, base_season, role, ip, ip_lo, ip_hi, war, war_lo, war_hi, chance, m_ridge, m_similar, comps`. `role` 은 `SP` 또는 `RP`, `comps` 는 JSON 글입니다

검사 기준은 설계 6장입니다. 투수 80명 이상, 줄 수 = 선수 × 3, 이닝 30~200, WAR −3~12, `lo ≤ 값 ≤ hi`, 가능성 0~1, 1년 뒤 오차가 선발 45이닝·WAR 1.25, 구원 24이닝·WAR 0.8 아래입니다. 역할은 `SP`·`RP` 만, 비슷했던 투수는 5명이어야 합니다.

한쪽이 검사에 걸리거나 예외로 끝나도 다른 쪽은 계산하고 저장합니다. 하나라도 실패하면 1 로 끝나 주간 작업의 판정이 빨갛게 됩니다.

- [ ] 실패하는 테스트: 투수 저장과 다시 돌리기, `--kind pit` 이 타자 표를 건드리지 않음, 투수 검사가 실패해도 타자 표가 저장되고 반대도 같음, 투수 읽기에서 예외가 나도 타자 표가 저장됨, 끝난 값은 1, 2군 기록으로 찾은 복무 시즌(10이닝 이상 던진 해는 복무가 아님), 그 시즌이 어느 표에도 저장되지 않음, 구속은 정규시즌 직구·투심 100구 이상만 셈, `pitcher_ID` 가 빈 줄이 있어도 돎, 외국인과 은퇴 제외
- [ ] 구현하고 통과를 확인합니다
- [ ] 검증용 사본 `C:/tmp/pa_war/pit.db` 를 만듭니다. `full.db` 에서 필요한 표를, `C:/tmp/weekly_mysql.db` 에서 문자중계의 `gameID, pitcher_ID, pitch_type, speed` 를, `C:/tmp/zips/futures_local.db` 에서 2군 기록을 옮기고, 병역은 `~/.bstats/military/entries_all.json` 으로 채웁니다. `full.db` 는 고치지 않습니다
- [ ] `--kind pit` 을 돌려 설계 9-1, 9-4 와 `C:/tmp/pa_war/ref_p/finp.pkl` 의 110명 330줄을 견줍니다. 복무로 비운 해는 기준값이 없으므로 줄이 있는지만 봅니다. 그 뒤 해의 범위는 우리 쪽이 넓을 수 있어(비운 해의 폭도 이어받음) 따로 셉니다. 다르면 멈추고 까닭을 찾습니다
- [ ] `full.db` 의 사본에서 `--kind bat` 을 돌려 이미 있는 타자 420줄과 한 줄도 다르지 않은지 봅니다. wRC+ 465줄도 같은 방법으로 봅니다
- [ ] 커밋: `feat(forecast): load, check and store pitcher forecasts separately`

### Task 3: 표 등록과 주간 작업

**Files:** Create `migration/mysql/pitcher_war_forecast.sql`, Modify 위 표의 등록 파일과 `weekly.yml`, Test `tests/test_forecast_pipeline.py`

- [ ] 실패하는 테스트: 칸이 DDL·schema.sql·schema_types.json·column_descriptions.json 에서 모두 같음, `DERIVED_TABLES` 에 있고 `PIPELINE_TABLES` 에 없음, `PIPELINE_TABLES` 에 `futures_season_stats` 와 `kbo_official_pitcher_stats` 가 있음, `futures_season_stats` 가 `DERIVED_TABLES` 에 없음(2군 기록을 다시 올리지 않음)
- [ ] 투수 WAR 과 상수(`pitcher_war_season`, `war_constants`)는 내려받지 않습니다. 같은 실행의 WAR 단계가 만들고, 예측 단계는 WAR 이 성공한 때만 돕니다
- [ ] 등록하고 `py -X utf8 scripts/build_lineage.py` 로 계보를 다시 만듭니다. `role` 은 `VARCHAR(2)`, `comps` 는 `VARCHAR(255)`, 나머지 값은 `DOUBLE` 입니다
- [ ] 커밋: `feat(forecast): register pitcher forecast table`

### Task 4: API

**Files:** Modify `src/routes/warforecast.js`, Test `test/warforecast.test.js`

**Interfaces:**
- `GET /stats/war-forecast?kind=pit` → 타자와 같은 모양에 선수마다 `role`(`SP`·`RP`)이 더 있습니다. `base_vol` 은 2026년 이닝입니다
- `GET /players/:id/war-forecast` → 타자 표에 줄이 없으면 투수 표를 봅니다. 투수는 `kind: 'pit'`, `role`, `comps: [{ player_id, name, season, war }]` 입니다
- `comps` 의 `war` 는 `pitcher_war_season` 의 값, 곧 다른 화면에 보이는 그해 WAR 그대로입니다. 선수 표에 없는 투수는 뺍니다
- 타자 응답에는 `role` 을 넣지 않습니다. `forecast.js` 의 `group` 은 고치지 않고, 역할은 `warforecast.js` 에서 붙입니다

- [ ] 실패하는 테스트: 투수 목록과 역할, 이적한 새 팀, '군 복무'인 해에 값이 없음, 병역 낱말이 응답에 없음, 비슷했던 투수의 이름과 WAR, 타자 응답이 고치기 전과 같음, `kind=x` 는 400
- [ ] 구현하고, 계보를 다시 만들고, 통과를 확인합니다
- [ ] 커밋: `feat(forecast): innings and WAR forecast API for pitchers`

### Task 5: 선수 통계 투구 탭 '예측'

**Files:** Modify `dashboard_js/js/stats/warforecast.js`, `js/player-stats/page.js`, `pages/player-stats.html`, Test `test/warforecast_stats.test.js`

**Interfaces:**
- `TeamStats.warForecast` 는 지금 그대로이고, 같은 틀로 만든 `TeamStats.pitForecast = { SP, RP }` 를 더합니다. 칸 키는 `fw_age, fw_base, fw_1, fw_2, fw_3` 를 함께 쓰고, `rows` 가 역할로 거릅니다
- 주소: `tab=pit&group=fc` 가 선발이고 `fv=rp` 가 구원입니다. 타격 탭의 `fv=war` 는 그대로이고, 탭마다 다른 값은 무시합니다
- `forecastOf(tab, fv)` 와, 받은 자료를 어디에 두는지 정하는 `forecastSlot(tab, fv)` → `'forecast' | 'warForecast' | 'pitForecast'`

문구는 설계 8장입니다. 선발 표 위에는 '30이닝 이상 던졌을 때의 값입니다. 가능성은 그해 30이닝 이상 던질 확률입니다.'를 적고, 구원 표에는 '구원투수는 선수끼리의 예측 차이가 예측 오차보다 작습니다. 순위보다 범위를 봐 주십시오.'를 덧붙입니다. 칸은 `3.7 2.2~5.3` 아래에 `169이닝, 가능성 95%` 입니다.

- [ ] 실패하는 테스트: 탭마다 `fv` 읽기와 쓰기, 역할로 거르기, 처음 정렬 `fw_1`, '군 복무'는 맨 아래, 칸 HTML, 두 표의 문구, 탭을 바꾸면 `fv` 가 비워짐, 타격 탭의 결과가 고치기 전과 같음
- [ ] 구현합니다. 보기 단추는 `wRC+`·`타석·WAR` 옆에 `선발`·`구원` 을 두고 탭에 맞는 두 개만 보입니다. '예측' 묶음 단추의 풀이도 투수에 맞게 고칩니다. 휴대폰 두 줄은 지금 있는 `.fc-sep`, `.fc-ch` 를 씁니다
- [ ] 통과를 확인합니다
- [ ] 커밋: `feat(stats): starter and reliever forecast views`

### Task 6: 선수 분석 카드

**Files:** Modify `dashboard_js/js/player-analytics/forecast.js`, `pages/player-analytics.html`, Test `test/forecast_card.test.js`

**Interfaces:** `UNITS.pit` 을 더합니다(`key: 'war'`, 제목 '이닝·WAR 예측', 한 해 값 아래에 '169이닝, 가능성 95%'). `UNITS` 의 각 항목에 비슷했던 선수의 제목과 값 이름을 둡니다. wRC+ 는 '비슷했던 타자'와 `wRC+ 143`, 투수는 '비슷했던 투수'와 `WAR 4.1` 입니다.

- [ ] 실패하는 테스트: 타자 두 단위로 부른 결과가 고치기 전과 같음, 투수 카드의 눈금·값·문구, 비슷했던 투수 5명의 링크와 WAR, 도움말이 선수 통계의 투수 문구와 같음
- [ ] 구현합니다. 투수면 `/players/:id/war-forecast` 만 부르고 단추는 보이지 않습니다. 퓨처스 보기에서는 지금처럼 감춥니다
- [ ] 통과를 확인합니다
- [ ] 커밋: `feat(player): innings and WAR forecast card for pitchers`

### Task 7: 전체 확인과 미리보기

- [ ] 전체 테스트를 나눠 함께 돌립니다: `node --test`, `py -X utf8 -m pytest`. 지난번은 JS 675개 통과, Python 1,213개 통과·2개 건너뜀이었습니다
- [ ] `C:/tmp/pa_war/preview.mjs` 가 투수 예측까지 읽게 해서, 테스트가 끝난 뒤 밝은 모드, 다크 모드, 휴대폰 폭을 차례로 찍습니다. 선발 표, 구원 표, 투수 카드와, 바뀌지 않아야 하는 타자 표와 카드를 함께 봅니다
- [ ] evan 에게 화면을 보여 줍니다. 직접 띄운 서버와 Edge 를 끕니다

### 운영 반영 순서

단계마다 허락을 받고, 앞 단계의 성공을 확인한 뒤 다음으로 갑니다.

1. 투수 병역 입력(이 계획의 코드와 상관없이 먼저 할 수 있음)
2. 표 만들기(`pitcher_war_forecast.sql`). 표가 없으면 주간 작업의 결과 적재가 실패합니다
3. push(792e1da 포함)
4. Worker 배포
5. 주간 작업
6. 운영 값을 PC 값과 견주고, 타자 표 두 개가 그대로인지 확인
7. Pages 배포와 화면 확인

### 되돌리기

화면은 직전 Pages 배포로, API 는 직전 Worker 버전으로 되돌립니다. 새 표를 읽는 것은 `/stats/war-forecast?kind=pit` 과 `/players/:id/war-forecast` 뿐이라 표는 남겨 두어도 됩니다. 병역은 입력 스크립트가 만든 백업으로 되돌립니다.
