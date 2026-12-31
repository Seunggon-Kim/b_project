// GET /stats/cap_contracts (팀 통계 '샐러리캡' 탭의 다음 시즌 계약, 2026-12-30). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import CAP from '../database/salary_cap.json' with { type: 'json' };
import { averageOf, capContracts, capData, capContractsRoute } from '../src/routes/capcontracts.js';

const C = (id, first, last, extra = {}) => ({
  contract_id: id, player_id: id, player_name: `선수${id}`, contract_type: 'FA', signed_team: 'LG', announced: '2025-12-01',
  first_season: first, last_season: last, years: last - first + 1, total_manwon: 400000, bonus_manwon: 100000,
  salary_manwon: 200000, option_max_manwon: 100000, option_years: null, salary_years: null, guaranteed_manwon: null,
  source_title: 't', source_date: '2025-12-01', source_url: 'https://news.test/1', ...extra,
});
const M = (id, to, announced = '2026-12-10', season = 2027) => ({ move_id: id, player_id: id, from_team: 'LG', to_team: to, move_type: '트레이드', season, announced });
const tables = () => ({
  caps: [{ season: 2026, cap_manwon: 1400000, floor_manwon: null, floor_estimated: 0 }, { season: 2027, cap_manwon: 1500000, floor_manwon: 600000, floor_estimated: 0 }],
  totals: [{ season: 2026, team_id: 'LG' }, { season: 2026, team_id: 'KT' }, { season: 2026, team_id: '두산' }],
  contracts: [], moves: [], players: [], fa: [], last: 2026,
});
const run = (extra) => capContracts({ ...tables(), ...extra });
const teamOf = (d, id) => (d.teams.find((t) => t.contracts.some((c) => c.contract_id === id)) || {}).team;

test('한 해 평균: 공개된 금액에 따라 세 가지로 셉니다', () => {
  const avg = (extra) => averageOf(C(1, 2027, 2028, extra));
  assert.deepEqual(avg({}), { value: 150000, with_option: false });
  assert.deepEqual(avg({ salary_years: 4 }), { value: 100000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null }), { value: 100000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, guaranteed_manwon: 300000 }), { value: 150000, with_option: false });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, option_max_manwon: null }), { value: 200000, with_option: true });
  assert.deepEqual(avg({ salary_manwon: null, option_max_manwon: null, salary_years: 3 }), { value: 150000, with_option: true });
  assert.deepEqual(avg({ bonus_manwon: null, salary_manwon: null, total_manwon: null }), { value: null, with_option: false });
});

test('구단마다 이어지는 계약과 새 계약을 나눠 더하고 옵션은 따로 둡니다', () => {
  const d = run({ contracts: [C(1, 2025, 2028), C(2, 2027, 2028), C(3, 2028, 2030), C(4, 2024, 2026), C(5, 2027, 2028, { signed_team: 'KT', total_manwon: null, bonus_manwon: null, salary_manwon: null, option_max_manwon: null })] });
  assert.deepEqual([d.season, d.cap, d.floor, d.floor_estimated], [2027, 1500000, 600000, false]);
  assert.deepEqual(d.teams.map((t) => [t.team, t.count, t.carried, t.started, t.total, t.option_total]),
    [['LG', 2, 75000, 150000, 225000, 75000], ['두산', 0, 0, 0, 0, 0], ['KT', 1, 0, 0, 0, 0]].sort((a, b) => b[4] - a[4] || a[0].localeCompare(b[0], 'ko')));
  const lg = d.teams[0];
  assert.deepEqual(lg.contracts.map((c) => [c.contract_id, c.average, c.with_option, c.option_year, c.salary]), [[2, 150000, false, 50000, 200000], [1, 75000, false, 25000, 200000]]);
  assert.equal(d.teams.find((t) => t.team === 'KT').contracts[0].average, null);
});

test('구단: 계약 뒤의 이적, 새 계약의 구단, 선수 표 순으로 정합니다', () => {
  const players = [1, 2, 3, 4, 5].map((id) => ({ player_id: id, team_id: '두산' }));
  const d = run({
    players,
    contracts: [C(1, 2027, 2028, { announced: '2026-12-10' }), C(2, 2027, 2028, { announced: '2026-12-20' }), C(3, 2025, 2027), C(4, 2025, 2027), C(5, 2025, 2027),
      C(6, 2025, 2027), C(7, 2026, 2027, { player_id: null })],
    moves: [M(1, 'KT'), M(2, 'KT'), M(4, 'KT'), M(5, '은퇴', null)],
  });
  assert.equal(teamOf(d, 1), 'KT');          // 계약한 날 옮김
  assert.equal(teamOf(d, 2), 'LG');          // 옮긴 뒤 새로 계약함
  assert.equal(teamOf(d, 3), '두산');        // 이적 기록 없이 지금 구단이 다름
  assert.equal(teamOf(d, 4), 'KT');
  assert.equal(teamOf(d, 5), undefined);     // 은퇴
  assert.equal(teamOf(d, 6), 'LG');          // 선수 표에 없음
  assert.equal(teamOf(d, 7), 'LG');          // 선수 번호 없음
});

test('시즌이 시작된 뒤에는 지난 겨울의 이적보다 지금 구단을 씁니다', () => {
  const d = run({ last: 2027, players: [{ player_id: 1, team_id: '두산' }], contracts: [C(1, 2027, 2028)], moves: [M(1, 'KT')] });
  assert.equal(teamOf(d, 1), '두산');
});

test('미계약 FA 는 지난 구단에 이름만 두고, 계약하거나 옮기면 뺍니다', () => {
  const players = [1, 2, 3, 4].map((id) => ({ player_id: id, team_id: 'KT' }));
  const fa = [1, 2, 3].map((id) => ({ season: 2027, player_id: id, player_name: `선수${id}` })).concat([{ season: 2026, player_id: 4, player_name: '선수4' }]);
  const d = run({ players, fa, contracts: [C(2, 2027, 2028, { signed_team: 'KT' })], moves: [M(3, '두산')] });
  assert.deepEqual(d.teams.map((t) => [t.team, t.open_fa]).filter((x) => x[1].length), [['KT', ['선수1']]]);
});

test('다음 시즌 상한액이나 발표 합계가 없으면 빈 응답입니다', () => {
  assert.deepEqual(run({ caps: tables().caps.slice(0, 1) }), { season: null, teams: [] });
  assert.deepEqual(run({ totals: [] }), { season: null, teams: [] });
});

function db(t, seen = []) {
  return {
    prepare(sql) {
      seen.push(sql);
      const key = /FROM players/.test(sql) ? 'players'
        : /FROM fa_contracts/.test(sql) ? 'contracts' : /FROM player_moves/.test(sql) ? 'moves' : /FROM depth_roster/.test(sql) ? 'fa' : 'last';
      return {
        async all() { if (t[key] instanceof Error) throw t[key]; return { results: t[key] }; },
        async first() { return { s: t.last }; },
      };
    },
  };
}
const get = (t, seen) => capContractsRoute(new Request('https://x.test/stats/cap_contracts'), { MYSQL: db(t, seen) });

test('주소: 표를 읽어 답하고, 못 읽으면 오류이며 병역 표는 읽지 않습니다', async () => {
  const seen = [];
  const res = await get({ ...tables(), contracts: [C(1, 2027, 2028)] }, seen);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).teams[0].total, 150000);
  assert.match(seen.find((s) => /FROM fa_contracts WHERE/.test(s)), /salary_years, guaranteed_manwon/);
  assert.match(seen.find((s) => /FROM fa_contracts WHERE/.test(s)), /voided = 0/);
  assert.equal((await get({ ...tables(), contracts: new Error('no column') })).status >= 500, true);
  assert.doesNotMatch(readFileSync(new URL('../src/routes/capcontracts.js', import.meta.url), 'utf8'), /player_military/);
  assert.match(readFileSync(new URL('../src/index.js', import.meta.url), 'utf8'), /'\/stats\/cap_contracts', capContractsRoute/);
});

test('파일: 합계가 발표된 가장 최근 시즌의 10개 구단과 다음 시즌 상한액을 고릅니다', () => {
  const { caps, totals } = capData(CAP);
  const last = Math.max(...CAP.teams.map((t) => t.season));
  assert.equal(totals.length, 10);
  assert.ok(totals.every((t) => t.season === last));
  assert.ok(caps.some((c) => c.season === last + 1));
});
