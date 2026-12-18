# play_by_play VAA 칸 추가 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MySQL `play_by_play` 에 공마다 VAA(수직 진입각, 도) 칸 `vaa` 를 두고, 선수 분석 "시즌별 구종 추이" 카드에서 포심 패스트볼·싱커의 VAA 를 보여 줍니다.

**Architecture:** `vaa` 는 MySQL **VIRTUAL 생성 칸**(GENERATED ALWAYS AS … VIRTUAL)입니다. 원천 칸(y0·vy0·vz0·ay·az)에서 MySQL 이 읽을 때 계산하므로, 표를 다시 쓰지 않고(ALGORITHM=INSTANT) 2016~ 모든 행과 앞으로 들어올 행에 값이 생깁니다. 수집 코드는 이 칸을 INSERT 열 목록에서 빼기만 합니다. 표에는 모든 구종의 값을 두고, 화면·API 는 해석 근거가 있는 직구·투심(싱커)만 씁니다.

**Tech Stack:** Cloud SQL MySQL 8.4, Python 수집기(`data_collection/mysql_sink.py`), Cloudflare Worker(`src/`, node --test), 정적 화면(`dashboard_js/`), BigQuery 주간 복사(`migration/mysql/sqlite_to_bigquery.py`).

## Global Constraints

- 식(FanGraphs "A Visualized Primer on VAA"): `vy_f = -√(vy0² - 2·ay·(y0 - 17/12))`, `t = (vy_f - vy0)/ay`, `vz_f = vz0 + az·t`, `VAA = -atan(vz_f/vy_f)` (도). 단위 ft·ft/s·ft/s², y0 는 늘 50.
- 값은 소수 셋째 자리로 반올림(ROUND(…, 3)). 계산할 수 없으면 NULL(추적값 빔, vy0 ≥ 0, 근호 안 ≤ 0, ay = 0).
- 화면·API 는 원천 구종 `'직구', '투심', '싱커'` 만 VAA 를 씁니다(evan 2026-12-18). 화면 이름은 포심 패스트볼·싱커.
- 운영 MySQL 변경·main push·Worker 배포·Pages 배포는 **건마다 evan 허락**. 자동 권한 검사가 막으면 evan 이 PowerShell 로 직접 실행합니다.
- 같은 main 을 여러 세션이 씁니다. push 직전에 `git log origin/main..main --oneline` 을 다시 보고, 허락받은 sha 만 `git push origin <sha>:main` 으로 올립니다.
- 사용자 노출 글은 `습니다/합니다` 체, 이모지 없음, 툴팁에 정의·계산식·주의사항.

## 순서와 이유

운영 API 가 `pbp.vaa` 를 읽으려면 운영 MySQL 에 칸이 먼저 있어야 합니다. 그래서 **ALTER(Task 2) → 검증 → API 배포(Task 4) → 화면 배포(Task 5)** 순서입니다. 되돌릴 때는 반대로 화면·API 를 먼저 되돌리고 칸을 지웁니다.

## 파일 지도

| 파일 | 할 일 |
|---|---|
| `migration/mysql/pbp_vaa.sql` (새로) | 운영에 한 번 돌리는 ALTER 와 되돌리기 문 |
| `migration/mysql/schema.sql` | play_by_play 정의에 vaa 생성 칸 추가(새로 만들 때 같은 표가 되게) |
| `migration/mysql/schema_types.json` | play_by_play 열 목록에 `["vaa", "double"]`, `"generated": ["vaa"]` |
| `data_collection/mysql_sink.py` | `Sink.columns()` 가 생성 칸을 빼고 돌려줌(쓰기용 열) |
| `migration/check_pbp_vaa.py` (새로) | 운영 칸 값이 파이썬 식과 같은지, 리그 평균이 맞는지 검사(읽기만) |
| `database/column_descriptions.json`, `docs/DATABASE_STRUCTURE.md` | vaa 설명(탐색기·계보가 읽음) |
| `src/routes/pitchTrend.js`, `test/pitchtrend.test.js` | vaa_sum·vaa_n 을 `pbp.vaa` 로 집계 |
| `dashboard_js/js/player-analytics/trend.js`, `dashboard_js/pages/player-analytics.html` | VAA 지표·표 열·툴팁 |

---

### Task 1: 스키마 파일과 쓰기 경로가 생성 칸을 안다

**Files:**
- Create: `migration/mysql/pbp_vaa.sql`
- Modify: `migration/mysql/schema.sql` (play_by_play 의 `az` 다음 줄)
- Modify: `migration/mysql/schema_types.json` (play_by_play)
- Modify: `data_collection/mysql_sink.py:69-80`
- Test: `tests/test_mysql_sink.py`, `tests/test_daily_pbp_mysql.py`, `tests/test_mysql_to_sqlite.py`

**Interfaces:**
- Produces: `table_columns(table)` = 모든 열(읽기·복사용, vaa 포함), `writable_columns(table)` = 생성 칸을 뺀 열, `Sink.columns(table)` = `writable_columns(table)`.

- [ ] **Step 1: 실패하는 시험 쓰기** (`tests/test_mysql_sink.py` 끝)

```python
def test_columns_skip_generated_vaa():
    # vaa 는 MySQL 이 계산하는 생성 칸이라 INSERT 에 넣으면 오류(3105)입니다.
    assert "vaa" in ms.table_columns("play_by_play")
    assert "vaa" not in ms.writable_columns("play_by_play")
    assert "vaa" not in ms.Sink(None).columns("play_by_play")
    assert ms.writable_columns("games") == ms.table_columns("games")
```

`tests/test_daily_pbp_mysql.py` 의 열 검사(20행 근처)에 한 줄 더합니다.

```python
    assert "vaa" not in cols
```

`tests/test_mysql_to_sqlite.py` 에 복사본이 vaa 를 갖는지 시험을 더합니다(같은 파일의 기존 sqlite_ddl 시험 모양을 따릅니다).

```python
def test_sqlite_ddl_keeps_generated_vaa_as_plain_column():
    types = json.loads((ROOT / "migration/mysql/schema_types.json").read_text(encoding="utf-8"))
    ddl = m2s.sqlite_ddl("play_by_play", types["play_by_play"], ["pbp_id"])
    assert '"vaa" REAL' in ddl
```

- [ ] **Step 2: 실패 확인**

Run: `py -m pytest tests/test_mysql_sink.py tests/test_daily_pbp_mysql.py tests/test_mysql_to_sqlite.py -q`
Expected: FAIL (`writable_columns` 없음, vaa 없음)

- [ ] **Step 3: 구현**

`schema_types.json` play_by_play 의 `["az", "double"]` 다음에 `["vaa", "double"]` 를 넣고, `"renumber"` 옆에 `"generated": ["vaa"]` 를 둡니다.

`mysql_sink.py`:

```python
def table_columns(table):
    """모든 열입니다(읽기·복사용). 생성 칸도 들어 있습니다."""
    return [c for c, _ in table_spec(table)["columns"]]


def writable_columns(table):
    """INSERT 에 넣을 수 있는 열입니다. MySQL 이 계산하는 생성 칸(vaa 등)은 뺍니다."""
    gen = set(table_spec(table).get("generated", []))
    return [c for c in table_columns(table) if c not in gen]
```

`Sink.columns` 는 `return writable_columns(table)` 로 바꿉니다.

`pbp_vaa.sql`:

```sql
-- play_by_play 에 VAA(수직 진입각, 도) 생성 칸을 둡니다(2026-12-18).
-- VIRTUAL 이라 표를 다시 쓰지 않고(INSTANT) 읽을 때 계산합니다.
-- 식: FanGraphs, 홈플레이트 앞면 y = 17/12 ft. 계산할 수 없으면 NULL.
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
```

`schema.sql` 의 play_by_play 에 `az` 다음 줄로 같은 `vaa … VIRTUAL` 정의를 넣습니다(ALGORITHM 절 없이).

- [ ] **Step 4: 통과 확인, 그리고 다른 쓰기 경로 확인**

Run: `py -m pytest tests -q`
Expected: 이전과 같은 수 통과(새 시험 포함). `rg "sink.columns\(\"play_by_play\"\)|table_columns\(" data_collection migration park_factors scripts` 로 쓰기에 `table_columns` 를 쓰는 곳이 없는지 봅니다(조사 때: daily_pbp_to_d1.py·fill_missing_games.py 는 `sink.columns`, sqlite_to_bigquery.py:531 은 읽기).

- [ ] **Step 5: 커밋**

```bash
git add migration/mysql/pbp_vaa.sql migration/mysql/schema.sql migration/mysql/schema_types.json data_collection/mysql_sink.py tests/
git commit -m "feat(db): play_by_play 에 VAA 생성 칸(vaa) 정의, 쓰기 열에서는 뺌"
```

### Task 2: 운영 MySQL 에 칸 추가와 검증 (evan 허락 필요)

**Files:**
- Create: `migration/check_pbp_vaa.py` (읽기만)

**Interfaces:**
- Consumes: Task 1 의 `pbp_vaa.sql`
- Produces: 운영 `play_by_play.vaa`

- [ ] **Step 1: 검사 스크립트 쓰기** (`migration/check_pbp_vaa.py`)

```python
# -*- coding: utf-8 -*-
"""운영 play_by_play.vaa 가 파이썬 식과 같은지 봅니다(읽기만).

    BSTATS_MYSQL_SETTINGS=~/.bstats/mysql_proxy.json py -m migration.check_pbp_vaa
"""
import math
import sys

from migration.mysql.conn import connect


def vaa_of(y0, vy0, vz0, ay, az):
    if None in (y0, vy0, vz0, ay, az) or vy0 >= 0 or ay == 0:
        return None
    k = vy0 * vy0 - 2 * ay * (y0 - 17 / 12)
    if k <= 0:
        return None
    vyf = -math.sqrt(k)
    vzf = vz0 + az * (vyf - vy0) / ay
    return round(-math.degrees(math.atan(vzf / vyf)), 3)


def main():
    con = connect()
    with con.cursor() as cur:
        cur.execute("SELECT y0, vy0, vz0, ay, az, vaa FROM play_by_play "
                    "WHERE game_date BETWEEN 20240101 AND 20241231 ORDER BY pbp_id LIMIT 20000")
        bad = [r for r in cur.fetchall()
               if (vaa_of(*r[:5]) is None) != (r[5] is None)
               or (r[5] is not None and abs(vaa_of(*r[:5]) - r[5]) > 0.001)]
        print("표본 20,000 행 중 식과 다른 행: %d" % len(bad))
        cur.execute("SELECT pitch_type, COUNT(vaa), ROUND(AVG(vaa), 2) FROM play_by_play "
                    "WHERE game_date BETWEEN 20240101 AND 20241231 "
                    "AND pitch_type IN ('직구', '투심', '커브') GROUP BY pitch_type")
        for t, n, a in cur.fetchall():
            print("2024 %s: %d구, 평균 %s도" % (t, n, a))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
```

기대값(빅쿼리 사본으로 미리 잰 값, 2026-12-18): 2024 직구 -4.93, 투심 -5.70, 커브 -9.52.

- [ ] **Step 2: 운영 적용 전 확인(읽기만)**

`SELECT COUNT(*) FROM information_schema.columns WHERE table_schema='bstats' AND table_name='play_by_play' AND column_name='vaa'` 가 0 인지, 진행 중인 수집 작업이 없는지(daily·weekly 예약은 꺼져 있음) 봅니다.

- [ ] **Step 3: evan 허락 뒤 운영에 ALTER**

loader 계정은 ALTER 권한이 없으므로 migrator(또는 root) 계정으로 `migration/mysql/pbp_vaa.sql` 을 실행합니다. `ALGORITHM=INSTANT` 를 못 하면 MySQL 이 바로 오류를 내고 아무것도 바꾸지 않습니다(그때는 멈추고 evan 에게 알립니다).

- [ ] **Step 4: 검사 실행**

Run: `py -m migration.check_pbp_vaa`
Expected: 다른 행 0, 평균이 위 기대값과 소수 둘째 자리까지 같음.

- [ ] **Step 5: 커밋**

```bash
git add migration/check_pbp_vaa.py
git commit -m "chore(db): 운영 play_by_play.vaa 검사 스크립트"
```

### Task 3: 열 설명·계보

**Files:**
- Modify: `database/column_descriptions.json` (play_by_play, `az` 다음)
- Modify: `docs/DATABASE_STRUCTURE.md` (play_by_play 열 표)
- Regenerate: `dashboard_js/data/table_lineage.json` (`py scripts/build_lineage.py`)

- [ ] **Step 1: 설명 추가**

```json
"vaa": "수직 진입각(VAA, 도). 공이 홈플레이트 앞면(y=17/12ft)을 지날 때 위아래로 들어오는 각도이고 늘 음수입니다. 0 에 가까울수록 flat. MySQL 이 y0·vy0·vz0·ay·az 로 계산하는 칸(FanGraphs 식)이며 추적값이 없으면 NULL",
```

- [ ] **Step 2: 계보 다시 만들고 시험**

Run: `py scripts/build_lineage.py && py -m pytest tests/test_lineage.py -q`
Expected: PASS, `git diff --stat` 에 table_lineage.json 변화가 vaa 설명뿐.

- [ ] **Step 3: 커밋**

```bash
git add database/column_descriptions.json docs/DATABASE_STRUCTURE.md dashboard_js/data/table_lineage.json
git commit -m "docs(db): play_by_play.vaa 열 설명과 계보"
```

### Task 4: pitch_trend API 가 vaa 를 집계

**Files:**
- Modify: `src/routes/pitchTrend.js`
- Test: `test/pitchtrend.test.js`

**Interfaces:**
- Produces: 응답 rows 끝 두 키 `vaa_sum`(직구·투심·싱커 VAA 합, 소수 셋째 자리), `vaa_n`(그 공 수). 다른 구종은 0. by=count·month·game 은 그 뒤에 bc.

- [ ] **Step 1: 시험** (이미 이 브랜치에 있는 VAA 시험 3개를 아래로 바꿈)

```js
test('VAA 는 직구·투심·싱커만, vaa 칸이 있는 공만 셉니다', () => {
  const sql = PITCH_TREND_SQL;
  const cond = sql.slice(sql.indexOf('AS mb_sw,'), sql.indexOf('AS vaa_n'));
  assert.match(cond, /pbp\.pitch_type IN \('직구', '투심', '싱커'\) AND pbp\.vaa IS NOT NULL/);
  assert.match(cond, /THEN pbp\.vaa END/);
});
```

키 순서 시험(`TREND_KEYS.slice(-2)` = vaa_sum·vaa_n, count·month·game 은 그 뒤 bc)은 그대로 둡니다.

- [ ] **Step 2: 실패 확인** — Run: `node --test test/pitchtrend.test.js` → 새 시험 FAIL

- [ ] **Step 3: 구현** — 식 상수(VYF·VAA)를 지우고:

```js
// VAA(수직 진입각)는 play_by_play.vaa(MySQL 생성 칸, migration/mysql/pbp_vaa.sql)입니다.
// 해석 근거(야구공작소 2025-02-24, 포심·투심만 분석)가 있는 직구·투심만 셉니다(evan 2026-12-18).
// 원천 이름 싱커도 화면에서 투심과 합치므로 함께 셉니다.
const VAA_TYPES = ['직구', '투심', '싱커'];
const VAA_OK = `pbp.pitch_type IN (${list(VAA_TYPES)}) AND pbp.vaa IS NOT NULL`;
```

집계 두 줄은 `${sumIf(VAA_OK, 'pbp.vaa')} AS vaa_sum,` 와 `${count(VAA_OK)} AS vaa_n` 입니다.

- [ ] **Step 4: 통과 확인** — Run: `npm test` → 전체 PASS

- [ ] **Step 5: 커밋**

```bash
git add src/routes/pitchTrend.js test/pitchtrend.test.js
git commit -m "feat(api): pitch_trend 에 직구·투심 VAA 합과 공 수(vaa_sum·vaa_n)"
```

### Task 5: 화면 — 시즌별 구종 추이의 VAA 지표와 표 열

**Files:**
- Modify: `dashboard_js/js/player-analytics/trend.js` (SUMS, METRICS '투구' 묶음, fmt, TCOLS, metricOk)
- Modify: `dashboard_js/pages/player-analytics.html` (renderTrend 의 지표 막기)

- [ ] **Step 1: trend.js**

`SUMS` 끝에 `'vaa_sum', 'vaa_n'`(주석: "포심 패스트볼·싱커의 VAA 합과 공 수입니다. 다른 구종은 0 입니다.").

METRICS 의 `spd` 다음:

```js
    { key: 'vaa', group: '투구', label: 'VAA (°)',
      tip: '수직 진입각입니다. 공이 홈플레이트 앞면을 지날 때 위아래로 들어오는 각도이고 늘 - 입니다. 0 에 가까울수록 flat, 멀수록 steep 입니다.\n계산식: vy_f = -√(vy0² - 2·ay·(y0 - 17/12)), t = (vy_f - vy0) ÷ ay, vz_f = vz0 + az·t, VAA = -atan(vz_f ÷ vy_f)\n포심 패스트볼·싱커만 보입니다(구종별일 때만). KBO 2023~2024 분석에서 포심은 flat 할수록 헛스윙이 많았고, 싱커는 로우존에서 steep 할 때 헛스윙이 많았습니다(야구공작소).\n공 추적값이 있는 공만 셉니다(2016 은 절반쯤).',
      v: function (s) { return ratio(s.vaa_sum, s.vaa_n); }, note: function (s) { return comma(s.vaa_n) + '구'; } },
```

`fmt` 에 `if (key === 'vaa') return v.toFixed(2);` (구종끼리 차이가 0.1° 단위라 둘째 자리까지).

TCOLS 의 `수평(cm)` 다음:

```js
    ['VAA(°)', 'vaa', 'VAA(°)\n수직 진입각 평균입니다. 0 에 가까울수록 flat 합니다.\n계산식: VAA = -atan(vz_f ÷ vy_f), 홈플레이트 앞면 기준\n포심 패스트볼·싱커만 계산합니다(다른 구종은 -).', function (s) { return s.vaa_n > 0 ? (s.vaa_sum / s.vaa_n).toFixed(2) : '-'; }],
```

`metricOk` 는 묶음·모든 공에서 VAA 를 막습니다(포심·싱커만 섞인 평균이 되어 뜻이 애매함):

```js
  /** 이 지표를 지금 고른 카운트·단위·Pitches 로 쓸 수 있는지. 구종 가치는 시즌 합계만, VAA 는 구종별에서만. */
  function metricOk(key, cnt, unit, by) {
    if (key === 'vaa' && by && by !== 'pitches') return false;
    return !(key === 'rv' && (cnt || (unit && unit !== 'season')));
  }
```

- [ ] **Step 2: player-analytics.html renderTrend**

`rvOpt` 처리 옆에:

```js
            const vaaOpt = metricSel.querySelector('option[value="vaa"]');
            if (vaaOpt) vaaOpt.disabled = !T.metricOk('vaa', trCnt, trUnit, trBy);
            if (!T.metricOk(trMetric, trCnt, trUnit, trBy)) { trMetric = 'pct'; metricSel.value = 'pct'; }
```

(기존 `if (!T.metricOk(trMetric, trCnt, trUnit))` 줄을 위 마지막 줄로 바꿈.)

- [ ] **Step 3: 미리보기** — 로컬 Worker(`npx wrangler@4 dev --remote`, 운영 MySQL 에 칸이 생긴 뒤)와 `py -m http.server 8765 --bind 127.0.0.2` 로 곽빈(시즌 2026)·박영현(2024)을 열고, 지표 VAA 그래프·표 열·묶음에서 막힘을 헤드리스 Edge PNG 로 바탕화면 폴더에 저장해 evan 에게 보여 줍니다. 박영현 2024 포심이 약 -3.6, 곽빈 2026 포심 약 -4.4 인지 봅니다.

- [ ] **Step 4: 커밋**

```bash
git add dashboard_js/js/player-analytics/trend.js dashboard_js/pages/player-analytics.html
git commit -m "feat(player-analytics): 시즌별 구종 추이에 포심·싱커 VAA 지표와 표 열"
```

### Task 6: 내보내기 (건마다 evan 허락)

- [ ] main 병합 → push 직전 `git log origin/main..main --oneline` 재확인 → 허락받은 sha 만 push
- [ ] Worker 배포(`npx wrangler@4 deploy`), 되돌리기 버전을 `~/.bstats/notes/kbo-api-rollback-version.txt` 에 적음
- [ ] 운영 확인: `/players/<곽빈 ID>/pitch_trend` 에 vaa_sum·vaa_n, `?by=game` 정상, CPU 초과 없음
- [ ] Pages 배포(작업 폴더를 올리므로 `git status --short dashboard_js` 로 남의 변경 없는지 먼저 확인)
- [ ] 빅쿼리: weekly 예약이 꺼져 있어 저절로 복사되지 않습니다. evan 이 원하면 weekly 를 손으로 한 번 돌려 `bstats-kbo.bstats.play_by_play.vaa` 를 확인합니다.

## 되돌리기

1. Pages 를 이전 배포로, Worker 를 노트의 이전 버전으로 되돌립니다(이전 API 는 vaa 를 읽지 않음).
2. `ALTER TABLE play_by_play DROP COLUMN vaa, ALGORITHM=INSTANT;`
3. Task 1 커밋을 revert 합니다(쓰기 열에서 빼는 코드는 생성 칸이 없어도 해가 없음).
