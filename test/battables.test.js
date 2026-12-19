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
