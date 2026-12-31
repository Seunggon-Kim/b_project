// 선수 분석 Pitch Arsenal 의 포수 고르기(2026-12-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../dashboard_js/js/player-analytics/arsenal.js';

const A = globalThis.PlayerAnalytics.arsenal;
const p = (catcher, more) => ({ pitch_type: '직구', px: 0, pz: 2.5, sz_top: 3.5, sz_bot: 1.5, bat_side: 'R', catcher, ...more });

test('포수 목록은 많이 받은 순이고, 이름이나 위치가 없는 공은 세지 않습니다', () => {
  const rows = [p('김기연'), p('양의지'), p('양의지'), p(null), p(''), p('윤준호', { px: null })];
  assert.deepEqual(A.catcherOptions(rows), [['양의지', 2], ['김기연', 1]]);
});

test('응답에 포수가 없으면(API 배포 전) 목록이 비어 칸을 숨깁니다', () => {
  assert.deepEqual(A.catcherOptions([p(undefined)]), []);
  assert.deepEqual(A.catcherOptions(null), []);
});

test('포수는 공·존 고르기와 함께 걸리고, 빈 값이면 거르지 않습니다', () => {
  const rows = [p('양의지'), p('양의지', { bat_side: 'L' }), p('김기연'), p('양의지', { px: 3 })];
  assert.equal(A.filterPitches(rows, '', '', '').length, 4);
  assert.equal(A.filterPitches(rows, '', '').length, 4);
  assert.equal(A.filterPitches(rows, '', '', '양의지').length, 3);
  assert.deepEqual(A.filterPitches(rows, 'rhb', 'iz', '양의지'), [rows[0]]);
});
