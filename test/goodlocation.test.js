// GET /stats/good_location 과 선수 통계 '위치' 묶음입니다(2026-12-24). 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { goodLocation, GOOD_LOCATION_COLS } from '../src/routes/goodLocation.js';

const db = (rows, seen = []) => ({
  prepare(sql) { return { bind(...p) { seen.push([sql, p]); return this; }, async raw() { return rows; } }; },
});
const req = (q) => new Request(`https://x.test/stats/good_location${q}`);

test('응답: 시즌 하나만 주고, 잘못된 시즌은 DB 에 묻지 않습니다', async () => {
  const seen = [];
  const res = await goodLocation(req('?season=2025'), { MYSQL: db([[1, 'fb', 'even', 10, 3, 2, 0.1]], seen) });
  const b = await res.json();
  assert.deepEqual([b.season, b.cols, b.rows.length], [2025, GOOD_LOCATION_COLS, 1]);
  assert.deepEqual(seen[0][1], [2025]);
  // 옛 화면은 자리로 읽으므로 새 칸은 맨 끝에 둡니다.
  assert.deepEqual(GOOD_LOCATION_COLS.slice(-2), ['n_great', 'loc_value']);
  for (const q of ['', '?season=25', '?season=all']) assert.equal((await goodLocation(req(q), { MYSQL: db([], seen) })).status, 400);
  assert.equal(seen.length, 1);
});

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/data.js', 'stats/arsenal.js', 'stats/pctboard.js', 'stats/rollboard.js',
  'stats/swtake.js', 'player-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { columns: C, data: D, playerPage: P } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('위치 묶음은 투구 탭에만 있고 GoodLOC% 순으로 섭니다', () => {
  assert.equal(P.parseState('?tab=pit&group=loc').group, 'loc');
  assert.equal(P.parseState('?tab=bat&group=loc').group, 'dash');
  assert.deepEqual(plain(P.defaultSort('pit', 'loc', C.PGROUPS.pit.loc, null)), { key: 'gl', dir: 'desc' });
  for (const k of C.PGROUPS.pit.loc) assert.ok(C.pdef('pit', k), k);
  assert.ok(!C.PORDER.pit.includes('gl'));
});

test('칸 값: 묶음과 카운트로 더하고, 50구 미만은 비웁니다', () => {
  const v = P.locValues([['fb', 'even', 60, 30, 10], ['sl', 'ahead', 40, 10, 5], ['ch', 'behind', 60, 0, 30]]);
  assert.equal(v.gln, 160);
  assert.equal(v.gl, 100 * (50 + 20 + 60) / 160);
  assert.equal(v.glfb, 100 * 50 / 60);
  assert.equal(v.glbb, 80);
  assert.equal(v.glch, 100);
  assert.deepEqual([v.glsl, v.glah, v.glcu], [null, null, null]);
});

test('위치 가치: 공 100개당 득점이고, 200구 미만이거나 값이 빈 줄이 있으면 비웁니다', () => {
  assert.deepEqual(plain(C.PGROUPS.pit.loc.slice(0, 3)), ['gln', 'gl', 'glfb']);
  assert.equal(C.PGROUPS.pit.loc.at(-1), 'lv');   // GoodLOC% 의 세부 칸 사이에 끼지 않게 맨 오른쪽입니다
  const v = P.locValues([['fb', 'even', 150, 0, 0, 1.5], ['sl', 'ahead', 50, 0, 0, -0.5]]);
  assert.equal(v.lv, 0.5);
  assert.equal(P.locValues([['fb', 'even', 199, 0, 0, 1.5]]).lv, null);
  for (const x of [null, undefined]) assert.equal(P.locValues([['fb', 'even', 150, 0, 0, 1.5], ['sl', 'even', 150, 0, 0, x]]).lv, null);
  assert.equal(P.locValues([]).lv, null);
  assert.equal(C.pdef('pit', 'lv').kind, 'f2');
  // 리그 합은 0 이고 아주 작은 음수여도 -0.00 으로 보이지 않습니다.
  assert.equal(C.fmt(P.locValues([['fb', 'even', 300, 0, 0, -1e-9]]).lv, 'f2'), '0.00');
});

test('선수 줄은 ID 로, 리그 줄은 모든 투수의 합으로 붙입니다', () => {
  const t = P.addLoc({ rows: [{ id: '7' }, { id: 9 }], league: { era: 4 } }, { 7: [['fb', 'even', 60, 30, 0]], 8: [['fb', 'even', 60, 0, 0]] });
  assert.equal(t.rows[0].gl, 50);
  assert.deepEqual([t.rows[1].gl, t.rows[1].gln], [null, null]);
  assert.deepEqual([t.league.era, t.league.gl], [4, 25]);
});

test('값이 없는 시즌은 이유를 알리고 받지 않습니다', () => {
  assert.equal(P.locMissing(2026), null);
  assert.equal(P.locNote, undefined);     // 2026 도 시즌 전체를 세므로 따로 알릴 것이 없습니다.
  assert.match(P.locMissing(2016), /2017년부터/);
  assert.equal(P.locMissing(2025), null);
});

test('받기: 투수마다 묶고, 실패하면 이유를 돌려줍니다', async () => {
  const ok = async () => ({ ok: true, json: async () => ({ cols: [], rows: [[7, 'fb', 'even', 3, 1, 1], [7, 'sl', 'even', 2, 0, 0]] }) });
  assert.deepEqual(plain(await D.loadGoodLocation('https://api', 2025, { fetch: ok })).values, { 7: [['fb', 'even', 3, 1, 1], ['sl', 'even', 2, 0, 0]] });
  const bad = await D.loadGoodLocation('https://api', 2025, { fetch: async () => ({ ok: false, status: 500 }) });
  assert.deepEqual(plain(bad.errors), [{ what: '투구 위치', error: 'HTTP 500' }]);
});
