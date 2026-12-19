-- 타자 쪽 구종 가치 표 2개입니다(2026-12-20). data_collection/batter_pitch_run_value.py 가 채웁니다.
-- 선수 분석 타자 '구종별 Run Value'·'Batting Run Value (존별)'(GET /players/:id/pitch_trend?role=batter)가 읽습니다.
-- 값은 pitch_run_value 와 같은 공·같은 계산이고, 부호는 타자 쪽(득점을 만들면 +)입니다.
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

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `batter_pitch_run_value`;
-- DROP TABLE `batter_pitch_run_value_zone`;
