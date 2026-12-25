-- 타자 wRC+ 3년 예측과 병역 표입니다(2026-12-25).
-- 설계: docs/superpowers/specs/2026-12-25-wrc-forecast-design.md
-- batter_wrc_forecast 는 forecast/build_wrc_forecast.py 가 주간 작업에서 채웁니다.
-- comps 는 가장 비슷했던 타자 다섯 명입니다([[선수 ID, 시즌], ...]).
CREATE TABLE `batter_wrc_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `wrc_plus` DOUBLE NOT NULL,
  `lo` DOUBLE NOT NULL,
  `hi` DOUBLE NOT NULL,
  `m_marcel` DOUBLE NOT NULL,
  `m_similar` DOUBLE NOT NULL,
  `m_ridge` DOUBLE NOT NULL,
  `wpa` INT NOT NULL,
  `comps` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 기사나 2군 기록(상무·경찰)으로 확인한 것만 scripts/military/entry.py 로 넣습니다.
-- 입력 파일은 저장소에 올리지 않습니다. 면제 사유와 복무 형태는 적지 않습니다.
CREATE TABLE `player_military` (
  `player_id` INT UNSIGNED NOT NULL,
  `status` VARCHAR(16) NOT NULL,
  `out_from` SMALLINT,
  `out_to` SMALLINT,
  `source_title` VARCHAR(256) NOT NULL,
  `source_url` VARCHAR(512),
  `source_date` DATE,
  `checked` DATE NOT NULL,
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker·주간 작업을 먼저 되돌린 뒤):
-- DROP TABLE `batter_wrc_forecast`, `player_military`;
