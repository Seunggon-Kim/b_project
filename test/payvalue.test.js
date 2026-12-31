// GET /stats/pay_value (팀 통계 '연봉 효율' 탭, 2026-12-26). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { averagePay, evaluate, minSalary, outlook, payValue } from '../src/routes/payvalue.js';

const P = (id, team, salary, position = '내야수') => ({ player_id: id, player_name: `선수${id}`, team_id: team, salary_manwon: salary, position });
const W = (id, war, kind = 'bat') => ({ player_id: id, war, kind });
const C = (id, first, last, bonus, salary, extra = {}) => ({
  player_id: id, player_name: `선수${id}`, signed_team: 'LG', first_season: first, last_season: last, years: last - first + 1,
  total_manwon: (bonus || 0) + (salary || 0), bonus_manwon: bonus, salary_manwon: salary, ...extra,
});
const F = (id, season, war, extra = {}) => ({ player_id: id, season, war, lo: war - 1, hi: war + 1, chance: 0.5, kind: 'bat', out_from: null, out_to: null, ...extra });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('최저 연봉은 2027시즌부터 3,300만 원입니다', () => {
  assert.deepEqual([2026, 2027, 2030].map(minSalary), [3000, 3300, 3300]);
});

test('계약 평균: 계약금이 없으면 0, 연봉 총액을 모르면 null', () => {
  assert.equal(averagePay(C(1, 2026, 2029, 200000, 200000)), 100000);
  assert.equal(averagePay(C(1, 2026, 2027, null, 60000)), 30000);
  assert.equal(averagePay(C(1, 2026, 2029, 200000, null)), null);
});

const PLAYERS = [P(1, 'LG', 50000), P(2, 'LG', 3000), P(3, 'KT', 2500, '투수'), P(4, 'KT', 20000, '투수'), P(5, 'KT', 13000, null)];
const CONTRACTS = [C(1, 2025, 2028, 160000, 240000), C(4, 2026, 2027, 40000, null), C(2, 2027, 2028, 0, 90000)];
const WAR = [W(1, 5), W(3, 1, 'pit'), W(4, 2, 'pit'), W(4, 0.5), W(9, 7)];
const base = () => evaluate({ season: 2026, players: PLAYERS, war: WAR, contracts: CONTRACTS });

test('보수: 계약 평균, 총액을 모르면 연봉 + 계약금 몫, 아직 시작하지 않은 계약은 연봉', () => {
  const by = Object.fromEntries(base().players.map((p) => [p.player_id, p]));
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => by[i].pay), [100000, 3000, 2500, 40000, 13000]);
  assert.deepEqual([1, 2, 3, 4, 5].map((i) => by[i].multi), [true, false, false, true, false]);
  assert.deepEqual([1, 4].map((i) => by[i].avg_unknown), [false, true]);
});

test('WAR: 타자와 투수 기록을 더하고, 기록이 없으면 0 으로 두고 표시합니다', () => {
  const by = Object.fromEntries(base().players.map((p) => [p.player_id, p]));
  assert.deepEqual([by[4].war, by[4].kind, by[4].played], [2.5, 'pit', true]);
  assert.deepEqual([by[2].war, by[2].kind, by[2].played], [0, 'bat', false]);
  assert.equal(by[5].kind, null);
});

test('1승 값과 금액 차이: 최저를 넘는 보수만 세고, 모두 더하면 0 입니다', () => {
  const r = base();
  // 최저를 넘는 보수: 97000 + 0 + 0(최저 아래) + 37000 + 10000 = 144000, WAR 합 8.5
  near(r.price, 144000 / 8.5);
  near(r.price_multi, 134000 / 7.5);
  near(r.price_single, 10000 / 1);
  near(r.players.reduce((a, p) => a + p.diff, 0), 0);
  near(r.teams.reduce((a, t) => a + t.diff, 0), 0);
  const lg = r.teams.find((t) => t.team === 'LG');
  assert.deepEqual([lg.players, lg.pay, lg.over, lg.war], [2, 103000, 97000, 5]);
  assert.ok(r.players.every((p, i, a) => !i || a[i - 1].diff >= p.diff), '금액 차이가 큰 순');
});

test('WAR 합이 0 이하이면 1승 값과 금액 차이를 비웁니다', () => {
  const r = evaluate({ season: 2026, players: [P(1, 'LG', 9000)], war: [], contracts: [] });
  assert.equal(r.price, null);
  assert.equal(r.players[0].diff, null);
  assert.equal(r.teams[0].diff, null);
});

const next = (contracts, forecast, moves = []) => outlook({ season: 2026, price: 10000, players: PLAYERS, contracts, forecast, moves });
const three = (id, extra) => [2027, 2028, 2029].map((s) => F(id, s, 4, extra));

test('남은 계약 평가: 예측 기간과 겹치는 해만 가능성을 곱해 더합니다', () => {
  const r = next([C(1, 2025, 2028, 160000, 240000), C(2, 2023, 2026, 0, 90000)], three(1));
  assert.deepEqual(r.seasons, [2027, 2028, 2029]);
  assert.equal(r.contracts.length, 1);
  const c = r.contracts[0];
  assert.deepEqual([c.from, c.to, c.pay_year, c.why], [2027, 2028, 100000, null]);
  near(c.war, 4);
  near(c.diff, 4 * 10000 - 2 * (100000 - 3300));
  near(c.diff_lo, 3 * 10000 - 2 * (100000 - 3300));
  near(c.diff_hi, 5 * 10000 - 2 * (100000 - 3300));
});

test('군 복무로 빠지는 해는 보수와 WAR 을 모두 뺍니다', () => {
  const [c] = next([C(1, 2025, 2028, 160000, 240000)], three(1, { out_from: 2027, out_to: 2027 })).contracts;
  assert.deepEqual(c.away, [2027]);
  near(c.war, 2);
  near(c.diff, 2 * 10000 - (100000 - 3300));
  const [all] = next([C(1, 2025, 2028, 160000, 240000)], three(1, { out_from: 2027, out_to: 2028 })).contracts;
  assert.deepEqual([all.why, all.war, all.diff], ['군 복무', null, null]);
  assert.ok(!/out_from|out_to|status/.test(JSON.stringify(all)));
});

test('연봉 총액을 모르거나 예측이 없으면 금액 차이를 비우고 줄은 남깁니다', () => {
  const r = next([C(1, 2026, 2029, 200000, null), C(2, 2026, 2029, 0, 80000), C(3, 2026, 2029, 0, 120000)], [...three(1), ...three(3)]);
  assert.deepEqual(r.contracts.map((c) => [c.player_id, c.why]), [[3, null], [1, '계약 평균을 알 수 없음'], [2, '예측 없음']]);
  assert.deepEqual([r.contracts[1].pay_year, r.contracts[1].diff], [null, null]);
  near(r.contracts[1].war, 6);
  assert.equal(r.contracts[2].war, null);
});

test('소속: 다음 시즌에 시작하면 계약한 구단, 아니면 이적을 반영한 구단', () => {
  const moves = [{ move_id: 1, player_id: 3, season: 2027, from_team: 'KT', to_team: 'NC', announced: '2026-12-01' }];
  const r = next([C(1, 2027, 2028, 0, 80000, { signed_team: '두산' }), C(3, 2025, 2027, 0, 90000), C(4, 2026, 2027, 0, 60000)], [], moves);
  assert.deepEqual(Object.fromEntries(r.contracts.map((c) => [c.player_id, c.team])), { 1: '두산', 3: 'NC', 4: 'KT' });
});

test('소속: 새 계약을 맺은 날이나 그 뒤에 옮겼으면 옮긴 구단, 계약하기 전의 이적이나 은퇴는 계약한 구단입니다', async () => {
  const move = (id, to, announced) => ({ move_id: id, player_id: id, season: 2027, from_team: 'KT', to_team: to, announced });
  const deals = [1, 2, 3, 4].map((id) => C(id, 2027, 2028, 0, 80000, { signed_team: 'KT', announced: '2026-12-21' }));
  const moves = [move(1, '두산', '2026-12-21'), move(2, 'NC', '2027-01-05'), move(3, 'SSG', '2026-11-30'), move(4, '은퇴', '2027-01-05')];
  const teams = (b) => Object.fromEntries(b.contracts.map((c) => [c.player_id, c.team]));
  const want = { 1: '두산', 2: 'NC', 3: 'KT', 4: 'KT' };
  assert.deepEqual(teams(next(deals, [], moves)), want);
  // 계약 발표일을 표에서 읽어야 견줄 수 있습니다.
  const seen = [];
  const res = await payValue(new Request('https://x.test/stats/pay_value'), { MYSQL: db({ ...TABLES, contracts: deals, moves }, seen) });
  assert.deepEqual(teams((await res.json()).next), want);
  assert.match(seen.find((s) => /FROM fa_contracts/.test(s)), /\bannounced\b/);
});

function db(t, seen = []) {
  return {
    prepare(sql) {
      seen.push(sql);
      const key = /MAX\(s\.season\)/.test(sql) ? 'cur' : /FROM player_salary_season/.test(sql) ? 'players' : /FROM fa_contracts/.test(sql) ? 'contracts'
        : /_war_forecast/.test(sql) ? 'forecast' : /_war_season/.test(sql) ? 'war' : 'moves';
      const go = () => { if (t[key] instanceof Error) throw t[key]; return t[key]; };
      return { bind() { return this; }, async all() { return { results: go() || [] }; }, async first() { return go() || null; } };
    },
  };
}
const get = (t) => payValue(new Request('https://x.test/stats/pay_value'), { MYSQL: db(t) });
const TABLES = { cur: { s: 2026 }, players: PLAYERS, war: WAR, contracts: CONTRACTS, forecast: three(1), moves: [] };

test('응답: 금액은 만 원으로, WAR 은 소수 둘째 자리로 맞춥니다', async () => {
  const b = await (await get(TABLES)).json();
  assert.deepEqual([b.season, b.min_salary, b.price, b.price_multi, b.price_single], [2026, 3000, 16941, 17867, 10000]);
  assert.deepEqual(Object.keys(b.players[0]), ['player_id', 'name', 'team', 'kind', 'pay', 'war', 'diff', 'multi', 'played', 'avg_unknown']);
  assert.ok(b.players.every((p) => Number.isInteger(p.diff)));
  assert.equal(b.next.contracts.length, 3);
  // 1승 값은 다년 계약 선수의 값이고, 반올림하기 전 값으로 셉니다.
  assert.equal(b.next.contracts.find((c) => c.player_id === 1).diff, Math.round(4 * (134000 / 7.5) - 2 * (100000 - 3300)));
});

test('병역은 군 복무로 뺀 해만 나갑니다', async () => {
  const forecast = three(1, { out_from: 2027, out_to: 2028, status: '복무 중' });
  const t = await (await get({ ...TABLES, forecast })).text();
  assert.match(t, /"away":\[2027,2028\]/);
  assert.doesNotMatch(t, /out_from|out_to|status|복무 중/);
});

test('예측 표를 못 읽으면 next 만 비우고, 연봉 표를 못 읽으면 오류입니다', async () => {
  const a = await get({ ...TABLES, forecast: new Error('no table') });
  assert.equal(a.status, 200);
  assert.equal((await a.json()).next, null);
  assert.equal((await (await get({ ...TABLES, forecast: [] })).json()).next, null);
  for (const k of ['cur', 'players', 'war', 'contracts']) assert.ok((await get({ ...TABLES, [k]: new Error('x') })).status >= 500, k);
});

test('연봉이 있는 시즌이 없으면 빈 응답입니다', async () => {
  const b = await (await get({ ...TABLES, cur: { s: null } })).json();
  assert.deepEqual([b.season, b.players, b.teams, b.next], [null, [], [], null]);
});
