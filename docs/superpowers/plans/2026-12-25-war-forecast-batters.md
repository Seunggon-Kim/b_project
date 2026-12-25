# 타자 타석·WAR 3년 예측 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 2026년 100타석 이상인 국내 타자 140명의 2027~2029년 타석, 수비 제외 WAR, 100타석을 넘길 가능성을 주간 작업에서 계산해 선수 통계와 선수 분석 화면에 보입니다.

**Architecture:** DB 를 모르는 계산 함수(`forecast/war_forecast.py`)를 `forecast/build_war_forecast.py` 가 불러 `batter_war_forecast` 표를 만듭니다. 주간 작업의 wRC+ 예측 다음에 돕니다. 병역은 API(`src/routes/warforecast.js`)가 '군 복무'와 '미필' 두 표시로만 내보냅니다. 화면은 지금 있는 '예측' 보기와 예측 카드에 단추를 더합니다.

**Tech Stack:** Python 3.11(러너), numpy, pandas, SQLite, Cloud SQL MySQL 8.4, Cloudflare Workers, 브라우저 JS, pytest, node --test

**설계:** `docs/superpowers/specs/2026-12-25-war-forecast-design.md` 의 11장 가운데 1번(타자)입니다. 투수 병역과 투수 예측은 타자를 마친 뒤 따로 계획을 씁니다.

## Global Constraints

- 작업 위치는 `C:/tmp/b_project_weekly`, 브랜치 `feat/wrc-forecast` 입니다. Python 은 `py -X utf8` 로 돌립니다.
- 식은 설계 3장대로이고, 결과가 설계 9-4 의 기준값과 2타석, WAR 0.1, 가능성 2%포인트 안에서 같아야 합니다.
- wRC+ 예측의 계산, 표, API 응답, 처음 화면은 바꾸지 않습니다.
- 병역에서 밖으로 나가는 것은 '군 복무'와 '미필'뿐입니다. '군 복무'인 해는 값, 범위, 가능성을 보내지 않습니다.
- 운영 표 만들기, push, Worker 배포, 주간 작업 실행, Pages 배포는 한 건마다 evan 허락을 받습니다.
- 테스트에는 지어낸 이름과 기록만 씁니다. 글은 '~습니다' 체이고 줄표를 쓰지 않습니다. 여백은 `--sp-*` 변수만 씁니다.
- 파일의 줄바꿈을 그대로 둡니다. `sed -i` 를 쓰지 않습니다.
- 커밋 끝에 `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` 을 붙입니다.

## 파일

| 파일 | 하는 일 |
|---|---|
| `forecast/war_forecast.py` | (새) 로지스틱 회귀, 세 해를 한 식으로 쌓기, 범위, 타자 예측 |
| `forecast/build_war_forecast.py` | (새) 표 읽기, 검사, 저장 |
| `data_collection/player_flags.py` | (고침) 국내로 잘못 보는 외국인 9명을 예외 목록에 추가 |
| `migration/mysql/war_forecast.sql` | (새) DDL 과 되돌리기 |
| `migration/mysql/schema.sql`, `schema_types.json`, `migration/sqlite_to_d1.py`, `database/column_descriptions.json`, `database/lineage_writes.json` | (고침) 표 등록 |
| `.github/workflows/weekly.yml` | (고침) '타석·WAR 예측 계산' 단계와 판정 |
| `src/routes/warforecast.js`, `src/index.js` | API 두 개 |
| `dashboard_js/js/stats/warforecast.js` | (새) 선수 통계 '타석·WAR' 보기의 칸과 문구 |
| `dashboard_js/js/stats/data.js`, `js/player-stats/page.js`, `pages/player-stats.html`, `css/stats.css` | (고침) 보기 단추 |
| `dashboard_js/js/player-analytics/forecast.js`, `js/api.js`, `pages/player-analytics.html`, `css/player-analytics.css` | (고침) 카드 단추와 WAR 그래프 |

---

### Task 1: 계산 함수

**Files:** Create `forecast/war_forecast.py`, Test `tests/test_war_forecast.py`

**Interfaces:**
- Consumes: `wrc_forecast` 의 `recent, recent_seasons, players_of, training, predict, ridge, HORIZONS, FIRST_TEST, COVER`
- Produces:
  - `War(pa, war, pos, run)`: 한 시즌의 타석, WAR, 포지션 점수, 주루 점수(도루 + 병살). 경기 수로 바꾸기 전의 값
  - `Use(starts, late, pa)`: 한 시즌의 선발 출전 경기, 마지막 3분의 1 기간 타석, 문자중계 타석
  - `Bats(stats, born, gaps, wars, use, foreign)`
  - `Row(player_id, season, vol, vol_lo, vol_hi, war, war_lo, war_hi, chance, more)`: 타자의 `more` 는 wRC+ 예측
  - `logistic(X, y, X_new, penalty=5.0)`, `stack(parts, steps)`, `bands(err, pred, edges)`, `spread(widths, edges, pred)`
  - `forecast_bat(data, base, skip=()) -> (Row 목록, {"vol": [세 해 오차], "war": [세 해 오차]})`

- [ ] 실패하는 테스트를 씁니다: 로지스틱 회귀가 벌점 붙은 우도의 기울기를 0 으로 만드는지, `stack` 의 칸, `bands` 와 `spread` 의 손계산(먼 해가 좁아지지 않음), 외국인과 복무한 결과 해가 학습에 없는지, 뒤 시즌을 지워도 과거 예측이 같은지, 선수마다 세 줄인지
- [ ] `py -X utf8 -m pytest tests/test_war_forecast.py -q` 가 `ModuleNotFoundError` 로 실패하는지 봅니다
- [ ] 구현하고 통과를 확인합니다
- [ ] 커밋: `feat(forecast): playing-time and WAR forecast formulas`

### Task 2: 읽기, 검사, 저장

**Files:** Create `forecast/build_war_forecast.py`, Modify `data_collection/player_flags.py`(`FOREIGN_OVERRIDES`), Test `tests/test_build_war_forecast.py`, `tests/test_player_flags_season.py`

**Interfaces:**
- Consumes: Task 1 의 `forecast_bat`, `build_wrc_forecast` 의 `base_season, load`
- Produces: `COLS["bat"] = (season, player_id, base_season, pa, pa_lo, pa_hi, war, war_lo, war_hi, chance, wrc_plus)`, `TABLE["bat"] = "batter_war_forecast"`, `load_bat(con, base) -> (Bats, 뺄 선수)`, `check(kind, rows, rmse)`, `main(argv, today=None)`

- [ ] 실패하는 테스트: 저장과 다시 돌리기, `--write` 없이 저장 안 함, 문자중계에서 선발 출전과 마지막 3분의 1 타석 세기, 외국인 제외, 은퇴 제외, 검사 실패 때 표가 그대로 남기
- [ ] 구현하고 통과를 확인합니다
- [ ] 실제 자료(`C:/tmp/contract_entry/war/verify2.db` + `C:/tmp/forecast_check/verify.db`)로 돌려 설계 9-1, 9-4 와 견줍니다. 다르면 멈추고 까닭을 찾습니다
- [ ] 커밋: `feat(forecast): load, check and store playing-time and WAR forecasts`

### Task 3: 표 등록과 주간 작업

**Files:** 위 표의 등록 파일과 `weekly.yml`, `tests/test_forecast_pipeline.py`, `tests/test_workflow_deps.py`, `dashboard_js/data/table_lineage.json`

- [ ] 실패하는 테스트: 칸이 DDL·schema.sql·schema_types.json·column_descriptions.json 에서 모두 같음, `DERIVED_TABLES` 에 있고 `PIPELINE_TABLES` 에 없음, 단계가 `steps.war.outcome == 'success'` 일 때 돌고 결과 적재보다 앞에 있으며 실패하면 마지막 판정이 빨갛게 끝냄
- [ ] 등록하고 `py -X utf8 scripts/build_lineage.py` 로 계보를 다시 만듭니다
- [ ] 커밋: `feat(forecast): register WAR forecast table and run it weekly`

### Task 4: API

**Files:** Create `src/routes/warforecast.js`, Modify `src/routes/forecast.js`(`isAway` 내보내기), `src/index.js`, `dashboard_js/js/stats/data.js`(`loadWarForecast(base, kind)`), Test `test/warforecast.test.js`, `test/forecast.test.js`(병역 표를 읽는 라우트 목록)

**Interfaces:**
- `GET /stats/war-forecast?kind=bat` → `{ base_season, seasons, kind, players: [{ player_id, name, pos, team, age, base_war, base_vol, note, forecast }] }`
- `forecast` 의 한 해: `{ season, vol, vol_lo, vol_hi, war, lo, hi, chance }` 또는 `{ season, note: '군 복무' }`
- `GET /players/:id/war-forecast` → `{ player_id, base_season, kind, note, forecast, history: [{ season, war }], comps: [] }`, 대상이 아니면 `{ player_id, forecast: [] }`
- `kind` 가 `bat` 이 아니면 400 입니다. `pit` 은 투수 단계에서 더합니다

- [ ] 실패하는 테스트: 목록 모양, 새 팀, '군 복무'인 해에 값이 없음, 병역 낱말이 응답에 없음, 400·404·503
- [ ] 구현하고, 계보를 다시 만들고, 통과를 확인합니다
- [ ] 커밋: `feat(forecast): playing-time and WAR forecast API`

### Task 5: 선수 통계 '타석·WAR' 보기

**Interfaces:** `TeamStats.warForecast = { NOTES, LINE, keys, def, rows, title, helpText }`. 칸 키는 `fw_age, fw_base, fw_1, fw_2, fw_3`. 주소의 `fv=war` 가 이 보기이고, 없으면 wRC+ 입니다.

- [ ] 실패하는 테스트: `fv` 읽기와 쓰기, 처음 정렬 `fw_1`, '군 복무'는 맨 아래, 칸 HTML(`4.1 <small>2.0~6.2</small><small>518타석, 가능성 97%</small>`), `fv` 없는 주소는 지금과 같음
- [ ] 구현하고 통과를 확인합니다
- [ ] 커밋: `feat(stats): playing-time and WAR forecast view`

### Task 6: 선수 분석 카드

**Interfaces:** `PlayerAnalytics.forecast.warView(data)` 가 WAR 응답을 지금 그래프 함수가 받는 모양으로 바꿉니다. `chartSvg(data, width, unit)` 와 `bodyHtml(data, unit)` 는 `unit` 이 없으면 지금과 같습니다.

- [ ] 실패하는 테스트: `unit` 없이 부른 결과가 고치기 전과 같음, WAR 눈금과 0 선, '518타석, 가능성 97%', 한쪽만 있으면 단추가 없음
- [ ] 구현하고 통과를 확인합니다
- [ ] 커밋: `feat(player): playing-time and WAR forecast card`

### Task 7: 전체 확인과 미리보기

- [ ] 전체 테스트를 나눠 함께 돌립니다: `node --test`, `py -X utf8 -m pytest`
- [ ] 로컬에서 새 표를 읽는 미리보기로 표와 카드를 밝은 모드, 다크 모드, 휴대폰 폭으로 차례로 찍어 evan 에게 보여 줍니다
- [ ] 운영 반영은 표 만들기 → push → Worker 배포 → 주간 작업 → Pages 배포 순서이고, 단계마다 허락을 받습니다

### 되돌리기

화면은 직전 Pages 배포로, API 는 직전 Worker 버전으로 되돌립니다. 새 표를 읽는 것은 이번에 더한 API 두 개뿐이라 표는 남겨 두어도 됩니다.
