// wRC+ 예측 API 입니다(2026-12-25). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { forecastList, playerForecast, group, LIST_SQL, ONE_SQL } from '../src/routes/forecast.js';
import { EXPLORER_HIDDEN_TABLES } from '../src/lib/tos.js';

const line = (id, season, more = {}) => ({
  player_id: String(id), season, base_season: 2026, wrc_plus: 120.4, lo: 90.1, hi: 150.7, comps: '[[7,2015],[8,2012],[99,2010]]',
  name: '홍길동', pos: '외야수', birthday: 20000815, team: 'LG', base_wrc: 131.26, status: null, out_from: null, out_to: null, ...more,
});
const three = (id, more) => [2027, 2028, 2029].map((y) => line(id, y, more));

/** 질의마다 정해 둔 줄을 돌려주는 가짜 DB 입니다. */
function db({ rows = [], moves = [], history = [], names = [], player = { player_id: '1' }, fail = false } = {}) {
  return {
    prepare(sql) {
      const pick = () => (sql.includes('FROM batter_wrc_forecast') ? rows : sql.includes('FROM player_moves') ? moves
        : sql.includes('FROM wrc_plus_comparison') ? history : names);
      return {
        bind() { return this; },
        async all() { if (fail) throw new Error('끊김'); return { results: pick() }; },
        async first() { return player; },
      };
    },
  };
}
const list = async (o) => (await forecastList(new Request('https://x.test/stats/forecast'), { MYSQL: db(o) })).json();
const one = (o) => playerForecast(new Request('https://x.test/players/1/forecast'), { MYSQL: db(o) }, {}, { id: '1' });

test('목록: 선수마다 한 줄이고 세 해의 값과 범위가 있습니다', async () => {
  const b = await list({ rows: [...three(1), ...three(2, { name: '임꺽정' })] });
  assert.deepEqual([b.base_season, b.seasons, b.players.length], [2026, [2027, 2028, 2029], 2]);
  const p = b.players[0];
  assert.deepEqual([p.player_id, p.name, p.team, p.pos, p.age, p.base_wrc, p.note], [1, '홍길동', 'LG', '외야수', 27, 131.26, null]);
  assert.deepEqual(p.forecast[0], { season: 2027, wrc: 120.4, lo: 90.1, hi: 150.7 });
});

test('팀은 겨울에 옮긴 새 팀입니다', async () => {
  const moves = [{ move_id: 1, player_id: 1, from_team: 'LG', to_team: '두산', move_type: 'FA', season: 2027, announced: '2026-12-01' }];
  assert.equal((await list({ rows: three(1), moves })).players[0].team, '두산');
});

test("빠질 시즌은 '군 복무'만 보내고 값과 범위를 보내지 않습니다", () => {
  const [p] = group(three(1, { status: '입대 예정', out_from: 2027, out_to: 2028 }), []);
  assert.deepEqual(p.forecast.slice(0, 2), [{ season: 2027, note: '군 복무' }, { season: 2028, note: '군 복무' }]);
  assert.equal(p.forecast[2].wrc, 120.4);
  assert.equal(p.note, null);
});

test("병역에서 나가는 것은 '군 복무'와 '미필' 두 표시뿐입니다", async () => {
  const rows = [...three(1, { status: '미필' }), ...three(2, { status: '완료', out_from: 2019, out_to: 2020 }),
    ...three(3, { status: '예술체육요원' }), ...three(4, { status: '입대 예정', out_from: 2028, out_to: 2029 }),
    ...three(5, { status: '복무 중', out_from: 2026, out_to: 2027 })];
  const b = await list({ rows });
  assert.deepEqual(b.players.map((p) => p.note), ['미필', null, null, null, null]);
  const text = JSON.stringify(b) + JSON.stringify(await (await one({ rows: rows.slice(9, 12) })).json());
  for (const w of ['완료', '예술체육요원', '입대 예정', '복무 중', 'status', 'out_from', 'out_to', 'source', 'checked']) {
    assert.ok(!text.includes(w), w);
  }
  for (const sql of [LIST_SQL, ONE_SQL]) assert.doesNotMatch(sql, /source_|m\.checked|m\.\*/);
});

test('한 선수: 기록, 예측, 비슷했던 타자의 이름과 그해 wRC+', async () => {
  const res = await one({ rows: three(1), history: [{ season: 2025, wrc: 110.2 }, { season: 2026, wrc: 131.26 }],
    names: [{ player_id: '8', player_name: '나타자', season: null, wrc: null }, { player_id: '7', player_name: '가타자', season: 2014, wrc: 99 },
      { player_id: '7', player_name: '가타자', season: 2015, wrc: 142.6 }] });
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.deepEqual([b.player_id, b.base_season, b.forecast.length, b.history.length], [1, 2026, 3, 2]);
  assert.deepEqual(b.comps, [{ player_id: 7, name: '가타자', season: 2015, wrc: 142.6 },
    { player_id: 8, name: '나타자', season: 2012, wrc: null }]);
});

test('대상이 아니면 빈 목록, 없는 선수는 404, DB 오류는 503', async () => {
  assert.deepEqual(await (await one({ rows: [] })).json(), { player_id: 1, forecast: [] });
  assert.equal((await one({ player: null })).status, 404);
  assert.equal((await forecastList(new Request('https://x.test/stats/forecast'), { MYSQL: db({ fail: true }) })).status, 503);
});

test('병역 표는 데이터 탐색에서 숨기고, 읽는 라우트는 예측 네 개와 연봉 효율, 연봉 예상, 뎁스차트뿐입니다', () => {
  assert.ok(EXPLORER_HIDDEN_TABLES.has('player_military'));
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /router\.add\('GET', '\/stats\/forecast', forecastList\)/);
  assert.match(index, /router\.add\('GET', '\/players\/:id\/forecast', playerForecast\)/);
  const lineage = JSON.parse(readFileSync(new URL('../dashboard_js/data/table_lineage.json', import.meta.url), 'utf8'));
  const t = lineage.tables.find ? lineage.tables.find((x) => x.name === 'player_military') : lineage.tables.player_military;
  assert.deepEqual([...t.routes].sort(), ['/players/:id/forecast', '/players/:id/war-forecast', '/stats/depth_chart', '/stats/forecast', '/stats/pay_value', '/stats/salary_forecast', '/stats/war-forecast']);
});

test('화면이 받는 함수: 실패하면 이유와 빈 목록을 돌려줍니다', async () => {
  const ctx = vm.createContext({ console });
  vm.runInContext(readFileSync(new URL('../dashboard_js/js/stats/data.js', import.meta.url), 'utf8'), ctx);
  const load = async (res) => JSON.parse(JSON.stringify(await ctx.TeamStats.data.loadForecast('https://api', { fetch: async (u) => res(u) })));
  const ok = await load((u) => ({ ok: u === 'https://api/stats/forecast', json: async () => ({ base_season: 2026, players: [{}] }) }));
  assert.deepEqual([ok.data.players.length, ok.errors], [1, []]);
  assert.deepEqual(await load(() => ({ ok: false, status: 503 })),
    { data: { base_season: null, players: [] }, errors: [{ what: '예측', error: 'HTTP 503' }] });
});
