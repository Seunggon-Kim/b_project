// 선수 통계 '롤링' 묶음(Savant Rolling Windows 순위표 모양, 2026-12-20)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/columns.js', 'utf8'), ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/rollboard.js', 'utf8'), ctx);
const B = ctx.TeamStats.rollboard;
const C = ctx.TeamStats.columns;

test('칸: 시즌 타석 + 지표마다 최근·시즌·차이, 묶음 머리글', () => {
  assert.equal(B.keys().join(','), 'rl_spa,rl_woba,rl_s_woba,rl_d_woba,rl_ba,rl_s_ba,rl_d_ba,rl_slg,rl_s_slg,rl_d_slg');
  assert.equal(B.groups().reduce((s, g) => s + g.span, 0), B.keys().length);
  assert.equal(B.def('bat', 'rl_woba', 100).label, '최근 100');
  assert.equal(B.def('pit', 'rl_d_ba', 50).better, 'low');
  assert.match(B.def('pit', 'rl_ba', 50).desc, /피안타율/);
  assert.equal(B.def('bat', 'woba', 50), null);
});

test('줄: 구간 기록이 없는 선수는 빼고, 차이 = 최근 − 시즌', () => {
  const shown = [{ id: '1', name: 'a', team: 'LG' }, { id: '2', name: 'b', team: 'KT' }];
  const data = { 1: { player_id: '1', woba: 0.45, ba: 0.35, slg: 0.6, s_pa: 500, s_woba: 0.4, s_ba: 0.3, s_slg: 0.5 } };
  const rows = B.rows(shown, data);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].rl_spa, 500);
  assert.equal(rows[0].rl_d_woba.toFixed(3), '0.050');
  assert.equal(rows[0].rl_d_slg.toFixed(3), '0.100');
});

test('차이 색: 타자는 +, 투수는 − 가 빨강(좋아짐), 기준 폭에서 가장 진함', () => {
  assert.equal(B.heat('bat', 'rl_d_woba', 0.05), 0.5);
  assert.equal(B.heat('pit', 'rl_d_woba', 0.05), -0.5);
  assert.equal(B.heat('bat', 'rl_d_slg', 0.5), 1);
  assert.equal(B.heat('bat', 'rl_woba', 0.4), null);
});

test('부호 있는 셋째 자리 글자', () => {
  assert.equal(C.fmt(0.032, 'signed3'), '+.032');
  assert.equal(C.fmt(-0.015, 'signed3'), '-.015');
  assert.equal(C.fmt(0, 'signed3'), '.000');
  assert.equal(C.fmt(-0.0001, 'signed3'), '.000');
});
