-- pitch_arsenal_season 에 존 밖 공 수(o_n)·존 밖 스윙 수(o_sw)를 더합니다(2026-12-20).
-- 선수 통계 투수 '백분위' 탭의 Chase%(Savant Percentile Rankings)가 읽습니다. 존은 타자 Chase%
-- (batter_run_value, pitch_value_calc.add_discipline)와 같은 20인치 존입니다. 끝에 더하는 칸이라
-- INSTANT 로 끝납니다. 값은 data_collection/pitch_arsenal_season.py 를 다시 돌려 채웁니다.
ALTER TABLE `pitch_arsenal_season`
  ADD COLUMN `o_n` INT, ADD COLUMN `o_sw` INT,
  ALGORITHM=INSTANT;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- ALTER TABLE `pitch_arsenal_season` DROP COLUMN `o_n`, DROP COLUMN `o_sw`;
