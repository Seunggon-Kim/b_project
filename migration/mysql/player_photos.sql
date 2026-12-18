-- 선수 사진입니다(2026-12-18). 네이버 스포츠 사진을 받아 둡니다(data_collection/naver_player_photos.py).
-- 네이버 이미지 서버가 다른 사이트에서 온 요청에 403 을 주어, 화면이 주소를 직접 쓰지 못합니다.
-- Worker GET /photo/:id 가 읽습니다(src/routes/photo.js). 빅쿼리 복사·데이터 탐색에서는 뺍니다.
CREATE TABLE `player_photos` (
  `player_id` INT UNSIGNED NOT NULL,
  `mime` VARCHAR(32) NOT NULL,
  `image` MEDIUMBLOB NOT NULL,
  `byte_size` INT,
  `sha256` CHAR(64),
  `source_url` VARCHAR(255),
  `fetched_at` VARCHAR(32),
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `player_photos`;
