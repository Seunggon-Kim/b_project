-- 파일이나 합산으로 바꾼 표 9개를 지웁니다(2026-12-31).
-- Worker 와 화면을 먼저 배포한 뒤, 백업을 확인하고 돌립니다. 되돌리려면 백업으로 표를 다시 만들고 옛 버전을 배포합니다.
--   statiz_park_factor, statiz_yearly_constants, meta_backfill : 읽는 곳 없음
--   team_logos                          -> dashboard_js/assets/logos
--   salary_cap_season, salary_cap_team  -> database/salary_cap.json
--   korean_series_champion              -> database/korean_series_champion.json
--   pitch_run_value_zone, batter_pitch_run_value_zone -> swing_take 합산(src/routes/pitchTrend.js)
DROP TABLE IF EXISTS `statiz_park_factor`, `statiz_yearly_constants`, `meta_backfill`, `team_logos`,
  `salary_cap_season`, `salary_cap_team`, `korean_series_champion`, `pitch_run_value_zone`, `batter_pitch_run_value_zone`;
DELETE FROM `meta_table_counts` WHERE `name` IN ('statiz_park_factor', 'statiz_yearly_constants', 'team_logos',
  'salary_cap_season', 'salary_cap_team', 'korean_series_champion', 'pitch_run_value_zone', 'batter_pitch_run_value_zone');
