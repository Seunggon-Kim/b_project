// GET /stats/salary_cap (팀 통계 '샐러리캡' 탭, 2026-12-21).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { salaryCap, estimateTop40, isRookie, TOP_N, SQL_CONTRACTS, tenureMap } from '../src/routes/salaryCap.js';

function db(tables, seen = []) {
  return {
    prepare(sql) {
      seen.push(sql);
      const key = /FROM salary_cap_season/.test(sql) ? 'season'
        : /FROM salary_cap_team/.test(sql) ? 'team'
          : /kbo_official_batter_stats/.test(sql) ? 'tenure'
            : /FROM players/.test(sql) ? 'players'
              : /FROM fa_contracts/.test(sql) ? 'contracts' : 'cur';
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

// FA·다년 계약금 연평균(2026-12-21): 그 시즌에 걸린 계약의 계약금 ÷ 보장 기간을 연봉에 더합니다.
const K = (id, pid, bonus, years, first, last, extra = {}) => Object.assign({
  contract_id: id, player_id: pid, player_name: `선수${pid}`, contract_type: 'FA', signed_team: 'SSG',
  first_season: first, last_season: last, years, total_manwon: 100000, bonus_manwon: bonus, option_max_manwon: 10000,
  source_title: 'T', source_date: '2025-12-01', source_url: 'https://u',
}, extra);

test('추정: 계약금 연평균을 더하고, 더한 값으로 40명을 고릅니다', () => {
  const rows = [];
  for (let i = 1; i <= 41; i++) rows.push(P(i, 'SSG', 100000000 + i * 1000000)); // 1억 100만 ~ 1억 4100만
  const contracts = [
    K(1, 1, 40000, 4, 2025, 2028),     // 1번(가장 적은 연봉)이 계약금 4억/4년 → 1억 더해 40명 안으로
    K(2, 2, 30000, 3, 2022, 2025),     // 2025에 끝남 → 2026 아님
    K(3, 3, null, 4, 2026, 2029),      // 계약금 미공개 → 더하지 않음(계약 현황에는 나옴)
    K(4, 999, 50000, 5, 2026, 2030),   // players 에 없는 선수 → 무시
  ];
  const e = estimateTop40(rows, 2026, contracts);
  const t = e.teams[0];
  const p1 = t.players.find(p => p.player_id === '1');
  assert.equal(p1.bonus, 10000);
  assert.equal(p1.pay, 10100 + 10000);
  assert.equal(p1.rank, 1);
  // 더하기 전 41위(1번)가 1위로 올라가고, 2번이 40위 밖입니다.
  assert.equal(t.players.find(p => p.player_id === '2').status, 'out');
  assert.equal(t.bonus_total, 10000);
  let sum = 10100 + 10000;
  for (let i = 3; i <= 41; i++) sum += 10000 + i * 100;
  assert.equal(t.total, sum);
  assert.deepEqual(t.contracts.map(c => c.contract_id).sort(), [1, 3]);
  const c3 = t.contracts.find(c => c.contract_id === 3);
  assert.equal(c3.bonus, null);
  assert.equal(c3.bonus_year, null);
  assert.equal(t.contracts.find(c => c.contract_id === 1).bonus_year, 10000);
  // 계약이 없으면 지금과 같습니다.
  assert.equal(estimateTop40(rows, 2026).teams[0].bonus_total, 0);
});

test('응답: 계약 표를 못 읽어도(표 없음) 추정은 계약 없이 나옵니다', async () => {
  const tables = { season: [], team: [], players: [P(1, 'SSG', 300000000)], cur: { s: 2026 } };
  const base = db(tables);
  const env = { MYSQL: { prepare(sql) {
    if (/FROM fa_contracts/.test(sql)) return { bind() { return this; }, async all() { throw new Error("Table 'fa_contracts' doesn't exist"); } };
    return base.prepare(sql);
  } } };
  const res = await salaryCap(req(), env);
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.equal(b.estimate.teams[0].total, 30000);
  assert.deepEqual(b.estimate.teams[0].contracts, []);
});

test('계약 표 DDL: 읽는 칸이 있고, 파기 계약은 빼고 읽습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/fa_contracts.sql', import.meta.url), 'utf8');
  for (const c of ['contract_id', 'player_id', 'player_name', 'contract_type', 'signed_team', 'first_season', 'last_season', 'years',
    'total_manwon', 'bonus_manwon', 'option_max_manwon', 'voided', 'source_title', 'source_date', 'source_url']) {
    assert.match(ddl, new RegExp('`' + c + '`'), c);
  }
  assert.match(SQL_CONTRACTS, /WHERE voided = 0/);
  const schema = readFileSync(new URL('../migration/mysql/schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /CREATE TABLE `fa_contracts`/);
});

// 예외 선수 고르기 참고(2026-12-21): 지금 구단에서 뛴 시즌 수(2008~, 옛 이름은 지금 구단으로 묶음)를 붙입니다.
test('추정: 선수마다 지금 구단 시즌 수(tenure), 옛 이름(SK·넥센)은 지금 구단으로', () => {
  const rows = [P(1, 'SSG', 300000000), P(2, '키움', 200000000), P(3, 'SSG', 1000000)];
  const tenure = tenureMap([
    { player_id: 1, player_team: 'SK', n: 13 }, { player_id: 1, player_team: 'SSG', n: 6 }, { player_id: 1, player_team: 'LG', n: 2 },
    { player_id: 2, player_team: '넥센', n: 3 }, { player_id: 2, player_team: '히어로즈', n: 1 }, { player_id: 2, player_team: '키움', n: 2 },
  ]);
  const e = estimateTop40(rows, 2026, [], tenure);
  const ssg = e.teams.find(t => t.team === 'SSG'), kw = e.teams.find(t => t.team === '키움');
  assert.equal(ssg.players.find(p => p.player_id === '1').tenure, 19);
  assert.equal(kw.players[0].tenure, 6);
  assert.equal(ssg.players.find(p => p.player_id === '3').tenure, undefined); // 외국인은 붙이지 않음
  // 시즌 수를 모르면 null
  assert.equal(estimateTop40(rows, 2026).teams.find(t => t.team === 'SSG').players[0].tenure, null);
});

// 옵션 최대 연평균(2026-12-23): 합계·순위에는 넣지 않고 선수·계약에 붙여만 줍니다.
test('추정: 옵션 최대 연평균은 option_years 로 나누고, 합계에는 넣지 않습니다', () => {
  const rows = [P(1, 'SSG', 300000000), P(2, 'SSG', 200000000), P(3, 'SSG', 100000000)];
  const e = estimateTop40(rows, 2026, [
    K(1, 1, 40000, 4, 2025, 2028, { option_max_manwon: 20000 }),
    K(2, 2, null, 3, 2024, 2026, { option_max_manwon: 40000, option_years: 4 }),
    K(3, 3, null, 2, 2026, 2027, { option_max_manwon: null }),
  ]);
  const t = e.teams[0], p = id => t.players.find(x => x.player_id === id), c = id => t.contracts.find(x => x.contract_id === id);
  assert.deepEqual([p('1').option, p('2').option, p('3').option], [5000, 10000, 0]);
  assert.deepEqual([c(1).option_years, c(2).option_years, c(3).option_year], [4, 4, null]);
  assert.equal(t.total, 30000 + 10000 + 20000 + 10000);
});

test('옵션 기간 SQL: 표·읽는 칸이 맞고 12건을 채웁니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/fa_contracts_option_years.sql', import.meta.url), 'utf8');
  assert.match(ddl, /ADD COLUMN `option_years`/);
  assert.equal((ddl.match(/^UPDATE `fa_contracts`/gm) || []).length, 12);
  assert.match(SQL_CONTRACTS, /option_years/);
});
