# 선수 사진 MySQL 보관 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 네이버 선수 사진을 한 번 받아 MySQL `player_photos` 에 두고, Worker `/photo/:id` 로 내보내 선수 분석 머리 배너에 다시 사진이 보이게 합니다.

**Architecture:** 팀 로고(`team_logos` 표 + `src/routes/logo.js` + `cachepolicy.js` 의 `STATIC_LONG`)와 같은 모양입니다. 받는 스크립트가 MySQL 에 BLOB 으로 넣고, Worker 가 한 행을 읽어 이미지로 내보내며 엣지에 7일 캐시합니다. Worker 변수 `PLAYER_PHOTOS=off` 하나로 모든 사진을 내릴 수 있습니다.

**Tech Stack:** Python 수집기(`data_collection/`, `mysql_sink`), Cloud SQL MySQL 8.4, Cloudflare Worker(`src/`, node --test), 정적 화면(`dashboard_js/`).

## 배경과 결정 (2026-12-18)

- 네이버 이미지 서버는 외부 Referer(`https://bstats.pages.dev/`)에 403 을 줍니다. 그래서 운영 화면의 선수 사진이 모두 '사진 없음'입니다. Referer 가 없으면 200 PNG(210×262, 약 60KB)입니다.
- 네이버 약관(2026-12-16 시행)의 타인 콘텐츠 이용·자동화 수집 조항과 선수 초상권 위험을 evan 에게 알렸고, evan 이 알고 진행하기로 했습니다. 저장은 MySQL(evan).
- 위험을 줄이는 장치: 천천히 한 번 받기(1.1초 간격), 출처 표시("사진: 네이버 스포츠"), `PLAYER_PHOTOS=off` 로 즉시 내리기, 빅쿼리·데이터 탐색에는 싣지 않기.

## Global Constraints

- 사진 요청은 **Referer 를 보내지 않습니다**(네이버 Referer 를 흉내 내지 않음). User-Agent 는 일반 브라우저 값, 간격은 `naver_http.MIN_GAP_SEC`(1.1초) 이상.
- 이미지는 받은 바이트 그대로 둡니다(다시 압축하지 않음). `sha256` 이 같으면 다시 쓰지 않습니다.
- 운영 MySQL 표 만들기·사진 적재·main push·Worker 배포·Pages 배포는 **건마다 evan 허락**. push 직전에 `git log origin/main..HEAD --oneline` 을 다시 보고 허락받은 sha 만 올립니다.
- 사용자 노출 글은 `습니다/합니다` 체, 이모지 없음.
- 새 스크립트는 `database/lineage_writes.json` 의 `scripts` 에 적어야 `tests/test_lineage.py` 가 통과합니다.

## 파일 지도

| 파일 | 할 일 |
|---|---|
| `migration/mysql/player_photos.sql` (새로) | 운영에 한 번 돌리는 CREATE TABLE 과 되돌리기 |
| `migration/mysql/schema.sql`, `schema_types.json` | `player_photos` 정의 |
| `data_collection/naver_player_photos.py` (새로) | 사진 받기·MySQL 적재(빠진 선수만, `--refresh` 면 전부 대조) |
| `tests/test_naver_player_photos.py` (새로) | 받기 규칙 시험(가짜 HTTP·가짜 Sink) |
| `migration/mysql/sqlite_to_bigquery.py`, `tests/test_sqlite_to_bigquery.py` | `player_photos` 복사 제외 |
| `src/routes/photo.js` (새로), `src/index.js`, `src/lib/cachepolicy.js` | `GET /photo/:id`, 7일 캐시, `PLAYER_PHOTOS=off` |
| `src/routes/dbexplorer.js` | 데이터 탐색 목록·표 보기에서 `player_photos` 숨김 |
| `test/photo.test.js` (새로), `test/cachepolicy.test.js`, `test/dbexplorer*.test.js` | 위 시험 |
| `dashboard_js/pages/player-analytics.html`, `dashboard_js/css/player-analytics.css` | 머리 배너 사진 주소·출처 표시 |
| `database/column_descriptions.json`, `database/lineage_writes.json`, `dashboard_js/data/table_lineage.json` | 설명·계보 |

---

### Task 1: 표 정의와 받기 스크립트

**Files:**
- Create: `migration/mysql/player_photos.sql`, `data_collection/naver_player_photos.py`, `tests/test_naver_player_photos.py`
- Modify: `migration/mysql/schema.sql`(team_logos 다음), `migration/mysql/schema_types.json`

**Interfaces:**
- Produces: 표 `player_photos(player_id INT UNSIGNED PK, mime VARCHAR(32) NOT NULL, image MEDIUMBLOB NOT NULL, byte_size INT, sha256 CHAR(64), source_url VARCHAR(255), fetched_at VARCHAR(32))`
- Produces: `naver_player_photos.fetch_photo(pid, opener) -> (mime, bytes) | None`(404 면 None), `rows_to_write(targets, existing_sha, fetched) -> list[dict]`, `main(argv) -> int`

- [ ] **Step 1: 시험 먼저** (`tests/test_naver_player_photos.py`)

```python
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "data_collection"))

import naver_player_photos as m  # noqa: E402

PNG = b"\x89PNG\r\n\x1a\n" + b"x" * 100


class Resp:
    def __init__(self, status, body=b"", ctype="image/png"):
        self.status, self.body, self.headers = status, body, {"Content-Type": ctype}

    def read(self):
        return self.body


def test_fetch_sends_no_referer_and_returns_png():
    seen = {}

    def opener(req):
        seen.update(req.headers)
        return Resp(200, PNG)

    assert m.fetch_photo(55268, opener) == ("image/png", PNG)
    assert not any(k.lower() == "referer" for k in seen)


def test_fetch_404_is_none_and_html_is_error():
    assert m.fetch_photo(1, lambda req: Resp(404)) is None
    # 403 HTML(차단)이 이미지로 들어가면 안 됩니다.
    try:
        m.fetch_photo(1, lambda req: Resp(200, b"<html>", "text/html"))
        assert False, "html 을 받아들이면 안 됩니다"
    except ValueError:
        pass


def test_rows_to_write_skips_same_sha():
    same = hashlib.sha256(PNG).hexdigest()
    rows = m.rows_to_write([(1, "u1"), (2, "u2")], {1: same},
                           {1: ("image/png", PNG), 2: ("image/png", PNG)})
    assert [r["player_id"] for r in rows] == [2]
    assert rows[0]["sha256"] == same and rows[0]["byte_size"] == len(PNG)
```

- [ ] **Step 2: 실패 확인** — `py -m pytest tests/test_naver_player_photos.py -q` → 모듈 없음으로 FAIL

- [ ] **Step 3: 구현**

`migration/mysql/player_photos.sql`:

```sql
-- 선수 사진(2026-12-18). 네이버 스포츠 사진을 한 번 받아 둡니다(data_collection/naver_player_photos.py).
-- Worker GET /photo/:id 가 읽습니다. 빅쿼리 복사·데이터 탐색에서는 뺍니다.
CREATE TABLE `player_photos` (
  `player_id` INT UNSIGNED NOT NULL,
  `mime` VARCHAR(32) NOT NULL,
  `image` MEDIUMBLOB NOT NULL,
  `byte_size` INT,
  `sha256` CHAR(64),
  `source_url` VARCHAR(255),
  `fetched_at` VARCHAR(32),
  PRIMARY KEY (`player_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 되돌리기(화면·Worker 를 먼저 되돌린 뒤): DROP TABLE `player_photos`;
```

`schema.sql` 에 같은 CREATE TABLE, `schema_types.json` 에
`"player_photos": {"columns": [["player_id","int"],["mime","text"],["image","blob"],["byte_size","int"],["sha256","text"],["source_url","text"],["fetched_at","text"]], "renumber": null}`.

`data_collection/naver_player_photos.py`:

```python
# -*- coding: utf-8 -*-
"""네이버 스포츠 선수 사진을 받아 MySQL player_photos 에 둡니다(2026-12-18).

    BSTATS_MYSQL_SETTINGS=~/.bstats/mysql_loader_proxy.json \\
        py data_collection/naver_player_photos.py [--refresh] [--limit N] [--dry-run]

대상은 players.image_url 이 네이버 사진 주소인 선수입니다. 기본은 아직 사진이
없는 선수만 받고, --refresh 면 모두 다시 받아 sha256 이 바뀐 것만 고칩니다.

네이버 이미지 서버는 외부 사이트 Referer 에 403 을 줍니다. 그래서 화면이 네이버
주소를 직접 쓰지 못하고 이 표를 씁니다. 요청에는 Referer 를 넣지 않고, 간격은
naver_http.MIN_GAP_SEC 입니다. 권리 위험은 evan 이 알고 정했습니다(계획서).
"""
import argparse
import datetime
import hashlib
import sys
import time
import urllib.error
import urllib.request

import naver_http
from mysql_sink import mirror

UA = naver_http.UA
NAVER_PREFIX = "https://sports-phinf.pstatic.net/player/kbo/"
COLS = ["player_id", "mime", "image", "byte_size", "sha256", "source_url", "fetched_at"]


def _open(req):
    try:
        return urllib.request.urlopen(req, timeout=20)
    except urllib.error.HTTPError as e:
        return e


def fetch_photo(pid, opener=_open, url=None):
    """사진 (mime, 바이트) 입니다. 없는 선수(404)는 None, 이미지가 아니면 ValueError."""
    u = url or "%sdefault/%d.png" % (NAVER_PREFIX, int(pid))
    res = opener(urllib.request.Request(u, headers={"User-Agent": UA}))
    status = getattr(res, "status", None) or getattr(res, "code", None)
    if status == 404:
        return None
    if status != 200:
        raise ValueError("%s: HTTP %s" % (u, status))
    mime = (res.headers.get("Content-Type") or "").split(";")[0].strip()
    if not mime.startswith("image/"):
        raise ValueError("%s: 이미지가 아닙니다(%s)" % (u, mime))
    return mime, res.read()


def rows_to_write(targets, existing_sha, fetched):
    """받은 사진 가운데 새것·바뀐 것만 행으로 만듭니다."""
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    out = []
    for pid, url in targets:
        got = fetched.get(pid)
        if not got:
            continue
        mime, data = got
        sha = hashlib.sha256(data).hexdigest()
        if existing_sha.get(pid) == sha:
            continue
        out.append({"player_id": pid, "mime": mime, "image": data, "byte_size": len(data),
                    "sha256": sha, "source_url": url, "fetched_at": now})
    return out


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true", help="있는 사진도 다시 받아 대조")
    ap.add_argument("--limit", type=int, default=0, help="앞의 N 명만(시험용)")
    ap.add_argument("--dry-run", action="store_true", help="받기만 하고 쓰지 않음")
    args = ap.parse_args(argv)

    def work(sink):
        players = sink.query("SELECT player_id, image_url FROM players "
                             "WHERE image_url LIKE %s ORDER BY player_id", [NAVER_PREFIX + "%"])
        have = {int(r["player_id"]): r["sha256"]
                for r in sink.query("SELECT player_id, sha256 FROM player_photos")}
        targets = [(int(r["player_id"]), r["image_url"]) for r in players
                   if args.refresh or int(r["player_id"]) not in have]
        if args.limit:
            targets = targets[:args.limit]
        print("대상 %d명 (사진 있는 선수 %d명)" % (len(targets), len(have)))
        fetched, missing, failed = {}, 0, 0
        for i, (pid, url) in enumerate(targets, 1):
            try:
                got = fetch_photo(pid, url=url)
            except ValueError as e:
                failed += 1
                print("  실패 %s" % e)
                got = None
            if got is None:
                missing += 1
            else:
                fetched[pid] = got
            if i % 100 == 0:
                print("  %d/%d" % (i, len(targets)))
            time.sleep(naver_http.MIN_GAP_SEC)
        rows = rows_to_write(targets, have, fetched)
        print("받음 %d, 없음(404) %d, 실패 %d, 쓸 행 %d" % (len(fetched), missing - failed, failed, len(rows)))
        if args.dry_run:
            print("[dry-run] 쓰지 않았습니다.")
            return 0
        sink.upsert("player_photos", COLS, ["player_id"], rows)
        sink.refresh_count("player_photos")
        return len(rows)

    mirror("player_photos", work)
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

(`mirror(job, fn)` 의 job 이름 규칙과 dry-run 때 트랜잭션을 여는지는 `mysql_sink.py:186` 을 읽고 맞춥니다. `naver_http.UA` 가 없으면 그 모듈의 브라우저 UA 상수 이름을 씁니다.)

- [ ] **Step 4: 통과 확인** — `py -m pytest tests -q` → 전부 PASS
- [ ] **Step 5: 커밋** — `feat(photos): player_photos 표 정의와 네이버 사진 받기 스크립트`

### Task 2: 빅쿼리 복사에서 빼기

**Files:** Modify `migration/mysql/sqlite_to_bigquery.py` (`plan`), Test `tests/test_sqlite_to_bigquery.py`

- [ ] **Step 1: 시험**

```python
def test_plan_skips_player_photos():
    copy, skipped = m.plan({"player_photos": ["player_id"], "games": ["gameID"]}, set())
    assert ("games", m.MYSQL) in copy
    assert [t for t, _ in skipped] == ["player_photos"]
```

- [ ] **Step 2: 실패 확인 → Step 3: 구현** — 모듈 위에 `NO_COPY = {"player_photos": "사진 BLOB 이라 빅쿼리에 복사하지 않습니다"}`, `plan` 의 `SNAPSHOT_TABLE` 분기 다음에 `elif t in NO_COPY: skipped.append((t, NO_COPY[t]))`. `main` 이 `wanted and skipped` 일 때 멈추는 줄(666)은 그대로 둡니다(명시적으로 이 표를 고른 경우만 해당).
- [ ] **Step 4: 통과 → Step 5: 커밋** — `feat(weekly): 빅쿼리 복사에서 player_photos 를 뺌`

### Task 3: Worker `/photo/:id` 와 데이터 탐색 숨김

**Files:**
- Create: `src/routes/photo.js`, `test/photo.test.js`
- Modify: `src/index.js`(`/logo/:code` 옆), `src/lib/cachepolicy.js`(`STATIC_LONG`), `src/routes/dbexplorer.js`, `wrangler.toml`(`[vars] PLAYER_PHOTOS = "on"`)

**Interfaces:**
- Produces: `GET /photo/:id` → 200 이미지(content-type = mime) | 404 JSON. `PLAYER_PHOTOS` 가 `"off"` 면 늘 404.

- [ ] **Step 1: 시험** (`test/photo.test.js`)

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photo } from '../src/routes/photo.js';
import { cacheControlFor } from '../src/lib/cachepolicy.js';

function db(row) {
  return { prepare(sql) { return { sql, bind() { return this; }, async first() { return row; } }; } };
}
const req = new Request('https://x.test/photo/55268');

test('사진이 있으면 받은 바이트 그대로, mime 그대로', async () => {
  const res = await photo(req, { MYSQL: db({ mime: 'image/png', image: [137, 80, 78, 71] }) }, {}, { id: '55268' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [137, 80, 78, 71]);
});

test('없거나 숫자가 아니면 404', async () => {
  assert.equal((await photo(req, { MYSQL: db(null) }, {}, { id: '1' })).status, 404);
  assert.equal((await photo(req, { MYSQL: db({}) }, {}, { id: 'abc' })).status, 404);
});

test('PLAYER_PHOTOS=off 면 DB 를 읽지 않고 404', async () => {
  const env = { PLAYER_PHOTOS: 'off', MYSQL: { prepare() { throw new Error('읽으면 안 됨'); } } };
  assert.equal((await photo(req, env, {}, { id: '55268' })).status, 404);
});

test('/photo/ 는 로고처럼 7일 캐시', () => {
  assert.equal(cacheControlFor('/photo/55268'), 'public, max-age=604800');
});
```

데이터 탐색 시험(기존 `test/dbexplorer*.test.js` 모양을 따름): `/db/tables` 목록과 `/db/table/player_photos` 가 `KBO_TOS_HIDDEN_TABLES` 와 같은 길(404)로 숨는지.

- [ ] **Step 2: 실패 확인 → Step 3: 구현** — `src/routes/photo.js`:

```js
import { json } from '../lib/respond.js';

/**
 * 선수 사진입니다(2026-12-18). player_photos 의 BLOB 을 그대로 내보냅니다.
 * 팀 로고(routes/logo.js)와 같은 모양이고, 캐시는 cachepolicy.js 의 STATIC_LONG(7일)입니다.
 * PLAYER_PHOTOS 가 'off' 면 모두 404 입니다(사진을 바로 내릴 때, 엣지 캐시는 /admin/purge-cache).
 */
export async function photo(request, env, ctx, params) {
  const id = String(params.id || '');
  if (env.PLAYER_PHOTOS === 'off' || !/^\d{1,9}$/.test(id)) return json({ detail: 'photo not found' }, 404);
  const row = await env.MYSQL.prepare('SELECT mime, image FROM player_photos WHERE player_id = ?')
    .bind(Number(id)).first();
  if (!row || !row.image) return json({ detail: 'photo not found' }, 404);
  const body = Array.isArray(row.image) ? new Uint8Array(row.image) : row.image;
  return new Response(body, { headers: { 'content-type': row.mime, 'access-control-allow-origin': '*' } });
}
```

`index.js`: `import { photo } from './routes/photo.js';`, `router.add('GET', '/photo/:id', photo);`. `cachepolicy.js`: `const STATIC_LONG = ['/logo/', '/photo/'];`(주석에 사진 추가). `dbexplorer.js`: 숨김 집합을 `new Set([...KBO_TOS_HIDDEN_TABLES, 'player_photos'])` 로 두고 목록·표 보기·CSV 가 모두 그 집합을 보게 합니다(저장소 현황 `/ops/storage` 는 크기만 보이므로 그대로).

- [ ] **Step 4: 통과** — `npm test` 전부 PASS
- [ ] **Step 5: 커밋** — `feat(api): GET /photo/:id 선수 사진(7일 캐시, PLAYER_PHOTOS=off 로 내림), 데이터 탐색에서 player_photos 숨김`

### Task 4: 화면 — 머리 배너 사진과 출처

**Files:** Modify `dashboard_js/pages/player-analytics.html`(`renderHeaderBar`), `dashboard_js/css/player-analytics.css`

- [ ] **Step 1: 구현** — `renderHeaderBar` 의 사진 주소를 바꿉니다(옛 KBO CDN·EC2 미러 경로는 둘 다 죽은 길이라 뺌):

```js
            const PHOTO_PLACEHOLDER = '../assets/player_no_image.svg';  // 사진이 없을 때(우리가 그린 빈 얼굴)
            // 네이버 사진은 외부 사이트에서 막혀(403) API 가 보관한 사진을 씁니다(/photo/:id, 2026-12-18).
            const imageUrl = `${window.KBO_API_BASE}/photo/${encodeURIComponent(player.player_id)}`;
```

```html
                    <div class="pa-hdr-photo">
                        <img src="${imageUrl}" alt="${escapeHtml(player.player_name)}"
                             onerror="this.onerror=null; this.src='${PHOTO_PLACEHOLDER}'; this.nextElementSibling && this.nextElementSibling.remove();">
                        <span class="pa-hdr-photo-src">사진: 네이버 스포츠</span>
                    </div>
```

CSS: `.pa-hdr-photo-src { display: block; margin-top: 2px; font-size: 0.65rem; color: var(--text-muted); text-align: center; }`(사진이 없으면 출처 글자도 지움).

- [ ] **Step 2: 미리보기** — 로컬 Worker(`npx wrangler@4 dev --remote`, 운영 표가 생기고 사진이 들어간 뒤) + 화면 사본(config 만 127.0.0.1:8787) 으로 최민석(55268)·곽빈(68220)·사진 없는 선수 하나를 CDP 로 찍어 바탕화면 폴더에 둡니다.
- [ ] **Step 3: 커밋** — `feat(player-analytics): 머리 배너 사진을 /photo/:id 로, 출처 표시`

### Task 5: 설명·계보

**Files:** `database/column_descriptions.json`(표 설명·열 설명, 분류 "수집 데이터"), `database/lineage_writes.json`(`scripts` 에 `data_collection/naver_player_photos.py`: sources `naver_photo`(없으면 `sources` 에 추가), writes `player_photos`, reads `players`, desc), `dashboard_js/data/table_lineage.json`(`py scripts/build_lineage.py`)

- [ ] `py -m pytest tests/test_lineage.py -q` 와 `npm test` 통과 → 커밋 `docs(db): player_photos 설명과 계보`

### Task 6: 운영 반영 (건마다 evan 허락)

1. **표 만들기**: migrator 로 `migration/mysql/player_photos.sql` 실행 → `information_schema` 로 확인.
2. **사진 받기**: loader 로 `--limit 5 --dry-run` → `--limit 5`(5장 넣고 `/photo` 로 확인은 배포 뒤) → 전체(약 1,750명 × 1.1초 ≈ 35분, 백그라운드). 끝나면 행 수·합계 크기·404 수를 보고.
3. **push**: 허락받은 sha 만.
4. **Worker 배포**: 되돌리기 버전을 노트에 적고 배포 → `/photo/55268` 200·image/png, 없는 선수 404, `cf-cache-status` 두 번째 HIT.
5. **Pages 배포**: `dashboard_js` 가 origin/main 과 같은지 보고 배포 → 운영 화면 PNG.
6. **새 선수**: 수집 예약이 꺼져 있어 새 선수 사진은 손으로 같은 스크립트를 다시 돌립니다(빠진 선수만 받음). 예약을 다시 켤 때 roster 워크플로 끝에 단계로 붙이는 것은 그때 정합니다.

## 사진을 내릴 때 (게시 중단 요청 등)

1. Cloudflare 대시보드에서 Worker 변수 `PLAYER_PHOTOS` 를 `off` 로 바꾸고, `POST /admin/purge-cache` 로 엣지 캐시를 비웁니다(재배포 없음). 화면은 '사진 없음'으로 바뀝니다. 브라우저 캐시는 최대 7일 남을 수 있습니다.
2. 아주 지우려면 `DROP TABLE player_photos;`(migrator).

## 되돌리기

Pages·Worker 를 이전 배포로 되돌리고 `DROP TABLE player_photos;`. 이전 화면·API 는 이 표를 모릅니다.
