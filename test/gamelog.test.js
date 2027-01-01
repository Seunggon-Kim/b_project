// GET /players/:id/game_log 와 선수 분석 '게임 로그' 탭(2026-12-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { gameLog, GAME_LOG } from '../src/routes/gameLog.js';
import '../dashboard_js/js/player-analytics/futtables.js';
import '../dashboard_js/js/player-analytics/gamelog.js';

const G = globalThis.PlayerAnalytics.gamelog;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

function db(seasons, rows, seen = []) {
  return { prepare: (sql) => ({
    bind(...p) { seen.push([sql, p]); return this; },
    async first() { return sql.includes('FROM players') ? { player_id: '76715' } : null; },
    async all() { return { results: sql.includes('DISTINCT') ? seasons.map((season) => ({ season })) : rows }; },
  }) };
}
const call = (q, seasons, rows, seen) => gameLog(new Request(`https://x.test/players/76715/game_log${q}`), { MYSQL: db(seasons, rows, seen) }, {}, { id: '76715' });

test('응답: 시즌이 없으면 마지막 시즌을 주고, 없는 시즌은 경기 표를 읽지 않습니다', async () => {
  const seen = [], row = Object.fromEntries(GAME_LOG.pitcher.cols.map((c, i) => [c, i]));
  const body = await (await call('', [2026, 2025], [row], seen)).json();
  assert.deepEqual([body.season, body.seasons, body.cols, body.rows], [2026, [2026, 2025], GAME_LOG.pitcher.cols, [GAME_LOG.pitcher.cols.map((_, i) => i)]]);
  assert.deepEqual(seen.at(-1)[1], [76715, 2026]);
  const n = seen.length;
  assert.deepEqual((await (await call('?season=2011', [2026], [row], seen)).json()).rows, []);
  assert.ok(!seen.slice(n).some(([sql]) => sql.includes('ORDER BY game_date')));
  await call('?role=batter', [2026], [], seen);
  assert.match(seen.at(-1)[0], /game_log_batter/);
  assert.equal((await (await call('', [], [])).json()).season, null);
  assert.equal((await call('?role=constructor', [], [])).status, 400);
  assert.equal((await call('?season=26', [], [])).status, 400);
});

test('표 정의에 API 가 읽는 칸이 모두 있습니다', () => {
  const ddl = read('migration/mysql/game_log.sql');
  for (const { from, cols } of Object.values(GAME_LOG)) {
    const table = from.replace('FROM ', ''), at = ddl.indexOf(`CREATE TABLE \`${table}\``), def = ddl.slice(at, ddl.indexOf('ENGINE', at));
    for (const c of ['player_id', 'season', ...cols]) assert.ok(def.includes(`\`${c}\``), `${table}.${c}`);
  }
});

const P = (date, o) => ({ game_id: `${date}HTLG0${String(date).slice(0, 4)}`, game_date: date, home: 'LG', away: 'HT', side: 'H',
  w: 0, l: 0, sv: 0, hld: 0, gs: 1, outs: 18, h: 3, r: 0, er: 0, hr: 0, bb: 3, so: 6, ...o });

test('투수: 경기 줄은 시즌 누적, 월 줄은 그달만의 값입니다(Savant 와 같음)', () => {
  // Savant 크리스 세일 2026 첫 세 경기: ERA 0.00 · 0.75 · 3.94, WHIP 1.00 · 0.58 · 0.88
  const rows = [P(20260327, { w: 1 }), P(20260401, { w: 1, h: 1, r: 1, er: 1, bb: 0 }), P(20260406, { l: 1, outs: 12, h: 5, r: 6, er: 6, bb: 2 })];
  const L = G.lines('pitcher', rows), f = (k) => L.map((v) => v[k].toFixed(2));
  assert.deepEqual(L.map((v) => v.type), ['game', 'month', 'game', 'game', 'month', 'season']);
  assert.deepEqual(f('era'), ['0.00', '0.00', '0.75', '3.94', '6.30', '3.94']);
  assert.deepEqual(f('whip'), ['1.00', '1.00', '0.58', '0.88', '0.80', '0.88']);
  assert.deepEqual([L.at(-1).w, L.at(-1).l, L.at(-1).outs], [2, 1, 48]);
});

test('투수: 기록이 빈 경기는 - 로 두고 합계에서 빼며, 안내를 붙입니다', () => {
  const none = { outs: null, h: null, r: null, er: null, hr: null, bb: null, so: null };
  const L = G.lines('pitcher', [P(20220515, { er: 2 }), P(20220522, { ...none, w: 1 })]);
  assert.equal(L[1].era, null);
  assert.deepEqual([L.at(-1).era, L.at(-1).g, L.at(-1).w], [3, 2, 1]);
  const html = G.tableHtml('pitcher', [P(20220522, none)], 2022);
  assert.match(html, /2022-05-22 경기는 박스스코어에 투구 기록이 없어/);
  assert.ok(!/NaN|null|undefined/.test(html));
  assert.ok(!G.tableHtml('pitcher', [P(20220515)], 2022).includes('pa-zc-note'));
  assert.equal(G.total('pitcher', [P(20260401, { outs: 0, er: 2 })]).era, null);   // 아웃을 못 잡으면 ERA 가 없습니다
});

test('타자: AVG·OPS 를 누적하고, 타석 기록이 빈 경기는 OPS 에서만 뺍니다', () => {
  const B = (date, o) => ({ ...P(date), pa: 4, ab: 4, r: 0, h: 0, b2: 0, b3: 0, hr: 0, rbi: 0, sb: 0, bb: 0, so: 0, hbp: 0, sf: 0, ...o });
  const L = G.lines('batter', [B(20260401, { h: 2, hr: 1 }), B(20260402, { pa: 5, ab: 3, h: 1, b2: 1, bb: 1, sf: 1 })]);
  assert.equal(L[0].ops.toFixed(3), '1.750');
  assert.equal(L[1].avg.toFixed(3), '0.429');
  assert.equal(L[1].ops.toFixed(3), (4 / 9 + 7 / 7).toFixed(3));
  const gap = G.total('batter', [B(20170922, { h: 1 }), B(20170923, { pa: null, b2: null, b3: null, hbp: null, sf: null, h: 4 })]);
  assert.deepEqual([gap.avg, gap.ops, gap.pa], [5 / 8, 0.5, 4]);
  assert.equal(G.total('batter', [B(20260401, { pa: 1, ab: 0, bb: 1 })]).ops, 1);   // 볼넷만 있으면 타율은 없고 OPS 는 출루율
});

test('구단은 그해 이름으로, 더블헤더는 순서를 적습니다', () => {
  assert.deepEqual([['SK', 2020], ['SK', 2021], ['WO', 2009], ['WO', 2010], ['WO', 2018], ['WO', 2019], ['HT', 2008]].map((a) => G.teamName(...a)),
    ['SK', 'SSG', '히어로즈', '넥센', '넥센', '키움', 'KIA']);
  const html = G.tableHtml('pitcher', [P(20260505, { game_id: '20260505HTLG22026' })], 2026);
  assert.match(html, />2026-<\/span>05-05 \(2\)</);
  assert.match(html, /pa-gl-own"><img src="\.\.\/assets\/logos\/LG\.png"/);
});

test('탭: 기록이 있는 선수에게만 보이고 순서는 궤적·존별 성적·게임 로그입니다', () => {
  const years = (k, ...y) => ({ [k]: y.map((season) => ({ season })) });
  assert.ok(G.mayHave(years('batter_seasons', 2008), false) && G.mayHave(years('batter_seasons', 2011), false));
  assert.ok(!G.mayHave(years('batter_seasons', 2007), false) && !G.mayHave(years('pitcher_seasons', 2007, 2011), true));
  const page = read('dashboard_js/pages/player-analytics.html'), card = page.slice(page.indexOf('id="pa-zc-card"'), page.indexOf('id="pa-fc-card"'));
  const at = ['tn', 'zc', 'gl'].map((t) => card.indexOf(`data-tab="${t}" aria-controls`));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2]);
  assert.ok(page.indexOf('player-analytics/futtables.js') < page.indexOf('player-analytics/gamelog.js'));   // 이닝 글자를 같이 씁니다
});
