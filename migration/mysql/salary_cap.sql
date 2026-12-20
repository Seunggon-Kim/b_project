-- 경쟁균형세(샐러리캡) 표 두 개입니다(2026-12-21).
-- KBO 보도자료(koreabaseball.com 공지)의 숫자를 사람이 읽어 넣습니다. 자동 수집은 없습니다.
-- Worker GET /stats/salary_cap(src/routes/salaryCap.js)이 읽고, 팀 통계 화면 '샐러리캡' 탭이 그립니다.
-- 금액 단위는 만원입니다. 새 시즌 발표가 나오면 아래 INSERT 처럼 한 줄씩 더합니다.
CREATE TABLE `salary_cap_season` (
  `season` SMALLINT NOT NULL,
  `cap_manwon` INT NOT NULL,
  `floor_manwon` INT,
  `floor_estimated` TINYINT NOT NULL DEFAULT 0,
  `note` VARCHAR(255),
  `source_title` VARCHAR(255),
  `source_date` VARCHAR(10),
  `source_url` VARCHAR(255),
  PRIMARY KEY (`season`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE `salary_cap_team` (
  `season` SMALLINT NOT NULL,
  `team_id` VARCHAR(16) NOT NULL,
  `top40_total_manwon` INT NOT NULL,
  `source_title` VARCHAR(255),
  `source_date` VARCHAR(10),
  `source_url` VARCHAR(255),
  PRIMARY KEY (`season`, `team_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO `salary_cap_season` (`season`, `cap_manwon`, `floor_manwon`, `floor_estimated`, `note`, `source_title`, `source_date`, `source_url`) VALUES
  (2023, 1142638, NULL, 0, '경쟁균형세 첫 시즌', 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2024, 1142638, NULL, 0, '2023년과 같은 상한', 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2025, 1371165, NULL, 0, '2024년 제3차 이사회에서 상한 20% 증액', 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2026, 1439723, NULL, 0, '2025년의 105%. 예외 선수 규정 첫 적용', 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2027, 1511709, 606538, 0, '2026년의 105%. 하한 도입(2023·2024년 최하위 구단 합계 평균)', 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2028, 1587294, 636865, 1, '2027년의 105%. 하한은 2027년의 105%로 계산한 값(발표 전)', 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791');

INSERT INTO `salary_cap_team` (`season`, `team_id`, `top40_total_manwon`, `source_title`, `source_date`, `source_url`) VALUES
  (2023, '두산', 1118175, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, 'SSG', 1084647, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, 'LG', 1079750, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, '롯데', 1064667, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, '삼성', 1044073, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, 'NC', 1008812, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, 'KIA', 987771, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, 'KT', 948300, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, '한화', 853100, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2023, '키움', 645200, 'KBO, 2023년 구단별 연봉 상위 40명 합계 금액 발표', '2023-12-20', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=9920'),
  (2024, 'LG', 1385616, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, 'KIA', 1124900, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, '두산', 1119436, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, '삼성', 1118100, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, '롯데', 1115018, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, '한화', 1071046, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, 'KT', 1051641, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, 'SSG', 1045700, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, 'NC', 947275, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2024, '키움', 567876, 'KBO, 2024년 구단별 연봉 상위 40명 합계 금액 발표', '2024-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=10338'),
  (2025, '삼성', 1320700, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, 'LG', 1315486, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, 'SSG', 1311300, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, '한화', 1265346, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, 'KIA', 1230265, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, '롯데', 1221100, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, '두산', 1055154, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, 'KT', 1051093, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, 'NC', 894777, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2025, '키움', 439756, 'KBO, 2025년 구단별 연봉 상위 40명 합계 금액 발표', '2025-12-18', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=11791'),
  (2026, 'LG', 1372886, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, '삼성', 1371579, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, '한화', 1342938, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, 'SSG', 1236846, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, '두산', 1184409, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, 'KT', 1163666, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, '롯데', 1091220, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, 'KIA', 1065632, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, 'NC', 790685, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273'),
  (2026, '키움', 489044, 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', '2026-12-15', 'https://www.koreabaseball.com/MediaNews/Notice/View.aspx?bdSe=12273');

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤):
-- DROP TABLE `salary_cap_team`;
-- DROP TABLE `salary_cap_season`;
