// 선수 분석 '롤링' 탭의 순수 함수입니다(2026-12-19, Savant Rolling xwOBA 모양).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/player-analytics/rolling.js', 'utf8'), ctx);
const R = ctx.PlayerAnalytics.rolling;

const W = { fg_wBB: 0.7, fg_wHBP: 0.72, fg_w1B: 0.9, fg_w2B: 1.25, fg_w3B: 1.6, fg_wHR: 2.0, OBP: 0.35 };

function wobaOf(s) {
  const num = 0.7 * s.B + 0.72 * s.P + 0.9 * s['1'] + 1.25 * s['2'] + 1.6 * s['3'] + 2.0 * s.H;
  const ab = s['1'] + s['2'] + s['3'] + s.H + s.K + s.O;
  return num / (ab + s.B + s.F + s.P);
}
function count(str) {
  const s = { 1: 0, 2: 0, 3: 0, H: 0, B: 0, P: 0, F: 0, K: 0, O: 0, X: 0 };
  for (const c of str) s[c] += 1;
  return s;
}

test('wOBA: 첫 N타석을 채운 뒤부터, 구간을 한 타석씩 밉니다', () => {
  const codes = '1KOBHXFP2O';
  const pts = R.series(codes, [[0, 20240401], [5, 20240402]], W, { window: 4, metric: 'woba' });
  assert.equal(pts.length, codes.length - 3);
  assert.equal(pts[0].i, 4);
  assert.equal(pts[0].n, 4);
  assert.equal(pts[0].value.toFixed(6), wobaOf(count('1KOB')).toFixed(6));
  assert.equal(pts[3].value.toFixed(6), wobaOf(count('BHXF')).toFixed(6));
  // 날짜는 그 구간 끝 타석의 경기 날짜입니다(5번째 타석부터 0402).
  assert.equal(pts[0].date, 20240401);
  assert.equal(pts[2].date, 20240402);
});

test('OPS: OBP + SLG, 희생번트(X)는 어디에도 안 들고 희생플라이(F)는 OBP 분모에만', () => {
  const pts = R.series('1HBFX', [[0, 20240401]], W, { window: 5, metric: 'ops' });
  // AB = 2(1·H), OBP = (2 + 1) / (2 + 1 + 0 + 1) = .75, SLG = (1 + 4) / 2 = 2.5
  assert.equal(pts.length, 1);
  assert.equal(pts[0].value.toFixed(3), '3.250');
});

test('분모가 0 인 구간은 점을 두지 않습니다', () => {
  assert.equal(R.series('XX', [[0, 20240401]], W, { window: 2, metric: 'woba' }).length, 0);
});

test('타석이 구간보다 적으면 점이 없습니다', () => {
  assert.equal(R.series('1KO', [[0, 20240401]], W, { window: 50, metric: 'woba' }).length, 0);
});

test('리그 평균선: wOBA 는 그 시즌 리그 OBP, OPS 는 리그 타자 기록 합', () => {
  assert.equal(R.leagueLine('woba', W, null), 0.35);
  // API 의 single 은 이름과 달리 안타 전체(H)입니다(metrics.js h: 'single'). 2루타 등을 또 더하면 안 됩니다.
  const lg = [
    { single: 92, double: 20, triple: 2, home_run: 10, at_bat: 400, base_on_balls: 40, hit_by_pitch: 5, sacrifice_fly: 5, total_bases: 160 },
    { single: 55, double: 10, triple: 0, home_run: 5, at_bat: 300, base_on_balls: 30, hit_by_pitch: 2, sacrifice_fly: 3, total_bases: 90 },
  ];
  const obp = (92 + 55 + 70 + 7) / (700 + 70 + 7 + 8);
  assert.equal(R.leagueLine('ops', W, lg).toFixed(6), (obp + 250 / 700).toFixed(6));
  assert.equal(R.leagueLine('ops', W, null), null);
});

test('그래프: 점마다 툴팁, 리그 평균 점선, 월 눈금', () => {
  const codes = '1KOBHO2OKO1BOKOH';
  const days = [[0, 20240405], [6, 20240512], [12, 20240620]];
  const pts = R.series(codes, days, W, { window: 4, metric: 'woba' });
  const svg = R.chartSvg(pts, 0.35, { metric: 'woba', window: 4 });
  assert.match(svg, /<svg class="pa-roll-svg"/);
  assert.match(svg, /class="pa-roll-lg"/);
  assert.match(svg, /data-tip="2024-04-05[^"]*\nwOBA \.\d{3}[^"]*4타석/);
  assert.match(svg, />4월</);
  assert.match(svg, />6월</);
  assert.equal(R.chartSvg([], 0.35, { metric: 'woba', window: 4 }), '');
});

test('그래프: 첫 달 눈금이 다음 달과 붙으면 앞 눈금을 뺍니다', () => {
  const pts = [{ i: 1, date: 20260429, value: 0.4, n: 4 }, { i: 2, date: 20260501, value: 0.4, n: 4 }];
  for (let k = 3; k <= 100; k++) pts.push({ i: k, date: k < 50 ? 20260515 : 20260601, value: 0.4, n: 4 });
  const svg = R.chartSvg(pts, null, { metric: 'woba', window: 4 });
  assert.doesNotMatch(svg, />4월</);
  assert.match(svg, />5월</);
  assert.match(svg, />6월</);
});
