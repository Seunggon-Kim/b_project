// GET /players/:id/zones 와 선수 분석 '존별 성적' 카드(2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import { zoneStats, zoneSql, zoneRowSql, ZONE_KEYS } from '../src/routes/zoneStats.js';
import '../dashboard_js/js/player-analytics/arsenal.js';
import '../dashboard_js/js/player-analytics/zonechart.js';

const { arsenal: A, zonechart: Z } = globalThis.PlayerAnalytics;

test('존 칸: SQL 이 화면 규칙(arsenal.gameZone)과 경계까지 같습니다', () => {
  const db = new DatabaseSync(':memory:');
  db.function('FLOOR', (x) => Math.floor(x));
  db.exec('CREATE TABLE play_by_play (pitcher_ID, batter_ID, game_date, gameID, game_type, px REAL, pz REAL, sz_top REAL, sz_bot REAL, pitch_result, pa_result, stands, throws)');
  const ins = db.prepare("INSERT INTO play_by_play VALUES (1, 2, ?, 'g', NULL, ?, ?, ?, ?, '볼', '', '우', '좌')");
  const want = [];
  let day = 0;
  const xs = [-2, -10 / 12, -0.8, -10 / 36, -0.27, 0, 10 / 36, 0.28, 10 / 12, 0.84, 1.5];
  for (const [top, bot] of [[3.4, 1.6], [null, null], [1.5, 3.5]]) {
    for (const x of xs) for (const z of [0.5, 1.5, 1.6, 2.1, 2.2, 2.5, 2.8, 2.9, 3.4, 3.5, 4]) {
      day += 1;   // 공마다 다른 시즌으로 두어 한 줄씩 봅니다.
      ins.run(day * 10000 + 401, x, z, top, bot);
      want.push(A.gameZone({ px: x, pz: z, sz_top: top, sz_bot: bot }));
    }
  }
  const sql = zoneSql(null).replace(/CAST\((.+?) AS SIGNED\)/gs, 'CAST($1 AS INTEGER)').replace(/^\s*AND .*game_type.*$/m, '');
  const got = db.prepare(`${sql} ORDER BY season`).all(1, 0, 99999999);
  assert.equal(got.length, want.length);
  assert.deepEqual(got.map((r) => r.zone), want);
  assert.ok(got.every((r) => r.side === 'R'));   // 투수 화면은 타자 손
  assert.equal(new Set(want).size, 13);
});

test('Run Value: 표 줄을 시즌·손·칸으로 붙이고, 손을 모르는 공은 빈 글자 줄과 잇습니다', () => {
  const db = new DatabaseSync(':memory:');
  db.function('FLOOR', (x) => Math.floor(x));
  db.exec('CREATE TABLE play_by_play (pitcher_ID, batter_ID, game_date, gameID, game_type, px REAL, pz REAL, sz_top REAL, sz_bot REAL, pitch_result, pa_result, stands, throws)');
  db.exec('CREATE TABLE zone_run_value (season, role, player_id, side, zone, n_sw, rv_sw, n_tk, rv_tk, n_ct, rv_ct)');
  for (const [d, st] of [[20260401, '우'], [20260402, null], [20250401, '우']]) db.prepare("INSERT INTO play_by_play VALUES (1, 2, ?, 'g', NULL, 0, 2.5, NULL, NULL, '타격', '', ?, '우')").run(d, st);
  const ins = db.prepare('INSERT INTO zone_run_value VALUES (2026, ?, ?, ?, 5, 1, ?, 0, 0, 1, 0.5)');
  ins.run('P', 1, 'R', 1.23456); ins.run('P', 1, '', 2); ins.run('B', 2, 'R', 9); ins.run('P', 3, 'R', 9);
  const sql = zoneRowSql(null).replace(/CAST\((.+?) AS SIGNED\)/gs, 'CAST($1 AS INTEGER)').replace(/^\s*AND .*game_type.*$/m, '');
  const got = db.prepare(sql).all(1, 0, 99999999, 1).map((r) => [r.season, r.side, r.zone, r.n, r.n_sw, r.rv_sw, r.n_ct]);
  assert.deepEqual(got, [[2025, 'R', 5, 1, 0, 0, 0], [2026, null, 5, 1, 1, 2, 1], [2026, 'R', 5, 1, 1, 1.235, 1]]);
  const ddl = readFileSync(new URL('../migration/mysql/zone_run_value.sql', import.meta.url), 'utf8');
  for (const c of ZONE_KEYS.slice(-6)) assert.match(ddl, new RegExp('`' + c + '`'), c);
});

function db(row, seen = []) {
  return { prepare: (sql) => ({
    bind(...p) { seen.push([sql, p]); return this; },
    async all() { return { results: [] }; },
    async first() { return sql.includes('FROM players') ? { player_id: '52605' } : row; },
  }) };
}
test('응답: 묶은 글자를 그대로 싣고, role 은 batter 만 받습니다', async () => {
  const seen = [];
  const arr = [2026, 'R', 5, ...ZONE_KEYS.slice(3).map((_, i) => i)];
  const call = (q, row) => zoneStats(new Request(`https://x.test/players/52605/zones${q}`), { MYSQL: db(row, seen) }, {}, { id: '52605' });
  const res = await call('?role=batter', { n: 1, j: JSON.stringify(arr) });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { player_id: '52605', cols: ZONE_KEYS, rows: [arr] });
  assert.match(seen.at(-1)[0], /pbp\.batter_ID = \?/);
  assert.equal(seen.at(-1)[1][0], 52605);
  assert.deepEqual((await (await call('', { n: 0, j: null })).json()).rows, []);
  assert.match(seen.at(-1)[0], /pbp\.pitcher_ID = \?/);
  assert.equal((await call('?role=x', null)).status, 400);
});

const zero = Object.fromEntries(ZONE_KEYS.map((k) => [k, 0]));
const row = (o) => ({ ...zero, ...o });
const W = { 2025: { fg_wBB: 0.7, fg_wHBP: 0.7, fg_w1B: 0.9, fg_w2B: 1.2, fg_w3B: 1.6, fg_wHR: 2 }, 2026: { fg_wBB: 0.6, fg_wHBP: 0.6, fg_w1B: 0.8, fg_w2B: 1.1, fg_w3B: 1.5, fg_wHR: 1.9 } };
const ROWS = [
  row({ season: 2026, side: 'R', zone: 5, n: 40, pd_n: 40, sw: 30, wh: 6, pa: 20, ab: 20, h: 8, b1: 5, b2: 2, hr: 1, bbe: 17, so: 3 }),
  row({ season: 2026, side: 'L', zone: 14, n: 60, pd_n: 50, sw: 10, wh: 8, pa: 5, ab: 3, bb: 2, so: 3 }),
  row({ season: 2025, side: 'R', zone: 5, n: 10, pd_n: 10, sw: 5, pa: 4, ab: 4, h: 2, b1: 2, bbe: 4 }),
];
const m = (k) => Z.METRICS.find((x) => x.key === k);

test('칸 값: 시즌·상대 손으로 더한 뒤 나눕니다', () => {
  const d = Z.sum(ROWS, 2026, '', W);
  const v = (k, z, data = d) => Z.text(m(k), Z.value(m(k), data.cells[z], data.all));
  assert.deepEqual(['ba', 'slg', 'iso', 'babip', 'hr', 'pct', 'swing', 'whiff', 'k'].map((k) => v(k, 5)), ['.400', '.650', '.250', '.438', '1', '40.0', '75.0', '20.0', '15.0']);
  assert.equal(v('woba', 5), ((0.8 * 5 + 1.1 * 2 + 1.9) / 20).toFixed(3).slice(1));
  assert.equal(v('swing', 14), '20.0');
  assert.deepEqual(['obp', 'bacon', 'bb', 'xbh', 'so', 'b1', 'b2', 'b3', 'n', 'sw', 'wh'].map((k) => v(k, 5)), ['.400', '.471', '0.0', '3', '3', '5', '2', '0', '40', '30', '6']);
  assert.deepEqual(['obp', 'bacon', 'wobacon', 'bb'].map((k) => v(k, 14)), ['.400', '-', '-', '40.0']);
  assert.equal(v('wobacon', 5), ((0.8 * 5 + 1.1 * 2 + 1.9) / 17).toFixed(3).slice(1));
  assert.equal(v('ba', 1), '-');
  assert.equal(v('ba', 14, Z.sum(ROWS, 2026, 'R', W)), '-');
  const all = Z.sum(ROWS, '', '', W);
  assert.equal(v('ba', 5, all), '.417');
  assert.ok(Math.abs(Z.value(m('woba'), all.cells[5], all.all) - (0.8 * 5 + 1.1 * 2 + 1.9 + 0.9 * 2) / 24) < 1e-12);
  assert.equal(v('woba', 5, Z.sum(ROWS, '', '', { 2026: W[2026] })), '-');   // 가중치 없는 시즌이 섞이면 비움
  assert.deepEqual(Z.seasons(ROWS), [2026, 2025]);
});

test('색: 빨강은 그 선수에게 좋은 쪽, 분모 10 미만은 칠하지 않습니다', () => {
  const d = Z.sum(ROWS, 2026, '', W), h = (k, z, pit) => Z.heat(m(k), d.cells[z], d.all, pit, 1);
  assert.ok(h('ba', 5, false) > 0 && h('ba', 5, true) < 0);
  assert.ok(h('whiff', 14, true) > 0 && h('whiff', 14, false) < 0);
  assert.equal(h('swing', 5, true), h('swing', 5, false));
  assert.equal(h('k', 14, true), null);   // 5타석
  assert.equal(h('ba', 1, true), null);
});

test('본문: 지표마다 13칸, 가중치가 없으면 wOBA 만 빠집니다', () => {
  const html = Z.bodyHtml(ROWS, '2026', '', false, W);
  assert.equal((html.match(/<figure/g) || []).length, 12);
  assert.equal((html.match(/pa-zc-cell/g) || []).length, 12 * 13);
  assert.equal((Z.bodyHtml(ROWS, '2026', '', false, W, true).match(/<figure/g) || []).length, 24);
  assert.equal((Z.bodyHtml(ROWS, '2026', '', false, null, true).match(/<figure/g) || []).length, 22);
  assert.match(html, /존 5 \(한가운데\)\n타율 \.400\n안타 8 \/ 타수 20/);
  assert.equal((Z.bodyHtml(ROWS, '2026', '', false, null).match(/<figure/g) || []).length, 11);
  const old = [...ROWS, row({ season: 2016, side: 'R', zone: 5, n: 1 })];
  assert.deepEqual(['2016', '', '2026'].map((y) => /2016년은 6월부터/.test(Z.bodyHtml(old, y, '', false, W))), [true, true, false]);
  assert.match(Z.bodyHtml(ROWS, '2025', 'L', true, W), /공이 없습니다/);
});

const RVROWS = [
  row({ season: 2026, side: 'R', zone: 5, n: 40, n_sw: 30, rv_sw: -4.26, n_tk: 10, rv_tk: 2, n_ct: 20, rv_ct: -8 }),
  row({ season: 2026, side: 'L', zone: 5, n: 5, n_sw: 5, rv_sw: 1, n_ct: 5, rv_ct: 1 }),
  row({ season: 2026, side: 'R', zone: 14, n: 9, n_sw: 4, rv_sw: 3, n_tk: 5, rv_tk: -1 }),
  row({ season: 2025, side: 'R', zone: 5, n: 50, n_sw: 30, rv_sw: 12, n_tk: 20, rv_tk: 5, n_ct: 20, rv_ct: -0.04 }),
];
test('Run Value: 그 선수 쪽 부호라 투수·타자 모두 + 가 빨강이고 ±10점에서 가장 진합니다', () => {
  const d = Z.sum(RVROWS, 2026, '', W), v = (k, z) => Z.text(m(k), Z.value(m(k), d.cells[z], d.all));
  assert.deepEqual(['rv', 'rv_sw', 'rv_tk', 'rv_ct'].map((k) => v(k, 5)), ['-1.3', '-3.3', '2.0', '-7.0']);
  assert.deepEqual([v('rv', 14), v('rv', 1), v('rv_ct', 14)], ['2.0', '-', '-']);
  for (const pit of [true, false]) assert.ok(Math.abs(Z.heat(m('rv_ct'), d.cells[5], d.all, pit, 7) + 0.7) < 1e-9);
  assert.equal(Z.heat(m('rv'), d.cells[14], d.all, true, 2), null);   // 공 9개
  const all = Z.sum(RVROWS, '', '', W);
  assert.equal(Z.heat(m('rv'), all.cells[5], all.all, true, 15.74, true), 1);   // 여러 시즌은 가장 큰 칸 기준
  assert.equal(Z.text(m('rv_ct'), -0.04), '0.0');
  const html = Z.bodyHtml(RVROWS, '2026', '', true, W);
  assert.equal((html.match(/<figure/g) || []).length, 16);
  assert.match(html, /Run Value \(컨택\) -7\.0점\n컨택 25/);
  assert.match(html, /실점을 막으면/);
  assert.match(Z.bodyHtml(RVROWS, '2026', '', false, W), /득점을 만들면/);
});

test('시즌 비교: 차이는 고른 시즌 - 비교 시즌이고 가장 큰 차이의 80%에서 가장 진합니다', () => {
  const mk = (season, zone, ab, h) => row({ season, side: 'R', zone, n: 50, pd_n: 50, pa: ab, ab, h, b1: h });
  const rows = [mk(2026, 5, 20, 8), mk(2025, 5, 20, 4), mk(2026, 1, 20, 6), mk(2025, 1, 20, 8), mk(2026, 2, 5, 5), mk(2025, 2, 20, 0), mk(2026, 3, 20, 5)];
  const a = Z.sum(rows, 2025, '', W), b = Z.sum(rows, 2026, '', W);
  const bat = Z.diff(m('ba'), a, b, false), pit = Z.diff(m('ba'), a, b, true);
  assert.equal(Z.text(m('ba'), bat[5].v), '.200');
  assert.equal(Z.text(m('ba'), bat[1].v), '-.100');
  assert.equal(bat[5].t, 1);
  assert.ok(Math.abs(bat[1].t + 0.625) < 1e-9 && Math.abs(pit[1].t - 0.625) < 1e-9);   // 0.1 / (0.8 × 0.2)
  assert.deepEqual([bat[2].t, Z.text(m('ba'), bat[2].v)], [null, '1.000']);   // 한 시즌이 5타수면 색 없음, 최댓값에도 안 넣음
  assert.deepEqual([bat[3].v, bat[3].t], [null, null]);   // 2025년 기록 없음
  const html = Z.bodyHtml(rows, '2026', '', false, W, false, '2025');
  assert.equal((html.match(/<svg/g) || []).length, 36);
  assert.ok(html.indexOf('<span>2025</span>') < html.indexOf('<span>2026</span>') && html.indexOf('<span>2026</span>') < html.indexOf('<span>차이</span>'));
  assert.match(html, /타율 차이 \+\.200\n2026년 \.400 \/ 2025년 \.200/);
  assert.match(html, /2026년은 공 200개, 2025년은 공 150개/);
  assert.equal((Z.bodyHtml(rows, '', '', false, W, false, '2025').match(/<svg/g) || []).length, 12);   // 모든 시즌은 비교하지 않음
  assert.match(Z.bodyHtml([...rows, mk(2016, 5, 20, 4)], '2026', '', false, W, false, '2016'), /2016년은 6월부터/);
  assert.deepEqual(Z.compareOptions([2026, 2025, 2024], '2025').map((o) => o[0]), ['', '2026', '2024']);
  assert.equal(Z.compareOptions([2026, 2025], '').length, 1);
});

test('켜고 끄기: 처음에는 꺼져 있고, 켤 때만 값을 부릅니다', () => {
  const p = { pitcher_seasons: [{ season: 2014 }, { season: 2016 }], batter_seasons: [{ season: 2014 }] };
  assert.deepEqual([Z.mayHave(p, true), Z.mayHave(p, false), Z.mayHave({}, true), Z.mayHave(null, true)], [true, false, false, false]);
  const page = readFileSync(new URL('../dashboard_js/pages/player-analytics.html', import.meta.url), 'utf8');
  assert.match(page, /class="pa-card pa-card--zc pa-zc-off hidden" id="pa-zc-card"/);
  assert.match(page, /id="pa-zc-switch" role="switch" aria-checked="false"/);
  const setup = page.slice(page.indexOf('function setupZoneCard('), page.indexOf('async function loadZoneCard('));
  assert.ok(setup.length > 0 && !setup.includes('getPlayerZones'));   // 선수를 열 때는 부르지 않음
  assert.equal(page.split('API.getPlayerZones(').length, 2);
});

test('투수 시점: 좌우만 뒤집히고 값·존 번호·색은 그대로입니다', () => {
  const cells = (html) => Object.fromEntries([...html.matchAll(/data-tip="존 (\d+) \(([^)]+)\)[^"]*"><path class="pa-zc-cell" d="[^"]*" fill="([^"]*)"\/><text class="[^"]*" x="([\d.]+)" y="([\d.]+)">([^<]*)</g)].slice(0, 13)
    .map((a) => [a[1], { name: a[2], fill: a[3], x: Number(a[4]), y: a[5], v: a[6] }]));
  const c = cells(Z.bodyHtml(ROWS, '2026', '', false, W, false, '')), p = cells(Z.bodyHtml(ROWS, '2026', '', false, W, false, '', 'pitcher'));
  assert.equal(Object.keys(c).length, 13);
  const swap = (s) => s.replace(/왼쪽|오른쪽/, (w) => (w === '왼쪽' ? '오른쪽' : '왼쪽'));
  for (const z of Object.keys(c)) {
    assert.ok(Math.abs(c[z].x + p[z].x - 100) < 0.011, z);
    assert.deepEqual([p[z].y, p[z].v, p[z].fill, p[z].name], [c[z].y, c[z].v, c[z].fill, swap(c[z].name)]);
  }
  const cmp = Z.bodyHtml(ROWS, '2026', '', false, W, false, '2025', 'pitcher');
  assert.ok(/존 1 \(오른쪽 위\)\n타율 차이/.test(cmp) && !/존 1 \(왼쪽 위\)/.test(cmp));
  assert.match(Z.helpText(true), /포수가 보는 방향입니다\. 우타자는 그림 왼쪽에/);
  assert.match(Z.helpText(true, 'pitcher'), /투수가 보는 방향입니다\. 우타자는 그림 오른쪽에/);
});
