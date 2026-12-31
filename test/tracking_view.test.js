// '측정 점검' 탭의 화면 계산입니다(2026-12-31). 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/dataops/tracking-model.js', 'utf8'), ctx);
const T = ctx.DataOps.tracking;
const plain = (x) => JSON.parse(JSON.stringify(x));
const inch = (cm) => cm / 2.54;

test('인치를 cm 로 바꿔 소수 한 자리로 보여 줍니다', () => {
  assert.equal(T.text('x', inch(4.04)), '+4.0');
  assert.equal(T.text('x', inch(-10.2)), '−10.2');
  assert.equal(T.text('v', -0.04), '0.0');            // -0.0 으로 쓰지 않습니다
});

test('보이는 값이 기준에 닿으면 표시합니다', () => {
  assert.ok(T.over('x', -3.76 / 2.54));               // 3.8 로 보이는데 표시가 없던 칸입니다
  assert.ok(!T.over('x', 3.74 / 2.54));
  assert.ok(T.over('v', 0.95) && !T.over('v', 0.94));
  for (let cm = 3.5; cm < 4.2; cm += 0.01) {
    const shown = Math.abs(Number(T.text('z', inch(cm)).replace('−', '-')));
    assert.equal(T.over('z', inch(cm)), shown >= 3.8, `${cm}`);
  }
});

const bias = (rows) => ({ cols: ['metric', 'stadium', 'period', 'games', 'value'], rows });
const NINE = ['잠실', '고척', '문학', '수원', '대전', '대구', '광주', '사직', '창원'];
const month = (p, over = {}, list = NINE) => list.map((s) => ['x', s, p, 5, over[s] || 0]);

test('기간 이름: 측정 기준이 바뀐 시즌만 7월을 나눠 적습니다', () => {
  assert.deepEqual(plain(T.periods(bias([...month(40), ...month(70), ...month(71)]), 20260716)),
    [{ id: 40, name: '4월', cut: false }, { id: 70, name: '7월 1~15일', cut: false }, { id: 71, name: '7월 16~31일', cut: true }]);
  assert.deepEqual(plain(T.periods(bias(month(70)), null)), [{ id: 70, name: '7월', cut: false }]);
});

test('치우침 표: 주 구장 아홉 곳 뒤에 그 시즌에 값이 있는 구장만 붙입니다', () => {
  const g = T.biasGrid(bias([...month(40, { 문학: 2 }), ['x', '울산', 40, 3, 0.1], ['v', '포항', 40, 3, 0.1]]), 'x', null);
  assert.deepEqual(plain(g.rows.map((r) => r.stadium)), [...NINE, '울산']);
  assert.deepEqual([g.flagged, g.cells], [1, 10]);
  assert.deepEqual(plain(g.rows[2].cells[0]), { value: 2, games: 5, text: '+5.1', over: true });
  assert.equal(T.biasGrid(bias([['x', '문학', 40, 5, 0], ['v', '문학', 50, 5, 0]]), 'x', null).rows[0].cells.length, 2);
});

test('마지막 달 타일: 구장 다섯 곳 이상을 비교할 수 있는 마지막 달을 씁니다', () => {
  const few = [...month(90, { 사직: 2, 대구: -2 }), ...month(100, { 사직: 0 }, ['사직', '잠실'])];
  assert.deepEqual(plain(T.lastMonth(bias(few), null)), { name: '9월', stadiums: ['대구', '사직'], compared: 9 });
  const v = [...month(100), ['v', '고척', 100, 5, 1.2]];
  assert.deepEqual(plain(T.lastMonth(bias(v), null).stadiums), ['고척']);      // 구속만 치우쳐도 셉니다
  assert.equal(T.lastMonth(bias([]), null), null);
});

const missing = { cols: ['season', 'stadium', 'games', 'clean', 'n', 'no_loc', 'no_type', 'no_speed'],
  rows: [[2025, '잠실', 10, 9, 3000, 3, 0, 0], [2026, '잠실', 10, 8, 3000, 30, 1, 0], [2026, '울산', 2, 0, 600, 600, 0, 0]] };

test('누락 합계와 표', () => {
  assert.deepEqual(plain(T.missingTotal(missing, 2026)), { games: 12, clean: 8, n: 3600, no_loc: 630, no_type: 1, no_speed: 0 });
  const g = T.missingGrid(missing);
  assert.deepEqual(plain(g.seasons), [2025, 2026]);
  assert.deepEqual(plain(g.rows.map((r) => [r.stadium, r.cells.map((c) => c && [c.text, c.level])])),
    [['잠실', [['0.10', 0], ['1.00', 1]]], ['울산', [null, ['100', 2]]]]);
});

test('구종과 구속 누락 문장', () => {
  assert.equal(T.typeNote({ no_type: 0, no_speed: 0 }, 2026), '구종과 구속이 빠진 투구는 2026년에 없습니다.');
  assert.equal(T.typeNote({ no_type: 1, no_speed: 0 }, 2026), '2026년에 구종이 빠진 투구는 1구, 구속이 빠진 투구는 0구입니다.');
  assert.equal(T.typeNote({ no_type: 1822, no_speed: 819 }, 2017), '2017년에 구종이 빠진 투구는 1,822구, 구속이 빠진 투구는 819구입니다.');
});

const data = (season, change) => ({ season, change_date: change, missing, bias: bias(month(100, { 사직: 2 })) });

test('타일: 측정 기준 변경은 그 시즌에만 보이고, 다른 시즌은 누락 없는 경기를 보입니다', () => {
  const a = plain(T.tiles(data(2026, 20260716)));
  assert.deepEqual(a.map((t) => t.name), ['위치·무브먼트 누락', '10월에 치우친 구장', '측정 기준 변경']);
  assert.deepEqual(a.map((t) => t.value), ['17.50', '1', '7월 16일']);
  assert.equal(a[1].note, '사직');
  const b = plain(T.tiles(data(2025, null)));
  assert.deepEqual([b[2].name, b[2].value, b[2].unit, b[2].note], ['누락 없는 경기', '9', '경기', '전체 10경기 가운데']);
  const none = data(2025, null); none.bias = bias(month(90));
  assert.deepEqual([T.tiles(none)[1].value, T.tiles(none)[1].note], ['0', '비교한 9곳 가운데 없음']);
});

const FLOWS = { games: { cols: ['date', 'stadium', 'away', 'home', 'pitchers', 'x', 'z'],
  rows: [[20260701, '문학', 'LG', 'SSG', 8, inch(-10), 0], [20260702, '문학', 'LG', 'SSG', 9, inch(-2), 0],
    [20260720, '문학', 'KT', 'SSG', 7, inch(13), 0], [20260729, '문학', '두산', 'SSG', 9, inch(0.3), 0], [20260701, '잠실', 'NC', 'LG', 6, inch(1), 0]] },
  levels: { cols: ['metric', 'stadium', 'first', 'last', 'value'], rows: [['x', '문학', 0, 1, inch(-10)], ['x', '문학', 2, 2, inch(13)], ['x', '문학', 3, 3, inch(0.3)], ['x', '잠실', 4, 4, inch(1)], ['z', '문학', 0, 3, 0]] },
  alone: { cols: ['metric', 'at'], rows: [['x', 1], ['z', 4]] } };

test('경기별 치우침: 값이 바뀐 날과 한 경기만 다른 경기를 적고, 측정 기준이 바뀐 앞뒤는 견주지 않습니다', () => {
  const r = plain(T.flowRows(FLOWS, 'x', 20260716));
  assert.deepEqual(r.map((q) => q.stadium), ['잠실', '문학']);
  assert.deepEqual(r[1].changes, [{ kind: 'one', date: 20260702, before: '−10.0', after: '−2.0' }, { kind: 'from', date: 20260729, before: '+13.0', after: '+0.3' }]);
  assert.deepEqual(r[1].dots.map((d) => d.one), [false, true, false, false]);
  assert.deepEqual(r[1].dots[3].tip, ['문학 7월 29일', '두산 : SSG', '+0.3cm, 투수 9명']);
  assert.deepEqual(plain(T.flowCount(T.flowRows(FLOWS, 'x', 20260716))), { from: 1, one: 1 });
  assert.equal(T.flowRows(FLOWS, 'x', null)[1].changes.length, 3);          // 기준이 바뀌지 않은 시즌이면 7월 20일도 셉니다
});

test('경기별 치우침: 열 시즌 모두 점과 글자가 그림 안에 있습니다', () => {
  const file = JSON.parse(readFileSync('dashboard_js/data/tracking_check.json', 'utf8'));
  for (const [season, one] of Object.entries(file.seasons)) for (const m of ['x', 'z']) for (const w of [260, 420, 880]) {
    const rows = T.flowRows(one.flow, m, one.change_date), s = T.flowScale(rows, m);
    assert.equal(rows.reduce((a, r) => a + r.dots.length, 0), one.flow.games.rows.length);
    for (const r of rows) {
      const g = T.flowPlot(r, s, w, 60);
      assert.ok(g.dots.every((d) => d.x >= g.left && d.x <= g.right && d.y >= 5 && d.y <= 55), `${season} ${m} ${w} ${r.stadium}`);
      assert.ok(g.marks.every((x) => x > g.left && x < g.right) && g.ticks.some((t) => t.value === 0));
    }
    const mon = T.flowMonths(s, w);
    assert.ok(mon.length >= 5 && mon.every((q, i) => q.x >= 30 && q.x + 28 <= w && (!i || q.x - mon[i - 1].x >= 26)), `${season} ${w}`);
  }
  const y = file.seasons[2026], x = T.flowRows(y.flow, 'x', y.change_date).find((r) => r.stadium === '문학');
  assert.deepEqual(plain(x.changes), [{ kind: 'from', date: 20260729, before: '+13.1', after: '+0.3' }]);
});

test('시즌 이동: 앞뒤 시즌을 내고 끝에서는 비웁니다', () => {
  assert.deepEqual(plain(T.around([2024, 2025, 2026], 2025)), { prev: 2024, next: 2026 });
  assert.deepEqual(plain(T.around([2024, 2025, 2026], 2026)), { prev: 2025, next: null });
  assert.deepEqual(plain(T.around([2024, 2025, 2026], 2024)), { prev: null, next: 2025 });
});

test('주소: 탭과 시즌을 읽습니다', () => {
  assert.deepEqual(plain(T.parseHash('#tracking')), { tab: 'tracking', season: null });
  assert.deepEqual(plain(T.parseHash('#tracking-2024')), { tab: 'tracking', season: 2024 });
  for (const h of ['', '#x', '#tracking-24']) assert.equal(T.parseHash(h).tab, 'storage', h);
});

test('화면 문구: 수집을 다시 하는 것처럼 적지 않고, 줄표를 쓰지 않습니다', () => {
  const page = readFileSync('dashboard_js/pages/data-ops.html', 'utf8');
  const tab = page.slice(page.indexOf('id="ops-tracking"'));
  const text = tab.slice(0, tab.indexOf('</main>')) + readFileSync('dashboard_js/js/dataops/tracking-view.js', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    + readFileSync('dashboard_js/js/dataops/tracking-model.js', 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.doesNotMatch(text, /매일|실시간|CSV|내려받기|—/);
  for (const id of ['tk-season', 'tk-tiles', 'tk-missing', 'tk-games', 'tk-bias', 'tk-flow', 'tk-flow-metric', 'tk-flow-sum', 'tk-flow-key', 'tk-prev', 'tk-next', 'tk-count']) assert.ok(tab.includes(`id="${id}"`), id);
  // 투수 한 명의 이탈은 대부분 실제 변화라 점검에 쓰지 않습니다(evan 26-12-31).
  assert.doesNotMatch(tab, /투수별 최근 이탈|기준선/);
});

test('다른 탭에 다녀와도 보던 시즌의 주소로 돌아갑니다', () => {
  assert.equal(T.tabHash('tracking', 2024), '#tracking-2024');
  assert.equal(T.tabHash('tracking', null), '#tracking');
  assert.equal(T.tabHash('storage', 2024), '#storage');
});

test('구속에는 투수 컨디션이 섞인다고 알려 줍니다', () => {
  assert.match(T.METRICS.v.note, /컨디션/);
  assert.equal(T.METRICS.x.note + T.METRICS.z.note, '');
});

test('파일 하나에서 고른 시즌을 꺼내고, 시즌이 없으면 가장 최근 것입니다', () => {
  const file = JSON.parse(readFileSync('dashboard_js/data/tracking_check.json', 'utf8'));
  const latest = plain(T.pick(file, null));
  assert.deepEqual([latest.season, latest.change_date, latest.games.rows.length], [2026, 20260716, 6]);
  assert.deepEqual(plain(T.tiles(latest)).map((t) => t.value), ['0.04', '1', '7월 16일']);
  assert.equal(T.pick(file, 2024).season, 2024);
  assert.equal(T.pick(file, 2016), null);
});
