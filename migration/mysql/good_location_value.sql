-- good_location_season 에 위치 가치 합을 더합니다(2026-12-25). data_collection/good_location_season.py 가 채웁니다.
-- 선수 통계 투구 탭 '위치' 묶음(GET /stats/good_location)이 읽습니다.
-- 새 Worker 를 배포하기 전에 먼저 돌리고 2017~2026년을 다시 채웁니다(API 가 이 칸을 SELECT 합니다).
ALTER TABLE `good_location_season`
  ADD COLUMN `loc_value` DOUBLE,
  ALGORITHM=INSTANT;

-- 되돌리기(화면·Worker·good_location_season.py 를 먼저 되돌린 뒤):
-- ALTER TABLE `good_location_season` DROP COLUMN `loc_value`;
