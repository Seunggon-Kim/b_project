// 게임 카드의 '타자별 승부' 탭: GET /players/:id/game_pas 와 화면(2027-01-01).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildGamePas, buildPas, gamePas, gamePasSql } from '../src/routes/matchup.js';

await import('../dashboard_js/js/player-analytics/movement.js');
await import('../dashboard_js/js/player-analytics/gamepas.js');
const P = globalThis.PlayerAnalytics.gamepas;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const ROW = { game_date: 20260904, gameID: '20260904OBSK02026', pa_number: 1, pitch_number: 1, stadium: '문학', inning: 1, inning_topbot: '초', home: 'SK', away: 'OB',
  balls: 0, strikes: 0, outs: 0, pitch_type: '투심', speed: 150.4, pitch_result: '볼', pa_result: null, description: null, on_1b_id: null, on_2b_id: null, on_3b_id: null,
  score_away: 0, score_home: 2, px: 0.2, pz: 2.5, pfx_x: -8, pfx_z: 7, sz_top: 3.4, sz_bot: 1.6, batter: '박찬호', batter_ID: 64646, stands: '우', throws: '우' };
const ROWS = [
  ROW,
  { ...ROW, pitch_number: 2, balls: 1, pitch_type: '체인지업', pitch_result: '타격', pa_result: '포스 아웃', description: '박찬호 : 2루수 땅볼 아웃 (2루수->1루수 송구아웃);' },
  { ...ROW, pa_number: 2, batter: '오명진', batter_ID: 50208, stands: '좌', pitch_type: '커터', pitch_result: '헛스윙', pa_result: '삼진', description: '오명진 : 삼진 아웃;' },
  { ...ROW, pa_number: 3, pitch_type: null, pitch_result: null, description: '투수 가 : 투수 나 (으)로 교체;' },      // 교체 기록뿐이면 타석이 아닙니다
  { ...ROW, pa_number: 4, px: null, pz: null },                                                                          // 공은 던졌지만 결과 없이 끝난 타석
  { ...ROW, pa_number: 5, stands: '양', batter: '스위치', batter_ID: 7, pitch_type: null, pitch_result: '고의 볼', pa_result: '자동 고의4구' },   // 던지지 않은 공입니다
];

test('타석 만들기: 타자와 타석에 선 쪽을 더하고, 결과 없이 끝난 타석은 공이 있을 때만 남깁니다', () => {
  const pas = buildGamePas(ROWS);
  assert.deepEqual(pas.map((x) => [x.b, x.bid, x.bh, x.res, x.c, x.p.length]), [
    ['박찬호', 64646, 'R', '땅볼', 'OUT', 2], ['오명진', 50208, 'L', '삼진', 'SO', 1], ['박찬호', 64646, 'R', '중단', '', 1], ['스위치', 7, 'L', '자동 고의4구', 'BB', 0]]);
  assert.equal(buildPas(ROWS).length, 3);   // 상대 전적은 전처럼 결과 있는 타석만
});

test('GET /players/:id/game_pas: 경기와 투수로 읽고, 틀린 값은 DB 를 읽지 않고 400 입니다', async () => {
  const seen = [], env = { MYSQL: { prepare: (sql) => ({ bind: (...b) => { seen.push([sql, b]); return { all: async () => ({ results: ROWS }) }; } }) } };
  const call = (id, q) => gamePas(new Request(`https://x.test/players/${id}/game_pas${q}`), env, {}, { id });
  for (const [id, q] of [['56801', ''], ['56801', '?game=2026'], ['5x', '?game=20260904OBSK02026'], ['56801', "?game=20260904OBSK0202'"]]) assert.equal((await call(id, q)).status, 400);
  assert.equal(seen.length, 0);
  const res = await call('56801', '?game=20260904OBSK02026'), body = await res.json();
  assert.deepEqual([res.status, body.player_id, body.game, body.pas.length], [200, 56801, '20260904OBSK02026', 4]);
  assert.deepEqual(seen[0][1], ['20260904OBSK02026', 56801]);
  assert.match(gamePasSql(), /WHERE pbp\.gameID = \? AND pbp\.pitcher_ID = \?[\s\S]*NOT LIKE '7777%'/);
  assert.match(read('src/index.js'), /'\/players\/:id\/game_pas', gamePas/);
});

test('표: 타자마다 한 줄이고 모든 줄의 칸 수가 같으며, 펼친 타자만 공이 나옵니다', () => {
  const pas = buildGamePas(ROWS), closed = P.html(pas, -1), open = P.html(pas, 0);
  assert.deepEqual(P.byBatter(pas).map((r) => [r.name, r.pas.length]), [['박찬호', 2], ['오명진', 1], ['스위치', 1]]);
  const rows = closed.split('<tbody>')[1].split('<tr').slice(1).map((r) => (r.match(/<t[hd][ >]/g) || []).length);
  assert.deepEqual([rows, (closed.split('<tbody>')[0].match(/<th /g) || []).length], [[6, 6, 6], 6]);
  assert.ok(!closed.includes('pa-gb-open') && open.match(/class="pa-gb-pa"/g).length === 2 && /colspan="6"/.test(open));
  assert.match(open, /SSG 2 : 0 두산/);       // 투수 팀 점수가 먼저
  assert.match(open, /<b>2루수 땅볼 아웃<\/b>/);
  assert.match(open, /위치 기록이 없습니다/);
  assert.ok(!P.html(pas, 1).includes('<b>삼진 아웃'));   // 결과와 겹치는 설명은 뺍니다
  assert.match(P.html(pas, 2), /투구가 없습니다/);
  for (const n of [-1, 0, 1, 2]) assert.ok(!/NaN|undefined|null|Infinity/.test(P.html(pas, n)));
  assert.match(P.html([], 0), /타석 기록이 없습니다/);
});

test('위치 그림: 번호는 던진 순서 그대로이고, 위치가 없는 공은 건너뜁니다', () => {
  const ball = (o) => { const p = ['싱커', 150, '볼', 0, 0, 0, 2.5, 0, 0, 3.5, 1.5]; Object.entries(o).forEach(([k, v]) => { p[k] = v; }); return p; };
  const svg = P.mapSvg({ p: [ball({}), ball({ 5: null, 6: null }), ball({ 2: '헛스윙', 5: 9, 6: -3 })] });
  assert.deepEqual([...svg.matchAll(/>(\d+)<\/text>/g)].map((m) => m[1]), ['1', '3']);
  assert.equal(svg.match(/pa-gc-dot--whiff/g).length, 1);
  assert.match(svg, /cx="188\.0" cy="224\.0"/);   // 멀리 벗어난 공은 가장자리에
  assert.deepEqual([P.inkOn('#EEE716'), P.inkOn('#933F2C')], ['#1e293b', '#fff']);
});

test('피치클락 위반은 목록에는 나오지만 번호와 공 수에는 안 들어갑니다', () => {
  const pas = buildGamePas([ROW, { ...ROW, pitch_number: 2, balls: 1, pitch_type: null, speed: null, px: null, pz: null, pitch_result: '피치클락 투수위반 볼' },
    { ...ROW, pitch_number: 3, balls: 2, pitch_result: '타격', pa_result: '안타', description: '박찬호 : 중견수 앞 1루타;' }]);
  const h = P.html(pas, 0);
  assert.match(h, /안타<\/span><small>2구/);
  assert.match(h, /<td><\/td><td class="pa-gb-type">피치클락 위반<\/td><td>-<\/td><td>1-0<\/td><td class="pa-gb-res">볼<\/td>/);
  assert.match(h, /<td>2<\/td><td class="pa-gb-type">/);
  assert.deepEqual([...P.mapSvg(pas[0]).matchAll(/>(\d+)<\/text>/g)].map((m) => m[1]), ['1', '2']);
});

test('말풍선: 상대 타자·이닝·구속·무브먼트가 나오고, 모르는 값은 빼거나 - 입니다', () => {
  assert.equal(P.tipText({ no: 37, type: '커터', speed: 149, rise: 12.64, run: -5.7, count: '0-1', result: '타격', batter: '오명진', hand: 'L', inning: 4 }),
    '37구 커터\n오명진(좌타) 상대, 4회\n구속 149km/h\n수직 무브먼트 12.6cm\n수평 무브먼트 -5.7cm\n카운트 0-1, 타격');
  assert.equal(P.tipText({ no: 1, type: '커브', speed: null, rise: null, run: null, count: '', result: '볼', batter: undefined, hand: 'R', inning: null }), '1구 커브\n우타 상대\n구속 -\n수직 무브먼트 -\n수평 무브먼트 -\n볼');
  assert.match(P.html(buildGamePas(ROWS), 0), /data-tip="1구 싱커\n박찬호\(우타\) 상대, 1회\n구속 150km\/h/);
});

test('타자 붙이기: 던진 순서로 짝짓고, 공 수나 구속이 다르면 아무 공에도 붙이지 않습니다', () => {
  const pas = buildGamePas(ROWS), ps = () => [150.4, 150.4, 150.4].map((speed) => ({ speed }));   // 위치가 있는 공 셋
  const a = ps(), b = ps().slice(1), c = ps();
  c[2].speed = 140;
  assert.deepEqual([P.attach(a, pas), P.attach(b, pas), P.attach(c, pas)], [true, false, false]);
  assert.deepEqual([a, b, c].map((v) => v.map((p) => p.vs)), [['박찬호', '박찬호', '오명진'], [undefined, undefined], [undefined, undefined, undefined]]);
});

test('화면 연결: gamepas.js 가 gamecard.js 보다 먼저이고, 탭을 누를 때 받습니다', () => {
  const page = read('dashboard_js/pages/player-analytics.html'), at = (f) => page.indexOf(`player-analytics/${f}.js`);
  assert.ok(at('movement') < at('gamepas') && at('gamepas') > 0 && at('gamepas') < at('gamecard'));
  assert.match(page, /load: \(\) => API\.getPlayerGamePas\(player\.player_id, log\.game_id\)/);
});
