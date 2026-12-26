-- 뎁스차트가 읽는 표 두 개입니다(2026-12-26).
-- 설계: docs/superpowers/specs/2026-12-26-depth-chart-design.md
-- forecast/build_depth.py 가 주간 작업에서 채웁니다.
CREATE TABLE `depth_usage_season` (
  `season` SMALLINT NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `pos` TINYINT NOT NULL,
  `n` INT NOT NULL,
  `is_foreign` TINYINT NOT NULL,
  PRIMARY KEY (`season`, `team_id`, `player_id`, `pos`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `foreign_war_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `role` VARCHAR(3) NOT NULL,
  `vol_mix` DOUBLE,
  `war_mix` DOUBLE,
  `vol_dom` DOUBLE NOT NULL,
  `war_dom` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `depth_usage_season`;
-- DROP TABLE `foreign_war_forecast`;
