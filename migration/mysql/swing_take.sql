-- Swing/Take 표입니다(2026-12-20). data_collection/swing_take.py 가 채웁니다.
-- 선수 통계 'Swing/Take' 묶음(Savant Swing/Take 순위표 모양, GET /stats/swing_take)이 읽습니다.
-- 한 줄 = 시즌 × 역할(B 타자·P 투수) × 선수 × 구종 코드 × 공격 존(heart·shadow·chase·waste).
-- 값은 공마다 매기는 구종 가치(pitch_value_calc, pitch_run_value 와 같은 계산)를 스윙·테이크로 나눈 합이고,
-- 부호는 그 역할 쪽입니다(투수: 실점을 막으면 +, 타자: 득점을 만들면 +). 위치 없는 공은 존이 없어 뺍니다.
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

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `swing_take`;
