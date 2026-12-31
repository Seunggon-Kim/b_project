// GET /stats/tracking_check 입니다(2026-12-31). schema.sql 의 표를 SQLite 에 만들어 실제 질의를 돌립니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { trackingCheck } from '../src/routes/trackingCheck.js';
import { sqliteEnv } from './helpers/sqlite_env.js';

const TABLES = ['tracking_missing_game', 'tracking_stadium_bias', 'tracking_pitcher_shift', 'kbo_official_pitcher_stats'];
const call = async (env, q) => { const r = await trackingCheck(new Request(`https://x.test/stats/tracking_check${q}`), env); return [r.status, await r.json()]; };
const recs = (t) => t.rows.map((r) => Object.fromEntries(t.cols.map((c, i) => [c, r[i]])));

function seeded() {
  const { env, insert } = sqliteEnv(TABLES);
  const game = (season, id, stadium, n, loc, type = 0, speed = 0) => insert('tracking_missing_game',
    { season, game_id: id, game_date: Number(id.slice(0, 8)), stadium, away: 'LG', home: 'KT', n, n_no_loc: loc, n_no_type: type, n_no_speed: speed });
  game(2025, '20250401a', '수원', 300, 0);
  game(2026, '20260401a', '수원', 300, 3, 1);
  game(2026, '20260402a', '수원', 200, 4);
  game(2026, '20260403a', '잠실', 300, 0);
  for (const [season, metric, period, v] of [[2025, 'x', 40, 9], [2026, 'x', 40, 1.25], [2026, 'v', 71, -0.5]]) {
    insert('tracking_stadium_bias', { season, metric, stadium: '문학', period, games: 5, bias: 99, bias_centered: v });
  }
  const shift = (id, metric, diff, flagged) => insert('tracking_pitcher_shift', { season: 2026, pitcher_ID: id, metric, pitch_type: '직구', games: 8,
    last_date: 20261018, base_avg: 140, recent_avg: 140 + diff, diff, base_sd: 0.5, flagged, series: '[140.0,142.0]' });
  shift(1, 'v', 2, 1); shift(1, 'x', 0, 0); shift(2, 'v', 0.1, 0); shift(3, 'z', -1.6, 1);
  insert('kbo_official_pitcher_stats', { player_id: 1, season: 2026, player_name: '가나다', player_team: 'LG' });
  insert('kbo_official_pitcher_stats', { player_id: 1, season: 2025, player_name: '옛이름', player_team: 'KT' });
  return env;
}

test('시즌이 네 자리가 아니면 DB 에 묻지 않습니다', async () => {
  for (const q of ['?season=26', '?season=all']) assert.equal((await call({}, q))[0], 400);
});

test('시즌을 비우면 표에 있는 가장 최근 시즌입니다', async () => {
  const [, b] = await call(seeded(), '');
  assert.deepEqual([b.season, b.games.rows.length, b.pitchers.eligible], [2026, 2, 3]);
  const { env } = sqliteEnv(TABLES);
  assert.deepEqual([(await call(env, ''))[0], (await call(env, ''))[1].season], [200, null]);
});

test('누락은 모든 시즌을 구장마다 더하고, 경기는 고른 시즌에서 비율이 높은 것부터 줍니다', async () => {
  const [status, b] = await call(seeded(), '?season=2026');
  assert.equal(status, 200);
  const m = recs(b.missing);
  assert.deepEqual(m.map((r) => [r.season, r.stadium]), [[2025, '수원'], [2026, '수원'], [2026, '잠실']]);
  assert.deepEqual(m[1], { season: 2026, stadium: '수원', games: 2, clean: 0, n: 500, no_loc: 7, no_type: 1, no_speed: 0 });
  assert.equal(m[2].clean, 1);
  // 누락이 없는 경기와 다른 시즌의 경기는 넣지 않습니다.
  assert.deepEqual(recs(b.games).map((g) => [g.date, g.n, g.no_loc]), [[20260402, 200, 4], [20260401, 300, 3]]);
});

test('치우침은 고른 시즌의 화면 값만 줍니다', async () => {
  const [, b] = await call(seeded(), '?season=2026');
  assert.deepEqual(recs(b.bias), [
    { metric: 'v', stadium: '문학', period: 71, games: 5, value: -0.5 },
    { metric: 'x', stadium: '문학', period: 40, games: 5, value: 1.25 }]);
});

test('투수는 표시된 항목만 주고, 대상 수는 투수로 셉니다', async () => {
  const [, b] = await call(seeded(), '?season=2026');
  assert.equal(b.pitchers.eligible, 3);
  const p = recs(b.pitchers);
  assert.deepEqual(p.map((r) => [r.player_id, r.name, r.team, r.metric, r.diff]), [[1, '가나다', 'LG', 'v', 2], [3, null, null, 'z', -1.6]]);
  assert.deepEqual(p[0].series, [140, 142]);
});

test('측정 기준 변경일은 2026년에만 있습니다', async () => {
  assert.equal((await call(seeded(), '?season=2026'))[1].change_date, 20260716);
  assert.equal((await call(seeded(), '?season=2025'))[1].change_date, null);
});

test('DB 를 못 읽으면 503 이고 캐시하지 않습니다', async () => {
  const r = await trackingCheck(new Request('https://x.test/stats/tracking_check?season=2026'), { MYSQL: { prepare() { throw new Error('끊김'); } } });
  assert.deepEqual([r.status, r.headers.get('cache-control')], [503, 'no-store']);
});
