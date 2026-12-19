-- 타자·시즌 PBP 보탬 기록입니다(2026-12-20). data_collection/batter_season_extra.py 가 채웁니다.
-- 선수 분석 타자 Standard·Advanced 표(GET /players/:id/bat_extra)가 읽습니다.
-- 공식 시즌 기록(kbo_official_batter_stats)에 없는 도루·도루 실패·본 공·실책 출루·병살 기회입니다.
CREATE TABLE `batter_season_extra` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `sb` INT NOT NULL,
  `cs` INT NOT NULL,
  `np` INT NOT NULL,
  `pa` INT NOT NULL,
  `roe` INT NOT NULL,
  `gidpo` INT NOT NULL,
  `updated_at` VARCHAR(32),
  PRIMARY KEY (`season`, `player_id`),
  KEY `idx_player` (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `batter_season_extra`;
