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

const data = (season, change) => ({ season, change_date: change, missing, bias: bias(month(100, { 사직: 2 })),
  pitchers: { eligible: 70, cols: ['player_id', 'diff'], rows: [[1, 2], [1, 3], [2, 2]] } });

test('타일: 측정 기준 변경은 그 시즌에만 보이고, 다른 시즌은 누락 없는 경기를 보입니다', () => {
  const a = plain(T.tiles(data(2026, 20260716)));
  assert.deepEqual(a.map((t) => t.name), ['위치·무브먼트 누락', '10월에 치우친 구장', '최근 이탈 투수', '측정 기준 변경']);
  assert.deepEqual(a.map((t) => t.value), ['17.50', '1', '2', '7월 16일']);
  assert.equal(a[1].note, '사직');
  const b = plain(T.tiles(data(2025, null)));
  assert.deepEqual([b[3].name, b[3].value, b[3].unit, b[3].note], ['누락 없는 경기', '9', '경기', '전체 10경기 가운데']);
  const none = data(2025, null); none.bias = bias(month(90));
  assert.deepEqual([T.tiles(none)[1].value, T.tiles(none)[1].note], ['0', '비교한 9곳 가운데 없음']);
});

test('이탈 투수는 기준에 견줘 많이 벗어난 순서이고, 경기별 점은 최근 셋을 구분합니다', () => {
  const t = { cols: ['player_id', 'name', 'team', 'metric', 'pitch_type', 'last_date', 'base', 'recent', 'diff', 'series'],
    rows: [[1, '가', 'LG', 'v', '직구', 20261018, 140, 141.6, 1.6, [140, 140, 141, 142, 142]], [2, '나', '넥센', 'z', '직구', 20260528, 12, 14, 2, [12, 12, 14, 14, 14]]] };
  const p = plain(T.pitcherRows(t));
  assert.deepEqual(p.map((r) => [r.name, r.metric, r.base, r.recent, r.diff, r.last, r.logo]),
    [['나', '수직 무브먼트', '30.5', '35.6', '+5.1cm', '5월 28일', 'WO'], ['가', '구속', '140.0', '141.6', '+1.6km/h', '10월 18일', 'LG']]);
  const s = T.spark([140, 140, 141, 142, 142], 140, 220, 36);
  assert.deepEqual(plain(s.dots.map((d) => d.recent)), [false, false, true, true, true]);
  assert.ok(s.dots.every((d) => d.y >= 4 && d.y <= 32) && s.base > s.dots[4].y);
  assert.ok(Number.isFinite(T.spark([5, 5, 5], 5, 220, 36).dots[0].y));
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
  for (const id of ['tk-season', 'tk-tiles', 'tk-missing', 'tk-games', 'tk-bias', 'tk-pitchers']) assert.ok(tab.includes(`id="${id}"`), id);
});

test('다른 탭에 다녀와도 보던 시즌의 주소로 돌아갑니다', () => {
  assert.equal(T.tabHash('tracking', 2024), '#tracking-2024');
  assert.equal(T.tabHash('tracking', null), '#tracking');
  assert.equal(T.tabHash('storage', 2024), '#storage');
});

test('구속에는 투수 컨디션이 섞인다고 알려 줍니다', () => {
  assert.match(T.METRICS.v.note, /컨디션/);
  assert.equal(T.METRICS.x.note + T.METRICS.z.note, '');
  const text = T.pitchersNote(2026, 70, 12);
  assert.match(text, /2026년 대상 70명 가운데 12명입니다\. 구장의 공통 차이는 먼저 뺐습니다\./);
  assert.match(text, /컨디션이나 피로에 따라서도 달라지므로 측정 오류로 단정할 수 없습니다\.$/);
});

test('파일 하나에서 고른 시즌을 꺼내고, 시즌이 없으면 가장 최근 것입니다', () => {
  const file = JSON.parse(readFileSync('dashboard_js/data/tracking_check.json', 'utf8'));
  const latest = plain(T.pick(file, null));
  assert.deepEqual([latest.season, latest.change_date, latest.games.rows.length], [2026, 20260716, 6]);
  assert.deepEqual(plain(T.tiles(latest)).map((t) => t.value), ['0.04', '1', '12', '7월 16일']);
  assert.equal(T.pick(file, 2024).season, 2024);
  assert.equal(T.pick(file, 2016), null);
});
