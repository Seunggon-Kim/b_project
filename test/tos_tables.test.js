// 새 표를 데이터 탐색에서 어떻게 보일지 정한 것입니다(2026-12-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EXPLORER_HIDDEN_TABLES, KBO_TOS_HIDDEN_TABLES } from '../src/lib/tos.js';

test('퓨처스 쌍 표는 퓨처스 기록 표처럼 숨깁니다', () => {
  assert.ok(KBO_TOS_HIDDEN_TABLES.has('futures_season_stats'));
  assert.ok(KBO_TOS_HIDDEN_TABLES.has('futures_link_season'));
});

test('투수 이탈 표는 선수 공개를 정할 때까지 탐색에서만 뺍니다', () => {
  assert.ok(EXPLORER_HIDDEN_TABLES.has('tracking_pitcher_shift'));
  for (const t of ['tracking_missing_game', 'tracking_stadium_bias']) {
    assert.ok(!EXPLORER_HIDDEN_TABLES.has(t) && !KBO_TOS_HIDDEN_TABLES.has(t), t);
  }
});
