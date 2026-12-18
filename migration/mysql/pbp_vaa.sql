-- play_by_play 에 VAA(수직 진입각, 도) 생성 칸을 둡니다(2026-12-18).
-- VIRTUAL 이라 표를 다시 쓰지 않고(INSTANT) 읽을 때 계산합니다.
-- 식: FanGraphs "A Visualized Primer on VAA", 홈플레이트 앞면 y = 17/12 ft.
--   vy_f = -sqrt(vy0^2 - 2*ay*(y0 - 17/12)), t = (vy_f - vy0)/ay, vz_f = vz0 + az*t
--   VAA = -atan(vz_f / vy_f) (도). 계산할 수 없으면 NULL 입니다.
-- 모든 구종에 값이 있습니다. API·화면은 직구·투심만 씁니다(src/routes/pitchTrend.js).
ALTER TABLE `play_by_play`
  ADD COLUMN `vaa` DOUBLE GENERATED ALWAYS AS (
      CASE WHEN `y0` IS NOT NULL AND `vy0` < 0 AND `vz0` IS NOT NULL
            AND `ay` IS NOT NULL AND `ay` <> 0 AND `az` IS NOT NULL
            AND `vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0) > 0
      THEN ROUND(-DEGREES(ATAN(
             (`vz0` + `az` * ((-SQRT(`vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0))) - `vy0`) / `ay`)
             / (-SQRT(`vy0` * `vy0` - 2e0 * `ay` * (`y0` - 17e0 / 12e0))))), 3)
      END) VIRTUAL AFTER `az`,
  ALGORITHM=INSTANT;

-- 되돌리기(화면·API 를 먼저 되돌린 뒤):
-- ALTER TABLE `play_by_play` DROP COLUMN `vaa`, ALGORITHM=INSTANT;
