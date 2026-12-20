# 팀 통계 '샐러리캡' 탭 (2026-12-21)

## 목표

팀 통계 화면에 경쟁균형세(샐러리캡) 탭을 더합니다. KBO가 발표한 구단별 연봉 상위 40명 합계와 시즌별 상한액·하한액을 보여 주고, bstats 선수 표의 연봉으로 같은 합계를 다시 세어 나란히 둡니다. 구단을 고르면 추정에 쓴 선수 명단과 연도별 합계를 봅니다.

## 자료

| 표 | 내용 | 채우는 방법 |
|---|---|---|
| `salary_cap_season` | 시즌별 상한액·하한액(만원), 비고, 출처 | KBO 보도자료 숫자를 사람이 옮김 |
| `salary_cap_team` | 시즌별 구단 상위 40명 합계(만원), 출처 | 같은 보도자료 붙임 표 |
| `players` (기존) | 선수 연봉 칸 | 기존 수집 값(2026-10-18 기준) |

보도자료 4건: 2023-12-20(bdSe=9920), 2024-12-18(bdSe=10338), 2025-12-18(bdSe=11791), 2026-12-15(bdSe=12273). 자동 수집은 없습니다. 숫자만 옮기고 제목·날짜·주소를 출처 칸에 둡니다.

- 2025년 상한은 2024년 제3차 이사회의 20% 증액이고, 2026~2028년은 매년 5% 오릅니다(2025-12-18 보도자료).
- 2027년 하한 60억 6,538만 원은 2026-12-15 보도자료 값입니다.
- 2028년 하한은 발표 전이라 2027년의 105%로 계산했고 `floor_estimated=1`로 표시합니다.

## 추정 규칙

- 국내 선수: `players.salary` 가 원 단위입니다. 1,000만보다 작은 값은 달러로 보고 외국인으로 뺍니다.
- 신인: `draft_year` 앞 두 자리가 시즌 뒤 두 자리와 같으면 뺍니다.
- 남은 선수를 연봉 순으로 40명까지 더합니다.
- 옵션 실지급액, FA 계약금 연평균, 예외 선수 50% 규정은 자료가 없어 넣지 않습니다. 그래서 발표 합계보다 작게 나옵니다(2026년 67~94%).
- 추정은 공식 기록이 있는 가장 최근 시즌(`currentSeason`)에만 붙입니다.

## 바꾼 곳

1. `migration/mysql/salary_cap.sql`: 두 표의 CREATE, 초기 INSERT, 되돌리기 주석. `schema.sql`·`schema_types.json` 에도 반영.
2. `src/routes/salaryCap.js`: `GET /stats/salary_cap`. 모든 시즌의 상한·구단 합계와 최근 시즌 추정(명단 포함)을 한 번에 줍니다. `src/index.js` 에 등록.
3. `dashboard_js/js/team-stats/cap.js`: 막대 그림, 구단 표, 연도별 상한·하한 표, 구단 화면(지표 4개, 명단, 연도별 합계).
4. `dashboard_js/js/team-stats/page.js`·`pages/team-stats.html`: '샐러리캡' 탭, 이 탭에서는 묶음·기간 조절을 숨기고 시즌 목록을 합계가 있는 시즌으로 바꿉니다. 점선 밑줄 설명은 `data-tip` 으로 찾습니다.
5. `database/column_descriptions.json`, `database/lineage_writes.json`(손으로 채우는 표), `dashboard_js/data/table_lineage.json` 재생성.
6. 시험: `test/salarycap.test.js`(라우트·추정), `test/salarycap_view.test.js`(화면 조립·주소).

## 배포 순서

1. 운영 MySQL에 `migration/mysql/salary_cap.sql` 실행.
2. Worker 배포.
3. 화면 배포.

표가 없는 상태에서 Worker를 먼저 배포하면 `/stats/salary_cap` 이 DB 오류를 냅니다. 다른 탭에는 영향이 없습니다.

## 새 시즌 발표가 나오면

`salary_cap_team` 에 10줄, 필요하면 `salary_cap_season` 에 다음 시즌 줄을 INSERT 합니다. 계산값으로 넣은 하한이 발표되면 값을 고치고 `floor_estimated` 를 0으로 바꿉니다.
