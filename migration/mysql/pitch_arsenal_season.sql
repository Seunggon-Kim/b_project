-- 투수·시즌·구종 집계입니다(2026-12-19). data_collection/pitch_arsenal_season.py 가 채웁니다.
-- 선수 통계 투구 탭 '구종' 묶음(GET /stats/pitch_arsenal)이 읽습니다.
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
  `updated_at` VARCHAR(32),
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `pitch_arsenal_season`;
