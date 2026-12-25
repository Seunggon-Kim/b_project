-- 투수 이닝·WAR 3년 예측 표입니다(2026-12-25).
-- 설계: docs/superpowers/specs/2026-12-25-war-forecast-design.md
-- forecast/build_war_forecast.py 가 주간 작업에서 채웁니다.
CREATE TABLE `pitcher_war_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `role` VARCHAR(2) NOT NULL,
  `ip` DOUBLE NOT NULL,
  `ip_lo` DOUBLE NOT NULL,
  `ip_hi` DOUBLE NOT NULL,
  `war` DOUBLE NOT NULL,
  `war_lo` DOUBLE NOT NULL,
  `war_hi` DOUBLE NOT NULL,
  `chance` DOUBLE NOT NULL,
  `m_ridge` DOUBLE NOT NULL,
  `m_similar` DOUBLE NOT NULL,
  `comps` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `pitcher_war_forecast`;
