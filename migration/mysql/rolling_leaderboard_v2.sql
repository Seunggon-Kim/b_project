-- rolling_leaderboard 에 직전 구간(THEN) 값 t_woba·t_ba·t_slg 를 더합니다(2026-12-21).
-- 선수 통계 '롤링' 묶음(Savant Rolling Windows 모양: THEN·NOW·Δ 카드)이 읽습니다. THEN 은 시즌 마지막
-- N타석 바로 앞의 N타석(끝에서 N+1~2N번째)이고, 시즌 타석이 2N 보다 적으면 비웁니다. 끝에 더하는
-- 칸이라 INSTANT 로 끝납니다. 값은 data_collection/rolling_leaderboard.py 를 다시 돌려 채웁니다.
ALTER TABLE `rolling_leaderboard`
  ADD COLUMN `t_woba` DOUBLE, ADD COLUMN `t_ba` DOUBLE, ADD COLUMN `t_slg` DOUBLE,
  ALGORITHM=INSTANT;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- ALTER TABLE `rolling_leaderboard` DROP COLUMN `t_woba`, DROP COLUMN `t_ba`, DROP COLUMN `t_slg`;
