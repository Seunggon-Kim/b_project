-- futures_season_stats 의 기본 키에 팀을 더합니다(2026-12-24).
-- 2019년 경찰 야구단 기록은 KBO 의 따로 된 화면에 있어, 전역 뒤 원소속팀에서 뛴 선수는 같은 해에 두 줄이 됩니다.
-- 팀이 빈 줄은 없습니다(돌리기 전에 확인). 한 문장이라 실패하면 그대로 남습니다.
ALTER TABLE `futures_season_stats`
  MODIFY COLUMN `team` VARCHAR(16) NOT NULL,
  DROP PRIMARY KEY,
  ADD PRIMARY KEY (`player_id`, `season`, `kind`, `team`);

-- 되돌리기(같은 해에 두 줄인 선수의 경찰 줄을 먼저 지운 뒤):
-- ALTER TABLE `futures_season_stats` DROP PRIMARY KEY, ADD PRIMARY KEY (`player_id`, `season`, `kind`), MODIFY COLUMN `team` VARCHAR(16);
