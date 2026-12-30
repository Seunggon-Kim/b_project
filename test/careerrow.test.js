// 선수 분석 Standard·Advanced 표의 통산 줄입니다(2026-12-30). 기록은 지어낸 값입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
for (const f of ['futtables', 'pitcareer', 'battables']) vm.runInContext(readFileSync(`dashboard_js/js/player-analytics/${f}.js`, 'utf8'), ctx);
const { pitcareer: P, battables: B } = ctx.PlayerAnalytics;
const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
const heads = (name) => html.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`))[1].match(/'[^']+'/g).map((s) => s.slice(1, -1));

const S = (o) => Object.assign({
  season: 2024, player_team: '가팀', number_of_pitchers: 100, wins: 1, losses: 2, games: 10, games_started: 3, quality_start: 1,
  complete_game: 0, shutout: 0, save: 0, hold: 1, innings_pitched: '10 2/3', total_batters_faced: 48, hits: 9, run: 5, earned_run: 4,
  home_run: 1, base_on_balls: 4, intentional_base_on_balls: 0, hit_by_pitch: 1, wild_pitch: 0, balk: 0, strikeout: 12,
  double: 2, triple: 1, sacrifice_bunts: 1, sacrifice_fly: 2,
}, o);
const text = (rows, h) => P.cell(h, P.total(rows)).text;

test('투수: 표의 모든 머리글에 통산 계산이 있습니다(Season·Team·Age 제외)', () => {
  for (const h of [...heads('detailedHeaders'), ...heads('advancedHeaders')]) {
    if (!['Season', 'Team', 'Age'].includes(h)) assert.ok(P.CALC[h], h);
  }
});

test('투수: 누적은 더하고 이닝은 아웃으로 더하며 비율은 합계에서 다시 셉니다', () => {
  const rows = [S(), S({ season: 2023, innings_pitched: '1/3', earned_run: 3, strikeout: 0 })];
  assert.equal(text(rows, 'IP'), '11');
  assert.equal(text(rows, 'W'), '2');
  assert.equal(text(rows, 'ERA'), (7 * 9 / 11).toFixed(2));
  assert.equal(text(rows, 'WHIP'), (26 / 11).toFixed(2));
  assert.equal(text(rows, 'K%'), '12.5%');
  assert.equal(text(rows, 'AVG'), (18 / 80).toFixed(3));
  assert.equal(text(rows, 'OBP'), (28 / 94).toFixed(3));
  assert.equal(text(rows, 'SLG'), ((18 + 4 + 4 + 6) / 80).toFixed(3));
  assert.equal(text(rows, 'BABIP'), (16 / (80 - 12 - 2 + 4)).toFixed(3));
});

test('투수: 빈 시즌이 있으면 그 칸과 그 값을 쓰는 비율만 - 이고 시즌을 적습니다', () => {
  const rows = [S(), S({ season: 2011, total_batters_faced: null, games_started: null })];
  const tr = P.rowHtml(['Season', 'Team', 'Age', 'G', 'GS', 'K%', 'K/9'], rows);
  assert.match(tr, /^<tr class="pa-career"><td>통산<\/td><td><\/td><td><\/td><td>20<\/td>/);
  assert.match(tr, /<td data-tip="통산 GS\n이 칸의 값이 없는 시즌: 2011">-<\/td>/);
  assert.match(tr, /<td data-tip="통산 K%\n이 칸의 값이 없는 시즌: 2011">-<\/td><td>10\.13<\/td>/);
  assert.equal(P.hasGap(['G'], rows), false);
  assert.equal(P.hasGap(['GS'], rows), true);
});

test('투수: 아웃을 하나도 못 잡으면 ERA 는 -, 기록이 없으면 줄도 없음', () => {
  assert.equal(text([S({ innings_pitched: '0' })], 'ERA'), '-');
  assert.equal(P.rowHtml(['Season'], []), '');
});

test('안내 줄: 2008 시즌이 있을 때만 시작 시즌을 알립니다', () => {
  assert.match(P.noteHtml([{ season: 2008 }], false), /2008 시즌부터/);
  assert.equal(P.noteHtml([{ season: 2009 }], false), '');
});

const H = (o) => Object.assign({
  season: 2024, player_team: '가팀', games: 100, plate_appearance: 400, at_bat: 350, run: 50, single: 100, double: 20, triple: 2, home_run: 10,
  run_batted_in: 60, base_on_balls: 40, strikeout: 70, hit_by_pitch: 5, sacrifice_bunts: 1, sacrifice_fly: 4, total_bases: 154,
  batting_average: 0.286, on_base_percentage: 0.363, slugging_percentage: 0.44, extra_base_hits: 32, ground_into_double_play: 8,
}, o);
const zero = Object.fromEntries(Object.keys(H()).filter((k) => typeof H()[k] === 'number').map((k) => [k, 0]));
const player = { player_id: '1', batter_seasons: [
  H(),
  H({ season: 2023, plate_appearance: 100, at_bat: 90, single: 18, base_on_balls: 10, hit_by_pitch: 0, sacrifice_fly: 0, sacrifice_bunts: 0, total_bases: 20 }),
  Object.assign({}, zero, { season: 2022, player_team: '가팀', games: 1 }),
] };
const extra = [{ season: 2024, sb: 10, cs: 2, np: 1600, pa: 400, roe: 3, gidpo: 60 }, { season: 2023, sb: 1, cs: 1, np: 380, pa: 100, roe: 0, gidpo: 10 }];
const calc = { 2024: { 1: { woba: 0.35, wrcp: 120 } }, 2023: { 1: { woba: 0.25, wrcp: 60 } } };

test('타자: 합계와 비율, 0타석 시즌의 보탬 기록은 0', () => {
  const t = B.career(B.build(player, extra, calc));
  assert.equal(t.g, 201);
  assert.equal(t.sb, 11);
  assert.equal(t.avg, 118 / 440);
  assert.equal(t.obp, (118 + 50 + 5) / (440 + 50 + 5 + 4));
  assert.equal(t.slg, 174 / 440);
  assert.equal(t.ppa, 1980 / 500);
  assert.ok(Math.abs(t.woba - (0.35 * 399 + 0.25 * 100) / 499) < 1e-12);
  assert.equal(t.wrcp, null);
});

test('타자: 보탬 기록·가중치가 없는 시즌이 있으면 그 칸만 비웁니다', () => {
  const t = B.career(B.build(player, extra.slice(0, 1), { 2024: calc[2024] }));
  assert.equal(t.sb, null);
  assert.equal(t.woba, null);
  assert.equal(t.gaps.sb.join(), '2023');
  assert.equal(t.hr, 20);
  assert.equal(B.career([]), null);
});

test('타자: 표 맨 아래에 통산 줄, 칸 수가 시즌 줄과 같음', () => {
  const rows = B.build(player, extra, calc);
  for (const [kind, n] of [['std', 22], ['adv', 17]]) {
    const last = B.tableHtml(kind, rows, null, B.career(rows)).match(/<tr class="pa-career">.*?<\/tr>(?=<\/tbody>)/s)[0];
    assert.equal((last.match(/<td/g) || []).length, n);
    assert.match(last, /<td>통산<\/td><td><\/td>/);
  }
});
