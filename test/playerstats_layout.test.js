// 선수 통계 화면의 배치 규칙(2026-12-31 디자인 수정): 설명 한 문장, '조건' 단추, 휴대폰 칸 순서, 이름 아래 팀, 로고.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams, KBO_API_BASE: 'https://api' });
for (const f of ['metrics', 'columns', 'data', 'season', 'arsenal', 'tunnel', 'pctboard', 'rollboard', 'swtake', 'forecast', 'warforecast', 'table']) {
  vm.runInContext(readFileSync(`dashboard_js/js/stats/${f}.js`, 'utf8'), ctx);
}
vm.runInContext(readFileSync('dashboard_js/js/player-stats/page.js', 'utf8'), ctx);
const { playerPage: page, columns, table } = ctx.TeamStats;
const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8');
const cond = (q) => { const o = page.condOf(page.parseState(q)); return Object.keys(o).sort().map((k) => (o[k] ? k + '*' : k)).join(); };
const label = (q) => page.condLabel(page.parseState(q));

test('설명은 탭마다 하나이고, 처음 화면에는 타격 설명이 들어 있습니다', () => {
  assert.deepEqual(Object.keys(page.INTRO), ['bat', 'pit']);
  assert.ok(html.includes(`id="ts-intro">${page.INTRO.bat}</p>`));
});

test('접는 고르기: 화면마다 쓰는 것만 보이고, 기본값과 다른 것에 표시가 붙습니다', () => {
  assert.equal(cond('?tab=bat&group=dash'), 'min,pos');
  assert.equal(cond('?tab=pit&group=dash&min=30'), 'min*');
  assert.equal(cond('?tab=pit&group=pitch&mp=50&mpa=25&pt=FF'), 'min,mp*,mpa*,pt*');
  assert.equal(cond('?tab=pit&group=pitch&view=arsenal&hand=L'), 'hand*,min,val');
  assert.equal(cond('?tab=pit&group=pitch&view=tunnel&vs=L'), 'pr,tn,vs*');
  assert.equal(cond('?tab=bat&group=roll'), 'pos');
  assert.equal(cond('?tab=bat&group=fc&min=all'), 'pos');
  assert.equal(cond('?tab=pit&group=fc'), '');
  assert.equal(cond('?tab=pit&group=swtk&spt=fb'), 'min,spt*');
  assert.equal(cond('?tab=pit&group=swtk&sy=all&smin=250'), 'smin,spt');
  assert.equal(cond('?tab=pit&group=swtk&sy=career&smin=250'), 'smin*,spt');
});

test("'조건' 단추에는 기본값과 다르게 고른 개수를 적습니다", () => {
  assert.equal(label('?tab=bat&group=dash'), '조건');
  assert.equal(label('?tab=pit&group=pitch&min=30&mp=50'), '조건 2');
  assert.equal(label('?tab=bat&group=dash&team=LG&season=2020'), '조건', '늘 보이는 고르기는 세지 않습니다');
});

test('접는 고르기는 모두 #ps-cond 안에 있고, 시즌·보기·팀은 밖에 있습니다', () => {
  const bar = html.slice(html.indexOf('<div class="ts-bar">'), html.indexOf('id="ts-alerts"'));
  const at = bar.indexOf('id="ps-cond"'), inside = bar.slice(at, bar.indexOf('class="ts-links"'));
  assert.deepEqual([...inside.matchAll(/class="ctrl-group" id="(\w+)-group"/g)].map((m) => m[1]), Array.from(page.COND));
  for (const id of ['season-select', 'pv-select', 'sy-select', 'rm-select', 'fv-group', 'team-select', 'cond-btn']) assert.ok(bar.indexOf(`id="${id}"`) > 0 && bar.indexOf(`id="${id}"`) < at, id);
  for (const id of ['link-btn', 'col-panel']) assert.ok(bar.includes(`id="${id}"`), id);
});

test('정렬한 칸: 휴대폰에서만 맨 앞으로 옮기고, 원래 칸 정의는 그대로입니다', () => {
  const cols = columns.PGROUPS.bat.dash.map((k) => columns.pdef('bat', k)), before = JSON.stringify(cols), keys = (x) => Array.from(x, (c) => c.key);
  assert.deepEqual(keys(page.sortedCols(cols, 'hr', false)), keys(cols));
  const p = keys(page.sortedCols(cols, 'hr', true));
  assert.equal(p[0], 'hr');
  assert.deepEqual([...p].sort(), keys(cols).sort());
  assert.equal(JSON.stringify(cols), before);
  const src = readFileSync('dashboard_js/js/player-stats/page.js', 'utf8');
  assert.match(src, /viewCols\(cols, sort, !!opt\.groups\)/);
  assert.match(src, /viewCols\(cols, sort, true\), [^\n]*groups: B\.groups\(\)/);
});

test('이름·팀 칸: 넓은 화면은 로고 다음에 팀 이름, 휴대폰은 이름 아래에 팀 이름', () => {
  const r = { id: 7, name: '홍<길동', team: '넥센', note: 'x' };
  const [name, team] = page.idCols(false);
  assert.match(team.html(r), /<img class="ts-logo" src="\.\.\/assets\/logos\/WO\.png"[^>]*>넥센<\/span>/, '옛 이름은 지금 구단 로고로 잇습니다');
  assert.match(team.html({ team: '현대' }), /<span class="ts-logo"><\/span>현대/);
  assert.doesNotMatch(name.html(r), /넥센/);
  const phone = page.idCols(true, () => '<i>표시</i>');
  assert.equal(phone.length, 1);
  assert.match(phone[0].html(r), /홍&lt;길동<span class="ps-sub">넥센<i>표시<\/i><\/span>/);
  assert.match(phone[0].html({ id: 8, name: '무소속', team: '' }), /<span class="ps-sub"><i>표시/, '팀이 없어도 표시는 남습니다');
  assert.match(page.idCols(false, () => '<i>표시</i>')[0].html(r), /<\/a><i>표시<\/i>$/);
  const h = table.renderTable({ cols: [columns.pdef('bat', 'hr')], rows: [Object.assign({ hr: 3 }, r)], league: { hr: 2 }, sort: { key: 'hr', dir: 'desc' }, idCols: phone });
  assert.ok(h.includes('리그 평균'));
});
