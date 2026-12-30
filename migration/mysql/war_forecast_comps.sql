-- 타자 타석·WAR 예측 표에 비슷했던 타자 5명 칸을 더합니다(2026-12-30, evan).
-- forecast/build_war_forecast.py 가 주간 작업에서 채웁니다. 채우기 전에는 빈 목록이라 화면에 나오지 않습니다.
-- Worker(src/routes/warforecast.js)가 이 칸을 읽으므로 Worker 를 배포하기 전에 실행합니다.
ALTER TABLE `batter_war_forecast` ADD COLUMN `comps` VARCHAR(255) NOT NULL DEFAULT '[]';

-- 되돌리기(Worker 와 주간 작업을 먼저 되돌린 뒤):
-- ALTER TABLE `batter_war_forecast` DROP COLUMN `comps`;
