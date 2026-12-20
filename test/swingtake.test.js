// GET /stats/swing_take (선수 통계 'Swing/Take' 묶음, 2026-12-20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { swingTake, swingTakeSql, ptSql, stCols, ST_ZONES } from '../src/routes/swingTake.js';

function db(row, seen = []) {
  return {
    prepare(sql) {
      return { bind(...p) { seen.push([sql, p]); return this; }, async first() { return row; } };
    },
  };
}
const req = (q) => new Request(`https://x.test/stats/swing_take${q}`);

test('구종 고르기: 묶음·코드, 잘못된 값은 null', () => {
  assert.equal(ptSql(''), '');
  assert.match(ptSql('fb'), /IN \('FF', 'SI', 'FC'\)/);
  assert.match(ptSql('os'), /IN \('CH', 'FS'\)/);
  assert.match(ptSql('br'), /NOT IN \('FF', 'SI', 'FC', 'CH', 'FS'\)/);
  assert.equal(ptSql('SL'), " AND s.pitch_code = 'SL'");
  assert.equal(ptSql("FF' OR 1=1"), null);
});

test('칸: 존마다 스윙·테이크 수·가치, all 은 season 이 앞', () => {
  const c = stCols('season');
  assert.equal(c.length, 7 + 4 * ST_ZONES.length);
  assert.equal(stCols('all')[0], 'season');
  assert.ok(c.includes('chase_tk_rv'));
});

test('질의: 시즌·통산·시즌마다', () => {
  const one = swingTakeSql('season', 'P', '');
  assert.match(one, /WHERE s\.role = \? AND s\.season = \?/);
  assert.match(one, /LEFT JOIN kbo_official_pitcher_stats o ON o\.player_id = CAST\(g\.player_id AS CHAR\) AND o\.season = \?/);
  assert.match(one, /o\.total_batters_faced AS pa/);
  const car = swingTakeSql('career', 'B', 'fb');
  assert.match(car, /s\.season >= \?/);
  assert.match(car, /SUM\(COALESCE\(o\.plate_appearance/);
  assert.match(car, /p\.team_id AS team/);
  const all = swingTakeSql('all', 'B', '');
  assert.match(all, /GROUP BY s\.season, s\.player_id/);
  assert.match(all, /o\.season = g\.season/);
});

test('응답: MySQL 이 이은 JSON 글자를 그대로, 묶는 값', async () => {
  const seen = [];
  const res = await swingTake(req('?season=2026&role=P&pt=SL'), { MYSQL: db({ n: 1, j: '[68220,"곽빈","두산",640,100,1.5,-0.5' + ',1,0.1,2,0.2'.repeat(4) + ']' }, seen) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.season, 2026);
  assert.equal(body.rows.length, 1);
  assert.equal(body.rows[0][1], '곽빈');
  assert.deepEqual(seen[0][1], ['P', 2026, 2026]);
  const car = [];
  await swingTake(req('?season=career&role=B'), { MYSQL: db({ n: 0, j: null }, car) });
  assert.deepEqual(car[0][1], ['B', 2016]);
});

test('잘못된 값은 400', async () => {
  for (const q of ['', '?season=26&role=B', '?season=2026&role=X', '?season=2026&role=B&pt=ZZ']) {
    assert.equal((await swingTake(req(q), { MYSQL: db(null) })).status, 400, q);
  }
});

test('질의 칸은 표 DDL 에 있습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/swing_take.sql', import.meta.url), 'utf8');
  for (const c of ['n_sw', 'rv_sw', 'n_tk', 'rv_tk', 'zone', 'pitch_code', 'role']) assert.match(ddl, new RegExp('`' + c + '`'), c);
});
