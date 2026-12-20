// GET /stats/salary_cap (팀 통계 '샐러리캡' 탭, 2026-12-21).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { salaryCap, estimateTop40, isRookie, TOP_N } from '../src/routes/salaryCap.js';

function db(tables, seen = []) {
  return {
    prepare(sql) {
      seen.push(sql);
      const key = /FROM salary_cap_season/.test(sql) ? 'season'
        : /FROM salary_cap_team/.test(sql) ? 'team'
          : /FROM players/.test(sql) ? 'players' : 'cur';
      return {
        bind() { return this; },
        async all() { return { results: tables[key] || [] }; },
        async first() { return tables.cur || null; },
      };
    },
  };
}
const req = () => new Request('https://x.test/stats/salary_cap');
const P = (id, team, salary, extra = {}) => Object.assign(
  { player_id: id, player_name: `선수${id}`, team_id: team, position: '투수', draft_year: '15SK', salary, updated_at: '2026-10-18 01:37:32' }, extra);

test('신인은 입단 연도 뒤 두 자리로 가립니다', () => {
  assert.equal(isRookie('26SSG', 2026), true);
  assert.equal(isRookie('25SSG', 2026), false);
  assert.equal(isRookie(null, 2026), false);
  assert.equal(isRookie('09LG', 2109), true);
});

test('추정: 외국인·신인을 빼고 상위 40명만 더합니다', () => {
  const rows = [];
  for (let i = 1; i <= 42; i++) rows.push(P(i, 'SSG', 100000000 + i * 10000000));
  rows.push(P(100, 'SSG', 1000000));                         // 외국인(달러)
  rows.push(P(101, 'SSG', 200000000, { draft_year: '26SSG' })); // 신인
  rows.push(P(102, 'LG', 50000000));
  rows.push(P(103, null, 90000000));                          // 소속 없음
  rows.push(P(104, 'LG', 0));
  const e = estimateTop40(rows, 2026);
  assert.equal(e.season, 2026);
  assert.equal(e.as_of, '2026-10-18');
  assert.deepEqual(e.teams.map(t => t.team), ['SSG', 'LG']);
  const ssg = e.teams[0];
  assert.equal(ssg.counted, TOP_N);
  assert.equal(ssg.eligible, 42);
  assert.equal(ssg.foreign, 1);
  assert.equal(ssg.rookie, 1);
  // 3번~42번 선수(1억 3천만 ~ 5억 2천만)가 들어갑니다.
  let sum = 0;
  for (let i = 3; i <= 42; i++) sum += (100000000 + i * 10000000) / 10000;
  assert.equal(ssg.total, sum);
  assert.equal(ssg.players[0].rank, 1);
  assert.equal(ssg.players[0].salary, 52000);
  assert.equal(ssg.players.filter(p => p.status === 'out').length, 2);
  const tail = ssg.players.slice(-2).map(p => p.status);
  assert.deepEqual(tail, ['rookie', 'foreign']);
  assert.equal(ssg.players.at(-1).salary_usd, 1000000);
  assert.equal(e.teams[1].total, 5000);
});

test('응답: 시즌·구단 합계·추정을 한 번에 줍니다', async () => {
  const seen = [];
  const res = await salaryCap(req(), {
    MYSQL: db({
      season: [{ season: 2027, cap_manwon: '1511709', floor_manwon: 606538, floor_estimated: 0, note: 'n', source_title: 'T', source_date: '2026-12-15', source_url: 'https://u' },
        { season: 2028, cap_manwon: 1587294, floor_manwon: 636865, floor_estimated: 1, note: '', source_title: null, source_date: null, source_url: null }],
      team: [{ season: 2026, team_id: 'SSG', top40_total_manwon: 1236846, source_title: 'T', source_date: 'd', source_url: 'https://u' }],
      players: [P(1, 'SSG', 300000000)],
      cur: { s: 2026 },
    }, seen),
  });
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.deepEqual(b.seasons[0], { season: 2027, cap: 1511709, floor: 606538, floor_estimated: false, note: 'n', source: { title: 'T', date: '2026-12-15', url: 'https://u' } });
  assert.equal(b.seasons[1].floor_estimated, true);
  assert.equal(b.seasons[1].source, null);
  assert.deepEqual(b.teams[0], { season: 2026, team: 'SSG', total: 1236846, source: { title: 'T', date: 'd', url: 'https://u' } });
  assert.equal(b.estimate.season, 2026);
  assert.equal(b.estimate.teams[0].total, 30000);
  assert.ok(seen.some(s => /FROM players WHERE salary > 0/.test(s)));
});

test('선수 연봉이 없으면 추정은 null', async () => {
  const res = await salaryCap(req(), { MYSQL: db({ season: [], team: [], players: [], cur: { s: 2026 } }) });
  assert.equal((await res.json()).estimate, null);
});

test('DB 오류는 오류 응답', async () => {
  const bad = { prepare() { return { all: async () => { throw new Error('down'); }, first: async () => null }; } };
  const res = await salaryCap(req(), { MYSQL: bad });
  assert.ok(res.status >= 500);
});

test('읽는 칸은 표 DDL 에 있습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/salary_cap.sql', import.meta.url), 'utf8');
  for (const c of ['season', 'cap_manwon', 'floor_manwon', 'floor_estimated', 'note', 'team_id', 'top40_total_manwon', 'source_title', 'source_date', 'source_url']) {
    assert.match(ddl, new RegExp('`' + c + '`'), c);
  }
  const schema = readFileSync(new URL('../migration/mysql/schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /CREATE TABLE `salary_cap_season`/);
  assert.match(schema, /CREATE TABLE `salary_cap_team`/);
});

test('넣는 구단 합계는 시즌마다 10개 구단입니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/salary_cap.sql', import.meta.url), 'utf8');
  const rows = [...ddl.matchAll(/^\s+\((\d{4}), '([^']+)', (\d+), /gm)];
  const by = {};
  rows.forEach(m => { (by[m[1]] = by[m[1]] || new Set()).add(m[2]); });
  assert.deepEqual(Object.keys(by), ['2023', '2024', '2025', '2026']);
  Object.values(by).forEach(s => assert.equal(s.size, 10));
});
