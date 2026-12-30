// GET /stats/draft, /stats/roster_deals (팀 통계 '지명·이적' 탭, 2026-12-30). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dealsOf, draft, draftOf, indexMoves, lastFinished, lastTeam, rosterDeals, warAt } from '../src/routes/draftmoves.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const M = (from, to, date) => ({ from, to, date });

test('끝난 시즌: 10월까지는 그해를 넣지 않습니다', () => {
  assert.equal(lastFinished(2027, '2027-10-31'), 2026);
  assert.equal(lastFinished(2027, '2027-11-01'), 2027);
  assert.equal(lastFinished(2026, '2027-04-01'), 2026);
  assert.equal(lastFinished(null, '2027-04-01'), null);
});

test('한 구단에서 낸 WAR: 떠난 뒤와 돌아온 뒤는 빼고, 기록이 빈 시즌은 이어집니다', () => {
  // 2020 LG, 2021~2022 기록 없음, 2023 LG, 2024 LG 에서 KT 로, 2025 KT, 2026 LG 로 돌아옴
  const rows = [[2020, 'LG', 1], [2023, 'LG', 2], [2024, 'KT', 0.5], [2024, 'LG', 0.25], [2025, 'KT', 3], [2026, 'LG', 9]];
  near(warAt(rows, [], 'LG', 2020, '2019-08-26'), 3.25);
  near(warAt(rows, [], 'KT', 2024, '2024-06-01'), 3.5);     // 첫 시즌의 LG 기록은 오기 전 것입니다
  near(warAt(rows, [], 'LG', 2026, '2025-12-01'), 9);
});

test('한 구단에서 낸 WAR: 1군 기록 없이 거쳐 간 구단은 거래로 압니다', () => {
  // LG 가 2021년 11월에 NC 로 보냈고 NC 에서는 1군 기록이 없다가 2023년에 LG 로 돌아왔습니다.
  const rows = [[2021, 'LG', 1], [2023, 'LG', 4]];
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'LG', 2020, '2019-08-26'), 1);
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'NC', 2022, '2021-11-20'), 0);
  // 오기 전에 이 구단이 내보낸 거래는 보지 않습니다.
  near(warAt(rows, [M('LG', 'NC', '2021-11-20')], 'LG', 2023, '2022-12-01'), 4);
});

test('마지막 1군 구단: 두 구단에서 뛴 시즌이면 그해 거래, 선수 표, 둘 다 적기 순서로 정합니다', () => {
  const rows = [[2025, 'LG', 1], [2026, 'KT', 1], [2026, 'LG', 1]];
  assert.equal(lastTeam([], [], 'LG'), null);
  assert.equal(lastTeam(rows.slice(0, 1), [], 'KT'), 'LG');
  assert.equal(lastTeam(rows, [M('LG', 'KT', '2026-05-01')], 'LG'), 'KT');
  assert.equal(lastTeam(rows, [M('KT', 'LG', '2026-11-20')].slice(1), 'LG'), 'LG');
  assert.equal(lastTeam(rows, [], null), 'KT·LG');
});

test('거래 기록은 날짜 순서로 놓습니다', () => {
  const by = indexMoves([{ player_id: 1, from_team: 'KT', to_team: 'LG', date: '2024-01-01' }, { player_id: '1', from_team: 'LG', to_team: 'KT', date: '2020-01-01' }]);
  assert.deepEqual(by.get(1).map((m) => m.to), ['KT', 'LG']);
});

const pick = (x) => ({ draft_year: 2019, held_on: '2018-09-10', kind: '2차', round: 1, overall: 1, team_id: 'LG', from_team: null, player_id: null,
  school: '가나고', signed: 1, name: '가', position: '투수', now_team: null, ...x });
const WAR = '[1,[2019,"LG",2],[2021,"KT",3.005]],[2,[2018,"LG",7],[2020,"LG",-1.5]],[3,[2020,"LG",5]],[4,[2020,"KT",1],[2021,"KT",2]]';

test('지명자: 통산과 지명 구단 WAR, 입단하지 않은 선수, 1군 기록 없는 선수', () => {
  const r = draftOf({ picks: [pick({ player_id: 1 }), pick({ player_id: 2, overall: 2 }), pick({ player_id: 3, signed: 0, overall: 3 }), pick({ player_id: 9, overall: 4 }), pick({ overall: 5 })], war: WAR, moves: [] });
  assert.deepEqual(r.map((p) => p.war), [5.01, -1.5, 0, 0, 0]);
  assert.deepEqual(r.map((p) => p.war_team), [2, -1.5, 0, 0, 0]);         // 지명 전 시즌(2018)의 WAR 은 넣지 않습니다
  assert.deepEqual(r.map((p) => p.last_team), ['KT', 'LG', null, null, null]);
  assert.deepEqual(r.map((p) => p.player_id), [1, 2, null, null, null]);  // 1군 기록이 없으면 링크를 걸지 않습니다
  assert.equal(r[2].signed, false);
});

const deal = (id, kind, season, announced) => ({ deal_id: id, kind, season, announced, note: null, source_url: 'https://x.test/1' });
const item = (id, x) => ({ deal_id: id, item: '선수', role: null, from_team: 'LG', to_team: 'KT', player_id: null, pick_year: null, pick_round: null, pick_owner: null,
  amount_manwon: null, announced: null, source_url: null, name: '가', position: '투수', pick_player: null, pick_player_id: null, pick_team: null, pick_held_on: null, pick_signed: null, ...x });
const net = (deals, items, season = 2026) => dealsOf({ season, war: WAR, deals, items }).map((d) => d.net);

test('손익: 2대1 트레이드와 지명권, 두 구단의 합은 0 입니다', () => {
  const items = [
    item(1, { player_id: 1 }), item(1, { player_id: 77 }),
    item(1, { item: '지명권', from_team: 'KT', to_team: 'LG', pick_year: 2020, pick_round: 3, pick_owner: 'KT', pick_team: 'LG', pick_player: '다', pick_player_id: 3, pick_held_on: '2019-08-26', pick_signed: 1 }),
  ];
  const [n] = net([deal(1, '트레이드', 2021, '2021-05-01')], items);
  assert.deepEqual(n, { KT: -2, LG: 2 });          // 3.005 - 5 = -1.995. 두 구단이 같은 크기로 반올림됩니다
});

test('손익: 받은 구단이 다시 넘긴 지명권, 입단하지 않은 지명자, 아직 쓰지 않은 지명권은 0 입니다', () => {
  const p = { item: '지명권', pick_year: 2020, pick_round: 3, pick_owner: 'LG', pick_player: '라', pick_player_id: 4, pick_held_on: '2019-08-26', pick_signed: 1 };
  const D = [deal(1, '트레이드', 2019, '2019-05-01')];
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'KT' })]), [{ KT: 3, LG: -3 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'NC' })]), [{ KT: 0, LG: 0 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_team: 'KT', pick_signed: 0 })]), [{ KT: 0, LG: 0 }]);
  assert.deepEqual(net(D, [item(1, { ...p, pick_year: 2028, pick_team: null, pick_player_id: null })]), [{ KT: 0, LG: 0 }]);
});

test('손익: FA 와 보상선수는 한 건이고, 돈은 손익에 들어가지 않습니다', () => {
  const items = [
    item(1, { player_id: 4, role: 'FA', amount_manwon: 400000 }),
    item(1, { player_id: 3, role: '보상선수', from_team: 'KT', to_team: 'LG', announced: '2019-12-20' }),
    item(1, { item: '돈', role: '보상금', from_team: 'KT', to_team: 'LG', amount_manwon: 50000 }),
  ];
  const [d] = dealsOf({ season: 2026, war: WAR, deals: [deal(1, 'FA', 2020, '2019-12-01')], items });
  assert.deepEqual(d.net, { KT: -2, LG: 2 });
  assert.deepEqual(d.items.map((i) => i.war), [3, 5, null]);
  assert.deepEqual(d.items.map((i) => i.announced), ['2019-12-01', '2019-12-20', '2019-12-01']);
});

test('적용 시즌이 끝나지 않은 거래는 손익이 없습니다', () => {
  const [d] = dealsOf({ season: 2026, war: WAR, deals: [deal(1, '트레이드', 2027, '2026-12-01')], items: [item(1, { player_id: 4 })] });
  assert.deepEqual([d.played, d.net, d.items[0].war], [false, null, null]);
});

// jsonRowsOnce 가 보내는 질의의 칸 이름은 응답과 이어지지 않으므로, 가짜 DB 는 JSON 배열을 칸 순서대로 만듭니다.
const PICK_KEYS = ['draft_year', 'held_on', 'kind', 'round', 'overall', 'team_id', 'from_team', 'player_id', 'school', 'signed', 'name', 'position', 'now_team'];
const DEAL_KEYS = ['deal_id', 'kind', 'season', 'announced', 'note', 'source_url'];
const ITEM_KEYS = ['deal_id', 'item', 'role', 'from_team', 'to_team', 'player_id', 'pick_year', 'pick_round', 'pick_owner', 'amount_manwon', 'announced', 'source_url',
  'name', 'position', 'pick_player', 'pick_player_id', 'pick_team', 'pick_held_on', 'pick_signed'];
const packed = (rows, keys) => ({ n: rows.length, j: rows.length ? rows.map((r) => JSON.stringify(keys.map((k) => r[k]))).join(',') : null });
function db({ top = 2026, picks = [], deals = [], items = [], fail = null } = {}) {
  const answer = (sql) => {
    if (fail && sql.includes(fail)) throw new Error('접속 실패');
    if (sql.includes('MAX(season)')) return { s: top };
    if (sql.includes('JOIN player_war_team_season w')) return { j: WAR };
    if (sql.includes('FROM draft_picks d')) return packed(picks, PICK_KEYS);
    if (sql.includes('JOIN roster_deals r')) return packed([], []);
    if (sql.includes('FROM roster_deal_items i LEFT')) return packed(items, ITEM_KEYS);
    if (sql.includes('FROM roster_deals')) return packed(deals, DEAL_KEYS);
    throw new Error(`모르는 질의: ${sql}`);
  };
  const stmt = (sql) => ({ bind: () => stmt(sql), first: async () => answer(sql), raw: async () => { throw new Error('줄마다 읽지 않아야 합니다'); } });
  return { MYSQL: { prepare: stmt } };
}
const call = async (f, d) => { const r = await f(new Request('https://x.test/'), db(d)); return { status: r.status, body: await r.json() }; };

test('GET /stats/draft: 순위에 넣는 연도는 끝난 시즌까지입니다', async () => {
  const { body } = await call(draft, { picks: [pick({ player_id: 1 }), pick({ draft_year: 2027, held_on: '2026-09-21', kind: '전면' })] });
  assert.deepEqual([body.season, body.years, body.picks.length], [2026, [2019], 2]);
  assert.equal(body.picks[0][body.keys.indexOf('war')], 5.01);
  assert.ok(body.picks.every((p) => p.length === body.keys.length));
});

test('GET /stats/roster_deals: 거래와 손익', async () => {
  const { body } = await call(rosterDeals, { deals: [deal(1, '트레이드', 2020, '2019-12-01')], items: [item(1, { player_id: 4 })] });
  assert.deepEqual(body.deals[0].net, { KT: 3, LG: -3 });
});

test('자료가 없으면 빈 목록, 표를 못 읽으면 오류입니다', async () => {
  assert.deepEqual((await call(draft, { top: null })).body, { season: null, years: [], keys: [], picks: [] });
  assert.deepEqual((await call(rosterDeals, { top: null })).body, { season: null, deals: [] });
  assert.ok((await call(draft, { fail: 'draft_picks d' })).status >= 500);
  assert.ok((await call(rosterDeals, { fail: 'MAX(season)' })).status >= 500);
});
