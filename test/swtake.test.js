// 선수 통계 'Swing/Take' 묶음(Savant Swing/Take 순위표 모양, 2026-12-20)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/swtake.js', 'utf8'), ctx);
const B = ctx.TeamStats.swtake;

const COLS = ['player_id', 'name', 'team', 'pa', 'n', 'sw_rv', 'tk_rv',
  'heart_sw_n', 'heart_sw_rv', 'heart_tk_n', 'heart_tk_rv', 'shadow_sw_n', 'shadow_sw_rv', 'shadow_tk_n', 'shadow_tk_rv',
  'chase_sw_n', 'chase_sw_rv', 'chase_tk_n', 'chase_tk_rv', 'waste_sw_n', 'waste_sw_rv', 'waste_tk_n', 'waste_tk_rv'];
const row = (id, team, pa, vals) => [id, 'p' + id, team, pa, 1000, vals[0] + vals[2] + vals[4] + vals[6], vals[1] + vals[3] + vals[5] + vals[7],
  100, vals[0], 100, vals[1], 100, vals[2], 100, vals[3], 100, vals[4], 100, vals[5], 100, vals[6], 100, vals[7]];

test('칸: 타석·공 + 존마다 스윙·테이크·합 + 전체, 묶음 머리글', () => {
  const k = B.keys();
  assert.equal(k.length, 2 + 4 * 3 + 3);
  assert.equal(B.groups().reduce((s, g) => s + g.span, 0), k.length);
  assert.equal(B.def('pit', 'st_all').label, 'Runs');
  assert.equal(B.def('bat', 'st_heart_sw').label, 'Swing');
  assert.equal(B.def('bat', 'st_heart_tk').label, 'Take');
  assert.equal(B.def('bat', 'st_chase').label, '합계');
  assert.match(B.def('pit', 'st_chase_tk').desc, /Chase.*보낸.*실점을 막으면/s);
  assert.equal(B.def('bat', 'woba'), null);
});

test('API 줄: 존 합·전체 합, 시즌 하나 보기는 선수 통계 줄과 잇기', () => {
  const api = B.fromApi({ cols: COLS, rows: [row(1, 'LG', 500, [1, 2, -1, 0.5, 3, 4, 0, 0.5]), row(2, 'KT', 80, [0, 0, 0, 0, 0, 0, 0, 0])] });
  assert.equal(api[0].st_heart, 3);
  assert.equal(api[0].st_all, 10);
  const joined = B.joinSeason([{ id: '1', name: '가', team: 'LG' }, { id: '9', name: '나', team: 'NC' }], api);
  assert.equal(joined.length, 1);
  assert.equal(joined[0].name, '가');
  assert.equal(joined[0].st_chase_tk, 4);
  assert.equal(B.filterMulti(api, '', 100).length, 1);
  assert.equal(B.filterMulti(api, 'KT', 1).length, 1);
});

test('색: Run Value 칸만, 칸에서 가장 큰 절댓값이 가장 진함(기본 10점)', () => {
  assert.equal(B.heat('st_all', 5), 0.5);
  assert.equal(B.heat('st_all', 25, 50), 0.5);
  assert.equal(B.scales([{ st_all: -40 }, { st_all: 20 }]).st_all, 40);
  assert.equal(B.heat('st_heart_sw', -20), -1);
  assert.equal(B.heat('st_pa', 500), null);
  assert.equal(B.heat('st_n', 500), null);
});

test('존 구분선: 존마다 첫 칸(Swing)과 전체 묶음 앞에 세로선(sep), 표 HTML 에 ts-sep', () => {
  const sepKeys = B.keys().filter((k) => B.def('bat', k).sep);
  assert.deepEqual([...sepKeys], ['st_heart_sw', 'st_shadow_sw', 'st_chase_sw', 'st_waste_sw', 'st_sw']);
  assert.deepEqual([...B.groups().map((g) => !!g.sep)], [false, true, true, true, true, true]);
  const t = {};
  t.window = t;
  vm.createContext(t);
  vm.runInContext(readFileSync('dashboard_js/js/stats/columns.js', 'utf8'), t);
  vm.runInContext(readFileSync('dashboard_js/js/stats/table.js', 'utf8'), t);
  const cols = B.keys().map((k) => B.def('bat', k));
  const html = t.TeamStats.table.renderTable({ cols, rows: [{ team: 'LG', st_heart_sw: 1.2 }], groups: B.groups(), sort: { key: 'st_all', dir: 'desc' } });
  // 묶음 머리글 5개 + 칸 이름 5개 + 줄 칸 5개
  assert.equal((html.match(/ts-sep/g) || []).length, 15);
  assert.match(html, /<th class="ts-sep" colspan="3">Heart<\/th>/);
});
