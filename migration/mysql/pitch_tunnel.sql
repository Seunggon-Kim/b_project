-- 궤적과 비교 구종 오답률 표 셋입니다(2026-12-30). data_collection/pitch_tunnel.py 가 채웁니다.
-- 선수 분석 '궤적' 카드(GET /players/:id/tunnel)와 선수 통계 '구종 구분' 보기(GET /stats/pitch_tunnel)가 읽습니다.
-- pitch_tunnel_type:  시즌 × 투수 × 타자 손(L·R) × 구종(60구 이상). path 는 출발부터 홈까지 시간이 같은 간격인 21점
--                     [좌우 cm, 홈까지 m, 높이 cm] JSON 글자, dec_pos 는 결정 시점의 평균 위치입니다.
-- pitch_tunnel_pair:  시즌 × 투수 × 타자 손 × 비교 구종. err 는 결정 시점까지 궤적만 보고 두 구종을 가를 때 틀릴 확률(%).
-- pitch_tunnel_score: 시즌 × 투수(1,500구 이상). score 는 전체 구종을 구분하기 어려운 정도(0~100)입니다.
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

CREATE TABLE `pitch_tunnel_score` (
  `season` SMALLINT NOT NULL,
  `pitcher_ID` INT NOT NULL,
  `n` INT NOT NULL,
  `score` DOUBLE NOT NULL,
  PRIMARY KEY (`season`, `pitcher_ID`),
  KEY `idx_pitcher` (`pitcher_ID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `pitch_tunnel_type`, `pitch_tunnel_pair`, `pitch_tunnel_score`;
