// GET /stats/salary_forecast (팀 통계 '연봉 효율' 탭의 '연봉 예상', 2026-12-31). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { salaryForecast, shape } from '../src/routes/salaryforecast.js';

const R = (id, pay, lo, mid, hi, extra = {}) => ({
  player_id: id, player_name: `선수${id}`, position: '내야수', team_id: 'LG', pay, lo, mid, hi, out_from: null, out_to: null, ...extra,
});
const N = (id, salary, extra = {}) => ({ player_id: id, salary_manwon: salary, source_title: '제목', source_url: 'https://news.test/1', source_date: '2026-12-24T00:00:00.000Z', ...extra });
const T = {
  cur: { season: 2027, base_season: 2026 },
  rows: [R(1, 5000, 6000, 7000, 8000), R(2, 30000, 40000, 50000, 60000, { position: '투수' }), R(3, 4000, 3300, 4000, 5000, { position: null })],
  war: [{ player_id: 1, war: 1.234, kind: 'bat' }, { player_id: 2, war: 3, kind: 'pit' }, { player_id: 3, war: 0.5, kind: 'bat' }, { player_id: 3, war: 0.25, kind: 'pit' }],
  contracts: [], official: [], news: [], moves: [],
};
const make = (x = {}) => shape({ ...T, season: 2027, base: 2026, ...x });
const by = (r) => Object.fromEntries(r.players.map((p) => [p.player_id, p]));

test('올해 연봉이 높은 순서이고, WAR 은 타자와 투수를 더합니다', () => {
  const r = make();
  assert.deepEqual([r.season, r.base_season, r.min_salary], [2027, 2026, 3300]);
  assert.deepEqual(r.players.map((p) => p.player_id), [2, 1, 3]);
  assert.deepEqual(r.players.map((p) => p.kind), ['pit', 'bat', 'pit']);
  assert.deepEqual(r.players.map((p) => p.war), [3, 1.23, 0.75]);
  assert.deepEqual(Object.keys(r.players[0]), ['player_id', 'name', 'team', 'kind', 'pay', 'war', 'lo', 'mid', 'hi', 'why', 'actual', 'source']);
  assert.deepEqual(r.known, { count: 0, inside: 0 });
});

test('군 복무면 금액을 비우고, 발표된 수에도 세지 않습니다', () => {
  const rows = [R(1, 5000, 6000, 7000, 8000, { out_from: 2027, out_to: 2028 }), R(2, 3000, 3300, 3500, 4000, { out_from: 2024, out_to: 2025 })];
  const r = make({ rows, news: [N(1, 7000)] }), p = by(r);
  assert.deepEqual([p[1].lo, p[1].mid, p[1].hi, p[1].why], [null, null, null, '군 복무']);
  assert.deepEqual([p[2].mid, p[2].why], [3500, null]);
  assert.deepEqual(r.known, { count: 0, inside: 0 });
  assert.doesNotMatch(JSON.stringify(r), /out_from|out_to/);
});

test('발표된 연봉: 시즌 표가 먼저이고, 기사는 금액이 같을 때만 붙입니다', () => {
  const p = by(make({ news: [N(1, 8000), N(2, 70000), N(3, 4000)], official: [{ player_id: 2, salary_manwon: 60001 }, { player_id: 3, salary_manwon: 4000 }] }));
  assert.deepEqual([p[1].actual, p[2].actual, p[3].actual], [8000, 60001, 4000]);
  assert.deepEqual(p[1].source, { title: '제목', date: '2026-12-24', url: 'https://news.test/1' });
  assert.equal(p[2].source, null);
  assert.ok(p[3].source);
});

test('범위의 양 끝은 범위 안으로 셉니다', () => {
  const r = make({ news: [N(1, 8000), N(2, 60001), N(3, 3300)] });
  assert.deepEqual(r.known, { count: 3, inside: 2 });
});

test('뒤늦게 다년 계약을 맺은 선수와 은퇴·해외는 빠지고, 옮긴 선수는 새 구단으로 나옵니다', () => {
  const move = (id, to, season = 2027) => ({ move_id: id, player_id: id, season, from_team: 'LG', to_team: to, announced: '2027-01-05' });
  const r = make({ contracts: [{ player_id: 1 }], moves: [move(2, '은퇴'), move(3, 'NC')] });
  assert.deepEqual(r.players.map((p) => [p.player_id, p.team]), [[3, 'NC']]);
  assert.equal(by(make({ moves: [move(1, 'KT', 2026)] }))[1].team, 'LG');
  // 예상한 시즌보다 뒤의 이적은 이 예상에 섞지 않습니다.
  const later = by(make({ moves: [move(1, 'KT', 2028), move(2, '은퇴', 2028)] }));
  assert.deepEqual([later[1].team, Boolean(later[2])], ['LG', true]);
});

function db(t, seen = []) {
  return {
    prepare(sql) {
      const key = /ORDER BY season DESC/.test(sql) ? 'cur' : /FROM salary_forecast/.test(sql) ? 'rows' : /FROM player_salary_season/.test(sql) ? 'official'
        : /FROM player_salary_news/.test(sql) ? 'news' : /FROM fa_contracts/.test(sql) ? 'contracts' : /_war_season/.test(sql) ? 'war' : 'moves';
      const go = () => { if (t[key] instanceof Error) throw t[key]; return t[key]; };
      return {
        bind(...args) { seen.push([key, args.length]); assert.equal(args.length, (sql.match(/\?/g) || []).length, key); return this; },
        async all() { return { results: go() || [] }; }, async first() { return go() || null; },
      };
    },
  };
}
const get = (t) => salaryForecast(new Request('https://x.test/stats/salary_forecast'), { MYSQL: db(t) });

test('응답: 표를 읽어 그대로 보냅니다', async () => {
  const b = await (await get({ ...T, news: [N(1, 7000)] })).json();
  assert.equal(b.players.length, 3);
  assert.deepEqual(b.known, { count: 1, inside: 1 });
});

test('예상 표가 비었으면 빈 응답이고, 표를 못 읽으면 오류입니다', async () => {
  assert.deepEqual(await (await get({ ...T, cur: null })).json(), { season: null, base_season: null, min_salary: null, known: { count: 0, inside: 0 }, players: [] });
  for (const k of ['cur', 'rows', 'war', 'contracts', 'official', 'news']) assert.ok((await get({ ...T, [k]: new Error('x') })).status >= 500, k);
});
