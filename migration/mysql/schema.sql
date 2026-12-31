CREATE TABLE `franchises` (
  `franchise_id` VARCHAR(16) NOT NULL,
  `current_name` VARCHAR(16),
  `first_season` INT NOT NULL,
  `last_season` INT,
  `note` VARCHAR(128),
  PRIMARY KEY (`franchise_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `futures_games` (
  `game_id` VARCHAR(32) NOT NULL,
  `game_date` DATE NOT NULL,
  `game_time` VARCHAR(16),
  `season` INT NOT NULL,
  `series_id` INT DEFAULT 0,
  `away_code` VARCHAR(16) NOT NULL,
  `home_code` VARCHAR(16) NOT NULL,
  `away_name` VARCHAR(16) NOT NULL,
  `home_name` VARCHAR(16) NOT NULL,
  `away_score` INT,
  `home_score` INT,
  `stadium` VARCHAR(16),
  `status` VARCHAR(32),
  `updated_at` VARCHAR(64),
  PRIMARY KEY (`game_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `futures_season_stats` (
  `player_id` INT UNSIGNED NOT NULL,
  `season` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `player_name` VARCHAR(16),
  `team` VARCHAR(16) NOT NULL,
  `AVG` VARCHAR(16),
  `G` VARCHAR(16),
  `PA` VARCHAR(16),
  `AB` VARCHAR(16),
  `R` VARCHAR(16),
  `H` VARCHAR(16),
  `double_hit` VARCHAR(16),
  `triple_hit` VARCHAR(16),
  `HR` VARCHAR(16),
  `RBI` VARCHAR(16),
  `SB` VARCHAR(16),
  `BB` VARCHAR(16),
  `HBP` VARCHAR(16),
  `SO` VARCHAR(16),
  `SLG` VARCHAR(16),
  `OBP` VARCHAR(16),
  `ERA` VARCHAR(16),
  `W` VARCHAR(16),
  `L` VARCHAR(16),
  `SV` VARCHAR(16),
  `HLD` VARCHAR(16),
  `WPCT` VARCHAR(16),
  `IP` VARCHAR(16),
  `ER` VARCHAR(16),
  `TBF` VARCHAR(16),
  PRIMARY KEY (`player_id`, `season`, `kind`, `team`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `futures_teams` (
  `code` VARCHAR(16) NOT NULL,
  `kbo_name` VARCHAR(16) NOT NULL,
  `display_name` VARCHAR(16) NOT NULL,
  `emblem_code` VARCHAR(16),
  `division` VARCHAR(16),
  `team_type` VARCHAR(32),
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `games` (
  `game_id` VARCHAR(64) NOT NULL,
  `game_date` INT NOT NULL,
  `season` INT NOT NULL,
  `game_type` VARCHAR(16) DEFAULT '정규시즌',
  `home_team_id` VARCHAR(16) NOT NULL,
  `away_team_id` VARCHAR(16) NOT NULL,
  `home_score` INT,
  `away_score` INT,
  `stadium` VARCHAR(16),
  `attendance` INT,
  `game_time_minutes` INT,
  `weather` VARCHAR(16),
  `temperature` DOUBLE,
  PRIMARY KEY (`game_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_official_batter_stats` (
  `player_id` INT UNSIGNED NOT NULL,
  `season` INT NOT NULL,
  `player_name` VARCHAR(16),
  `player_team` VARCHAR(16),
  `batting_average` DOUBLE,
  `games` INT,
  `plate_appearance` INT,
  `at_bat` INT,
  `run` INT,
  `single` INT,
  `double` INT,
  `triple` INT,
  `home_run` INT,
  `total_bases` INT,
  `run_batted_in` INT,
  `sacrifice_bunts` INT,
  `sacrifice_fly` INT,
  `base_on_balls` INT,
  `intentional_base_on_balls` INT,
  `hit_by_pitch` INT,
  `strikeout` INT,
  `ground_into_double_play` INT,
  `slugging_percentage` DOUBLE,
  `on_base_percentage` DOUBLE,
  `on_base_plus_slugging` DOUBLE,
  `multi_hits` INT,
  `runners_in_scoring_position` DOUBLE,
  `pinch_hit_batting_average` DOUBLE,
  `extra_base_hits` INT,
  `ground_outs` INT,
  `air_outs` INT,
  `go_ao` VARCHAR(16),
  `gw_rbi` INT,
  `strikeout_per_pa` DOUBLE,
  `base_on_balls_per_pa` DOUBLE,
  `bb_k` VARCHAR(16),
  `p_pa` DOUBLE,
  `isop` DOUBLE,
  `extended_runs` DOUBLE,
  `gross_production_average` DOUBLE,
  `created_at` DATETIME,
  `updated_at` DATETIME,
  PRIMARY KEY (`player_id`, `season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_official_pitcher_stats` (
  `player_id` INT UNSIGNED NOT NULL,
  `season` INT NOT NULL,
  `player_name` VARCHAR(16),
  `player_team` VARCHAR(16),
  `earned_run_average` DOUBLE,
  `games` INT,
  `wins` INT,
  `losses` INT,
  `save` INT,
  `hold` INT,
  `winning_percentage` DOUBLE,
  `innings_pitched` VARCHAR(16),
  `hits` INT,
  `home_run` INT,
  `base_on_balls` INT,
  `hit_by_pitch` INT,
  `strikeout` INT,
  `run` INT,
  `earned_run` INT,
  `walks_plus_hits_per_inning_pitched` DOUBLE,
  `complete_game` INT,
  `shutout` INT,
  `quality_start` INT,
  `blown_save` INT,
  `total_batters_faced` INT,
  `number_of_pitchers` INT,
  `batting_average` DOUBLE,
  `double` INT,
  `triple` INT,
  `sacrifice_bunts` INT,
  `sacrifice_fly` INT,
  `intentional_base_on_balls` INT,
  `wild_pitch` INT,
  `balk` INT,
  `games_started` INT,
  `wins_game_started` INT,
  `wins_game_relieved` INT,
  `games_finished` INT,
  `save_opportunity` INT,
  `total_saves` INT,
  `ground_into_double_play` INT,
  `ground_outs` INT,
  `air_outs` INT,
  `go_ao` VARCHAR(16),
  `batting_average_on_balls_in_play` DOUBLE,
  `p_g` DOUBLE,
  `p_ip` DOUBLE,
  `k_9` DOUBLE,
  `bb_9` DOUBLE,
  `strikeout_per_pa` DOUBLE,
  `base_on_balls_per_pa` DOUBLE,
  `k_bb` VARCHAR(16),
  `on_base_percentage` DOUBLE,
  `slugging_percentage` DOUBLE,
  `on_base_plus_slugging` DOUBLE,
  `created_at` DATETIME,
  `updated_at` DATETIME,
  PRIMARY KEY (`player_id`, `season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_roster` (
  `team` VARCHAR(16) NOT NULL,
  `name` VARCHAR(16) NOT NULL,
  `back_number` VARCHAR(16) NOT NULL,
  `role` VARCHAR(16) NOT NULL,
  `player_id` INT UNSIGNED,
  `as_of` DATE NOT NULL,
  `league` VARCHAR(16) NOT NULL DEFAULT '1군',
  PRIMARY KEY (`team`, `name`, `back_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_roster_moves` (
  `move_date` DATE NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `team` VARCHAR(16) NOT NULL,
  `name` VARCHAR(16) NOT NULL,
  `position` VARCHAR(16),
  `player_id` INT UNSIGNED,
  PRIMARY KEY (`move_date`, `kind`, `team`, `name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_run_values_by_season` (
  `season` INT NOT NULL,
  `event_type` VARCHAR(32) NOT NULL,
  `rv_mean` DOUBLE,
  `n_obs` INT,
  PRIMARY KEY (`season`, `event_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `kbo_woba_weights_by_season` (
  `season` INT NOT NULL AUTO_INCREMENT,
  `PA` DOUBLE,
  `AB` DOUBLE,
  `H` DOUBLE,
  `BB` DOUBLE,
  `HBP` DOUBLE,
  `SF` DOUBLE,
  `OBP` DOUBLE,
  `raw_RV_1B` DOUBLE,
  `raw_RV_2B` DOUBLE,
  `raw_RV_3B` DOUBLE,
  `raw_RV_HR` DOUBLE,
  `raw_RV_uBB` DOUBLE,
  `raw_RV_HBP` DOUBLE,
  `avg_out_RV` DOUBLE,
  `raw_lg_wOBA` DOUBLE,
  `wOBA_scale` DOUBLE,
  `fg_w1B` DOUBLE,
  `fg_w2B` DOUBLE,
  `fg_w3B` DOUBLE,
  `fg_wHR` DOUBLE,
  `fg_wBB` DOUBLE,
  `fg_wHBP` DOUBLE,
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `korean_series_champion` (
  `season` INT NOT NULL AUTO_INCREMENT,
  `team_name` VARCHAR(16) NOT NULL,
  `note` VARCHAR(64) NOT NULL DEFAULT '',
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `meta_backfill` (
  `name` VARCHAR(32) NOT NULL,
  `last_date` INT NOT NULL,
  `rows_loaded` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `meta_job_runs` (
  `job` VARCHAR(32) NOT NULL,
  `last_run_at` VARCHAR(32) NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `note` VARCHAR(128),
  `duration_sec` INT,
  PRIMARY KEY (`job`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `meta_table_counts` (
  `name` VARCHAR(64) NOT NULL,
  `n` INT NOT NULL,
  `updated_at` DATETIME NOT NULL,
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `meta_bq_tables` (
  `name` VARCHAR(64) NOT NULL,
  `bq_rows` BIGINT,
  `bq_bytes` BIGINT,
  `last_ok_at` DATETIME,
  `last_try_at` DATETIME NOT NULL,
  `status` VARCHAR(8) NOT NULL,
  `error` VARCHAR(300),
  PRIMARY KEY (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `play_by_play` (
  `pbp_id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `pitch_type` VARCHAR(16),
  `pitcher` VARCHAR(16),
  `batter` VARCHAR(16),
  `pitcher_ID` INT UNSIGNED,
  `batter_ID` INT,
  `speed` DOUBLE,
  `pitch_result` VARCHAR(32),
  `pa_result` VARCHAR(32),
  `pa_result_detail` VARCHAR(32),
  `description` VARCHAR(1024),
  `balls` INT,
  `strikes` INT,
  `outs` INT,
  `inning` INT,
  `inning_topbot` VARCHAR(16),
  `score_away` INT,
  `score_home` INT,
  `outs_on_play` INT,
  `runs_scored` INT,
  `stands` VARCHAR(16),
  `throws` VARCHAR(16),
  `on_1b` VARCHAR(16),
  `on_2b` VARCHAR(16),
  `on_3b` VARCHAR(16),
  `pos_1` VARCHAR(16),
  `pos_2` VARCHAR(16),
  `pos_3` VARCHAR(16),
  `pos_4` VARCHAR(16),
  `pos_5` VARCHAR(16),
  `pos_6` VARCHAR(16),
  `pos_7` VARCHAR(16),
  `pos_8` VARCHAR(16),
  `pos_9` VARCHAR(16),
  `on_1b_id` INT UNSIGNED,
  `on_2b_id` INT UNSIGNED,
  `on_3b_id` INT UNSIGNED,
  `pos_1_id` INT UNSIGNED,
  `pos_2_id` INT UNSIGNED,
  `pos_3_id` INT UNSIGNED,
  `pos_4_id` INT UNSIGNED,
  `pos_5_id` INT UNSIGNED,
  `pos_6_id` INT UNSIGNED,
  `pos_7_id` INT UNSIGNED,
  `pos_8_id` INT UNSIGNED,
  `pos_9_id` INT UNSIGNED,
  `px` DOUBLE,
  `pz` DOUBLE,
  `pfx_x` DOUBLE,
  `pfx_z` DOUBLE,
  `pfx_x_raw` DOUBLE,
  `pfx_z_raw` DOUBLE,
  `x0` DOUBLE,
  `z0` DOUBLE,
  `sz_top` DOUBLE,
  `sz_bot` DOUBLE,
  `y0` DOUBLE,
  `vx0` DOUBLE,
  `vy0` DOUBLE,
  `vz0` DOUBLE,
  `ax` DOUBLE,
  `ay` DOUBLE,
  `az` DOUBLE,
  -- VAA(수직 진입각, 도). MySQL 이 계산하는 칸입니다(migration/mysql/pbp_vaa.sql).
  `vaa` DOUBLE GENERATED ALWAYS AS (
      CASE WHEN `y0` IS NOT NULL AND `vy0` < 0 AND `vz0` IS NOT NULL
            AND `ay` IS NOT NULL AND `ay` <> 0 AND `az` IS NOT NULL
            AND `vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0) > 0
      THEN ROUND(-DEGREES(ATAN(
             (`vz0` + `az` * ((-SQRT(`vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0))) - `vy0`) / `ay`)
             / (-SQRT(`vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0))))), 3)
      END) VIRTUAL,
  `game_date` INT,
  `home` VARCHAR(16),
  `away` VARCHAR(16),
  `home_alias` VARCHAR(16),
  `away_alias` VARCHAR(16),
  `stadium` VARCHAR(16),
  `referee` VARCHAR(16),
  `pa_number` INT,
  `pitch_number` INT,
  `pitchID` VARCHAR(32),
  `gameID` VARCHAR(64),
  PRIMARY KEY (`pbp_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `players` (
  `player_id` INT UNSIGNED NOT NULL,
  `player_name` VARCHAR(16) NOT NULL,
  `team_id` VARCHAR(16),
  `back_number` INT,
  `position` VARCHAR(16),
  `throw` VARCHAR(16),
  `bat` VARCHAR(16),
  `birthday` INT,
  `height` INT,
  `weight` INT,
  `career` VARCHAR(128),
  `draft_year` VARCHAR(16),
  `draft_order` VARCHAR(64),
  `signing_bonus` INT,
  `salary` BIGINT,
  `image_url` VARCHAR(255),
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `re24_matrix_by_season` (
  `season` INT NOT NULL,
  `outs_before` INT NOT NULL,
  `base_state` INT NOT NULL,
  `re_value` DOUBLE,
  `n_obs` INT,
  PRIMARY KEY (`season`, `outs_before`, `base_state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `self_park_factor` (
  `season` INT NOT NULL,
  `stadium` VARCHAR(32) NOT NULL,
  `games` INT,
  `run_pf` INT,
  `single_pf` INT,
  `double_pf` INT,
  `triple_pf` INT,
  `hr_pf` INT,
  `slg_pf` INT,
  `source` VARCHAR(32) DEFAULT 'self_pbp_3y',
  `captured_at` DATETIME,
  `yrs` INT,
  `window` VARCHAR(32),
  PRIMARY KEY (`season`, `stadium`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `stadium_dim` (
  `stadium_id` INT NOT NULL AUTO_INCREMENT,
  `full_name` VARCHAR(32) NOT NULL,
  `primary_team` VARCHAR(16),
  `active_from` INT,
  `active_to` INT,
  `is_temporary` INT DEFAULT 0,
  `note` VARCHAR(64),
  PRIMARY KEY (`stadium_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `statiz_park_factor` (
  `season` INT NOT NULL,
  `stadium` VARCHAR(32) NOT NULL,
  `games` INT,
  `run_pf` INT,
  `single_pf` INT,
  `double_pf` INT,
  `triple_pf` INT,
  `hr_pf` INT,
  `slg_pf` INT,
  `source` VARCHAR(16) DEFAULT 'Statiz',
  `captured_at` DATETIME,
  PRIMARY KEY (`season`, `stadium`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `statiz_yearly_constants` (
  `season` INT NOT NULL AUTO_INCREMENT,
  `woba` DOUBLE,
  `woba_scale` DOUBLE,
  `ebb` DOUBLE,
  `single_w` DOUBLE,
  `double_w` DOUBLE,
  `triple_w` DOUBLE,
  `hr_w` DOUBLE,
  `sb2` DOUBLE,
  `sb3` DOUBLE,
  `cs2` DOUBLE,
  `cs3` DOUBLE,
  `r_per_epa` DOUBLE,
  `rpw` DOUBLE,
  `cfip` DOUBLE,
  `source` VARCHAR(16) DEFAULT 'Statiz',
  `captured_at` DATETIME,
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `team_logos` (
  `code` VARCHAR(16) NOT NULL,
  `name` VARCHAR(16),
  `league` VARCHAR(16) DEFAULT 'futures',
  `mime` VARCHAR(32) NOT NULL,
  `source` VARCHAR(32),
  `image` MEDIUMBLOB NOT NULL,
  `byte_size` INT,
  `updated_at` VARCHAR(64),
  PRIMARY KEY (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 선수 사진(2026-12-18, migration/mysql/player_photos.sql). Worker GET /photo/:id 가 읽습니다.
CREATE TABLE `player_photos` (
  `player_id` INT UNSIGNED NOT NULL,
  `mime` VARCHAR(32) NOT NULL,
  `image` MEDIUMBLOB NOT NULL,
  `byte_size` INT,
  `sha256` CHAR(64),
  `source_url` VARCHAR(255),
  `fetched_at` VARCHAR(32),
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `team_season_rank` (
  `franchise_id` VARCHAR(16),
  `season` INT NOT NULL,
  `team_name` VARCHAR(16) NOT NULL,
  `league` VARCHAR(16) NOT NULL DEFAULT '',
  `rank` INT,
  `games` INT,
  `wins` INT,
  `losses` INT,
  `draws` INT,
  `pct` VARCHAR(16),
  `gb` VARCHAR(16),
  PRIMARY KEY (`season`, `team_name`, `league`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `team_seasons` (
  `franchise_id` VARCHAR(16) NOT NULL,
  `season` INT NOT NULL,
  `team_name` VARCHAR(16) NOT NULL,
  PRIMARY KEY (`franchise_id`, `season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `team_stadium_by_season` (
  `player_team` VARCHAR(16),
  `season` INT,
  `stadium` VARCHAR(32)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `teams` (
  `team_id` VARCHAR(16) NOT NULL,
  `team_name` VARCHAR(16) NOT NULL,
  `team_name_en` VARCHAR(32),
  `city` VARCHAR(16),
  `founded_year` INT,
  `stadium` VARCHAR(32),
  PRIMARY KEY (`team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `weighted_pf_by_batter_season` (
  `batter_ID` INT UNSIGNED,
  `season` INT,
  `n_PA` INT,
  `wpf_run` DOUBLE,
  `wpf_hr` DOUBLE,
  `wpf_slg` DOUBLE,
  `home_stadium` VARCHAR(32),
  `home_pa_n` INT,
  `home_run_pf` DOUBLE,
  `home_hr_pf` DOUBLE,
  `home_slg_pf` DOUBLE,
  `home_share` DOUBLE,
  `run_pf_diff` DOUBLE,
  `run_pf_diff_pct` DOUBLE,
  `hr_pf_diff_pct` DOUBLE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `wrc_plus_comparison` (
  `batter_ID` INT UNSIGNED,
  `season` INT,
  `PA` INT,
  `OBP_denom` INT,
  `wOBA` DOUBLE,
  `lg_wOBA` DOUBLE,
  `wOBA_scale` DOUBLE,
  `wRAA_FG` DOUBLE,
  `home_run_pf` DOUBLE,
  `wpf_run` DOUBLE,
  `pf_home` DOUBLE,
  `pf_half` DOUBLE,
  `pf_weighted` DOUBLE,
  `wRC_home` DOUBLE,
  `wRC_half` DOUBLE,
  `wRC_weighted` DOUBLE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE `run_expectancy` (
  `season` SMALLINT NOT NULL,
  `bases` TINYINT NOT NULL,
  `outs` TINYINT NOT NULL,
  `balls` TINYINT NOT NULL,
  `strikes` TINYINT NOT NULL,
  `re` DOUBLE NOT NULL,
  `n` INT NOT NULL,
  PRIMARY KEY (`season`, `bases`, `outs`, `balls`, `strikes`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE `pitch_run_value` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT NOT NULL,
  `pitch_type` VARCHAR(20) NOT NULL,
  `stands` CHAR(1) NOT NULL,
  `n` INT NOT NULL,
  `rv` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_type`, `stands`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 투수·시즌·구종 집계(2026-12-19, migration/mysql/pitch_arsenal_season.sql).
CREATE TABLE `pitch_arsenal_season` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT UNSIGNED NOT NULL,
  `pitch_code` VARCHAR(4) NOT NULL,
  `n` INT NOT NULL,
  `n_trk` INT NOT NULL,
  `speed` DOUBLE,
  `pfx_x_cm` DOUBLE,
  `pfx_z_cm` DOUBLE,
  `vaa` DOUBLE,
  `rel_x_cm` DOUBLE,
  `rel_z_cm` DOUBLE,
  `pa` INT,
  `ab` INT,
  `h` INT,
  `b1` INT,
  `b2` INT,
  `b3` INT,
  `hr` INT,
  `bb` INT,
  `hbp` INT,
  `sf` INT,
  `so` INT,
  `pd_n` INT,
  `sw` INT,
  `wh` INT,
  `ts_n` INT,
  `ts_so` INT,
  `rv` DOUBLE,
  `rv_n` INT,
  `o_n` INT,
  `o_sw` INT,
  `updated_at` VARCHAR(32),
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE `pitch_run_value_zone` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT NOT NULL,
  `zone` VARCHAR(8) NOT NULL,
  `n` INT NOT NULL,
  `rv` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `zone`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE `plate_discipline_league` (
  `season` SMALLINT NOT NULL,
  `n` INT NOT NULL,
  `pd_n` INT NOT NULL,
  `sw` INT NOT NULL,
  `wh` INT NOT NULL,
  `ct` INT NOT NULL,
  `cs` INT NOT NULL,
  `z_n` INT NOT NULL,
  `o_n` INT NOT NULL,
  `z_sw` INT NOT NULL,
  `o_sw` INT NOT NULL,
  `z_ct` INT NOT NULL,
  `o_ct` INT NOT NULL,
  `edge_n` INT NOT NULL,
  `fp_n` INT NOT NULL,
  `fp_str` INT NOT NULL,
  `mb_n` INT NOT NULL,
  `mb_sw` INT NOT NULL,
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
CREATE TABLE `batter_run_value` (
  `season` SMALLINT NOT NULL,
  `batter_ID` INT NOT NULL,
  `pa_n` INT NOT NULL,
  `n` INT NOT NULL,
  `rv` DOUBLE NOT NULL,
  `pd_n` INT NOT NULL,
  `sw` INT NOT NULL,
  `wh` INT NOT NULL,
  `z_n` INT NOT NULL,
  `o_n` INT NOT NULL,
  `z_sw` INT NOT NULL,
  `o_sw` INT NOT NULL,
  PRIMARY KEY (`season`, `batter_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 타자·시즌 PBP 보탬 기록(2026-12-20, migration/mysql/batter_season_extra.sql).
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

-- 타자 쪽 구종 가치(2026-12-20, migration/mysql/batter_pitch_run_value.sql).
CREATE TABLE `batter_pitch_run_value` (
  `season` SMALLINT NOT NULL,
  `batter_ID` INT NOT NULL,
  `pitch_type` VARCHAR(20) NOT NULL,
  `throws` CHAR(1) NOT NULL,
  `n` INT NOT NULL,
  `rv` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `batter_ID`, `pitch_type`, `throws`),
  KEY `idx_batter` (`batter_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `batter_pitch_run_value_zone` (
  `season` SMALLINT NOT NULL,
  `batter_ID` INT NOT NULL,
  `zone` VARCHAR(8) NOT NULL,
  `n` INT NOT NULL,
  `rv` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `batter_ID`, `zone`),
  KEY `idx_batter` (`batter_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 롤링 순위표(2026-12-20, migration/mysql/rolling_leaderboard.sql, THEN 칸 t_* 는 rolling_leaderboard_v2.sql).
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
  `t_woba` DOUBLE,
  `t_ba` DOUBLE,
  `t_slg` DOUBLE,
  PRIMARY KEY (`season`, `role`, `win`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Swing/Take(2026-12-20, migration/mysql/swing_take.sql).
CREATE TABLE `swing_take` (
  `season` SMALLINT NOT NULL,
  `role` CHAR(1) NOT NULL,
  `player_id` INT NOT NULL,
  `pitch_code` VARCHAR(4) NOT NULL,
  `zone` VARCHAR(8) NOT NULL,
  `n_sw` INT NOT NULL,
  `rv_sw` DOUBLE NOT NULL,
  `n_tk` INT NOT NULL,
  `rv_tk` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `role`, `player_id`, `pitch_code`, `zone`),
  KEY `idx_role_player` (`role`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 존 칸별 Run Value(2026-12-30, migration/mysql/zone_run_value.sql).
CREATE TABLE `zone_run_value` (
  `season` SMALLINT NOT NULL,
  `role` CHAR(1) NOT NULL,
  `player_id` INT NOT NULL,
  `side` VARCHAR(1) NOT NULL,
  `zone` TINYINT NOT NULL,
  `n_sw` INT NOT NULL,
  `rv_sw` DOUBLE NOT NULL,
  `n_tk` INT NOT NULL,
  `rv_tk` DOUBLE NOT NULL,
  `n_ct` INT NOT NULL,
  `rv_ct` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `role`, `player_id`, `side`, `zone`),
  KEY `idx_role_player` (`role`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pitch_tunnel_type` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT NOT NULL,
  `side` CHAR(1) NOT NULL,
  `pitch_code` CHAR(2) NOT NULL,
  `n` INT NOT NULL,
  `n_side` INT NOT NULL,
  `speed` DOUBLE,
  `fly_ms` DOUBLE NOT NULL,
  `tc_ms` DOUBLE NOT NULL,
  `zone_bot_cm` DOUBLE NOT NULL,
  `zone_top_cm` DOUBLE NOT NULL,
  `o_n` INT NOT NULL,
  `o_sw` INT NOT NULL,
  `sw` INT NOT NULL,
  `wh` INT NOT NULL,
  `dec_pos` VARCHAR(40) NOT NULL,
  `path` VARCHAR(800) NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `side`, `pitch_code`),
  KEY `idx_pitcher` (`pitcher_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `pitch_tunnel_pair` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT NOT NULL,
  `side` CHAR(1) NOT NULL,
  `code_a` CHAR(2) NOT NULL,
  `code_b` CHAR(2) NOT NULL,
  `n_a` INT NOT NULL,
  `n_b` INT NOT NULL,
  `err` DOUBLE NOT NULL,
  `gap_dec_cm` DOUBLE NOT NULL,
  `gap_home_cm` DOUBLE NOT NULL,
  `late_ms` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `side`, `code_a`, `code_b`),
  KEY `idx_pitcher` (`pitcher_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 수비 제외 WAR(2026-12-24, migration/mysql/war_season.sql).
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

-- 타자 wRC+ 3년 예측(2026-12-25, migration/mysql/wrc_forecast.sql). 주간 작업이 채웁니다.
CREATE TABLE `batter_wrc_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `wrc_plus` DOUBLE NOT NULL,
  `lo` DOUBLE NOT NULL,
  `hi` DOUBLE NOT NULL,
  `m_marcel` DOUBLE NOT NULL,
  `m_similar` DOUBLE NOT NULL,
  `m_ridge` DOUBLE NOT NULL,
  `wpa` INT NOT NULL,
  `comps` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 타자 타석·WAR 3년 예측(2026-12-25, migration/mysql/war_forecast.sql). 주간 작업이 채웁니다.
CREATE TABLE `batter_war_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `pa` DOUBLE NOT NULL,
  `pa_lo` DOUBLE NOT NULL,
  `pa_hi` DOUBLE NOT NULL,
  `war` DOUBLE NOT NULL,
  `war_lo` DOUBLE NOT NULL,
  `war_hi` DOUBLE NOT NULL,
  `chance` DOUBLE NOT NULL,
  `wrc_plus` DOUBLE NOT NULL,
  `comps` VARCHAR(255) NOT NULL DEFAULT '[]',
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 투수 이닝·WAR 3년 예측(2026-12-25, migration/mysql/pitcher_war_forecast.sql). 주간 작업이 채웁니다.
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

-- 경쟁균형세(샐러리캡) 상한·하한과 구단별 상위 40명 합계(2026-12-21, migration/mysql/salary_cap.sql).
CREATE TABLE `salary_cap_season` (
  `season` SMALLINT NOT NULL,
  `cap_manwon` INT NOT NULL,
  `floor_manwon` INT,
  `floor_estimated` TINYINT NOT NULL DEFAULT 0,
  `note` VARCHAR(255),
  `source_title` VARCHAR(255),
  `source_date` VARCHAR(10),
  `source_url` VARCHAR(255),
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `salary_cap_team` (
  `season` SMALLINT NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `top40_total_manwon` INT NOT NULL,
  `source_title` VARCHAR(255),
  `source_date` VARCHAR(10),
  `source_url` VARCHAR(255),
  PRIMARY KEY (`season`, `team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 시즌 연봉(2026-12-26, migration/mysql/player_salary_season.sql).
CREATE TABLE `player_salary_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 다음 시즌 연봉 예상과 기사로 알려진 연봉(2026-12-31, migration/mysql/salary_forecast.sql).
CREATE TABLE `salary_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `salary_lo` INT NOT NULL,
  `salary_mid` INT NOT NULL,
  `salary_hi` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `player_salary_news` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- FA·비FA 다년 계약(2026-12-21, migration/mysql/fa_contracts.sql).
CREATE TABLE `fa_contracts` (
  `contract_id` INT NOT NULL,
  `player_id` INT,
  `player_name` VARCHAR(32) NOT NULL,
  `contract_type` VARCHAR(8) NOT NULL,
  `signed_team` VARCHAR(16) NOT NULL,
  `announced` DATE,
  `first_season` SMALLINT NOT NULL,
  `last_season` SMALLINT NOT NULL,
  `years` TINYINT NOT NULL,
  `total_manwon` INT,
  `bonus_manwon` INT,
  `salary_manwon` INT,
  `option_max_manwon` INT,
  `option_years` TINYINT,
  `salary_years` TINYINT,
  `guaranteed_manwon` INT,
  `voided` TINYINT NOT NULL DEFAULT 0,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256),
  `source_url` VARCHAR(512),
  `source_date` DATE,
  PRIMARY KEY (`contract_id`),
  KEY `idx_fa_contracts_player` (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 선수 이적(2026-12-22, migration/mysql/player_moves.sql).
CREATE TABLE `player_moves` (
  `move_id` INT NOT NULL,
  `player_id` INT,
  `player_name` VARCHAR(32) NOT NULL,
  `position` VARCHAR(16),
  `from_team` VARCHAR(16) NOT NULL,
  `to_team` VARCHAR(16) NOT NULL,
  `move_type` VARCHAR(16) NOT NULL,
  `season` SMALLINT NOT NULL,
  `announced` DATE,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256),
  `source_url` VARCHAR(512),
  `source_date` DATE,
  PRIMARY KEY (`move_id`),
  KEY `idx_player_moves_player` (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 병역(2026-12-25, migration/mysql/wrc_forecast.sql). 손으로 넣고 데이터 탐색에서는 숨깁니다.
CREATE TABLE `player_military` (
  `player_id` INT UNSIGNED NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `out_from` SMALLINT,
  `out_to` SMALLINT,
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512),
  `source_date` DATE,
  `checked` DATE NOT NULL,
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- GoodLOC% 와 위치 가치 집계(2026-12-24, migration/mysql/good_location_season.sql, good_location_value.sql).
CREATE TABLE `good_location_season` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT UNSIGNED NOT NULL,
  `pitch_group` VARCHAR(4) NOT NULL,
  `count_state` VARCHAR(8) NOT NULL,
  `n` INT NOT NULL,
  `n_good` INT NOT NULL,
  `n_great` INT NOT NULL,
  `loc_value` DOUBLE,
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_group`, `count_state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 뎁스차트의 자리별 기용과 외국인 예측(2026-12-26, migration/mysql/depth_chart.sql). 주간 작업이 채웁니다.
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

-- 뎁스차트의 외국인 계약과 미계약 FA 명단(2026-12-26, migration/mysql/depth_roster.sql). 손으로 넣습니다.
CREATE TABLE `depth_roster` (
  `roster_id` INT NOT NULL,
  `season` SMALLINT NOT NULL,
  `kind` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `team_id` VARCHAR(8),
  `quota` VARCHAR(8),
  `is_new` TINYINT,
  `pos` VARCHAR(2),
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`roster_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 지명·이적 표 세 개와 팀별 WAR(2026-12-27, migration/mysql/draft_moves.sql). 앞의 셋은 손으로, 팀별 WAR 은 주간 작업이 채웁니다.
CREATE TABLE `draft_picks` (
  `pick_id` INT NOT NULL,
  `draft_year` SMALLINT NOT NULL,
  `held_on` DATE NOT NULL,
  `kind` VARCHAR(4) NOT NULL,
  `round` TINYINT,
  `overall` SMALLINT,
  `team_id` VARCHAR(8) NOT NULL,
  `from_team` VARCHAR(8),
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32) NOT NULL,
  `position` VARCHAR(16),
  `school` VARCHAR(64),
  `signed` TINYINT NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  `check_url` VARCHAR(512) NOT NULL,
  PRIMARY KEY (`pick_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deals` (
  `deal_id` INT NOT NULL,
  `kind` VARCHAR(16) NOT NULL,
  `season` SMALLINT NOT NULL,
  `announced` DATE NOT NULL,
  `note` VARCHAR(1024),
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`deal_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `roster_deal_items` (
  `deal_id` INT NOT NULL,
  `item_no` TINYINT NOT NULL,
  `item` VARCHAR(8) NOT NULL,
  `role` VARCHAR(8),
  `from_team` VARCHAR(8) NOT NULL,
  `to_team` VARCHAR(8) NOT NULL,
  `player_id` INT UNSIGNED,
  `player_name` VARCHAR(32),
  `position` VARCHAR(16),
  `pick_year` SMALLINT,
  `pick_round` TINYINT,
  `pick_owner` VARCHAR(8),
  `pick_id` INT,
  `amount_manwon` INT,
  `announced` DATE,
  `source_title` VARCHAR(256),
  `source_url` VARCHAR(512),
  `source_date` DATE,
  PRIMARY KEY (`deal_id`, `item_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `player_war_team_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(8) NOT NULL,
  `war` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `player_id`, `team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 측정 점검 표(2026-12-31, migration/mysql/tracking_check.sql).
CREATE TABLE `tracking_missing_game` (
  `season` SMALLINT NOT NULL,
  `game_id` VARCHAR(64) NOT NULL,
  `game_date` INT NOT NULL,
  `stadium` VARCHAR(16) NOT NULL,
  `away` VARCHAR(16) NOT NULL,
  `home` VARCHAR(16) NOT NULL,
  `n` INT NOT NULL,
  `n_no_loc` INT NOT NULL,
  `n_no_type` INT NOT NULL,
  `n_no_speed` INT NOT NULL,
  PRIMARY KEY (`season`, `game_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `tracking_stadium_bias` (
  `season` SMALLINT NOT NULL,
  `metric` VARCHAR(4) NOT NULL,
  `stadium` VARCHAR(16) NOT NULL,
  `period` SMALLINT NOT NULL,
  `games` INT NOT NULL,
  `bias` DOUBLE NOT NULL,
  `bias_centered` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `metric`, `stadium`, `period`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `tracking_pitcher_shift` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT UNSIGNED NOT NULL,
  `metric` VARCHAR(4) NOT NULL,
  `pitch_type` VARCHAR(16) NOT NULL,
  `games` INT NOT NULL,
  `last_date` INT NOT NULL,
  `base_avg` DOUBLE NOT NULL,
  `recent_avg` DOUBLE NOT NULL,
  `diff` DOUBLE NOT NULL,
  `base_sd` DOUBLE NOT NULL,
  `flagged` TINYINT NOT NULL,
  `series` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `metric`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 퓨처스 연결 표(2026-12-31, migration/mysql/futures_link.sql).
CREATE TABLE `futures_link_season` (
  `role` VARCHAR(4) NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `season` SMALLINT NOT NULL,
  `size_f` INT NOT NULL,
  `size_m` INT NOT NULL,
  `k_f` DOUBLE,
  `k_m` DOUBLE,
  `bb_f` DOUBLE,
  `bb_m` DOUBLE,
  `iso_f` DOUBLE,
  `iso_m` DOUBLE,
  `ops_f` DOUBLE,
  `ops_m` DOUBLE,
  `era_f` DOUBLE,
  `era_m` DOUBLE,
  PRIMARY KEY (`role`, `player_id`, `season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
