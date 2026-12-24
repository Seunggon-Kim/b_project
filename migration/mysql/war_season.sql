-- 수비 제외 WAR 표 세 개입니다(2026-12-24). park_factors/build_war.py 가 주간 작업에서 채웁니다.
-- 선수 통계 WAR 칸과 '가치' 보기(GET /stats/war)가 읽습니다. 2008년부터 있습니다.
-- bat·sb_runs·gdp_runs·pos·lg·rep 는 점수, war·war_sp·war_rp 는 승입니다.
CREATE TABLE `batter_war_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `pa` INT NOT NULL,
  `bat` DOUBLE NOT NULL,
  `sb_runs` DOUBLE NOT NULL,
  `gdp_runs` DOUBLE NOT NULL,
  `pos` DOUBLE NOT NULL,
  `lg` DOUBLE NOT NULL,
  `rep` DOUBLE NOT NULL,
  `pf` DOUBLE NOT NULL,
  `war` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pitcher_war_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `ip_sp` DOUBLE NOT NULL,
  `ip_rp` DOUBLE NOT NULL,
  `fipr9` DOUBLE NOT NULL,
  `pf` DOUBLE NOT NULL,
  `gmli` DOUBLE,
  `war_sp` DOUBLE NOT NULL,
  `war_rp` DOUBLE NOT NULL,
  `war` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `war_constants` (
  `season` SMALLINT NOT NULL,
  `games` INT NOT NULL,
  `rpw` DOUBLE NOT NULL,
  `lg_ra9` DOUBLE NOT NULL,
  `fip_const` DOUBLE NOT NULL,
  `run_cs` DOUBLE NOT NULL,
  `run_gdp` DOUBLE NOT NULL,
  `bat_wins` DOUBLE NOT NULL,
  `pit_wins` DOUBLE NOT NULL,
  `pit_corr` DOUBLE NOT NULL,
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `batter_war_season`, `pitcher_war_season`, `war_constants`;
