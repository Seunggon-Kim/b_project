// 선수 통계 투구 탭 '구종' 묶음의 칸 정의·데이터 받기·페이지 상태입니다(2026-12-19, Savant 모양).
// 줄 계산은 test/stats_arsenal_views.test.js 에 있습니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load(...files) {
  // page.js 는 주소를 URLSearchParams 로 읽습니다. vm 에는 없어 넣어 줍니다.
  const ctx = { URLSearchParams };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f });
  return ctx;
}
const ctx = load('dashboard_js/js/stats/columns.js', 'dashboard_js/js/stats/data.js', 'dashboard_js/js/stats/arsenal.js',
  'dashboard_js/js/player-stats/page.js');
const C = ctx.TeamStats.columns;
const D = ctx.TeamStats.data;
const P = ctx.TeamStats.playerPage;

test('칸: 구종별 성적은 Savant 순서(Statcast 대신 추적 묶음), 구종 구성은 투구 수 + 구종 칸', () => {
  assert.deepEqual([...C.pitchKeys('stats')], ['rv100', 'rv', 'n', 'pct', 'pa', 'ba', 'slg', 'woba', 'whiff', 'kpct',
    'putaway', 'kmh', 'ivb', 'hb', 'vaa', 'relz', 'relx']);
  assert.equal(C.PITCH_STATS_GROUPS.reduce((s, g) => s + g[1], 0), C.pitchKeys('stats').length);
  assert.deepEqual([...C.pitchKeys('arsenal')], ['n', 'ff', 'si', 'fc', 'sl', 'st', 'cu', 'ch', 'fs', 'kn', 'sv']);
  for (const k of [...C.pitchKeys('stats'), ...C.pitchKeys('arsenal')]) assert.ok(C.pdef('pit', k), k);
  // 사용자 지정 목록(PORDER)과 타격 탭에는 넣지 않습니다.
  assert.ok(!C.PORDER.pit.includes('rv100'));
  assert.equal(C.pdef('bat', 'rv100'), null);
  // 낮을수록 좋은 칸은 눌렀을 때 오름차순(table 정렬 방향).
  assert.equal(C.pdef('pit', 'ba').better, 'low');
});

test('구종 구성 칸 설명은 값 고르기를 따릅니다', () => {
  C.setArsenalVal('kmh');
  assert.match(C.pdef('pit', 'ff').desc, /구속/);
  assert.equal(C.pdef('pit', 'ff').kind, 'f1');
  C.setArsenalVal('vaa');
  assert.equal(C.pdef('pit', 'si').kind, 'f2');
  C.setArsenalVal('pct');
  assert.match(C.pdef('pit', 'ff').desc, /비율/);
});

test('loadArsenal 은 빈 시즌을 오류로 보지 않습니다', async () => {
  const COLS = ['pitcher_ID', 'pitch_code', 'n'];
  const fake = (body) => async () => ({ ok: true, status: 200, json: async () => body });
  const ok = await D.loadArsenal('https://x', 2015, { fetch: fake({ season: 2015, cols: COLS, rows: [] }) });
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.arsenal.rows.length, 0);
  const bad = await D.loadArsenal('https://x', 2015, { fetch: async () => ({ ok: false, status: 503 }) });
  assert.equal(bad.errors.length, 1);
  assert.equal(bad.errors[0].what, '구종 집계');
});

test('주소: 구종 묶음 고르기는 구종 묶음에서만 읽고, 기본값은 적지 않습니다', () => {
  const s = P.parseState('?tab=pit&group=pitch&season=2026&min=30&pt=SL&mp=100&mpa=25&sort=rv100&dir=desc');
  assert.equal(s.view, 'stats');
  assert.equal(s.pt, 'SL');
  assert.equal(s.mp, 100);
  assert.equal(s.mpa, 25);
  assert.equal(s.sort, 'rv100');
  assert.match(P.toSearch(s), /group=pitch&pt=SL&mp=100&mpa=25&season=2026/);
  const d = P.parseState('?tab=pit&group=pitch');
  assert.equal(d.mp, 'q');
  assert.doesNotMatch(P.toSearch(d), /view=|pt=|mp=|mpa=|val=|hand=/);
  const a = P.parseState('?tab=pit&group=pitch&view=arsenal&val=vaa&hand=L&pt=SL');
  assert.equal(a.view, 'arsenal');
  assert.match(P.toSearch(a), /view=arsenal&val=vaa&hand=L/);
  // 구종 구성 보기에서는 구종별 성적 고르기(pt)를 적지 않습니다.
  assert.doesNotMatch(P.toSearch(a), /pt=/);
  // 잘못된 값은 기본값으로.
  const bad = P.parseState('?tab=pit&group=pitch&view=xx&pt=XX&mp=7&mpa=3&val=spin&hand=Z');
  assert.deepEqual([bad.view, bad.pt, bad.mp, bad.mpa, bad.val, bad.hand], ['stats', '', 'q', 1, 'pct', '']);
  // 다른 묶음에서는 무시합니다.
  assert.equal(P.parseState('?tab=pit&group=adv&pt=SL').pt, '');
  assert.equal(P.parseState('?tab=bat&group=pitch').group, 'dash');
});

test('칸·정렬: 구종별 성적은 Run Value, 구종 구성은 포심 칸', () => {
  const st = [...P.visibleKeys('pit', 'pitch', 2026, null, 'stats')];
  assert.equal(P.defaultSort('pit', 'pitch', st, null).key, 'rv');
  const ar = [...P.visibleKeys('pit', 'pitch', 2026, null, 'arsenal')];
  assert.equal(P.defaultSort('pit', 'pitch', ar, null).key, 'ff');
});

test('제목과 안내', () => {
  const s = Object.assign(P.parseState('?tab=pit&group=pitch&min=30&pt=FF'), { season: 2026 });
  assert.equal(P.pitchTitleText(s, 120), '구종별 성적 (2026, 30이닝 이상, 포심 패스트볼, Qualified, 120줄)');
  const a = Object.assign(P.parseState('?tab=pit&group=pitch&view=arsenal&hand=L'), { season: 2025 });
  assert.equal(P.pitchTitleText(a, 80), '구종 구성 (2025, 규정 이상, 좌투, 80명)');
  assert.match(P.caveatText(s, null, false), /Hard Hit%/);
  assert.match(P.caveatText(s, null, false), /경기당 그 구종 2\.5구/);
  assert.match(P.caveatText(a, null, false), /빨강/);
  assert.match(P.caveatText(Object.assign({}, s, { season: 2016 }), null, false), /2016년은 공 추적이 절반쯤/);
});

test('구종 묶음은 구종 집계까지 와야 그립니다', () => {
  const st = Object.assign(P.parseState('?tab=pit&group=pitch'), { season: 2024 });
  assert.equal(P.dataReady(st, { season: { 2024: {} }, arsenal: {} }), false);
  assert.equal(P.dataReady(st, { season: { 2024: {} }, arsenal: { 2024: {} } }), true);
});

test('팀 로고 코드: 지금 구단과 옛 이름', () => {
  assert.equal(P.TEAM_LOGO['두산'], 'OB');
  assert.equal(P.TEAM_LOGO['넥센'], 'WO');
  assert.equal(P.TEAM_LOGO['SK'], 'SK');
});
