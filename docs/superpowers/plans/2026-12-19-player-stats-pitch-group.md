# 선수 통계 '구종' 묶음 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 선수 통계(player-stats) 투구 탭에 '구종' 묶음을 더해, 투수·시즌마다 구종별 구사율·구속·무브먼트·VAA(포심·싱커)와 릴리스 높이·좌우(홈에서 50ft)를 보입니다.

**Architecture:** 시즌 전체 play_by_play 를 화면이 열릴 때 집계하면 운영 MySQL 에서 2분을 넘습니다(2026-12-18 실측). 그래서 구종 가치(`pitch_run_value.py`)와 같은 방식으로 **시즌 단위 미리 계산 표** `pitch_arsenal_season` 을 만들고, 새 API `GET /stats/pitch_arsenal?season=` 이 그 표를 내주며, 화면은 '구종' 묶음을 열 때만 받아 선수 줄에 붙입니다.

**Tech Stack:** Python(`data_collection/`, `mysql_sink`), Cloud SQL MySQL 8.4, Cloudflare Worker(`src/`, node --test), 정적 화면(`dashboard_js/js/stats/*`, `js/player-stats/page.js`).

## 확인된 사실 (2026-12-18~19)

- 공식 투수 기록(`kbo_official_pitcher_stats.player_id`)과 투구 기록(`play_by_play.pitcher_ID`)은 2016~2026 모든 시즌에서 100% 이어집니다(빅쿼리 사본으로 확인).
- `x0`·`z0` 는 홈플레이트 뒤 꼭짓점에서 **50ft 지점**의 공 위치입니다. (x0, 50, z0) 에서 9개 값으로 굴린 위치가 `px`·`pz`(홈플레이트 앞면 17/12ft)와 0.01cm 이내로 맞습니다(2024 222,243구). 익스텐션은 데이터에 없어 실제 릴리스·익스텐션은 내지 않습니다.
- 단위: `speed` km/h, `pfx_x`·`pfx_z` 인치(화면은 ×2.54 로 cm), `x0`·`z0` ft(×30.48 로 cm), `vaa` 도(MySQL 생성 칸).
- 원천 구종 이름 → 코드: 직구 FF, 투심·싱커 SI, 커터 FC, 슬라이더 SL, 스위퍼 ST, 커브 CU, 체인지업 CH, 포크 FS, 너클볼 KN, 슬러브 SV. 화면 이름은 `movement.pitchName`(포심 패스트볼·싱커·스플리터 등)을 씁니다.
- 2016 은 공 추적값이 절반쯤입니다.

## Global Constraints

- 정규시즌만 셉니다(구종 가치와 같은 경기 ID 규칙). 구사율 분모는 그 투수가 그 시즌 던진 구종이 있는 공 전부입니다(선수 분석 구사율과 같음).
- 구속·무브먼트·VAA·릴리스는 **그 구종을 50구 이상** 던졌을 때만 값을 보이고, 아니면 `-` 입니다. 구사율은 1구라도 있으면 보입니다.
- VAA 는 포심 패스트볼·싱커만 보입니다(해석 근거, evan 2026-12-18).
- 무브먼트 부호는 선수 분석과 같습니다(포수 시점, 수평 + 는 1루 쪽, 수직 + 는 솟는 쪽, 중력 뺀 Induced).
- 툴팁(`desc`·`formula`)에 정의·계산식·주의(50ft 기준, 2016 절반 추적, 50구 기준)를 적습니다. 사용자 노출 글은 `습니다/합니다` 체, 이모지 없음. 사이트 글꼴은 그대로 둡니다.
- 운영 MySQL 표 만들기·2016~2026 계산 적재·main push·Worker·Pages 배포는 **건마다 evan 허락**. push 직전에 origin 과 다시 대조합니다.
- 운영 MySQL 에서 시즌 전체 집계 질의를 시험으로 돌리지 않습니다(시험·검산은 빅쿼리 사본).

## 화면 설계

투구 탭 묶음 줄에 `구종` 버튼을 더합니다(상황 묶음이 타격 탭에만 있는 것처럼 투구 탭에만). '구종' 묶음에서만 보이는 **구종 고르기** 칸이 생깁니다. 칸이 너무 많아지지 않게 고른 것에 따라 칸이 바뀝니다.

| 구종 고르기 | 보이는 칸 |
|---|---|
| 요약(기본) | 포심% · 싱커% · 커터% · 슬라이더% · 커브% · 체인지업% · 스플리터% · 포심 km/h · 포심 수직(cm) · 포심 VAA · 릴리스 높이(50ft) · 릴리스 좌우(50ft) |
| 포심 패스트볼 · 싱커 | 투구 수 · % · km/h · 수직(cm) · 수평(cm) · VAA · 릴리스 높이(50ft) · 릴리스 좌우(50ft) |
| 커터 · 슬라이더 · 스위퍼 · 커브 · 체인지업 · 스플리터 | 투구 수 · % · km/h · 수직(cm) · 수평(cm) · 릴리스 높이(50ft) · 릴리스 좌우(50ft) |

- 요약의 릴리스는 모든 구종을 합친 평균(공 수 가중), 구종을 고르면 그 구종의 평균입니다.
- 기본 정렬: 요약은 포심 km/h 내림차순, 구종을 고르면 그 구종 km/h 내림차순.
- 주소에 `pt`(요약이면 없음, 아니면 FF·SI 등)를 남겨 링크 복사로 같은 화면이 열리게 합니다.
- '사용자 지정' 묶음에는 이번에 넣지 않습니다(칸이 60개 가까이 늘어 고르기 목록이 길어짐). 필요하면 다음에 요약 칸만 넣습니다.
- 2016 을 고르면 "2016 은 공 추적이 절반쯤이라 구속·무브먼트·VAA·릴리스가 일부 공으로만 계산됩니다" 안내를 띄웁니다.

## 파일 지도

| 파일 | 할 일 |
|---|---|
| `migration/mysql/pitch_arsenal_season.sql` (새로) | 운영에 한 번 돌리는 CREATE TABLE·되돌리기 |
| `migration/mysql/schema.sql`, `schema_types.json` | 표 정의 |
| `data_collection/pitch_arsenal_season.py` (새로) | 시즌 PBP 를 읽어 (투수, 구종) 집계, 시즌 단위로 지우고 넣기 |
| `tests/test_pitch_arsenal_season.py` (새로) | 집계 규칙 시험 |
| `.github/workflows/daily.yml` | 구종 가치 다음에 `--current` 단계와 실행 기록(job `pitch_arsenal`) |
| `database/lineage_writes.json`, `database/column_descriptions.json`, `dashboard_js/data/table_lineage.json` | 계보·설명 |
| `src/routes/pitcharsenal.js` (새로), `src/index.js`, `test/pitcharsenal.test.js` | `GET /stats/pitch_arsenal?season=` |
| `dashboard_js/js/stats/data.js` | `loadArsenal(base, season)` |
| `dashboard_js/js/stats/columns.js` | 구종 칸 정의(`PPIT` 에 더함)·`PGROUPS.pit.pitch` |
| `dashboard_js/js/stats/metrics.js` | `attachArsenal(rows, arsenal)`·구종 칸 값 |
| `dashboard_js/js/player-stats/page.js`, `dashboard_js/pages/player-stats.html` | 묶음 버튼·구종 고르기·주소·정렬·안내 |
| `test/stats_pitch_group.test.js` (새로) | 화면 순수 함수 시험(vm 으로 불러옴) |

---

### Task 1: 표와 계산 스크립트

**Files:** Create `migration/mysql/pitch_arsenal_season.sql`, `data_collection/pitch_arsenal_season.py`, `tests/test_pitch_arsenal_season.py`; Modify `migration/mysql/schema.sql`, `schema_types.json`

**Interfaces:**
- Produces 표 `pitch_arsenal_season(season SMALLINT, pitcher_ID INT UNSIGNED, pitch_code VARCHAR(4), n INT, n_trk INT, speed DOUBLE, pfx_x_cm DOUBLE, pfx_z_cm DOUBLE, vaa DOUBLE, rel_x_cm DOUBLE, rel_z_cm DOUBLE, updated_at VARCHAR(32), PRIMARY KEY(season, pitcher_ID, pitch_code))`
  - `n`: 그 구종 공 수(정규시즌, 구종 있음). `n_trk`: 그중 추적값(구속·무브먼트·x0·z0)이 있는 공 수. 평균 칸은 소수 셋째 자리, 공이 없으면 NULL.
- Produces `pitch_arsenal_season.code_of(raw) -> str`, `aggregate(rows) -> list[dict]`, `main(argv)`(`--season`·`--current`·`--from/--to`·`--dry-run`, `pitch_run_value.py` 와 같은 인자)

- [ ] **Step 1: 시험**

```python
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from data_collection import pitch_arsenal_season as m  # noqa: E402


def row(pid, t, spd=150.0, px=-5.0, pz=15.0, x0=-1.0, z0=6.0, vaa=-4.5):
    return {"pitcher_ID": pid, "pitch_type": t, "speed": spd, "pfx_x": px, "pfx_z": pz,
            "x0": x0, "z0": z0, "vaa": vaa}


def test_code_of():
    assert [m.code_of(t) for t in ("직구", "투심", "싱커", "포크", "스위퍼", "모름")] == \
        ["FF", "SI", "SI", "FS", "ST", "OT"]


def test_aggregate_units_and_counts():
    rows = [row(1, "직구", spd=150), row(1, "직구", spd=152), row(1, "투심", spd=145),
            row(1, "직구", spd=None, px=None, pz=None, x0=None, z0=None, vaa=None)]
    out = {(r["pitcher_ID"], r["pitch_code"]): r for r in m.aggregate(2026, rows)}
    ff = out[(1, "FF")]
    assert ff["n"] == 3 and ff["n_trk"] == 2
    assert ff["speed"] == 151.0
    assert ff["pfx_z_cm"] == round(15.0 * 2.54, 3) and ff["pfx_x_cm"] == round(-5.0 * 2.54, 3)
    assert ff["rel_z_cm"] == round(6.0 * 30.48, 3) and ff["rel_x_cm"] == round(-1.0 * 30.48, 3)
    assert ff["vaa"] == -4.5
    assert out[(1, "SI")]["n"] == 1


def test_speed_zero_is_not_tracked():
    out = m.aggregate(2026, [row(1, "직구", spd=0), row(1, "직구", spd=140)])
    assert out[0]["speed"] == 140.0
```

- [ ] **Step 2: 실패 확인** — `py -m pytest tests/test_pitch_arsenal_season.py -q`
- [ ] **Step 3: 구현** — `pitch_run_value.py` 의 `seasons_from_args`·`NON_REGULAR`·연결·시즌 단위 쓰기(`DELETE … WHERE season=%s` 후 넣기, `refresh_count`)를 그대로 따릅니다. 읽는 질의는 `SELECT pitcher_ID, pitch_type, speed, pfx_x, pfx_z, x0, z0, vaa FROM play_by_play WHERE game_date >= %s AND game_date < %s AND <정규시즌> AND pitch_type IS NOT NULL AND pitch_type NOT IN ('', '-', 'null')`. 구속은 `speed > 0`, 무브먼트는 `pfx_x`·`pfx_z` 둘 다, 릴리스는 `x0`·`z0` 둘 다, VAA 는 `vaa` 가 있을 때 평균에 넣습니다. `n_trk` 는 구속·무브먼트·릴리스가 모두 있는 공 수입니다.
- [ ] **Step 4: 빅쿼리 사본으로 검산** — 2024 곽빈(68220) FF 의 구속·수직 무브먼트가 선수 분석 '시즌별 구종 추이' 표(148.4 km/h, 25.3cm)와 같고, VAA 가 -4.83 인지 빅쿼리 질의로 같은 식을 돌려 봅니다(운영 MySQL 에서는 돌리지 않음).
- [ ] **Step 5: 커밋** — `feat(stats): 투수·시즌·구종 집계 표 pitch_arsenal_season 과 계산 스크립트`

### Task 2: daily 단계·계보·설명

**Files:** `.github/workflows/daily.yml`(구종 가치 결과 기록 다음에 "구종 집계 계산" `python data_collection/pitch_arsenal_season.py --current` + `record_job_run.py --job pitch_arsenal`), `database/lineage_writes.json`(scripts 항목: writes `pitch_arsenal_season`, reads `play_by_play`, status_keys `{"daily": "pitch_arsenal"}`), `database/column_descriptions.json`(표·열 설명, 분류는 구종 가치와 같은 곳), `py scripts/build_lineage.py`

- [ ] `py -m pytest tests -q`(계보 시험 포함)와 `npm test` 통과 → 커밋 `feat(daily): 구종 집계 단계와 계보·설명`

(daily 예약은 지금 꺼져 있어 이 단계는 수집을 다시 켤 때 돕니다. 그 전에는 Task 6 에서 손으로 채웁니다.)

### Task 3: API `GET /stats/pitch_arsenal?season=`

**Files:** Create `src/routes/pitcharsenal.js`, `test/pitcharsenal.test.js`; Modify `src/index.js`

**Interfaces:**
- 응답 `{ season, cols: ['pitcher_ID','pitch_code','n','n_trk','speed','pfx_x_cm','pfx_z_cm','vaa','rel_x_cm','rel_z_cm'], rows: [[…], …] }`(행 배열로 Worker CPU 를 줄임, `pitch_trend?by=game` 과 같은 모양). 캐시는 기본(엣지 1시간).
- `season` 이 없거나 숫자가 아니면 400, 표에 그 시즌이 없으면 `rows: []`.

- [ ] 시험(가짜 DB): 열 순서, 숫자 변환, 400, 빈 시즌 → 구현(`jsonRowsOnce` 또는 `raw()`) → `npm test` → 커밋 `feat(api): GET /stats/pitch_arsenal 투수·구종 시즌 집계`

### Task 4: 화면 순수 함수(칸 정의·붙이기)

**Files:** `dashboard_js/js/stats/data.js`(`loadArsenal`, 캐시 키 `pitch_arsenal_<season>`), `dashboard_js/js/stats/columns.js`, `dashboard_js/js/stats/metrics.js`, Test `test/stats_pitch_group.test.js`

**Interfaces:**
- `TS.metrics.attachArsenal(rows, arsenal)` → 각 줄에 `ars = { total, by: { FF: {...}, SI: {...} }, rel: {x, z, n} }` 를 붙임(`row.player_id` 와 `pitcher_ID` 로 잇기).
- 칸 키 규칙: 요약 `ff_pct`·`si_pct`·…·`ff_kmh`·`ff_ivb`·`ff_vaa`·`rel_z`·`rel_x`, 구종 화면 `pt_n`·`pt_pct`·`pt_kmh`·`pt_ivb`·`pt_hb`·`pt_vaa`·`pt_rel_z`·`pt_rel_x`(고른 구종을 읽음).
- `TS.columns.pitchKeys(pt)` → 위 표의 칸 목록(pt 가 FF·SI 가 아니면 `pt_vaa` 없음).

- [ ] 시험: 50구 미만이면 구속·무브먼트·VAA·릴리스가 null, 구사율은 그대로 / 릴리스 요약은 구종 공 수 가중 평균 / FF·SI 외에는 VAA 칸 없음 / 선수 분석 표와 같은 값(곽빈 2024 FF 148.4·25.3) → 구현 → 커밋 `feat(player-stats): 구종 칸 정의와 집계 붙이기`

### Task 5: 화면 연결

**Files:** `dashboard_js/pages/player-stats.html`(묶음 버튼 `구종`(id `group-pitch`), 구종 고르기 select `pt-select`), `dashboard_js/js/player-stats/page.js`(`GROUPS_BY_TAB.pit` 에 `pitch`, 상태 `pt`·주소, `ensureData` 가 구종 묶음일 때만 `loadArsenal`, `syncTabs` 가 투구 탭에서만 버튼·select 보임, 기본 정렬, 2016 안내)

- [ ] 미리보기: 로컬 Worker + 화면 사본으로 2024 요약·포심·슬라이더, 2016 안내, 타격 탭에서 버튼이 숨는지를 PNG 로 바탕화면 폴더에 둡니다.
- [ ] 커밋 `feat(player-stats): 투구 탭 '구종' 묶음(구종 고르기·주소·정렬)`

### Task 6: 운영 반영 (건마다 evan 허락)

1. 운영 MySQL 에 표 만들기(migrator).
2. 2016~2026 계산 적재(loader, `--from 2016 --to 2026`). 시즌마다 전체 PBP 를 읽어 한 시즌에 수 분 걸릴 수 있으므로 백그라운드로, 시즌 사이 쉬는 시간을 둡니다(구종 가치 daily 와 같은 읽기 양). 끝나면 시즌별 행 수를 보고합니다.
3. push → Worker 배포(되돌리기 버전 노트) → **몇 분 뒤** 운영 확인(배포 직후 옛 버전 404 캐시 주의) → Pages 배포 → 운영 화면 PNG.

## 되돌리기

Pages·Worker 를 이전 배포로, `DROP TABLE pitch_arsenal_season;`, daily 단계 커밋 revert.
