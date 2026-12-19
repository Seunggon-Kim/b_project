-- pitch_arsenal_season 에 타석 결과·선구·2스트라이크·구종 가치 칸을 더합니다(2026-12-19).
-- 선수 통계 '구종별 성적'(Savant Pitch Arsenal Stats 모양)이 읽습니다. 끝에 더하는 칸이라
-- INSTANT 로 끝납니다. 값은 data_collection/pitch_arsenal_season.py 를 다시 돌려 채웁니다.
ALTER TABLE `pitch_arsenal_season`
  ADD COLUMN `pa` INT, ADD COLUMN `ab` INT, ADD COLUMN `h` INT, ADD COLUMN `b1` INT,
  ADD COLUMN `b2` INT, ADD COLUMN `b3` INT, ADD COLUMN `hr` INT, ADD COLUMN `bb` INT,
  ADD COLUMN `hbp` INT, ADD COLUMN `sf` INT, ADD COLUMN `so` INT, ADD COLUMN `pd_n` INT,
  ADD COLUMN `sw` INT, ADD COLUMN `wh` INT, ADD COLUMN `ts_n` INT, ADD COLUMN `ts_so` INT,
  ADD COLUMN `rv` DOUBLE, ADD COLUMN `rv_n` INT,
  ALGORITHM=INSTANT;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- ALTER TABLE `pitch_arsenal_season` DROP COLUMN `pa`, DROP COLUMN `ab`, DROP COLUMN `h`,
--   DROP COLUMN `b1`, DROP COLUMN `b2`, DROP COLUMN `b3`, DROP COLUMN `hr`, DROP COLUMN `bb`,
--   DROP COLUMN `hbp`, DROP COLUMN `sf`, DROP COLUMN `so`, DROP COLUMN `pd_n`, DROP COLUMN `sw`,
--   DROP COLUMN `wh`, DROP COLUMN `ts_n`, DROP COLUMN `ts_so`, DROP COLUMN `rv`, DROP COLUMN `rv_n`;
