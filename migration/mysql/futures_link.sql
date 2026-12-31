-- 퓨처스 시즌과 이듬해 1군 시즌의 쌍입니다(2026-12-31). data_collection/futures_link.py 가 채웁니다.
-- 아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'(GET /stats/futures_link)가 읽습니다.
-- size 는 타자 타석 수, 투수 아웃 수입니다. _f 는 퓨처스, _m 은 이듬해 1군이고 그해 리그 평균과의 차이입니다.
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

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `futures_link_season`;
