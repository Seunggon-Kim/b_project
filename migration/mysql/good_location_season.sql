-- GoodLOC%(좋은 위치 비율) 집계입니다(2026-12-24). data_collection/good_location_season.py 가 채웁니다.
-- 선수 통계 투구 탭 '위치' 묶음(GET /stats/good_location)이 읽습니다.
CREATE TABLE `good_location_season` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT UNSIGNED NOT NULL,
  `pitch_group` VARCHAR(4) NOT NULL,
  `count_state` VARCHAR(8) NOT NULL,
  `n` INT NOT NULL,
  `n_good` INT NOT NULL,
  `n_great` INT NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`, `pitch_group`, `count_state`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `good_location_season`;
