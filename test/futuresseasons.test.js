// GET /players/:id/futures (선수 분석 Standard 표의 퓨처스 보기, 2026-12-24). 이름과 기록은 지어낸 값입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { futuresSeasons, FUT_COLS } from '../src/routes/futuresSeasons.js';

function db(rows, { found = true, fail = false, seen = [] } = {}) {
  return {
    prepare(sql) {
      return {
        bind(...p) { seen.push([sql, p]); return this; },
        async all() { if (fail) throw new Error('끊김'); return { results: rows }; },
        async first() { return found ? { player_id: '90001' } : null; },
      };
    },
  };
}
const call = (MYSQL) => futuresSeasons(new Request('https://x.test/players/90001/futures'), { MYSQL }, {}, { id: '90001' });

test('투수와 타자 기록을 나누고, 개수는 숫자·이닝과 팀은 글자로 돌려줍니다', async () => {
  const seen = [];
  const res = await call(db([
    { kind: 'pitcher', season: 2024, team: '가상', G: '10', W: '3', IP: '20 1/3', TBF: '88', ERA: '2.66', PA: null },
    { kind: 'batter', season: 2023, team: '가상', G: '5', PA: '12', AVG: '0.250' },
  ], { seen }));
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.equal(b.pitcher.length, 1);
  assert.equal(b.batter.length, 1);
  assert.deepEqual([b.pitcher[0].G, b.pitcher[0].IP, b.pitcher[0].TBF, b.pitcher[0].ERA, b.pitcher[0].team], [10, '20 1/3', 88, 2.66, '가상']);
  assert.equal('PA' in b.pitcher[0], false);
  assert.equal(b.batter[0].AVG, 0.25);
  assert.equal(b.batter[0].HR, null);
  const q = seen.find(([sql]) => sql.includes('futures_season_stats'));
  assert.match(q[0], /WHERE player_id = \? ORDER BY season, kind, team = '경찰' DESC, team/);
  assert.equal(q[1][0], 90001);
});

test('없는 선수는 404, DB 오류는 캐시하지 않는 503', async () => {
  assert.equal((await call(db([], { found: false }))).status, 404);
  const bad = await call(db([], { fail: true }));
  assert.equal(bad.status, 503);
  assert.equal(bad.headers.get('cache-control'), 'no-store');
});

test('칸 목록은 표 DDL 에 있습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/schema.sql', import.meta.url), 'utf8')
    .split('CREATE TABLE `futures_season_stats`')[1].split('ENGINE')[0];
  for (const c of [...FUT_COLS.batter, ...FUT_COLS.pitcher]) assert.match(ddl, new RegExp('`' + c + '`'), c);
});
