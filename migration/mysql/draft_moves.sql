-- 지명·트레이드 연표의 표 네 개입니다(2026-12-27). 팀 통계 '지명·이적' 탭이 읽습니다.
-- draft_picks, roster_deals, roster_deal_items 는 기사를 사람이 확인해 넣습니다(scripts/draftmoves).
-- KBO 사이트에서 옮기지 않습니다(이용약관 제14조). 구단은 지금 이름(SSG, 키움)으로 적습니다.
-- player_war_team_season 은 주간 작업의 park_factors/build_war.py 가 채웁니다.
-- players 와 player_moves 는 바꾸지 않습니다. player_moves 는 선수의 지금 소속을 정하는 표입니다.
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

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `draft_picks`, `roster_deals`, `roster_deal_items`, `player_war_team_season`;
