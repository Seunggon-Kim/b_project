// GET /stats/futures_link 입니다(2026-12-31). schema.sql 의 표를 SQLite 에 만들어 실제 질의를 돌립니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { futuresLink } from '../src/routes/futuresLink.js';
import { sqliteEnv } from './helpers/sqlite_env.js';

const call = async (env, q) => { const r = await futuresLink(new Request(`https://x.test/stats/futures_link${q}`), env); return [r.status, await r.json()]; };

function seeded() {
  const { env, insert } = sqliteEnv(['futures_link_season', 'kbo_official_batter_stats', 'kbo_official_pitcher_stats']);
  const none = Object.fromEntries(['k', 'bb', 'iso', 'ops', 'era'].flatMap((m) => [[`${m}_f`, null], [`${m}_m`, null]]));
  insert('futures_link_season', { ...none, role: 'bat', player_id: 7, season: 2020, size_f: 120, size_m: 100, k_f: 1.5, k_m: 2.5, bb_f: 0, bb_m: 0, iso_f: 0.1, iso_m: 0.2, ops_f: 0, ops_m: 0 });
  insert('futures_link_season', { ...none, role: 'pit', player_id: 8, season: 2021, size_f: 90, size_m: 93, era_f: -1, era_m: 1 });
  insert('kbo_official_batter_stats', { player_id: 7, season: 2019, player_name: '옛이름' });
  insert('kbo_official_batter_stats', { player_id: 7, season: 2021, player_name: '새이름' });
  insert('kbo_official_batter_stats', { player_id: 9, season: 2021, player_name: '다른선수' });
  insert('kbo_official_pitcher_stats', { player_id: 8, season: 2022, player_name: '투수' });
  return env;
}

test('구분이 잘못되면 DB 에 묻지 않습니다', async () => {
  for (const q of ['', '?role=all']) assert.equal((await call({}, q))[0], 400);
});

test('타자: 타자 지표만 주고, 이름은 가장 최근 것입니다', async () => {
  const [status, b] = await call(seeded(), '?role=bat');
  assert.equal(status, 200);
  assert.deepEqual(b.cols, ['player_id', 'season', 'size_f', 'size_m', 'k_f', 'k_m', 'bb_f', 'bb_m', 'iso_f', 'iso_m', 'ops_f', 'ops_m']);
  assert.deepEqual(b.rows, [[7, 2020, 120, 100, 1.5, 2.5, 0, 0, 0.1, 0.2, 0, 0]]);
  assert.deepEqual(b.names, { 7: '새이름' });
});

test('투수: 상대 타자 수를 모르는 줄은 K%·BB% 만 빈 채로 줍니다', async () => {
  const [, b] = await call(seeded(), '?role=pit');
  assert.deepEqual(b.rows, [[8, 2021, 90, 93, null, null, null, null, -1, 1]]);
  assert.deepEqual(b.names, { 8: '투수' });
});

test('DB 를 못 읽으면 503 입니다', async () => {
  const r = await futuresLink(new Request('https://x.test/stats/futures_link?role=bat'), { MYSQL: { prepare() { throw new Error('끊김'); } } });
  assert.equal(r.status, 503);
});
