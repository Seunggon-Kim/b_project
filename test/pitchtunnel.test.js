// GET /players/:id/tunnel 과 GET /stats/pitch_tunnel(2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { playerTunnel, pitchTunnelStats, SQL, TYPE_COLS, PAIR_COLS, STATS_COLS } from '../src/routes/pitchTunnel.js';

const path = (dx) => JSON.stringify(Array.from({ length: 21 }, (_, i) => [dx * i, 16.76 - i * 0.8165, 180 - i * 5]));

function sqlite() {
  const db = new DatabaseSync(':memory:');
  const ddl = readFileSync(new URL('../migration/mysql/pitch_tunnel.sql', import.meta.url), 'utf8').replace(/\r/g, '');
  for (const m of ddl.matchAll(/CREATE TABLE `\w+` \([\s\S]*?\n\)/g)) db.exec(m[0].replace(/,\n\s+KEY .*/g, ''));
  db.exec('CREATE TABLE pitch_arsenal_season (season, pitcher_ID, pitch_code, o_n, o_sw, sw, wh)');
  const add = (t, o) => db.prepare(`INSERT INTO ${t} (${Object.keys(o).join()}) VALUES (${Object.keys(o).map(() => '?').join()})`).run(...Object.values(o));
  const type = (pid, side, code, n, fl) => add('pitch_tunnel_type', { season: 2026, pitcher_ID: pid, side, pitch_code: code, n, n_side: 500, speed: 145,
    fly_ms: fl, tc_ms: 255, zone_bot_cm: 49, zone_top_cm: 102, o_n: 100, o_sw: 30, sw: 90, wh: 18, dec_pos: '[1,6.5,120]', path: path(code === 'FF' ? 0 : 2) });
  const pair = (pid, side, a, b, na, nb, err) => add('pitch_tunnel_pair', { season: 2026, pitcher_ID: pid, side, code_a: a, code_b: b, n_a: na, n_b: nb, err, gap_dec_cm: 4.6, gap_home_cm: 32.9, late_ms: 40 });
  type(1, 'R', 'FF', 300, 422); type(1, 'R', 'SL', 150, 462); type(1, 'R', 'CU', 60, 500); type(1, 'L', 'FF', 300, 422);
  pair(1, 'R', 'FF', 'SL', 300, 150, 47.6);
  for (let i = 2; i <= 16; i += 1) pair(i, i % 2 ? 'R' : 'L', 'FF', 'SL', 200, i === 3 ? 80 : 120, 30);
  pair(2, 'R', 'FF', 'CU', 200, 200, 12);
  add('pitch_tunnel_score', { season: 2026, pitcher_ID: 1, n: 2000, score: 81.4 }); add('pitch_tunnel_score', { season: 2026, pitcher_ID: 2, n: 2000, score: 65 });
  add('pitch_arsenal_season', { season: 2026, pitcher_ID: 1, pitch_code: 'FF', o_n: 200, o_sw: 50, sw: 100, wh: 15 });
  return db;
}
function env(db) {
  return { MYSQL: { prepare: (sql) => ({
    bind(...p) { this.p = p; return this; },
    async first() { return { player_id: '1' }; },
    async all() { return { results: [{ player_id: '1' }] }; },
    async raw() { return db.prepare(sql).all(...this.p).map((r) => Object.values(r)); },
  }) } };
}
const tunnelOf = async () => (await playerTunnel(new Request('https://x/players/1/tunnel'), env(sqlite()), {}, { id: '1' })).json();

test('선수 응답: 그 투수의 값과 같은 시즌 리그 평균(15줄 이상인 비교만)', async () => {
  const r = await tunnelOf();
  assert.deepEqual(r.types.cols, TYPE_COLS);
  assert.deepEqual(r.pairs.cols, PAIR_COLS);
  assert.equal(r.types.rows.length, 4);
  assert.equal(r.pairs.rows.length, 1);
  assert.deepEqual(r.scores, [[2026, 2000, 81.4]]);
  assert.deepEqual(r.league.pairs, [[2026, 'FF', 'SL', 31.1]]);   // FF·CU 는 1줄이라 없음
  assert.deepEqual(r.league.types, [[2026, 'FF', 200, 50, 100, 15]]);
  assert.deepEqual(r.league.scores, [[2026, 73.2]]);
});

test('순위 응답: 시즌은 네 자리만 받고, 그 시즌 모든 비교를 줍니다', async () => {
  assert.equal((await pitchTunnelStats(new Request('https://x/stats/pitch_tunnel?season=26'), env(sqlite()))).status, 400);
  const r = await (await pitchTunnelStats(new Request('https://x/stats/pitch_tunnel?season=2026'), env(sqlite()))).json();
  assert.deepEqual(r.cols, STATS_COLS);
  assert.equal(r.rows.length, 17);
  assert.ok(!/play_by_play/.test(Object.values(SQL).join()));      // 화면이 열릴 때 PBP 를 묶지 않습니다.
});
