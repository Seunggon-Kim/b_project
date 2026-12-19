// 선수 통계 투구 탭 '구종' 묶음의 순수 함수입니다(2026-12-19).
// 화면 스크립트(UMD)를 vm 으로 불러 시험합니다(dataops_model.test.js 와 같은 방식).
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
const ctx = load('dashboard_js/js/stats/columns.js', 'dashboard_js/js/stats/metrics.js', 'dashboard_js/js/stats/data.js');
const C = ctx.TeamStats.columns;
const M = ctx.TeamStats.metrics;
const D = ctx.TeamStats.data;

const COLS = ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'pfx_x_cm', 'pfx_z_cm', 'vaa', 'rel_x_cm', 'rel_z_cm'];
// 곽빈 2024(빅쿼리 사본 검산값)와 공 수가 적은 투수 하나입니다.
const ARS = {
  cols: COLS,
  rows: [
    ['68220', 'FF', 1230, 1230, 148.416, -15.053, 25.262, -4.834, -36.761, 180.447],
    ['68220', 'SL', 688, 687, 134.429, -0.391, 6.611, -7.245, -41.004, 180.725],
    ['68220', 'CU', 521, 521, 119.223, 16.113, -19.367, -10.586, -34.066, 192.583],
    ['68220', 'CH', 425, 425, 129.064, -22.553, 14.527, -7.575, -36.58, 182.894],
    [12345, 'FF', 30, 30, 140.0, -10.0, 20.0, -5.5, -30.0, 170.0],
    [12345, 'SI', 70, 70, 138.0, -30.0, 10.0, -6.0, -32.0, 168.0],
  ],
};

function tbl() {
  return {
    rows: [{ id: '68220', name: '곽빈' }, { id: '12345', name: '가' }, { id: '99999', name: '없음' }],
    league: { name: '리그 평균', isLeague: true },
  };
}

test('구종 칸 목록: 요약, 포심·싱커는 VAA 있음, 그 밖은 없음', () => {
  assert.deepEqual([...C.pitchKeys('')], ['ff_pct', 'si_pct', 'fc_pct', 'sl_pct', 'cu_pct', 'ch_pct', 'fs_pct',
    'ff_kmh', 'ff_ivb', 'ff_vaa', 'rel_z', 'rel_x']);
  assert.deepEqual([...C.pitchKeys('FF')], ['pt_n', 'pt_pct', 'pt_kmh', 'pt_ivb', 'pt_hb', 'pt_vaa', 'pt_rel_z', 'pt_rel_x']);
  assert.ok(C.pitchKeys('SI').includes('pt_vaa'));
  assert.ok(!C.pitchKeys('SL').includes('pt_vaa'));
  for (const k of [...C.pitchKeys(''), ...C.pitchKeys('FF')]) assert.ok(C.pdef('pit', k), k);
  // 사용자 지정 고르기 목록(PORDER)에는 넣지 않습니다.
  assert.ok(!C.PORDER.pit.includes('ff_pct'));
  assert.equal(C.pdef('bat', 'ff_pct'), null);
});

test('요약: 구사율은 그 투수의 모든 공 대비, 포심 값은 그대로', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, '');
  const g = t.rows[0];
  assert.equal(g.ff_pct.toFixed(1), '42.9');
  assert.equal(g.sl_pct.toFixed(1), '24.0');
  assert.equal(g.si_pct, 0);
  assert.equal(g.ff_kmh.toFixed(1), '148.4');
  assert.equal(g.ff_ivb.toFixed(1), '25.3');
  assert.equal(g.ff_vaa.toFixed(2), '-4.83');
});

test('50구 미만이면 구속·무브먼트·VAA·릴리스는 비우고 구사율은 둡니다', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, '');
  const r = t.rows[1];
  assert.equal(r.ff_pct, 30);
  assert.equal(r.ff_kmh, null);
  assert.equal(r.ff_vaa, null);
  // 릴리스 요약은 구종마다가 아니라 모든 구종을 합쳐 50구를 봅니다(여기서는 100구).
  assert.equal(r.rel_z.toFixed(1), ((170 * 30 + 168 * 70) / 100).toFixed(1));
});

test('릴리스 요약은 구종의 추적된 공 수(n_trk) 가중 평균', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, '');
  const want = (180.447 * 1230 + 180.725 * 687 + 192.583 * 521 + 182.894 * 425) / (1230 + 687 + 521 + 425);
  assert.equal(t.rows[0].rel_z.toFixed(3), want.toFixed(3));
});

test('구종을 고르면 pt_ 칸이 그 구종 값입니다', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, 'SL');
  const g = t.rows[0];
  assert.equal(g.pt_n, 688);
  assert.equal(g.pt_pct.toFixed(1), '24.0');
  assert.equal(g.pt_kmh.toFixed(1), '134.4');
  assert.equal(g.pt_hb.toFixed(1), '-0.4');
  // 슬라이더는 VAA 를 보이지 않습니다.
  assert.equal(g.pt_vaa, null);
  M.attachArsenal(t, ARS, 'SI');
  assert.equal(t.rows[1].pt_vaa, -6);
  assert.equal(t.rows[0].pt_n, null);
});

test('집계가 없는 투수는 모두 비웁니다', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, '');
  const r = t.rows[2];
  for (const k of C.pitchKeys('')) assert.equal(r[k], null, k);
});

test('리그 평균 줄: 구종별 공 수 가중 평균', () => {
  const t = tbl();
  M.attachArsenal(t, ARS, '');
  const ffAll = (148.416 * 1230 + 140.0 * 30) / 1260;
  assert.equal(t.league.ff_kmh.toFixed(3), ffAll.toFixed(3));
  const total = 1230 + 688 + 521 + 425 + 30 + 70;
  assert.equal(t.league.ff_pct.toFixed(3), (100 * 1260 / total).toFixed(3));
});

test('loadArsenal 은 빈 시즌을 오류로 보지 않습니다', async () => {
  const fake = (body) => async () => ({ ok: true, status: 200, json: async () => body });
  const ok = await D.loadArsenal('https://x', 2015, { fetch: fake({ season: 2015, cols: COLS, rows: [] }) });
  assert.equal(ok.errors.length, 0);
  assert.equal(ok.arsenal.rows.length, 0);
  const bad = await D.loadArsenal('https://x', 2015, { fetch: async () => ({ ok: false, status: 503 }) });
  assert.equal(bad.errors.length, 1);
  assert.equal(bad.errors[0].what, '구종 집계');
});

// --- 페이지 상태(주소·칸·안내) ---
const pctx = load('dashboard_js/js/stats/columns.js', 'dashboard_js/js/player-stats/page.js');
const P = pctx.TeamStats.playerPage;

test('주소: 구종 묶음은 투구 탭에서만, pt 는 구종 묶음에서만 남습니다', () => {
  const s = P.parseState('?tab=pit&group=pitch&pt=SL&season=2024&sort=pt_kmh&dir=desc');
  assert.equal(s.group, 'pitch');
  assert.equal(s.pt, 'SL');
  assert.equal(s.sort, 'pt_kmh');
  assert.match(P.toSearch(s), /group=pitch&pt=SL/);
  assert.equal(P.parseState('?tab=bat&group=pitch').group, 'dash');
  assert.equal(P.parseState('?tab=pit&group=adv&pt=SL').pt, '');
  assert.equal(P.parseState('?tab=pit&group=pitch&pt=XX').pt, '');
  assert.doesNotMatch(P.toSearch(P.parseState('?tab=pit&group=pitch')), /pt=/);
});

test('칸·정렬: 요약은 포심 구속, 구종을 고르면 그 구종 구속 순', () => {
  const sum = [...P.visibleKeys('pit', 'pitch', 2024, null, '')];
  assert.deepEqual(sum, [...pctx.TeamStats.columns.pitchKeys('')]);
  assert.equal(P.defaultSort('pit', 'pitch', sum, null).key, 'ff_kmh');
  const sl = [...P.visibleKeys('pit', 'pitch', 2024, null, 'SL')];
  assert.equal(P.defaultSort('pit', 'pitch', sl, null).key, 'pt_kmh');
});

test('안내: 구종 묶음 주의, 2016 은 절반 추적, 2015 이전은 없음', () => {
  const st = (season) => Object.assign(P.parseState('?tab=pit&group=pitch&min=all'), { season });
  assert.match(P.caveatText(st(2024), null, false), /50ft/);
  assert.match(P.caveatText(st(2016), null, false), /2016년은 공 추적이 절반쯤/);
  assert.match(P.caveatText(st(2015), null, false), /2016년부터 있습니다/);
  assert.doesNotMatch(P.caveatText(Object.assign(P.parseState('?tab=pit&group=adv'), { season: 2024 }), null, false), /50ft/);
});

test('구종 묶음은 구종 집계까지 와야 그립니다', () => {
  const st = Object.assign(P.parseState('?tab=pit&group=pitch'), { season: 2024 });
  assert.equal(P.dataReady(st, { season: { 2024: {} }, arsenal: {} }), false);
  assert.equal(P.dataReady(st, { season: { 2024: {} }, arsenal: { 2024: {} } }), true);
  const adv = Object.assign(P.parseState('?tab=pit&group=adv'), { season: 2024 });
  assert.equal(P.dataReady(adv, { season: { 2024: {} }, arsenal: {} }), true);
});
