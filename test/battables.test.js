// 선수 분석 타자 Standard·Advanced 표의 순수 함수입니다(2026-12-20, Savant 선수 페이지 모양).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/player-analytics/battables.js', 'utf8'), ctx);
const T = ctx.PlayerAnalytics.battables;

// 김도영 2024 공식 기록 모양(single = 안타 전체).
const S2024 = {
  season: 2024, player_team: 'KIA', games: 141, plate_appearance: 625, at_bat: 544, run: 143,
  single: 189, hits: 189, double: 29, triple: 10, home_run: 38, run_batted_in: 109, base_on_balls: 66,
  strikeout: 110, hit_by_pitch: 6, sacrifice_bunts: 0, sacrifice_fly: 9, total_bases: 352,
  batting_average: 0.347, on_base_percentage: 0.420, slugging_percentage: 0.647, on_base_plus_slugging: 1.067,
  extra_base_hits: 77, ground_into_double_play: 10,
};
const PLAYER = { player_id: '52605', batter_seasons: [S2024, { season: 2022, plate_appearance: 254, at_bat: 221, hits: 52 }, { season: 2021, plate_appearance: 0 }] };
const EXTRA = [{ season: 2024, sb: 40, cs: 4, np: 2407, pa: 625, roe: 7, gidpo: 158 }];
const CALC = { 2024: { 52605: { woba: 0.458, wrcp: 172 } } };

test('시즌 오름차순, 타석 0 인 시즌은 뺌, 보탬 기록이 없는 시즌은 null', () => {
  const rows = T.build(PLAYER, EXTRA, CALC);
  assert.equal(rows.map((r) => r.season).join(','), '2022,2024');
  assert.equal(rows[0].sb, null);
  assert.equal(rows[0].woba, null);
});

test('값: 안타는 single(안타 전체) 그대로, 계산 칸', () => {
  const v = T.build(PLAYER, EXTRA, CALC)[1];
  assert.equal(v.h, 189);
  assert.equal(v.sb, 40);
  assert.equal(v.cs, 4);
  assert.equal(v.woba, 0.458);
  assert.equal(v.wrcp, 172);
  assert.equal(v.babip.toFixed(6), ((189 - 38) / (544 - 110 - 38 + 9)).toFixed(6));
  assert.equal(v.ppa.toFixed(6), (2407 / 625).toFixed(6));
  assert.equal(v.kpa.toFixed(6), (110 / 625).toFixed(6));
  assert.equal(v.bbk.toFixed(6), (66 / 110).toFixed(6));
  assert.equal(v.iso.toFixed(3), '0.300');
  assert.equal(v.gidpo, 158);
  assert.equal(v.roe, 7);
});

test('글자: 비율은 앞 0 을 뺀 셋째 자리, 1 이상은 그대로', () => {
  assert.equal(T.rate(0.347), '.347');
  assert.equal(T.rate(1.067), '1.067');
  assert.equal(T.rate(3.8512), '3.851');
  assert.equal(T.rate(null), '-');
});

test('표: Standard 22칸·Advanced 17칸, 칸 제목 툴팁, 값 칸', () => {
  const rows = T.build(PLAYER, EXTRA, CALC);
  const std = T.tableHtml('std', rows);
  assert.equal((std.match(/<th /g) || []).length, 22);
  assert.match(std, /<th data-tip="SB\n도루\. PBP[^"]*">SB<\/th>/);
  assert.match(std, /<td>2024<\/td><td>KIA<\/td><td>141<\/td><td>625<\/td>/);
  assert.match(std, /<td>\.458<\/td><td>172<\/td><\/tr>/);
  const adv = T.tableHtml('adv', rows);
  assert.equal((adv.match(/<th /g) || []).length, 17);
  assert.match(adv, /<td>3\.851<\/td>/);
  assert.doesNotMatch(adv, />LOB<|>WO</);
});

test('백분위 색: 그해 100타석 이상 타자와 견주어 상·하위 10% 칸만 칠합니다', () => {
  const c2 = {};
  c2.window = c2;
  vm.createContext(c2);
  vm.runInContext(readFileSync('dashboard_js/js/player-analytics/percentile.js', 'utf8'), c2);
  vm.runInContext(readFileSync('dashboard_js/js/player-analytics/battables.js', 'utf8'), c2);
  const B = c2.PlayerAnalytics.battables;
  // 리그 타자 20명: 타율 .200 ~ .295(0.005 간격), 한 명은 99타석이라 빠짐.
  const lg = [];
  for (let i = 0; i < 20; i++) {
    lg.push({ player_id: String(i), plate_appearance: 400, at_bat: 300, single: 60 + 3 * i, home_run: 5, strikeout: 60,
      base_on_balls: 30, sacrifice_fly: 3, batting_average: 0.2 + 0.005 * i, on_base_percentage: 0.3, slugging_percentage: 0.4 });
  }
  lg.push({ player_id: 'x', plate_appearance: 99, batting_average: 0.9 });
  const pools = { 2024: B.pool(lg, null) };
  assert.equal(pools[2024].avg.length, 20);
  const me = { player_id: '52605', batter_seasons: [S2024, Object.assign({}, S2024, { season: 2023, plate_appearance: 50 })] };
  const html = B.tableHtml('std', B.build(me, [], {}).filter((r) => r.season === 2024), pools);
  // .347 은 20명 가운데 맨 위 → 상위 5% 안(진한 빨강).
  assert.match(html, /<td class="pa-pct pa-pct--top2" data-tip="백분위\n그해 상위 \d+%\n그해 100타석 이상 타자 기준">\.347<\/td>/);
  // 개수 칸(HR)은 칠하지 않습니다.
  assert.match(html, /<td>38<\/td>/);
  // 100타석 미만 시즌은 칠하지 않습니다.
  const low = B.tableHtml('std', B.build(me, [], {}).filter((r) => r.season === 2023), { 2023: pools[2024] });
  assert.doesNotMatch(low, /pa-pct/);
});

test('타석 칸이 빈 시즌(2017 박스·PBP 빈 경기, 구자욱)도 시즌으로 보이고 백분위 기준은 하한값으로 봅니다', () => {
  const s2017 = { season: 2017, player_team: '삼성', games: 144, plate_appearance: null, at_bat: 564, hits: 175, single: 175,
    double: 39, triple: 10, home_run: 21, base_on_balls: 63, hit_by_pitch: 10, strikeout: 138, sacrifice_fly: null,
    batting_average: 0.31, on_base_percentage: 0.383, slugging_percentage: 0.527, on_base_plus_slugging: 0.91 };
  assert.equal(T.played(s2017), true);
  assert.equal(T.played({ season: 2018, plate_appearance: 0, at_bat: 0, games: 0 }), false);
  const rows = T.build({ player_id: '62404', batter_seasons: [s2017] }, [], {});
  assert.equal(rows.length, 1);
  assert.equal(rows[0].pa, null);
  assert.equal(rows[0].paMin, 564 + 63 + 10);
  const std = T.tableHtml('std', rows);
  assert.match(std, /<td>2017<\/td><td>삼성<\/td><td>144<\/td><td>-<\/td><td>564<\/td>/);
});
