// test/photo.test.js
// 선수 사진 GET /photo/:id 와 데이터 탐색에서 player_photos 를 숨기는 것(2026-12-18).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { photo } from '../src/routes/photo.js';
import { EXPLORER_HIDDEN_TABLES } from '../src/lib/tos.js';
import { cacheControlFor } from '../src/lib/cachepolicy.js';

function db(row, seen = []) {
  return {
    prepare(sql) {
      return {
        bind(...p) { seen.push([sql, p]); return this; },
        async first() { return row; },
      };
    },
  };
}
const req = new Request('https://x.test/photo/55268');

test('사진이 있으면 받은 바이트 그대로, mime 그대로', async () => {
  const seen = [];
  const res = await photo(req, { MYSQL: db({ mime: 'image/png', image: [137, 80, 78, 71] }, seen) }, {}, { id: '55268' });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [137, 80, 78, 71]);
  assert.match(seen[0][0], /FROM player_photos WHERE player_id = \?/);
  assert.deepEqual(seen[0][1], [55268]);
});

test('BLOB 이 Uint8Array 로 와도 그대로 냅니다', async () => {
  const res = await photo(req, { MYSQL: db({ mime: 'image/png', image: new Uint8Array([1, 2, 3]) }) }, {}, { id: '7' });
  assert.deepEqual([...new Uint8Array(await res.arrayBuffer())], [1, 2, 3]);
});

test('없는 선수·숫자가 아닌 ID 는 404 이고, 숫자가 아니면 DB 를 읽지 않습니다', async () => {
  assert.equal((await photo(req, { MYSQL: db(null) }, {}, { id: '1' })).status, 404);
  const boom = { prepare() { throw new Error('읽으면 안 됨'); } };
  for (const id of ['abc', '1;DROP', '', '1234567890']) {
    assert.equal((await photo(req, { MYSQL: boom }, {}, { id })).status, 404, id);
  }
});

test('PLAYER_PHOTOS=off 면 DB 를 읽지 않고 404', async () => {
  const env = { PLAYER_PHOTOS: 'off', MYSQL: { prepare() { throw new Error('읽으면 안 됨'); } } };
  assert.equal((await photo(req, env, {}, { id: '55268' })).status, 404);
});

test('/photo/ 는 로고처럼 7일 캐시', () => {
  assert.equal(cacheControlFor('/photo/55268'), 'public, max-age=604800');
  assert.equal(cacheControlFor('/logo/OB'), 'public, max-age=604800');
});

test('데이터 탐색: player_photos 는 목록에서 빠집니다(표 보기도 같은 목록으로 404)', async () => {
  const { readFileSync } = await import('node:fs');
  assert.ok(EXPLORER_HIDDEN_TABLES.has('player_photos'));
  // dbexplorer.js 는 JSON 을 import 해 node 가 직접 못 읽습니다(post_cutover.test.js 와 같은 방식).
  const src = readFileSync(new URL('../src/routes/dbexplorer.js', import.meta.url), 'utf8');
  assert.ok(src.includes('!EXPLORER_HIDDEN_TABLES.has(n)'));
  // 표 보기(dbTable)도 같은 목록으로 거릅니다.
  assert.ok(src.includes('if (!names.includes(tableName))'));
});

test('사진 끄기 변수는 대시보드 값이 배포 뒤에도 남습니다(keep_vars, toml 에 PLAYER_PHOTOS 없음)', async () => {
  const { readFileSync } = await import('node:fs');
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8')
    .split('\n').filter((l) => !l.trim().startsWith('#')).join('\n');
  assert.match(toml, /^keep_vars = true$/m);
  assert.doesNotMatch(toml, /PLAYER_PHOTOS/);
});
