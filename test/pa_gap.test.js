// 타석 칸이 빈 공식 기록 줄(2017 28명: 박스·PBP 가 없는 경기가 있어 naver_official_stats.py 가 일부러 비움)을
// 화면이 어떻게 다루는지입니다(구자욱 2017 버그, 2026-12-20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { URLSearchParams };
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['dashboard_js/js/stats/columns.js', 'dashboard_js/js/stats/metrics.js', 'dashboard_js/js/stats/data.js',
  'dashboard_js/js/stats/arsenal.js', 'dashboard_js/js/player-stats/page.js']) {
  vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f });
}
const M = ctx.TeamStats.metrics;
const P = ctx.TeamStats.playerPage;

function bat(id, extra) {
  return Object.assign({ player_id: id, player_team: '삼성', games: 100, plate_appearance: 400, at_bat: 350, single: 100,
    double: 20, triple: 2, home_run: 10, total_bases: 154, base_on_balls: 40, hit_by_pitch: 5, strikeout: 70,
    sacrifice_fly: 3, sacrifice_bunts: 2, intentional_base_on_balls: 1, ground_into_double_play: 8,
    on_base_percentage: 0.363, slugging_percentage: 0.44 }, extra);
}
const GAP = bat('62404', { games: 144, plate_appearance: null, at_bat: 564, single: 175, double: 39, triple: 10, home_run: 21,
  total_bases: 297, base_on_balls: 63, hit_by_pitch: 10, strikeout: 138, sacrifice_fly: null, sacrifice_bunts: null,
  intentional_base_on_balls: null, ground_into_double_play: null, on_base_percentage: 0.383, slugging_percentage: 0.527 });

test('선수 통계: 타석이 빈 줄은 PA·희생타·그 값으로 계산하는 칸을 비우고 출루율은 원천 값을 씁니다', () => {
  const t = M.playerBatting([bat('1'), bat('2', { at_bat: 300 }), GAP], 2017, null);
  const g = t.rows.find((r) => r.id === '62404');
  assert.equal(g.pa, null);
  assert.equal(g.kpct, null);
  assert.equal(g.sf, null);
  assert.equal(g.woba, null);
  assert.equal(g.obp, 0.383);
  assert.equal(g.paMin, 564 + 63 + 10);
  assert.equal(g.avg.toFixed(3), (175 / 564).toFixed(3));
  // 리그 평균은 그 줄을 뺀 합이라 그 줄이 없을 때와 같습니다.
  const without = M.playerBatting([bat('1'), bat('2', { at_bat: 300 })], 2017, null);
  assert.equal(t.league.obp, without.league.obp);
  assert.equal(t.league.pa, without.league.pa);
});

test('선수 통계 규정: 타석이 빈 줄은 하한값으로 봅니다', () => {
  const t = M.playerBatting([bat('1'), GAP], 2017, null);
  const st = Object.assign(P.parseState('?tab=bat&min=300'), { season: 2017 });
  const ids = [...P.filterRows(t.rows, st, () => null)].map((r) => r.id);
  assert.ok(ids.includes('62404'));
  const st2 = Object.assign(P.parseState('?tab=bat'), { season: 2017 });
  const q = [...P.filterRows(t.rows, st2, () => ({ pa: 446 }))].map((r) => r.id);
  assert.ok(q.includes('62404'));
  assert.ok(!q.includes('1'));  // 400타석 < 446
});

test('API: 최소 타석은 타석이 비면 하한값(타수 + 볼넷 + 몸에 맞는 볼)으로 봅니다', () => {
  const src = readFileSync('src/routes/stats.js', 'utf8');
  assert.match(src, /COALESCE\(b\.plate_appearance, b\.at_bat \+ COALESCE\(b\.base_on_balls, 0\) \+ COALESCE\(b\.hit_by_pitch, 0\)\)/);
  assert.match(src, /WHERE b\.season = \? AND \$\{PA_MIN\} >= \?/);
});

test('Percentile 카드: 타석이 빈 줄도 표본 기준은 하한값으로 보고 BB%·K% 는 비웁니다', () => {
  const c2 = {};
  c2.window = c2;
  vm.createContext(c2);
  vm.runInContext(readFileSync('dashboard_js/js/player-analytics/percentile.js', 'utf8'), c2);
  vm.runInContext(readFileSync('dashboard_js/js/player-analytics/batpct.js', 'utf8'), c2);
  const B = c2.PlayerAnalytics.batpct;
  const v = B.values(GAP, { rv: 41 });
  assert.equal(v.n.pa, 564 + 63 + 10);
  assert.equal(v.bb, null);
  assert.equal(v.k, null);
  assert.equal(v.obp, 0.383);
});
