-- 롤링 순위표입니다(2026-12-20). data_collection/rolling_leaderboard.py 가 채웁니다.
-- 선수 통계 '롤링' 묶음(Savant Rolling Windows 모양, GET /stats/rolling)이 읽습니다.
-- 선수마다 정규시즌 타석을 순서대로 놓고 시즌 마지막 N타석(투수는 마지막 N타자)과 시즌 전체 값을 둡니다.
-- 타석이 N 보다 적은 선수는 그 구간 줄이 없습니다.
CREATE TABLE `rolling_leaderboard` (
  `season` SMALLINT NOT NULL,
  `role` CHAR(1) NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `win` SMALLINT NOT NULL,
  `woba` DOUBLE,
  `ba` DOUBLE,
  `slg` DOUBLE,
  `s_pa` INT NOT NULL,
  `s_woba` DOUBLE,
  `s_ba` DOUBLE,
  `s_slg` DOUBLE,
  `last_date` INT,
  `updated_at` VARCHAR(32),
  PRIMARY KEY (`season`, `role`, `win`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `rolling_leaderboard`;
