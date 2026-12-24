-- futures_season_stats 에 투수의 상대 타자 수(TBF)를 더합니다(2026-12-24).
-- 선수 분석 퓨처스 표의 투수 BB%·K%(GET /players/:id/futures)가 읽습니다.
-- 팀별 시즌 목록에는 이 칸이 없어, 선수별 통산기록 화면에서 한 번 받아 채웠습니다.
-- 다른 칸(ERA·G·IP 등)이 저장된 줄과 같은 시즌에만 넣었고, 값이 없으면 NULL 입니다. 타자 줄은 모두 NULL 입니다.
-- 새 Worker 를 배포하기 전에 먼저 돌립니다(API 가 이 칸을 SELECT 합니다).
ALTER TABLE `futures_season_stats`
  ADD COLUMN `TBF` VARCHAR(16),
  ALGORITHM=INSTANT;

-- 되돌리기(Worker 를 먼저 되돌린 뒤):
-- ALTER TABLE `futures_season_stats` DROP COLUMN `TBF`;
