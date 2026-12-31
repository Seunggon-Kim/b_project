// 팀 통계 화면의 배치 규칙(2026-12-31 디자인 수정): 설명 한 문장, 기간 단추, 정렬한 칸, 로고, 글자 크기 다섯 단계.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'stats/metrics.js', 'stats/columns.js', 'team-stats/logo.js', 'team-stats/record.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { page, logo, table, columns, record } = ctx.TeamStats;
const html = readFileSync('dashboard_js/pages/team-stats.html', 'utf8');
const css = readFileSync('dashboard_js/css/team-stats.css', 'utf8'), layout = readFileSync('dashboard_js/css/stats-layout.css', 'utf8'), player = readFileSync('dashboard_js/css/player-stats.css', 'utf8');

test('설명은 탭마다 하나이고, 처음 화면에는 타격 설명이 들어 있습니다', () => {
  assert.deepEqual(Object.keys(page.INTRO).sort(), [...page.TABS].sort());
  assert.ok(html.includes(`id="ts-intro">${page.INTRO.bat}</p>`));
});

test('기간 단추: 시즌 누적인지 고른 기간인지 늘 적습니다', () => {
  assert.equal(page.rangeLabel({ start: '', end: '' }, false), '기간: 시즌 전체');
  assert.equal(page.rangeLabel({ start: '', end: '' }, true), '기간 닫기');
  for (const open of [false, true]) assert.equal(page.rangeLabel({ start: '2026-09-29', end: '2026-10-12' }, open), '기간: 9/29~10/12');
});

test('정렬한 칸: 휴대폰에서만 맨 앞으로 옮기고, 원래 칸 정의는 그대로입니다', () => {
  const cols = columns.GROUPS.bat.dash.map((k) => columns.def('bat', k)), before = JSON.stringify(cols), keys = (x) => Array.from(x, (c) => c.key);
  assert.deepEqual(keys(page.sortedCols(cols, 'wrcp', false)), keys(cols));
  const p = keys(page.sortedCols(cols, 'hr', true));
  assert.equal(p[0], 'hr');
  assert.deepEqual([...p].sort(), keys(cols).sort());
  const h = table.renderTable({ cols: page.sortedCols(cols, 'hr', true), rows: [{ team: 'KT', hr: 9 }], sort: { key: 'hr', dir: 'desc' } });
  assert.match(h, /<td class="ts-team">KT<\/td><td class="ts-sorted">9<\/td>/);
  assert.equal(JSON.stringify(cols), before);
});

test('로고: 지금 구단에는 그림을, 모르는 이름에는 같은 너비의 빈칸을 붙입니다', () => {
  for (const t of ['SSG', 'KIA', '두산', 'LG', '롯데', '삼성', '한화', 'NC', 'KT', '키움']) {
    const file = /logos\/(\w+\.png)/.exec(logo(t));
    assert.ok(file && existsSync(`dashboard_js/assets/logos/${file[1]}`), t);
  }
  for (const t of ['현대', 'constructor', '<b>']) assert.equal(logo(t), '<span class="ts-logo"></span>');
  const s = { KT: { vs: {}, month: { 4: { w: 1, l: 1 } } } };
  for (const h of [record.h2hHtml(s, ['KT'], ''), record.monthlyHtml(s, ['KT'], '')]) assert.match(h, /<td class="ts-team"><img class="ts-logo"[^>]*>KT<\/td>/);
});

test('링크 복사와 기록실, 기간 단추가 고르기 줄에 있고 날짜 칸은 닫혀 있습니다', () => {
  const bar = html.slice(html.indexOf('<div class="ts-bar">'), html.indexOf('id="ts-alerts"'));
  for (const id of ['ts-groups', 'ts-season-ctrl', 'team-select', 'ts-range-btn', 'link-btn', 'team-record-link', 'range-note', 'col-panel']) assert.ok(bar.includes(`id="${id}"`), id);
  assert.match(bar, /id="ts-range-ctrl" hidden>/);
});

test('글자 크기: 팀 통계와 선수 통계의 CSS 는 28·24·18·15·13·12px 만 씁니다', () => {
  const size = [...(layout + css + player).matchAll(/font(?:-size)?:[^;}]*?([\d.]+(?:px|rem|em))/g)].map((m) => m[1]);
  assert.ok(size.length > 40);
  assert.deepEqual([...new Set(size)].filter((x) => !['28px', '24px', '18px', '15px', '13px', '12px'].includes(x)), []);
});

test('stats.css 다음에 공용 배치, 그다음에 페이지 전용 스타일을 싣고, 요인 통계는 공용 배치를 싣지 않습니다', () => {
  const links = (p) => [...readFileSync(`dashboard_js/pages/${p}.html`, 'utf8').matchAll(/href="\.\.\/css\/([\w-]+)\.css"/g)].map((m) => m[1]);
  assert.deepEqual(links('team-stats'), ['style', 'stats', 'stats-layout', 'team-stats']);
  assert.deepEqual(links('player-stats'), ['style', 'stats', 'stats-layout', 'player-stats']);
  assert.ok(!links('factor-stats').some((f) => ['stats-layout', 'team-stats', 'player-stats'].includes(f)));
});

test('휴대폰 탭 여백은 공용 배치가 stats.css 와 같은 id 로 덮습니다', () => {
  assert.match(readFileSync('dashboard_js/css/stats.css', 'utf8'), /max-width: 640px\) \{ #ts-tabs \.fs-tab \{ padding-left: var\(--sp-3\)/);
  for (const p of ['team-stats', 'player-stats']) assert.match(readFileSync(`dashboard_js/pages/${p}.html`, 'utf8'), /id="ts-tabs"/);
  assert.match(layout, /#ts-tabs \.fs-tab \{ padding-left: 0; padding-right: 0; \}/);
});
