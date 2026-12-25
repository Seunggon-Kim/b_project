// 선수 통계 타격 탭의 '예측' 보기입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/data.js', 'stats/arsenal.js', 'stats/pctboard.js', 'stats/rollboard.js',
  'stats/swtake.js', 'stats/forecast.js', 'stats/table.js', 'player-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { columns: C, forecast: F, table: T, playerPage: P } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));

const year = (season, wrc) => ({ season, wrc, lo: wrc - 30, hi: wrc + 30 });
const away = (season) => ({ season, note: '군 복무' });
const DATA = { base_season: 2026, seasons: [2027, 2028, 2029], players: [
  { player_id: 1, name: '홍길동', team: '두산', pos: '외야수', age: 27, base_wrc: 131.3, note: null, forecast: [year(2027, 120.4), year(2028, 118), year(2029, 115)] },
  { player_id: 2, name: '임꺽정', team: 'LG', pos: '포수', age: 23, base_wrc: 90, note: null, forecast: [away(2027), away(2028), year(2029, 101)] },
  { player_id: 3, name: '장길산', team: 'LG', pos: '내야수', age: 24, base_wrc: 140, note: '미필', forecast: [year(2027, 130), year(2028, 131), year(2029, 132)] },
] };

test("예측 보기는 타격 탭에만 있고 첫해 예측이 높은 순입니다", () => {
  assert.equal(P.parseState('?tab=bat&group=fc').group, 'fc');
  assert.equal(P.parseState('?tab=pit&group=fc').group, 'dash');
  const rows = F.rows(DATA), keys = P.visibleKeys('bat', 'fc', 2026, null);
  assert.deepEqual(plain(keys), ['fc_age', 'fc_base', 'fc_1', 'fc_2', 'fc_3']);
  assert.deepEqual(plain(P.pickSort({ tab: 'bat', group: 'fc', sort: '', dir: '' }, keys, rows)), { key: 'fc_1', dir: 'desc' });
  assert.equal(P.needWar({ tab: 'bat', group: 'fc', season: 2026 }), false);
  assert.ok(!C.PORDER.bat.some((k) => k.startsWith('fc_')), '사용자 지정 칸에는 넣지 않습니다');
});

test("'군 복무'인 칸은 정렬할 때 어느 방향이든 맨 아래입니다", () => {
  const rows = F.rows(DATA);
  assert.deepEqual(plain(T.sortRows(rows, 'fc_1', 'desc', 'idx').map((r) => r.id)), [3, 1, 2]);
  assert.deepEqual(plain(T.sortRows(rows, 'fc_1', 'asc', 'idx').map((r) => r.id)), [1, 3, 2]);
});

test('칸: 해 이름, 값과 범위, 군 복무', () => {
  assert.deepEqual(F.keys().map((k) => F.def(k, 2026).label).join(), '나이,2026 wRC+,2027 예측,2028 예측,2029 예측');
  const cols = F.keys().map((k) => F.def(k, 2026));
  const html = T.renderTable({ cols, rows: F.rows(DATA), league: null, sort: { key: 'fc_1', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td class="fc-cell">120 <small class="fc-range">90~150</small></td>'));
  assert.equal(html.split('<span class="fc-away">군 복무</span>').length - 1, 2);
  assert.ok(html.includes('<td>131</td>'), '마지막 시즌 wRC+ 는 정수입니다');
});

test('데이터 칸의 html 이 없으면 표는 예전과 같습니다', () => {
  const html = T.renderTable({ cols: [C.pdef('bat', 'hr')], rows: [{ name: '홍길동', hr: 3 }], league: { hr: 2 },
    sort: { key: 'hr', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td>3</td>') && html.includes('<td>2</td>'));
});

test('제목과 거르기', () => {
  assert.equal(F.title({ team: 'LG', pos: '포수' }, 2026, 1), '타자 wRC+ 예측 (2026 시즌까지의 기록, LG, 포수, 1명)');
  const rows = P.filterRows(F.rows(DATA), { tab: 'bat', team: 'LG', pos: '', min: 'all' }, () => null);
  assert.deepEqual(plain(rows.map((r) => r.id)), [2, 3]);
});

test('화면 파일: 단추와 감출 자리, 스크립트 순서', () => {
  const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8');
  assert.match(html, /data-group="fc" id="group-fc"/);
  assert.match(html, /id="season-group"/);
  // 설명은 표 아래에 늘어놓지 않고 제목 옆 도움말에 담습니다. 툴팁은 선수 분석과 같은 chart-tip.js 입니다.
  assert.doesNotMatch(html, /fc-note/);
  assert.match(html, /id="ts-title">[^<]*<\/h3>\s*<button type="button" class="fc-help" id="fc-help" aria-label="예측 설명" aria-describedby="fc-help-text" hidden>/);
  assert.match(html, /js\/chart-tip\.js/);
  assert.ok(html.indexOf('js/stats/forecast.js') < html.indexOf('js/player-stats/page.js'));
});

test("휴대폰: 머리글·범위·'미필'은 줄을 바꾸고 낱말은 끊지 않습니다", () => {
  const css = readFileSync('dashboard_js/css/stats.css', 'utf8').replace(/\r/g, '');
  const phone = css.match(/@media \(max-width: 640px\) \{\n    \.ts-table \.fc-range[^@]*?\n\}/);
  assert.ok(phone, '휴대폰 규칙이 있습니다');
  assert.match(phone[0], /\.fc-range \{ display: block; \}/);
  assert.match(phone[0], /th\[data-key\^="fc_"\] \{ white-space: normal; word-break: keep-all; \}/);
  assert.match(phone[0], /\.fc-tag \{ display: block;/);
  // 넓은 화면에서는 값과 범위가 한 줄입니다.
  assert.doesNotMatch(css.replace(phone[0], ''), /\.fc-range \{ display: block/);
});
