-- 선수의 정규시즌 경기별 기록 표 두 개입니다(2026-12-31). data_collection/game_log.py 가 채웁니다.
-- 선수 분석 '게임 로그' 탭(GET /players/:id/game_log)이 읽습니다. 원천은 네이버 박스스코어입니다.
-- 한 줄 = 선수 × 경기. side 는 그 선수의 팀(H 홈·A 원정)입니다. 누적 ERA·타율은 화면이 셉니다.
-- NULL 은 원천에 기록이 없는 칸입니다(투수 2022년 10경기, 타자 2017-09-23 삼성·한화).
-- 투수는 2011 년이 통째로 없습니다(박스스코어에 투수 줄이 없음).
CREATE TABLE `game_log_pitcher` (
  `player_id` INT NOT NULL,
  `season` SMALLINT NOT NULL,
  `game_id` VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `game_date` INT NOT NULL,
  `home` CHAR(2) NOT NULL,
  `away` CHAR(2) NOT NULL,
  `side` CHAR(1) NOT NULL,
  `w` TINYINT NOT NULL,
  `l` TINYINT NOT NULL,
  `sv` TINYINT NOT NULL,
  `hld` TINYINT NOT NULL,
  `gs` TINYINT NOT NULL,
  `outs` SMALLINT,
  `h` SMALLINT,
  `r` SMALLINT,
  `er` SMALLINT,
  `hr` SMALLINT,
  `bb` SMALLINT,
  `so` SMALLINT,
  `np` SMALLINT,
  `tbf` SMALLINT,
  `home_r` TINYINT UNSIGNED,
  `away_r` TINYINT UNSIGNED,
  PRIMARY KEY (`player_id`, `season`, `game_date`, `game_id`),
  KEY `idx_season` (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `game_log_batter` (
  `player_id` INT NOT NULL,
  `season` SMALLINT NOT NULL,
  `game_id` VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `game_date` INT NOT NULL,
  `home` CHAR(2) NOT NULL,
  `away` CHAR(2) NOT NULL,
  `side` CHAR(1) NOT NULL,
  `pa` SMALLINT,
  `ab` SMALLINT NOT NULL,
  `r` SMALLINT NOT NULL,
  `h` SMALLINT NOT NULL,
  `b2` SMALLINT,
  `b3` SMALLINT,
  `hr` SMALLINT NOT NULL,
  `rbi` SMALLINT NOT NULL,
  `sb` SMALLINT NOT NULL,
  `bb` SMALLINT NOT NULL,
  `so` SMALLINT NOT NULL,
  `hbp` SMALLINT,
  `sf` SMALLINT,
  PRIMARY KEY (`player_id`, `season`, `game_date`, `game_id`),
  KEY `idx_season` (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `game_log_pitcher`, `game_log_batter`;
