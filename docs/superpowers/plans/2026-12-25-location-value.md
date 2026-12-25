# 위치 가치 칸 구현 계획

설계: `docs/superpowers/specs/2026-12-25-location-value-design.md`. 한 세션에서 차례로 실행합니다. 단계마다 실패하는
시험을 먼저 쓰고, 통과하면 로컬에만 커밋합니다. push, 운영 DB 쓰기, 배포는 하지 않습니다.

## 공통 조건

- 배점 66칸(구종 2 x 카운트 3 x 구역 11), 2017~2026년으로 한 번 만들어 고정
- 보정은 같은 시즌·구종 6묶음·카운트 3묶음의 리그 평균을 뺌. 최소 200구, 소수 둘째 자리
- `n`·`n_good`·`n_great`, 처음 정렬은 바꾸지 않음. 아티클에는 위치 가치 절을 더함

## 1. 계산과 배점표

- 새 파일 `data_collection/location_value.py`, `data_collection/location_value_table.json`, `tests/test_location_value.py`
- `region_of(u, v) -> 0..10`
- `cell_key(group, count) -> 'fb|ahead'` 꼴. 빠른 공이 아니면 모두 `bb`
- `season_values(rows, table=None) -> {(투수, 구종 묶음, 카운트): 리그 평균을 뺀 합}`. 키는 `gl.season_counts` 와 같음
- `add_cells(acc, rows)`, `make_table(acc, seasons) -> dict`: 배점표 만들기
- `py data_collection/location_value.py --from 2017 --to 2026 --write` 로 배점표를 다시 만듦. DB 는 읽기만 함

## 2. 집계표

- 새 파일 `migration/mysql/good_location_value.sql`(ALTER 와 되돌리기)
- `good_location_season.py`: `COLS` 끝에 `loc_value`, `table_rows(season, counts, values)`
- `schema.sql`, `schema_types.json`, `column_descriptions.json`, `lineage_writes.json`

## 3. API 와 화면

- `goodLocation.js`: `cols` 끝에 `loc_value`
- `columns.js`: `lv`(GoodLOC% 바로 뒤), `LV_MIN = 200`
- `page.js` `locValues`: 200구 이상이고 모든 줄에 값이 있을 때만 `100 x 합 ÷ 공 수`
- 계보 다시 만들기

## 4. 확인

- 운영 DB 를 읽기만 해서 10시즌의 `n`·`n_good`·`n_great` 가 저장된 값과 같은지, 2026년 순위가 설계와 같은지
- 연습용 로컬 MySQL 에서 칸 추가 → 채우기 → 다시 채우기 → 칸 삭제
- 파이썬·노드 전체 시험, 화면 미리보기(밝은·다크·휴대폰)
