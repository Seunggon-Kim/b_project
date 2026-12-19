# 선수 통계 '구종' 묶음 Savant 스타일 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 선수 통계 투구 탭 '구종' 묶음을 Baseball Savant 의 두 리더보드처럼 바꿉니다. ① **구종별 성적**(Pitch Arsenal Stats: 한 줄 = 투수 × 구종) ② **구종 구성**(Pitch Arsenals: 한 줄 = 투수, 구종마다 한 칸, 리그 평균 대비 빨강·파랑).

**Architecture:** 집계 표 `pitch_arsenal_season` 에 타석 결과·스윙·2스트라이크·구종 가치 칸을 더해(운영 ALTER + 11시즌 재계산) API `/stats/pitch_arsenal` 이 함께 내보냅니다. 화면은 '구종' 묶음에 **보기** 고르기를 두고 두 보기를 그립니다. 표 그리기는 `js/stats/table.js` 에 선택 항목(묶음 머리글·구종 배지·정렬 칸 농도·칸 칠하기·사진/로고)을 더해 씁니다.

**Tech Stack:** Python(`data_collection/pitch_arsenal_season.py`), Cloud SQL MySQL 8.4, Cloudflare Worker(`src/routes/pitcharsenal.js`), 정적 화면(`dashboard_js/js/stats/*`, `js/player-stats/page.js`).

## 결정 (evan 2026-12-19)

1. Savant 의 Statcast 묶음(xBA·xSLG·xwOBA·Hard Hit%)은 타구 속도·발사각이 없어 만들 수 없습니다. 그 자리에 **추적 묶음**(km/h·수직·수평·VAA·릴리스 높이·좌우)을 둡니다.
2. '구종' 묶음에 보기 두 개(구종별 성적·구종 구성). 지금의 '요약/구종 고르기'는 없어지고, 구종 고르기는 구종별 성적의 **구종 거르기**가 됩니다.
3. 선수 사진(`/photo/:id`)·팀 로고(`/logo/:code`)를 이름 앞에 넣습니다.
- 회전수(Savant 의 Average Spin)는 데이터에 없어 구종 구성의 값 고르기는 **구사율·구속·수직·수평·VAA**(VAA 는 포심·싱커만)입니다.

## 확인된 사실

- Savant 구종별 성적 칸(CSV 머리글): `run_value_per_100, run_value, pitches, pitch_usage, pa, ba, slg, woba, whiff_percent, k_percent, put_away, est_ba, est_slg, est_woba, hard_hit_percent`. 고르기: 구종(FF·CH·CU·FC·KN·SC·SI·SL·SV·FS·ST·전체), 팀, 연도, 최소 PA(1~600), 최소 투구 수(Qualified·1·10·50·100·200·300·500·750). Qualified = 팀 경기당 그 구종 2.5구. 머리글 위 묶음 줄(Usage·Standard·Statcast), 구종 배지(색 칸), 정렬한 칸을 빨간 농도로 칠함. "Run Value and Whiff % are defined on a per pitch basis, all other stats are on a per PA basis."
- Savant 구종 구성: 한 줄 = 투수, 칸 = 4-Seamer·Sinker·Cutter·Slider·Changeup·Curve·Splitter·Sweeper·Slurve, 값 고르기 Percentage·Average Spin, 투수 손(전체·RHP·LHP), 최소(Qualified·100~3000). 칸을 그 구종 리그 평균보다 높으면 빨강·낮으면 파랑, 안 던진 구종은 빈칸. 참고 캡처: 바탕화면 `bstats_savant_참고_20261219/`.
- 타석 결과 정의는 선수 분석 '시즌별 구종 추이'(`src/routes/pitchTrend.js` 의 B1·BB·SO·HBP·SF·SAC·CI·HIT·SWING·WHIFF 목록)와 **똑같이** 맞춥니다. wOBA 는 화면이 이미 받는 `kbo_woba_weights_by_season` 으로 계산합니다(선수 분석 표와 같은 식).
- 구종 가치는 `pitch_run_value(season, pitcher_ID, pitch_type 원천 이름, stands, n, rv)` 를 구종 코드로 묶어 더합니다(선수 분석 '구종별 Run Value' 와 같은 값).
- 팀 로고 표 `team_logos`: 코드↔이름 HH 한화·HT KIA·KT·LG·LT 롯데·NC·OB 두산·SK SSG·SS 삼성·WO 키움. 옛 이름(넥센·SK 등)은 지금 구단 로고로 잇습니다.

## Global Constraints

- 운영 MySQL ALTER·11시즌 재계산·push·Worker·Pages 배포는 **건마다 evan 허락**. Worker 배포 뒤 **몇 분 기다린 뒤** 확인(옛 버전 404 엣지 캐시).
- 새 worktree 에는 node_modules junction 을 만들지 않고 `npm ci` 를 씁니다(2026-12-19 사고).
- 화면 글은 `습니다/합니다` 체, 이모지 없음, 출처 이름(야구공작소) 쓰지 않음, 사이트 글꼴 그대로. 툴팁에 정의·계산식.
- Savant 와 같은 영어 약어 머리글(RV/100·PA·BA·SLG·wOBA·Whiff%·K%·PutAway%)은 그대로 쓰고 툴팁에 한국어 설명.

## 화면 설계

'구종' 묶음 고르기 줄: **보기**(구종별 성적 | 구종 구성) · 보기별 고르기 · 기존 시즌·팀·최소(이닝).

**구종별 성적** (기본 정렬 Run Value 내림차순)

| 묶음 | 칸 |
|---|---|
| (앞) | 순위 · 사진+이름 · 팀 로고 · 구종 배지 |
| 가치 | RV/100 · Run Value |
| 사용 | 투구 수 · % |
| 결과 | PA · BA · SLG · wOBA · Whiff% · K% · PutAway% |
| 추적 | km/h · 수직 · 수평 · VAA(포심·싱커만) · 릴리스 높이 · 좌우 |

고르기: 구종(전체·포심·싱커·커터·슬라이더·스위퍼·커브·체인지업·스플리터·너클볼·슬러브), 최소 투구 수(Qualified·1·10·50·100·200·300·500), 최소 PA(1·10·25·50·100·150·200). Qualified = 그 투수 소속팀 경기 수 × 2.5(팀 경기 수를 모르면 그 시즌 공통 규정 경기 수). 정렬한 칸은 위에서부터 빨간 농도(Savant 처럼, 낮을수록 좋은 칸 BA·SLG·wOBA 는 오름차순이 좋은 쪽).

**구종 구성** (기본 정렬 포심 칸 내림차순)

칸: 순위 · 사진+이름 · 팀 로고 · 손 · 투구 수 · 포심 · 싱커 · 커터 · 슬라이더 · 스위퍼 · 커브 · 체인지업 · 스플리터 (너클볼·슬러브는 그 시즌 던진 투수가 있을 때만). 값 고르기: 구사율(%) · 구속(km/h) · 수직(cm) · 수평(cm) · VAA(포심·싱커 칸만). 투수 손(전체·우투·좌투). 칸 칠하기: 그 구종 리그 평균(추적 공 가중)과의 차이를 리그 표준편차로 나눠 -2~+2 를 파랑~빨강으로, 안 던진 구종·50구 미만 값은 빈칸. 구사율은 평균 대비가 뜻이 약해 Savant 처럼 값 크기(0~100%)로 칠합니다.

주소: `view=stats|arsenal`(기본 stats), `pt`(구종 거르기), `mp`(최소 투구 수, q·숫자), `mpa`(최소 PA), `val=pct|kmh|ivb|hb|vaa`, `hand=R|L`.

## 파일 지도

| 파일 | 할 일 |
|---|---|
| `migration/mysql/pitch_arsenal_season_v2.sql` (새로) | ALTER ADD COLUMN 17개·되돌리기 |
| `migration/mysql/schema.sql`, `schema_types.json`, `database/column_descriptions.json` | 새 칸 |
| `data_collection/pitch_arsenal_season.py`, `tests/test_pitch_arsenal_season.py` | 결과·스윙·2스트라이크 셈, 구종 가치 붙이기, 정의가 pitchTrend.js 와 같은지 시험 |
| `src/routes/pitcharsenal.js`, `test/pitcharsenal.test.js` | cols 에 새 칸 |
| `dashboard_js/js/stats/arsenal.js` (새로) | 두 보기의 순수 함수(줄 만들기·거르기·Qualified·칠하기 값·리그 평균) |
| `dashboard_js/js/stats/table.js` | 선택 항목: 묶음 머리글, 이름 앞 사진, 팀 로고, 구종 배지, 정렬 칸 농도, 칸 칠하기 |
| `dashboard_js/js/stats/columns.js` | 두 보기 칸 정의(`PITCH_STATS`·`PITCH_ARSENAL`)로 바꿈(옛 요약/pt 칸 정리) |
| `dashboard_js/js/player-stats/page.js`, `pages/player-stats.html`, `css/team-stats.css` | 보기·고르기·주소·정렬·안내 |
| `test/stats_arsenal_views.test.js` (새로), `test/stats_pitch_group.test.js` | 순수 함수·주소 시험 |

---

### Task 1: 집계 표에 결과 칸 더하기 (Python)

새 칸(모두 INT, 구종 가치는 DOUBLE): `pa, ab, h, b1, b2, b3, hr, bb, hbp, sf, so, pd_n, sw, wh, ts_n, ts_so, rv, rv_n`.
- 타석 칸은 그 구종 공으로 **끝난** 타석(pa_result 있음)만, 정의는 pitchTrend.js 목록 그대로.
- `pd_n`·`sw`·`wh`: 선구 셈(Whiff% = wh ÷ sw). `ts_n`·`ts_so`: 던지기 전 2스트라이크 공 수와 그중 삼진(PutAway%).
- `rv`·`rv_n`: 같은 시즌 `pitch_run_value` 를 (투수, 코드)로 더함(L·R 합).
- 시험: 목록이 pitchTrend.js 와 글자 그대로 같은지(JS 파일을 읽어 대조), 작은 PBP 로 PA·AB·H·PutAway 값, rv 합.
- 빅쿼리 검산: 곽빈 2024 포심 PA·BA·SLG·Whiff%·PutAway% 가 선수 분석 '구종별 Run Value' 표와 같은지.

### Task 2: API cols

`ARSENAL_SEASON_COLS` 끝에 새 칸 18개. 시험의 열 목록 갱신. 응답 크기(2024 약 1,245줄) 확인.

### Task 3: 화면 순수 함수 `js/stats/arsenal.js`

- `statsRows(arsenal, pitchers, refs, opt)`: 투수 × 구종 줄(이름·팀·id·손·코드·값). RV/100 = rv ÷ rv_n × 100, BA = h ÷ ab, SLG, wOBA(가중치), Whiff%, K% = so ÷ pa, PutAway% = ts_so ÷ ts_n, % = n ÷ 그 투수 전체, 추적 값은 50구 기준.
- `qualified(row, teamGames)`: n ≥ 2.5 × teamGames.
- `arsenalRows(arsenal, pitchers, val)` + `leagueStats(arsenal)`(구종별 평균·표준편차, 추적 공 가중) + `heat(v, mean, sd)` → -1~1.
- 시험: 위 계산, Qualified, 칠하기 값의 부호·자르기, 빈칸.

### Task 4: 표 그리기 확장 `table.js`

`renderTable(opt)` 에 선택 항목: `groups`(묶음 머리글 줄), `photo`(이름 앞 28px 원형 사진, `/photo/:id`, 없으면 숨김), `logo`(팀 이름 → 코드 표, `/logo/:code` 20px), `badge`(구종 배지 칸: movement.js 색, 글자색 대비), `shadeSorted`(정렬 칸 위 → 아래 빨간 농도), `heat`(칸마다 -1~1 → 파랑~빨강 배경). 기존 표는 바뀌지 않음(선택 항목이 없으면 그대로). 시험: 선택 항목이 없을 때 HTML 이 전과 같음.

### Task 5: 페이지 연결

보기·고르기(구종·최소 투구 수·최소 PA / 값·손), 주소, 기본 정렬, 쪽 넘기기(줄 = 투수×구종), 안내(Statcast 칸이 없는 까닭, Qualified 정의, 2016 절반 추적, RV 정의). 미리보기는 운영 DB 를 건드리기 전에 빅쿼리로 만든 새 칸 JSON 으로 찍어 바탕화면 폴더에 둡니다.

### Task 6: 운영 반영 (건마다 허락)

1. 운영 MySQL ALTER(migrator, ADD COLUMN 은 INSTANT).
2. 2016~2026 재계산(loader, 시즌당 수 초~20초).
3. push → Worker 배포(되돌리기 버전 노트) → 몇 분 뒤 확인 → Pages 배포 → 운영 화면 PNG.

## 되돌리기

Pages·Worker 이전 배포로. 새 칸은 두어도 옛 코드에 해가 없음(지울 때 `ALTER TABLE pitch_arsenal_season DROP COLUMN …`).
