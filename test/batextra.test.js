// test/batextra.test.js
// GET /players/:id/bat_extra (선수 분석 타자 Standard·Advanced 표, 2026-12-20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { batExtra, BAT_EXTRA_COLS } from '../src/routes/batextra.js';

function db(rows, seen = [], found = true) {
  return {
    prepare(sql) {
      return {
        bind(...p) { seen.push([sql, p]); return this; },
        async all() { return { results: sql.includes('FROM players') ? [] : rows }; },
        async first() { return sql.includes('FROM players') && found ? { player_id: '52605' } : null; },
      };
    },
  };
}
const req = () => new Request('https://x.test/players/52605/bat_extra');

test('응답: 시즌별 행, 숫자로 바꿈', async () => {
  const seen = [];
  const rows = [
    { season: 2023, sb: '6', cs: '1', np: '300', pa: '90', roe: '1', gidpo: '20' },
    { season: 2024, sb: 40, cs: 4, np: 2407, pa: 625, roe: 7, gidpo: 158 },
  ];
  const res = await batExtra(req(), { MYSQL: db(rows, seen) }, {}, { id: '52605' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.rows.length, 2);
  assert.equal(body.rows[0].sb, 6);
  assert.equal(body.rows[1].np, 2407);
  assert.equal(Object.keys(body.rows[0]).join(','), BAT_EXTRA_COLS.join(','));
  const q = seen.find(([sql]) => sql.includes('FROM batter_season_extra'));
  assert.match(q[0], /WHERE player_id = \? ORDER BY season/);
  assert.equal(q[1][0], 52605);
});

test('없는 선수는 404', async () => {
  const res = await batExtra(req(), { MYSQL: db([], [], false) }, {}, { id: '1' });
  assert.equal(res.status, 404);
});

test('칸 목록은 표 DDL 과 같습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/batter_season_extra.sql', import.meta.url), 'utf8');
  for (const c of BAT_EXTRA_COLS) assert.match(ddl, new RegExp('`' + c + '`'), c);
});
