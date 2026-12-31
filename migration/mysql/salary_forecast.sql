-- 다음 시즌 연봉 예상과, 기사로 먼저 알려진 다음 시즌 연봉입니다(2026-12-31).
-- 설계: docs/superpowers/specs/2026-12-31-salary-forecast-design.md
-- Worker GET /stats/salary_forecast(src/routes/salaryforecast.js)가 읽고, 팀 통계 화면 '연봉 효율' 탭의 '연봉 예상'이 그립니다.
-- 예상은 forecast/build_salary_forecast.py --write 가 겨울에 한 번 넣습니다. 금액은 모두 만원입니다.
CREATE TABLE `salary_forecast` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `base_season` SMALLINT NOT NULL,
  `salary_lo` INT NOT NULL,
  `salary_mid` INT NOT NULL,
  `salary_hi` INT NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 기사를 열어 금액과 시즌을 확인한 뒤 한 줄씩 더합니다. 다년 계약은 fa_contracts 에 넣습니다.
-- player_salary_season 에 몇 명만 넣으면 연봉 효율이 그 시즌으로 넘어갈 수 있어 표를 나눴습니다.
CREATE TABLE `player_salary_news` (
  `season` SMALLINT NOT NULL,
  `player_id` INT UNSIGNED NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `salary_manwon` INT NOT NULL,
  `source_title` VARCHAR(255) NOT NULL,
  `source_url` VARCHAR(255) NOT NULL,
  `source_date` DATE NOT NULL,
  PRIMARY KEY (`season`, `player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `player_salary_news` (`season`, `player_id`, `team_id`, `salary_manwon`, `source_title`, `source_url`, `source_date`) VALUES
(2027, 68220, '두산', 100000, '“연봉 10억” 곽빈, 두산 역대 비FA 최고 대우', 'https://sports.khan.co.kr/article/202612241151003/', '2026-12-24'),
(2027, 52605, 'KIA', 80000, 'KIA 김도영 2027시즌 연봉 8억원…이정후 넘고 KBO리그 역대 6년차 연봉 최고액 경신[오피셜]', 'https://www.mydaily.co.kr/page/view/2026121314440057874', '2026-12-13'),
(2027, 61353, '키움', 10000, 'KIA 방출→친정 복귀! 고종욱, 키움이 손 내밀었다…"히어로즈 돌아와 기뻐" [오피셜]', 'https://www.xportsnews.com/article/2224766', '2026-12-01');

-- 되돌리기(화면과 Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `salary_forecast`;
-- DROP TABLE `player_salary_news`;
