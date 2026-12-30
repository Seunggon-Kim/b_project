// 선수 분석 무브먼트 카드: 같은 손 투수 평균과의 차이(2026-12-19, evan).
// 화면 스크립트(UMD)를 vm 으로 불러 시험합니다(dataops_model.test.js 와 같은 방식).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/player-analytics/movement.js', 'utf8'), ctx);
const M = ctx.PlayerAnalytics.movement;

// 선수 평균(cm, 포수 시점): 포심 수직 28.9·수평 -8.2, 슬라이더 수직 5.7·수평 8.0.
const SUMMARY = [
  { type: '포심 패스트볼', color: '#D22D49', n: 100, pct: 60, x: -8.2, z: 28.9, speed: 153.7 },
  { type: '슬라이더', color: '#EEE716', n: 50, pct: 30, x: 8.0, z: 5.7, speed: 137.9 },
  { type: '커브', color: '#00D1ED', n: 10, pct: 10, x: 14.4, z: -21.6, speed: 122.7 },
];
// 우투 평균: 포심 수직 26.0·수평 -15.0, 슬라이더 수직 6.5·수평 6.0. 커브는 평균 없음.
const CTX = { label: '우투', map: { '포심 패스트볼': { x: -15.0, z: 26.0, speed: 147.1 }, '슬라이더': { x: 6.0, z: 6.5, speed: 134.0 } } };

test('차이는 선수 평균 - 같은 손 평균(cm), 평균이 없으면 null', () => {
  const d = M.vsAvg(SUMMARY[0], CTX);
  assert.equal(d.dz.toFixed(1), '2.9');
  assert.equal(d.dx.toFixed(1), '6.8');
  assert.equal(M.vsAvg(SUMMARY[2], CTX), null);
  assert.equal(M.vsAvg(SUMMARY[0], null), null);
});

test('표: 수직 차·수평 차 칸, 부호를 붙이고 투수 시점은 수평 부호를 뒤집음', () => {
  const html = M.legendHtml(SUMMARY, 'catcher', CTX);
  assert.match(html, /<th[^>]*>수직 차<\/th><th[^>]*>수평 차<\/th>/);
  assert.match(html, /포심 패스트볼.*<td>\+2\.9<\/td><td>\+6\.8<\/td>/);
  assert.match(html, /슬라이더.*<td>-0\.8<\/td><td>\+2\.0<\/td>/);
  assert.match(html, /커브.*<td>-<\/td><td>-<\/td><\/tr>/);
  const p = M.legendHtml(SUMMARY, 'pitcher', CTX);
  assert.match(p, /포심 패스트볼.*<td>\+2\.9<\/td><td>-6\.8<\/td>/);
  // 같은 손 평균이 없으면(손 모름) 차이 칸도 없습니다.
  assert.doesNotMatch(M.legendHtml(SUMMARY, 'catcher', null), /수직 차/);
});

test('선수 평균 원 툴팁: 같은 손 평균보다 몇 cm 더 솟는지·가라앉는지, 어느 쪽으로 몇 cm', () => {
  assert.equal(M.vsAvgText(SUMMARY[0], CTX), '우투 평균보다 2.9cm 더 솟음\n1루 쪽으로 6.8cm 더 이동함');
  assert.equal(M.vsAvgText(SUMMARY[1], CTX), '우투 평균보다 0.8cm 더 가라앉음\n1루 쪽으로 2.0cm 더 이동함');
  assert.equal(M.vsAvgText(SUMMARY[2], CTX), '');
  const svg = M.svgHtml([{ pitch_type: '직구', pfx_x: -3.2, pfx_z: 11.4 }], SUMMARY.slice(0, 1), 'catcher', CTX);
  assert.match(svg, /class="pa-mv-avg"[^>]*data-tip="[^"]*우투 평균보다 2\.9cm 더 솟음/);
});

test('차이가 0.05cm 미만이면 같음으로 씁니다', () => {
  const g = { type: '포심 패스트볼', x: -15.02, z: 26.01 };
  assert.equal(M.vsAvgText(g, CTX), '우투 평균과 수직 같음\n수평 같음');
});
