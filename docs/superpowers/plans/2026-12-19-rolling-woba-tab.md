# 선수 분석 '롤링' 탭 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 선수 분석 Percentile Rankings 카드에 '롤링' 탭을 더해, Baseball Savant 의 Rolling xwOBA 처럼 최근 N타석 wOBA(또는 OPS)가 시즌 동안 어떻게 움직였는지 선 그래프로 보입니다.

**Architecture:** 새 API `GET /players/:id/pa_log?season=` 이 그 타자의 정규시즌 타석 결과를 날짜순 글자 코드로 줍니다(DB 표 변경 없음, `idx_pbp_batter` 사용). 화면 순수 함수(`js/player-analytics/rolling.js`)가 구간 합계를 밀며 값을 셈하고 SVG 로 그립니다.

## 결정 (evan 2026-12-19)

- 값: **wOBA**(기본)·**OPS**. Savant 의 xwOBA 는 타구 속도·발사각이 없어 못 만듭니다. wRC+ 는 시즌 경계·구장 보정이 섞여 넣지 않습니다.
- 구간: **50·100·250타석**(Savant 와 같음), 기본 100.
- 범위: 카드의 **시즌 고르기 안**에서만(시즌을 넘는 구간 없음). 리그 평균선은 그 시즌 값.
- 위치: 타자 Percentile Rankings 카드의 두 번째 탭 '롤링'(프로필 카드가 아님, evan). **투수는 넣지 않습니다**(evan).
- 툴팁: 그 구간 값·구간 끝 타석 날짜·구간 타석 수. 탭 설명에 정의·계산식.

## 정의

- 타석 결과 분류는 선수 분석 '시즌별 구종 추이'(`src/routes/pitchTrend.js`)와 같은 목록입니다.
- 글자 코드: `1` 1루타 · `2` 2루타 · `3` 3루타 · `H` 홈런 · `B` 볼넷(고의4구 포함) · `P` 몸에 맞는 볼 · `F` 희생플라이 · `O` 그 밖의 타수(삼진·범타·실책·야수선택 등) · `X` 타수도 wOBA 분모도 아닌 타석(희생번트·타격방해).
- wOBA = (wBB·B + wHBP·P + w1B·1 + w2B·2 + w3B·3 + wHR·H) ÷ (AB + B + F + P), AB = 1·2·3·H·O. 가중치는 `kbo_woba_weights_by_season`(선수 통계와 같음). 리그 평균선 = 그 시즌 표의 `OBP`(이 사이트 wOBA 는 리그 wOBA 를 리그 OBP 에 맞춤).
- OPS = OBP + SLG, OBP = (H + B + P) ÷ (AB + B + P + F), SLG = 루타 ÷ AB. 리그 평균선은 그 시즌 리그 타자 기록 합(화면이 이미 받는 `/stats/batters`)으로 셉니다.
- 점은 구간이 처음 N타석을 채운 뒤부터 그립니다(Savant 와 같음). 타석이 N 보다 적으면 "N타석이 안 됩니다" 안내.

## Global Constraints

- 정규시즌만(경기 ID 규칙, 구종 집계와 같음). PBP 는 2008년부터.
- 화면 글은 `습니다/합니다` 체, 이모지 없음, 출처 이름은 '네이버 스포츠'. 사이트 글꼴 그대로. 새 worktree 는 `npm ci`(junction 금지).
- push·Worker·Pages 배포는 건마다 evan 허락. Worker 배포 뒤 몇 분 기다린 뒤 확인.

## 파일 지도

| 파일 | 할 일 |
|---|---|
| `src/routes/palog.js` (새로), `src/index.js`, `test/palog.test.js` | `GET /players/:id/pa_log`(타자만) |
| `dashboard_js/js/player-analytics/rolling.js` (새로), `test/rolling.test.js` | 코드 → 합계, 밀기, wOBA·OPS, 리그 평균, SVG |
| `dashboard_js/js/api.js` | `getPaLog(id, season, role)` |
| `dashboard_js/pages/player-analytics.html`, `dashboard_js/css/player-analytics.css` | 카드 탭(Percentile Rankings·롤링), 고르기, 그래프 |
| `database/lineage_writes.json` 등 | 계보가 새 주소를 화면이 쓰는지 봄(`py scripts/build_lineage.py`) |

---

### Task 1: API `GET /players/:id/pa_log`

- 인자: `season`(네 자리, 필수). 그 밖은 400.
- 질의: `SELECT game_date, pa_result FROM play_by_play WHERE batter_ID = ? AND game_date >= ? AND game_date < ? AND <정규시즌> AND pa_result IS NOT NULL AND pa_result <> '' ORDER BY pbp_id`
- 응답: `{ player_id, season, days: [[0, 20260412], …], codes: "1OOKB…" }` (`dates` 는 경기 날짜가 바뀌는 자리만 `[타석 순번, 날짜]` 쌍으로 줄여 응답을 작게). 코드는 Worker 가 위 정의로 바꿈. 분류 목록은 pitchTrend.js 와 글자 그대로 같아야 하고 시험이 pitchTrend.js 를 읽어 대조(파이썬 집계 시험과 같은 방식, 파일 분리는 하지 않음). 삼진은 `K`(타수)로 따로 둠.
- 캐시: 기본(엣지 1시간).
- 시험: 코드 바꾸기(모든 분류), 날짜 줄이기, 400, 빈 시즌, 질의가 정규시즌·선수 칸을 쓰는지.

### Task 2: 화면 순수 함수 `rolling.js`

- `series(codes, dates, w, opt{ window, metric })` → `[{ i, date, value, n }]` (구간 합계를 한 칸씩 밀어 O(N)).
- `leagueLine(metric, weightsRow, leagueBatters)`.
- `chartSvg(points, line, opt)` → 작은 선 그래프(카드 폭 약 400px, 높이 220px, 가로축 월 눈금, 세로축 .200~.500 또는 자료 범위, 리그 평균 점선, 점마다 `data-tip`).
- 시험: wOBA·OPS 값(손 계산 대조), 구간 시작 전 점 없음, 고의4구·희생번트·희생플라이 처리, 리그 평균, 같은 값으로 그린 SVG 좌표.

### Task 3: 카드 탭과 연결

- 카드 머리: `[Percentile Rankings] [롤링]` 탭 버튼 + 시즌 고르기(두 탭 공용). 탭은 주소에 남기지 않고 페이지 안에서만(새로 고침하면 Percentile).
- 롤링 탭 본문: 구간(50·100·250) · 값(wOBA·OPS) 고르기, 그래프, 한 줄 설명(정의·계산식·기준).
- 미리보기: 로컬 Worker(새 주소) + 화면 사본으로 김도영(52605) 2024·2026 PNG.

### Task 4: 운영 반영 (건마다 허락)

push → Worker 배포(되돌리기 버전 노트) → 몇 분 뒤 확인 → Pages 배포 → 운영 PNG.

## 되돌리기

Pages·Worker 이전 배포로. DB 는 바꾸지 않습니다.
