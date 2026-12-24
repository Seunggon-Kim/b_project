# 선수 분석 Standard 표의 퓨처스(2군) 보기 설계

작성 2026-12-24. evan 이 화면에서 설계를 승인했습니다.

## 1. 목적

선수 분석에서 1군 기록 옆에 그 선수의 2군 시즌 기록을 볼 수 있게 합니다. 모양은 Baseball Savant
선수 페이지의 마이너리그 Standard 표를 따릅니다(시즌별 줄, 맨 아래 통산 줄).

## 2. 정한 것

| 항목 | 결정 |
|---|---|
| 고르는 곳 | Standard 표 제목 오른쪽의 'KBO / 퓨처스' 단추 |
| 퓨처스를 고르면 남는 것 | 선수 머리 줄, 한눈에 보기, 프로필, 무브먼트(투수) 또는 Percentile Rankings(타자), 퓨처스 표. 위 카드의 내용은 1군 그대로 |
| 감추는 것 | Advanced 를 포함해 Standard 아래의 1군 구역 전부. KBO 를 누르면 다시 나옴 |
| 대상 | 1군 기록이 있는 투수·타자. 포지션이 투수면 투수 기록, 아니면 타자 기록 |
| 2군 기록이 없는 선수 | 단추를 보이지 않음 |
| 다른 선수를 열면 | KBO 로 돌아감 |
| 못 불러왔을 때 | 단추는 보이고, 퓨처스 자리에 오류 문구. 1군 화면은 그대로 |

2군 기록만 있는 선수는 `players` 표에 없어 선수 분석에서 열리지 않습니다. 이번 범위가 아닙니다.

## 3. 칸

- 투수: Season, Team, Age, W, L, ERA, G, SV, HLD, IP, TBF, H, R, ER, HR, BB, HBP, SO, BB%, K%, BB/9, K/9, WHIP
- 타자: Season, Team, Age, G, PA, AB, R, H, 2B, 3B, HR, RBI, SB, BB, HBP, SO, BB%, K%, AVG, OBP, SLG, OPS

자료에 없는 것은 만들지 않습니다.

- 선발 등판(GS)이 없습니다.
- 투수 BB%·K% 는 상대 타자 수(TBF)로 나눕니다. TBF 는 `migration/mysql/futures_tbf.sql` 로 더한 칸이고, 선수별 통산기록에서 받아 채웠습니다.
  TBF 가 빈 시즌은 BB%·K% 도 `-` 입니다. IP·H·BB·HBP 로 추정하면 실제보다 TBF 가 약 3% 크고 K% 가 평균 0.5%p 낮아
  (시즌 1,099줄로 비교) 추정값은 쓰지 않습니다. 한 시즌이라도 비면 통산도 비웁니다.
- 한 선수는 한 해에 한 줄입니다. 2019년 경찰 야구단에서 전역한 선수만 경찰과 원소속팀 두 줄입니다
  (`migration/mysql/futures_team_key.sql`). 다른 해에 팀을 옮긴 선수는 기록실이 한 줄로 합쳐 줍니다.
  2019년 경찰 줄에는 TBF 가 없습니다.
- 희생플라이가 없어 타자 통산의 OBP·OPS 는 '-' 입니다. 시즌별 값은 원래 기록을 씁니다.

통산은 개수를 더하고, ERA·WHIP·AVG·SLG 는 더한 값으로 다시 계산합니다. 이닝은 아웃 수로 바꿔 더합니다.

## 4. 구성

- `src/routes/futuresSeasons.js`: `GET /players/:id/futures` → `{ player_id, batter: [...], pitcher: [...] }`.
  `futures_season_stats` 를 읽기만 합니다. 없는 선수 404, DB 오류 503(캐시 안 함).
- `dashboard_js/js/player-analytics/futtables.js`: 응답을 줄과 통산으로 바꾸고 표 HTML 을 만드는 순수 함수.
- `player-analytics.html`: 단추와 보이기·감추기. 카드 줄에 `pa-futures` 클래스를 붙여 CSS 로 감춥니다.
  1군 구역은 늦게 도착한 응답이 `hidden` 을 풀기도 하므로 구역마다 감추지 않습니다.

기존 `/futures/*` 다섯 경로는 410 그대로 둡니다. KBO 사이트를 그때그때 읽던 경로이고, 새 경로는 저장된 표만 읽습니다.

## 5. 확인

- 테스트: 응답 모양·404·503, 이닝 합산, 통산 계산, 빈 값, 칸 목록
- 화면: 투수·타자·기록 없는 선수, 밝은·다크 모드, 휴대폰 폭. 배포 전에 evan 에게 미리보기
- 배포 순서: Worker 먼저, 그다음 Pages. 각각 허락을 받습니다
