// 타석·WAR 예측 API 입니다(2026-12-25). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { warForecastList, playerWarForecast, LIST_SQL, ONE_SQL } from '../src/routes/warforecast.js';

const line = (id, season, more = {}) => ({
  player_id: String(id), season, base_season: 2026, vol: 518.2, vol_lo: 350.4, vol_hi: 650, war: 4.12, lo: 2.01, hi: 6.2, chance: 0.97,
  name: '홍길동', pos: '외야수', birthday: 20000815, team: 'LG', base_war: 3.94, base_vol: 497,
  comps: '[]', status: null, out_from: null, out_to: null, ...more,
});
const three = (id, more) => [2027, 2028, 2029].map((y) => line(id, y, more));

const arm = (id, season, more = {}) => line(id, season, { vol: 161.4, vol_lo: 95.2, vol_hi: 200, war: 3.71, lo: 2.2, hi: 5.31, chance: 0.952,
  pos: '투수', base_war: 4.5, base_vol: 158.7, role: 'SP', comps: '[[7,2015],[8,2012],[9,2011],[10,2016],[11,2019]]', ...more });
const arms = (id, more) => [2027, 2028, 2029].map((y) => arm(id, y, more));

function db({ rows = [], pit = [], names = [], moves = [], history = [], player = { player_id: '1' }, fail = false } = {}) {
  return {
    prepare(sql) {
      const pick = () => (sql.includes('FROM batter_war_forecast') ? rows : sql.includes('FROM pitcher_war_forecast') ? pit
        : sql.includes('p.player_name, w.season') ? names : sql.includes('FROM player_moves') ? moves : history);
      return {
        bind() { return this; },
        async all() { if (fail) throw new Error('끊김'); return { results: pick() }; },
        async first() { return player; },
      };
    },
  };
}
const list = (o, q = '?kind=bat') => warForecastList(new Request(`https://x.test/stats/war-forecast${q}`), { MYSQL: db(o) });
const one = (o) => playerWarForecast(new Request('https://x.test/players/1/war-forecast'), { MYSQL: db(o) }, {}, { id: '1' });

test('목록: 선수마다 한 줄이고 세 해의 타석, WAR, 범위, 가능성이 있습니다', async () => {
  const moves = [{ move_id: 1, player_id: 2, from_team: 'LG', to_team: '두산', move_type: 'FA', season: 2027, announced: '2026-12-01' }];
  const b = await (await list({ rows: [...three(1), ...three(2, { name: '임꺽정' })], moves })).json();
  assert.deepEqual([b.kind, b.base_season, b.seasons, b.players.length], ['bat', 2026, [2027, 2028, 2029], 2]);
  const p = b.players[0];
  assert.deepEqual([p.player_id, p.name, p.team, p.pos, p.age, p.base_war, p.base_vol, p.note], [1, '홍길동', 'LG', '외야수', 27, 3.94, 497, null]);
  assert.deepEqual(p.forecast[0], { season: 2027, vol: 518.2, vol_lo: 350.4, vol_hi: 650, war: 4.12, lo: 2.01, hi: 6.2, chance: 0.97 });
  assert.equal(b.players[1].team, '두산', '겨울에 옮긴 새 팀입니다');
});

test("빠질 시즌은 '군 복무'만 보냅니다. 값, 범위, 가능성을 보내지 않습니다", async () => {
  const b = await (await list({ rows: three(1, { status: '입대 예정', out_from: 2027, out_to: 2028 }) })).json();
  assert.deepEqual(b.players[0].forecast.slice(0, 2), [{ season: 2027, note: '군 복무' }, { season: 2028, note: '군 복무' }]);
  assert.equal(b.players[0].forecast[2].war, 4.12);
});

test("병역에서 나가는 것은 '군 복무'와 '미필' 두 표시뿐입니다", async () => {
  const rows = [...three(1, { status: '미필' }), ...three(2, { status: '완료', out_from: 2019, out_to: 2020 }),
    ...three(3, { status: '예술체육요원' }), ...three(4, { status: '복무 중', out_from: 2026, out_to: 2027 })];
  const b = await (await list({ rows })).json();
  assert.deepEqual(b.players.map((p) => p.note), ['미필', null, null, null]);
  const text = JSON.stringify(b) + JSON.stringify(await (await one({ rows: rows.slice(9) })).json());
  for (const w of ['완료', '예술체육요원', '입대 예정', '복무 중', 'status', 'out_from', 'out_to', 'source', 'checked']) {
    assert.ok(!text.includes(w), w);
  }
  for (const sql of [LIST_SQL.bat, ONE_SQL.bat]) assert.doesNotMatch(sql, /source_|m\.checked|m\.\*/);
});

test('한 선수: 시즌별 WAR 과 예측', async () => {
  const b = await (await one({ rows: three(1), history: [{ season: 2025, war: '2.5' }, { season: 2026, war: '3.94' }] })).json();
  assert.deepEqual([b.player_id, b.kind, b.base_season, b.forecast.length], [1, 'bat', 2026, 3]);
  assert.deepEqual(b.history, [{ season: 2025, war: 2.5 }, { season: 2026, war: 3.94 }]);
  assert.deepEqual(b.comps, [], '칸을 채우기 전(기본값 [])에는 빈 목록입니다');
});

test('대상이 아니면 빈 목록, 모르는 kind 는 400, 없는 선수는 404, DB 오류는 503', async () => {
  assert.deepEqual(await (await one({})).json(), { player_id: 1, forecast: [] });
  for (const q of ['', '?kind=x', '?kind=constructor']) assert.equal((await list({}, q)).status, 400);
  assert.equal((await one({ player: null })).status, 404);
  assert.equal((await list({ fail: true })).status, 503);
  assert.equal((await one({ fail: true })).status, 503);
});

test('투수 목록: 타자와 같은 모양에 역할이 더 있습니다', async () => {
  const pit = [...arms(1), ...arms(2, { role: 'RP', status: '입대 예정', out_from: 2027, out_to: 2028 }), ...arms(3, { status: '미필' })];
  const moves = [{ move_id: 1, player_id: 1, from_team: 'LG', to_team: '두산', move_type: 'FA', season: 2027, announced: '2026-12-01' }];
  const res = await list({ pit, moves }, '?kind=pit'), b = await res.json();
  assert.deepEqual([b.kind, b.base_season, b.seasons], ['pit', 2026, [2027, 2028, 2029]]);
  assert.deepEqual(b.players.map((p) => [p.role, p.note, p.team]), [['SP', null, '두산'], ['RP', null, 'LG'], ['SP', '미필', 'LG']]);
  assert.deepEqual(b.players[0].forecast[0], { season: 2027, vol: 161.4, vol_lo: 95.2, vol_hi: 200, war: 3.71, lo: 2.2, hi: 5.31, chance: 0.952 });
  assert.deepEqual([b.players[0].base_war, b.players[0].base_vol], [4.5, 158.7]);
  assert.deepEqual(b.players[1].forecast.slice(0, 2), [{ season: 2027, note: '군 복무' }, { season: 2028, note: '군 복무' }]);
  const text = JSON.stringify(b);
  for (const w of ['입대 예정', 'status', 'out_from', 'out_to', 'source', 'comps']) assert.ok(!text.includes(w), w);
  for (const sql of [LIST_SQL.pit, ONE_SQL.pit]) assert.doesNotMatch(sql, /source_|m\.checked|m\.\*/);
});

test('타자 한 명: 비슷했던 타자의 이름과 그해 WAR 은 타자 WAR 표에서 읽습니다', async () => {
  const names = [{ player_id: '8', player_name: '나타자', season: 2012, war: '4.12' }, { player_id: '7', player_name: '가타자', season: 2015, war: '-0.5' }];
  const fake = db({ rows: three(1, { comps: '[[7,2015],[8,2012]]' }), names }), seen = [];
  const res = await playerWarForecast(null, { MYSQL: { prepare(sql) { seen.push(sql); return fake.prepare(sql); } } }, null, { id: '1' });
  assert.deepEqual((await res.json()).comps, [{ player_id: 7, name: '가타자', season: 2015, war: -0.5 }, { player_id: 8, name: '나타자', season: 2012, war: 4.12 }]);
  const sql = seen.find((s) => s.includes('p.player_name, w.season'));
  assert.ok(sql.includes('batter_war_season') && !sql.includes('pitcher_war_season'));
});

test('투수 한 명: 비슷했던 투수의 이름과 그해 WAR 이 가까운 순서로 나옵니다', async () => {
  // 11번은 선수 표에 없어 빠지고, 10번은 그해 WAR 이 없습니다.
  const names = [{ player_id: '8', player_name: '나투수', season: 2012, war: '4.12' }, { player_id: '7', player_name: '가투수', season: 2014, war: '9' },
    { player_id: '7', player_name: '가투수', season: 2015, war: '3.5' }, { player_id: '9', player_name: '다투수', season: 2011, war: '-0.2' },
    { player_id: '10', player_name: '라투수', season: null, war: null }];
  const b = await (await one({ pit: arms(1), names, history: [{ season: 2026, war: '4.5' }] })).json();
  assert.deepEqual([b.kind, b.role, b.base_season, b.forecast.length, b.history], ['pit', 'SP', 2026, 3, [{ season: 2026, war: 4.5 }]]);
  assert.deepEqual(b.comps, [{ player_id: 7, name: '가투수', season: 2015, war: 3.5 }, { player_id: 8, name: '나투수', season: 2012, war: 4.12 },
    { player_id: 9, name: '다투수', season: 2011, war: -0.2 }, { player_id: 10, name: '라투수', season: 2016, war: null }]);
});

test('타자 응답에는 역할이 없습니다', async () => {
  const b = await (await list({ rows: three(1) })).json(), c = await (await one({ rows: three(1) })).json();
  assert.deepEqual(Object.keys(b.players[0]), ['player_id', 'name', 'pos', 'team', 'age', 'base_war', 'base_vol', 'note', 'forecast']);
  assert.deepEqual(Object.keys(c), ['player_id', 'kind', 'base_season', 'note', 'forecast', 'history', 'comps']);
});

test('주소가 이어져 있고, 화면이 받는 함수는 실패하면 이유와 빈 목록을 돌려줍니다', async () => {
  const index = readFileSync(new URL('../src/index.js', import.meta.url), 'utf8');
  assert.match(index, /router\.add\('GET', '\/stats\/war-forecast', warForecastList\)/);
  assert.match(index, /router\.add\('GET', '\/players\/:id\/war-forecast', playerWarForecast\)/);
  const ctx = vm.createContext({ console });
  vm.runInContext(readFileSync(new URL('../dashboard_js/js/stats/data.js', import.meta.url), 'utf8'), ctx);
  const load = async (res) => JSON.parse(JSON.stringify(await ctx.TeamStats.data.loadWarForecast('https://api', 'bat', { fetch: async (u) => res(u) })));
  const ok = await load((u) => ({ ok: u === 'https://api/stats/war-forecast?kind=bat', json: async () => ({ base_season: 2026, players: [{}] }) }));
  assert.deepEqual([ok.data.players.length, ok.errors], [1, []]);
  assert.deepEqual(await load(() => ({ ok: false, status: 503 })),
    { data: { base_season: null, players: [] }, errors: [{ what: '예측', error: 'HTTP 503' }] });
});
