-- 존 칸별 Run Value 표입니다(2026-12-30). data_collection/zone_run_value.py 가 채웁니다.
-- 선수 분석 '존별 성적' 카드(GET /players/:id/zones)가 읽습니다.
-- 한 줄 = 시즌 × 역할(B 타자·P 투수) × 선수 × 상대 손(L·R, 모르면 빈 글자) × 존 칸(1~9 존 안, 11~14 존 밖).
-- 값은 swing_take 와 같은 공·같은 구종 가치를 스윙·테이크로 나눈 합이고, ct 는 스윙 가운데 컨택(타격·파울·번트파울)입니다.
-- 부호는 그 역할 쪽입니다(투수: 실점을 막으면 +, 타자: 득점을 만들면 +).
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

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `zone_run_value`;
