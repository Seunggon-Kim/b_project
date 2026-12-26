-- 시즌 연봉 표입니다(2026-12-26).
-- 설계: docs/superpowers/specs/2026-12-26-pay-value-design.md
-- players.salary 에는 가장 최근 연봉 하나만 있어, 새 연봉을 받으면 지난 시즌 연봉이 사라집니다. 그래서 시즌마다 옮겨 둡니다.
-- Worker GET /stats/pay_value(src/routes/payvalue.js)가 읽고, 팀 통계 화면 '연봉 효율' 탭이 그립니다.
CREATE TABLE `player_salary_season` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 2026 시즌입니다. 국내 선수는 최저 연봉(3,000만 원)보다 적게 받지 않습니다. 그보다 작은 값은 달러나 엔으로 적힌
-- 외국인이라 옮기지 않습니다. 2027 연봉은 선수 연봉을 새로 받은 뒤 시즌을 2027, 기준을 33000000 으로 바꿔 돌립니다.
INSERT INTO `player_salary_season` (`season`, `player_id`, `team_id`, `salary_manwon`)
SELECT 2026, `player_id`, `team_id`, ROUND(`salary` / 10000) FROM `players`
WHERE `salary` >= 30000000 AND `team_id` IS NOT NULL;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `player_salary_season`;
