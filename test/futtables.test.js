// 선수 분석 퓨처스 표의 순수 함수입니다(2026-12-24). 기록은 지어낸 값입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/player-analytics/futtables.js', 'utf8'), ctx);
const T = ctx.PlayerAnalytics.futtables;

const P = [
  { season: 2024, team: '나팀', G: 10, W: 2, L: 1, SV: 0, HLD: 3, IP: '10 2/3', TBF: 48, H: 9, R: 5, ER: 4, HR: 1, BB: 3, HBP: 0, SO: 12, ERA: 3.38 },
  { season: 2023, team: '가팀', G: 4, W: 0, L: 0, SV: 1, HLD: 0, IP: '1/3', TBF: 4, H: 1, R: 1, ER: 1, HR: 0, BB: 1, HBP: 1, SO: 0, ERA: 27 },
];
const B = [
  { season: 2023, team: '가팀', G: 3, PA: 10, AB: 8, R: 1, H: 2, double_hit: 1, triple_hit: 0, HR: 1, RBI: 2, SB: 0, BB: 1, HBP: 0, SO: 3, AVG: 0.25, SLG: 0.75, OBP: 0.3 },
  { season: 2024, team: '가팀', G: 1, PA: 1, AB: 0, R: 0, H: 0, double_hit: 0, triple_hit: 0, HR: 0, RBI: 0, SB: 0, BB: 1, HBP: 0, SO: 0, AVG: null, SLG: null, OBP: 1 },
];

test('이닝 글자를 아웃 수로 바꾸고 되돌립니다', () => {
  assert.deepEqual(['10 2/3', '1/3', '7', '0', null, ''].map(T.outs), [32, 1, 21, 0, null, null]);
  assert.deepEqual([32, 1, 21, 0, null].map(T.ipText), ['10 2/3', '1/3', '7', '0', '-']);
});

test('투수: 시즌 오름차순, 나이, WHIP, 통산은 더한 값으로 다시 계산', () => {
  const m = T.build('pitcher', P, 20000615);
  assert.equal(m.rows.map((r) => r.season).join(), '2023,2024');
  assert.equal(m.rows[0].age, 23);
  assert.ok(Math.abs(m.rows[1].whip - 12 / (32 / 3)) < 1e-9);
  assert.equal(m.total.G, 14);
  assert.equal(m.total.outs, 33);
  assert.ok(Math.abs(m.total.ERA - 5 * 9 / 11) < 1e-9);
  assert.ok(Math.abs(m.total.whip - 14 / 11) < 1e-9);
  assert.ok(Math.abs(m.rows[1].k9 - 12 * 27 / 32) < 1e-9);
  assert.ok(Math.abs(m.total.bb9 - 4 * 27 / 33) < 1e-9);
  assert.equal(m.rows[1].kpct, 0.25);
  assert.equal(m.rows[0].bbpct, 0.25);
  assert.ok(Math.abs(m.total.kpct - 12 / 52) < 1e-9);
});

test('타자: OPS 는 OBP + SLG, 통산은 다시 계산합니다', () => {
  const m = T.build('batter', B, null);
  assert.equal(m.rows[0].age, null);
  assert.ok(Math.abs(m.rows[0].ops - 1.05) < 1e-9);
  assert.equal(m.rows[1].ops, null);
  assert.equal(m.total.PA, 11);
  assert.equal(m.rows[0].kpct, 0.3);
  assert.equal(m.rows[1].bbpct, 1);
  assert.ok(Math.abs(m.total.bbpct - 2 / 11) < 1e-9);
  assert.equal(m.total.AVG, 0.25);
  assert.equal(m.total.SLG, 0.75);
  assert.ok(Math.abs(m.total.OBP - 4 / 11) < 1e-9);   // 2023 은 SF 1개여야 .300 이 됩니다
  assert.ok(Math.abs(m.total.ops - (4 / 11 + 0.75)) < 1e-9);
});

test('희생플라이 수: 시즌 OBP 와 맞는 수만 고르고, 맞는 수가 없으면 null', () => {
  const r = { PA: 10, AB: 8, H: 2, BB: 1, HBP: 0 };
  assert.deepEqual([...T.sfRange({ ...r, OBP: 0.3 })], [1, 1]);
  assert.deepEqual([...T.sfRange({ ...r, OBP: 0.333 })], [0, 0]);
  assert.equal(T.sfRange({ ...r, OBP: 0.5 }), null);
  assert.equal(T.sfRange({ ...r, OBP: 0.3, HBP: null }), null);
  assert.deepEqual([...T.sfRange({ PA: 10, AB: 7, H: 0, BB: 0, HBP: 0, OBP: 0 })], [0, 3]);
});

test('통산 OBP: 맞지 않는 시즌이 있거나 값이 갈리면 비웁니다', () => {
  assert.equal(T.build('batter', [B[1], { ...B[0], OBP: 0.5 }], null).total.OBP, null);
  // 안타 없는 시즌은 SF 가 0~3개 중 몇 개인지 알 수 없습니다.
  const zero = { ...B[0], season: 2022, PA: 10, AB: 7, H: 0, double_hit: 0, HR: 0, BB: 0, HBP: 0, AVG: 0, SLG: 0, OBP: 0 };
  const m = T.build('batter', [zero, B[0]], null);
  assert.equal(m.total.OBP, null);
  assert.equal(m.total.ops, null);
  assert.equal(T.build('batter', [zero], null).total.OBP, 0);
});

test('한 시즌이라도 개수가 비면 그 통산 칸은 비웁니다', () => {
  const m = T.build('pitcher', [P[0], { ...P[1], SO: null }], null);
  assert.equal(m.total.SO, null);
  assert.equal(m.total.G, 14);
});

test('투수: TBF 가 빈 시즌이 있으면 그 줄과 통산의 BB%·K% 를 비웁니다', () => {
  const m = T.build('pitcher', [P[0], { ...P[1], TBF: null }], null);
  assert.equal(m.rows[0].kpct, null);
  assert.equal(m.rows[1].kpct, 0.25);
  assert.equal(m.total.TBF, null);
  assert.equal(m.total.bbpct, null);
  assert.ok(m.total.k9 > 0);
});

test('한 해에 두 팀에서 뛰면 받은 차례대로 두 줄이고 통산은 모두 더합니다', () => {
  const m = T.build('batter', [B[1], { ...B[0], team: '나팀' }, { ...B[0], team: '가팀', G: 2 }], null);
  assert.equal(m.rows.map((r) => r.season + r.team).join(), '2023나팀,2023가팀,2024가팀');
  assert.equal(m.total.G, 6);
});

test('표: 칸 순서, 통산 줄, 빈 값 -, 글자는 이스케이프', () => {
  const html = T.tableHtml('pitcher', T.build('pitcher', [{ ...P[0], team: '<b>' }], 20000615));
  const heads = [...html.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.equal(heads.join(), 'Season,Team,Age,W,L,ERA,G,SV,HLD,IP,TBF,H,R,ER,HR,BB,HBP,SO,BB%,K%,BB/9,K/9,WHIP');
  assert.ok(html.includes('&lt;b&gt;') && !html.includes('<b>'));
  assert.match(html, /<tr class="pa-fut-total"><td>통산<\/td>/);
  assert.ok(html.includes('10 2/3') && html.includes('3.38'));
  const bat = T.tableHtml('batter', T.build('batter', B, null));
  assert.equal([...bat.matchAll(/<th[^>]*>([^<]*)<\/th>/g)].map((m) => m[1]).join(),
    'Season,Team,Age,G,PA,AB,R,H,2B,3B,HR,RBI,SB,BB,HBP,SO,BB%,K%,AVG,OBP,SLG,OPS');
  assert.ok(bat.includes('<td>30.0%</td>'));
  assert.ok(bat.includes('<td>.250</td>') && bat.includes('<td>1.050</td>'));
});
