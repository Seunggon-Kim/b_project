# 2026-07-16 이후 공 위치 보정

네이버 투구 추적값의 시작점이 2026-07-16 경기부터 홈에서 50ft 가 아니라 55ft 인 것으로 보입니다. 수집기가
50 을 고정해 두어 그 뒤 공의 `px`·`pz`·`pfx_*`·`vaa` 가 어긋났습니다. 네이버가 알린 변경은 아니고, 자동
판정(ABS) 일치율로 알아냈습니다(후반기 50ft 77.6%, 55ft 98.7%, 전반기 98.7%).

## 고친 것

- 수집기: `crawler/game_parse.py` 의 `pitch_start_y(경기 날짜)` 하나로 계산과 저장이 같은 값을 씁니다.
- 이미 쌓인 줄: `migration/fix_pitch_start_55ft.py` (92,506줄, 정규시즌 296경기와 포스트시즌 4경기).
- 새 자료 점검: `data_collection/check_pitch_start.py` (읽기만, 예약에는 넣지 않았습니다).

## 운영 반영 순서

허락을 받은 뒤에만 합니다. 다른 세션이 운영 DB 에 쓰는 중이 아닌지 먼저 확인합니다. 프록시를 열고
`BSTATS_MYSQL_SETTINGS` 를 `~/.bstats/mysql_proxy.json` 으로 둡니다.

1. main 에 올립니다. 수집을 다시 켜기 전에 끝나야 합니다. 먼저 켜면 새 공이 다시 50ft 로 쌓입니다.
2. 바뀔 줄을 봅니다. 92,506줄, 300경기가 나와야 합니다.

       py -m migration.fix_pitch_start_55ft --dry-run

3. 고칩니다. 백업 파일을 먼저 쓰고 그 경로를 찍습니다.

       py -m migration.fix_pitch_start_55ft --apply
       py data_collection/check_pitch_start.py --from 20260701 --to 20261231

4. 2026 집계표를 다시 만듭니다. `pitch_arsenal_season.py` 는 `pitch_run_value` 를 읽으므로 `pitch_run_value.py` 뒤에
   돌립니다. 나머지는 순서가 상관없습니다.

       py data_collection/pitch_run_value.py --season 2026
       py data_collection/pitch_arsenal_season.py --season 2026
       py data_collection/batter_pitch_run_value.py --season 2026
       py data_collection/swing_take.py --season 2026
       py data_collection/good_location_season.py --season 2026

   `pitch_run_value.py` 는 `run_expectancy`·`pitch_run_value` 를, `batter_pitch_run_value.py` 는
   `batter_pitch_run_value` 를 함께 다시 씁니다. 이 세 표는 위치를 쓰지 않아 값이 그대로입니다.
5. Pages 를 배포합니다(안내 문구와 아티클). Worker 는 주석만 바뀌어 배포하지 않아도 됩니다.
6. 캐시를 비웁니다(`POST /admin/purge-cache`). 비우지 않으면 2026 구종 추이·가치·선구 응답이 하루 넘게
   옛 값으로 남을 수 있습니다.
7. 빅쿼리 사본을 고칩니다. 주간 작업의 예약이 꺼져 있어 저절로 바뀌지 않습니다. 빈 SQLite 파일을 주면
   모두 MySQL 에서 읽습니다. `good_location_season` 은 빅쿼리에 아직 없어 이때 처음 생깁니다.

       py -m migration.mysql.sqlite_to_bigquery --db 빈파일.db --token-env BQ_TOKEN --tables play_by_play,plate_discipline_league,pitch_run_value_zone,batter_run_value,batter_pitch_run_value_zone,swing_take,pitch_arsenal_season,good_location_season

## 되돌리기

1. Pages 를 앞 배포로 되돌립니다.
2. `py -m migration.fix_pitch_start_55ft --restore 백업파일`
3. 4번 집계를 다시 돌립니다. `good_location_season` 은 7월 9일까지만 세던 앞 코드(4be3d1c)로 돌립니다.
4. 캐시를 비웁니다. 빅쿼리를 이미 바꿨으면 7번을 다시 합니다.

## 남은 것

- `x0`·`z0` 는 원천 값 그대로라 2026-07-16 앞뒤로 재는 거리가 다릅니다. `pitch_arsenal_season` 의
  `rel_x_cm`·`rel_z_cm` 에 두 거리가 섞입니다(공 하나에 높이 약 3cm, 좌우 약 6cm). 화면은 쓰지 않습니다.
- 가로 무브먼트(`pfx_x`)는 구장마다 치우침이 다르고 7월 16일 무렵 또 바뀌었습니다. 이 보정으로 없어지지
  않고 원인은 모릅니다.
