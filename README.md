# bstats: KBO 경기·투구 기록 통합 DB와 조회 API

KBO 공개 경기 기록을 MySQL 하나로 모으고, 조회 API와 화면으로 제공하는 개인 프로젝트입니다.
DB 구조 설계부터 수집·적재 프로그램, API, 화면, 서버 운영까지 혼자 개발했습니다(2026.01 ~).

| 구분 | 주소 |
|---|---|
| 화면 | https://bstats.pages.dev |
| API | https://kbo-api.bstats-baseball.workers.dev |

자료는 **2026년 10월 20일 경기까지**입니다. 출처의 이용 조건에 맞춰 자동 수집을 멈췄고, 예약 실행도 2026년 12월 13일에 껐습니다. 화면마다 자료 기준일을 표시합니다.

## 데이터 흐름

```mermaid
flowchart LR
  A[공개 경기 기록] --> B[수집·적재<br/>Python<br/>crawler/ · data_collection/]
  B --> C[(MySQL 8.4<br/>Cloud SQL)]
  C --> D[조회 API<br/>Cloudflare Workers<br/>Hyperdrive · src/]
  D --> E[화면<br/>Cloudflare Pages<br/>dashboard_js/]
```

## 데이터 규모

| 항목 | 값 | 기준 |
|---|---|---|
| 투구 단위 기록(play_by_play) | 3,983,367행 | 2026-10-02 대조 |
| 경기(games) | 12,643경기 | 2026-10-02 대조 |
| 선수(players) | 1,760명 | 2026-10-02 대조 |
| 표 | 30개 | 2026-10-02 대조 |

## 주요 작업

- **DB 통합**: 용량 한도(500MB) 때문에 7개로 나눠 담던 DB를 MySQL 하나로 옮겼습니다. 한동안 양쪽에 함께 적재하며 값을 대조했고, 차이가 없는 것을 확인한 뒤 전환했습니다.
- **대조 검증**: 표 30개의 행 수와 12,491경기의 경기별 플레이 수를 모두 대조해 차이 0을 확인했습니다. 칸의 값은 큰 표에서 200행씩 뽑아 비교했습니다. [대조 보고서](docs/mysql-migration/verify-report.md)
- **적재 오류 수정**: 무승부가 공식 기록보다 많은 것을 보고 계산을 추적했습니다. 마지막 플레이의 득점이 빠진 것을 찾아 657경기의 최종 점수를 고치고, 점수 계산에 자동 시험을 붙였습니다.
- **조회 API 약 40개**: 쿼리를 고칠 때는 API 주소 171개의 응답이 전과 같은지 비교했습니다.
- **운영**: AWS EC2(2026.01 ~ 07)에서 운영한 뒤 Cloudflare와 Google Cloud로 옮겼습니다. 일일 백업, 7일 안 시점 복구, 경보 4종, 읽기 전용 계정을 적용했습니다.
- **데이터 흐름 공개**: 출처, 수집 프로그램, 표, API, 화면이 어떻게 이어지는지 보여 주는 계보 화면을 만들었습니다(화면의 데이터 운영 페이지).

## 테스트

| 구분 | 개수 | 실행 |
|---|---|---|
| Python | 887개 | `python -m pytest tests -q` |
| JavaScript | 492개 | `npm test` |

개수는 2026년 12월 18일 기준입니다.

## 폴더

| 폴더 | 내용 |
|---|---|
| `crawler/`, `data_collection/` | 경기 기록 수집과 적재 |
| `migration/` | MySQL 이전, 표 구조, 보정 SQL |
| `src/` | 조회 API (Cloudflare Workers) |
| `dashboard_js/` | 화면 (Cloudflare Pages) |
| `park_factors/` | 파크팩터 계산 |
| `scripts/` | 운영·점검 스크립트 |
| `tests/`, `test/` | Python 테스트, JavaScript 테스트 |
| `docs/` | 설계 문서, 대조 보고서, [표 설명](docs/DATABASE_STRUCTURE.md) |
| `.github/workflows/` | 수집 작업 정의 (예약 실행은 꺼져 있고 손으로만 실행) |
| `archive/` | 초기에 쓰던 점검 스크립트와 안내 문서 ([설명](archive/README.md)) |
