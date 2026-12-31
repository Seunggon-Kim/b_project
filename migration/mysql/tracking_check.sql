-- 측정 점검 표 세 개입니다(2026-12-31). data_collection/tracking_check.py 가 채웁니다.
-- 데이터 관리 화면의 '측정 점검' 탭(GET /stats/tracking_check)이 읽습니다. 무브먼트 단위는 인치입니다.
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

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `tracking_missing_game`, `tracking_stadium_bias`, `tracking_pitcher_shift`;
