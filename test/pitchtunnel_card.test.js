// 선수 분석 '궤적' 카드(2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import '../dashboard_js/js/stats/arsenal.js';
import '../dashboard_js/js/stats/tunnel.js';
import '../dashboard_js/js/player-analytics/tunnel.js';

const PA = globalThis.PlayerAnalytics.tunnel;
const path = (dx) => JSON.stringify(Array.from({ length: 21 }, (_, i) => [dx * i, 16.76 - i * 0.8165, 180 - i * 5]));
const type = (side, code, n, fl) => [2026, side, code, n, 500, 145, fl, 255, 49, 102, 100, 30, 90, 18, '[1,6.5,120]', path(code === 'FF' ? 0 : 2)];
const answer = () => ({
  types: { cols: ['season', 'side', 'pitch_code', 'n', 'n_side', 'speed', 'fly_ms', 'tc_ms', 'zone_bot_cm', 'zone_top_cm', 'o_n', 'o_sw', 'sw', 'wh', 'dec_pos', 'path'],
    rows: [type('L', 'FF', 300, 422), type('R', 'FF', 300, 422), type('R', 'SL', 150, 462), type('R', 'CU', 60, 500)] },
  pairs: { cols: ['season', 'side', 'code_a', 'code_b', 'n_a', 'n_b', 'err', 'gap_dec_cm', 'gap_home_cm', 'late_ms'],
    rows: [[2026, 'R', 'FF', 'SL', 300, 150, 47.6, 4.6, 32.9, 40]] },
  scores: [[2026, 2000, 81.4]],
  league: { pairs: [[2026, 'FF', 'SL', 31.1]], types: [[2026, 'FF', 200, 50, 100, 15]], scores: [[2026, 73.2]] },
});

test('궤적 카드: 응답을 시즌·손으로 묶고 표와 문장을 만듭니다', () => {
  const d = PA.parse(answer());
  assert.deepEqual(PA.seasons(d), [2026]);
  const v = d[2026].R;
  assert.deepEqual(v.types.map((t) => t.k), ['FF', 'SL', 'CU']);
  assert.equal(v.types[0].lgChase, 25);
  const h = PA.bodyHtml(d[2026], v, null);
  assert.match(h, /가장 헷갈리는 비교는 <b>포심 vs 슬라이더\(48%\)<\/b>/);
  assert.match(h, /포심 <b>300구<\/b>, 슬라이더 <b>150구<\/b>/);
  assert.match(h, /리그 평균은 31%/);
  assert.match(h, /커브는 투구 수가 적어 뺐습니다/);
  assert.match(h, /구분하기 어려운 정도 <b>81<\/b> \(1,500구 이상 투수 평균 73\)/);
  assert.match(h, /<td>기준<\/td>[\s\S]*<td>0\.040초<\/td>/);
  assert.ok(!/NaN|undefined|null/.test(h));
  // 비교할 구종이 없는 손도 그려집니다.
  assert.match(PA.bodyHtml(d[2026], d[2026].L, null), /비교할 만큼 던진 구종이 두 개가 안 됩니다/);
  assert.deepEqual(PA.seasons(PA.parse(null)), []);
});

test('재생: 결정 시점에서 정확히 멈췄다가 끝까지 가고 처음으로 돌아옵니다', () => {
  let s = { t: 0, hold: 0, end: null }, seen = 0, ms = 0;
  for (let i = 0; i < 2000 && s; i += 1) { s = PA.advance(s, 16, 255, 500); ms += 16; if (s && s.t === 255) seen += 16; }
  assert.equal(s, null);
  assert.ok(seen >= PA.HOLD_MS && seen < PA.HOLD_MS + 50, String(seen));
  assert.ok(ms > 500 * PA.SLOW + PA.HOLD_MS && ms < 500 * PA.SLOW + PA.HOLD_MS + PA.END_MS + 100, String(ms));
  const t = { fl: 400, path: JSON.parse(path(2)) };
  assert.deepEqual(PA.part(t, 0).now, t.path[0]);
  assert.deepEqual(PA.part(t, 999).now, t.path[20]);
  assert.equal(PA.part(t, 210).now[0], 21);
});
