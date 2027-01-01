// 선수 분석 '궤적' 카드(2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../dashboard_js/js/stats/arsenal.js';
import '../dashboard_js/js/stats/tunnel.js';
import '../dashboard_js/js/player-analytics/scene.js';
import '../dashboard_js/js/player-analytics/tunnel.js';

const PA = globalThis.PlayerAnalytics.tunnel, S = globalThis.PlayerAnalytics.scene, TS = globalThis.TeamStats;
const path = (dx) => JSON.stringify(Array.from({ length: 21 }, (_, i) => [dx * i, 16.76 - i * 0.8165, 180 - i * 5]));
const type = (side, code, n, fl) => [2026, side, code, n, 500, 145, fl, 255, 49, 102, 100, 30, 90, 18, '[1,6.5,120]', path(code === 'FF' ? 0 : 2)];
const answer = () => ({
  types: { cols: ['season', 'side', 'pitch_code', 'n', 'n_side', 'speed', 'fly_ms', 'tc_ms', 'zone_bot_cm', 'zone_top_cm', 'o_n', 'o_sw', 'sw', 'wh', 'dec_pos', 'path'],
    rows: [type('L', 'FF', 300, 422), type('R', 'FF', 300, 422), type('R', 'SL', 150, 462), type('R', 'CU', 60, 500)] },
  pairs: { cols: ['season', 'side', 'code_a', 'code_b', 'n_a', 'n_b', 'err', 'gap_dec_cm', 'gap_home_cm', 'late_ms'],
    rows: [[2026, 'R', 'FF', 'SL', 300, 150, 47.6, 4.6, 32.9, 40]] },
  league: { pairs: [[2026, 'FF', 'SL', 31.1]], types: [[2026, 'FF', 200, 50, 100, 15]] },
});

test('궤적 카드: 응답을 시즌·손으로 묶고 표와 문장을 만듭니다', () => {
  const d = PA.parse(answer());
  assert.deepEqual(PA.seasons(d), [2026]);
  const v = d[2026].R;
  assert.deepEqual(v.types.map((t) => t.k), ['FF', 'SL', 'CU']);
  assert.equal(v.types[0].lgChase, 25);
  const h = PA.bodyHtml(v, null);
  const box = (x) => x.slice(x.indexOf('<div class="pa-tn-sel"'), x.indexOf('</dl>')).replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
  assert.equal(box(h), '|비교 구종|포심 vs| |슬라이더|95%|투구 수|300구 vs 150구|리그 평균 겹침|62%|결정 시점 간격|5cm|홈 간격|33cm|');   // 비교가 하나뿐일 때
  const more = { ...v, pairs: v.pairs.concat({ a: 'FF', b: 'CU', na: 300, nb: 60, e: 24, dec: 9, home: 40 }) };
  assert.match(box(PA.matrixHtml(more, null)), /^\|가장 많이 겹치는 두 구종\|포심 vs\| \|슬라이더\|95%/);
  assert.equal(box(PA.matrixHtml(more, more.pairs[1])), '|고른 두 구종|포심 vs| |커브|24%|투구 수|300구 vs 60구|결정 시점 간격|9cm|홈 간격|40cm|');   // 리그 평균이 없으면 뺌
  // 색칠한 칸을 모두 더한 높이와 상자 높이가 같습니다(칸 사이 2px).
  for (const n of [1, 2, 3, 4, 5, 6]) { const [all, one] = PA.mxSize(n); assert.ok(Math.abs(one * n + 2 * (n - 1) - all) < 1e-9 && one >= 36 && all >= 150, n + ':' + all + ',' + one); }
  assert.match(h, /100%에 가까울수록 구분하기 어렵고/);
  assert.match(h, /aria-label="포심 300구 vs 슬라이더 150구, 궤적 겹침 95%"/);
  assert.ok(!/오답률|헷갈리는/.test(h));
  // 100%에서 잘린 비교끼리도 원래 값이 큰 순서를 지킵니다.
  const tie = answer(); tie.pairs.rows = [[2026, 'R', 'FF', 'SL', 300, 150, 50.2, 1, 5, 40], [2026, 'R', 'FF', 'CU', 300, 60, 51.4, 1, 5, 80]];
  assert.deepEqual(PA.parse(tie)[2026].R.pairs.map((q) => [q.b, q.e]), [['CU', 100], ['SL', 100]]);
  assert.match(h, /커브는 투구 수가 적어 뺐습니다/);
  assert.match(PA.matrixHtml({ ...v, types: v.types.map((t) => (t.k === 'CU' ? { ...t, k: 'CH' } : t)) }, null), /체인지업은 투구 수가 적어 뺐습니다/);
  assert.match(h, /투구 스타일을 보는 값이라 높다고 해서 성적이 좋은 것은 아닙니다/);
  assert.match(h, /<td>기준<\/td>[\s\S]*<td>0\.040초<\/td>/);
  assert.ok(!/NaN|undefined|null/.test(h));
  // 비교할 구종이 없는 손도 그려집니다.
  assert.match(PA.bodyHtml(d[2026].L, null), /비교할 만큼 던진 구종이 두 개가 안 됩니다/);
  assert.deepEqual(PA.seasons(PA.parse(null)), []);
});

test('재생: 결정 시점에서 정확히 멈췄다가 끝까지 가고 처음으로 돌아옵니다', () => {
  let s = { t: 0, hold: 0, end: null }, seen = 0, ms = 0;
  for (let i = 0; i < 2000 && s; i += 1) { s = PA.advance(s, 16, 255, 500); ms += 16; if (s && s.t === 255) seen += 16; }
  assert.equal(s, null);
  assert.ok(seen >= PA.HOLD_MS && seen < PA.HOLD_MS + 50, String(seen));
  assert.ok(ms > 500 * PA.SLOW + PA.HOLD_MS && ms < 500 * PA.SLOW + PA.HOLD_MS + PA.END_MS + 100, String(ms));
  assert.deepEqual(PA.advance({ t: 255, hold: 0, end: null }, 7, 255, 500), { t: 256, hold: 0, end: null });   // 결정 시점에 세웠다가 이어 가면 다시 멈추지 않음
  const t = { fl: 400, path: JSON.parse(path(2)) };
  assert.deepEqual(PA.part(t, 0).now, t.path[0]);
  assert.deepEqual(PA.part(t, 999).now, t.path[20]);
  assert.equal(PA.part(t, 210).now[0], 21);
});

test('원근 그림: 타자 눈은 계산(pitch_tunnel_calc.py)과 같고, 좌타와 우타가 거울처럼 맞습니다', () => {
  const py = readFileSync(new URL('../data_collection/pitch_tunnel_calc.py', import.meta.url), 'utf8');
  const eye = py.match(/EYE_X, EYE_Y, EYE_Z = ([\d.]+), ([\d.]+), ([\d.]+)/).slice(1).map((v) => Number(v) * 30.48);
  [S.EYE.x, S.EYE.y, S.EYE.z].forEach((v, i) => assert.ok(Math.abs(v - eye[i]) < 0.1));
  const R = S.cameraOf('batter', 'R', 760, 440), L = S.cameraOf('batter', 'L', 760, 440);
  assert.deepEqual(R.at([0, 900, 40]).slice(0, 2).map(Math.round), [380, 220]);   // 보는 곳이 그림 가운데
  const a = R.at([30, 700, 100]), b = L.at([-30, 700, 100]);
  assert.ok(Math.abs(a[0] - 380 + (b[0] - 380)) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6);
  assert.ok(R.at([0, 700, 100])[2] > 2 * R.at([0, 1600, 100])[2]);                  // 가까울수록 크게
  assert.ok(R.at([50, 900, 40])[0] > 380 && R.at([0, 900, 90])[1] < 220);           // 1루 쪽이 오른쪽, 높은 곳이 위
  assert.equal(S.ball(R, [0, 20, 90], '#000', 1), '');                               // 눈 뒤로 지나간 공은 그리지 않음
});

test('야구장: 멀리 있는 것일수록 위에 있고, 폭과 손이 달라도 빠진 값 없이 그려집니다', () => {
  for (const [eye, side] of [['batter', 'R'], ['batter', 'L'], ['catcher', 'R']]) for (const W of [PA.WIDE, 400]) {
    const cam = S.cameraOf(eye, side, W, 440), y = (q) => cam.at(q)[1], h = S.field(cam);
    const rows = [[0, 1844, 25], [0, 3879, 0], [0, 12200, 0], [0, 12200, 400], [0, 14150, 900]].map(y);   // 투수판, 2루, 담장 아래, 담장 위, 관중석 끝
    rows.forEach((v, i) => assert.ok(v > 0 && v < 440 && (i === 0 || v < rows[i - 1]), eye + W + ':' + rows));
    assert.ok(!/NaN|undefined|null|Infinity/.test(h));
    for (const c of ['sky', 'grass', 'dirt', 'chalk', 'wall', 'seat', 'eye', 'board', 'fan0']) assert.ok(h.includes('pa-sc-' + c), c);
    assert.equal(S.field(S.cameraOf(eye, side, W, 440)), h);
  }
});

test('궤적의 한 점은 가속도가 일정한 공의 위치와 같습니다', () => {
  const at = (w) => [3 + 10 * w - 4 * w * w, 16 - 17 * w + w * w, 180 + 20 * w - 120 * w * w];
  const p = Array.from({ length: 21 }, (_, i) => at(i / 20));
  for (const w of [0, 0.13, 0.5, 0.77, 1]) S.point(p, w).forEach((v, i) => assert.ok(Math.abs(v - at(w)[i] * (i === 1 ? 100 : 1)) < 1e-9));
});

test('타자 시점이 처음 화면이고, 세 시점이 모두 그려집니다', () => {
  const v = PA.parse(answer())[2026].R, on = () => 1, h = PA.bodyHtml(v, null);
  assert.match(h, /data-eye="batter" aria-pressed="true">타자 시점/);
  assert.match(h, /data-eye="catcher" aria-pressed="false">포수 시점/);
  const order = ['pa-tn-front', 'pa-tn-leg', 'pa-tn-mxbox', 'pa-tn-res'].map((c) => h.indexOf(c));   // 그림, 범례, 궤적 겹침 표, 결과 표 순서
  assert.ok(order.every((n, i) => n > 0 && (i === 0 || n > order[i - 1])), String(order));
  // 조작부: 시점 탭은 그림 위, 재생은 그림 바로 아래(휴대폰은 야구장 그림과 확대 그림 사이)입니다.
  for (const eye of ['batter', 'catcher', 'side']) for (const W of [PA.WIDE, 400]) {
    const b = PA.bodyHtml(v, null, eye, W), at = ['pa-tn-eye', 'pa-tn-front', 'pa-tn-dock', 'pa-tn-near', 'pa-tn-leg'].map((c) => b.indexOf(c));
    assert.ok(at.every((n, i) => n > 0 && (i === 0 || n > at[i - 1])), eye + W + ':' + at);
    assert.equal(b.includes('pa-tn-below'), eye !== 'side' && W === 400);
    assert.match(b, /id="pa-tn-play" aria-label="재생"/);
    assert.match(b, /<button type="button" id="pa-tn-stop"[^>]*aria-pressed="false">결정 시점</);
    assert.match(b, /type="range" id="pa-tn-time" min="0" max="500"/);
    assert.match(b, /--d:0\.5100/);                      // 결정 시점 표시 자리 = 255 / 500
    assert.match(b, /id="pa-tn-now">0\.000초</);
    assert.ok(!/재생을 누르면|>결정 시점에서 멈춤</.test(b));
  }
  assert.deepEqual([PA.clock(null), PA.clock(255.4), PA.clock(500)], ['0.000초', '0.255초', '0.500초']);
  assert.deepEqual([PA.atStop(null, 255), PA.atStop(255, 255), PA.atStop(200, 255)], [false, true, false]);
  const notes = h.slice(h.indexOf('<ul class="pa-tn-notes">'));
  assert.equal((notes.match(/<li>/g) || []).length, 11);
  assert.ok(notes.includes(`<li>${TS.tunnel.TERM}</li>`) && notes.includes(`<li>${TS.tunnel.CUTOFF}(포심이 적으면`), '용어 설명과 결정 시점의 근거 링크');
  assert.ok(notes.includes(`<li>${TS.tunnel.WHAT}</li>`) && notes.includes('홈 간격이 작으면 비슷한 공일 뿐입니다'), '궤적 겹침의 뜻');
  assert.match(PA.bodyHtml(v, null, 'side'), /aria-label="옆에서 본 평균 궤적"/);
  assert.notEqual(PA.sceneSvg('batter', v, on, 100, 760), PA.sceneSvg('batter', v, on, 200, 760));
  for (const eye of ['batter', 'catcher']) for (const ms of [null, 0, 100, 999]) assert.ok(!/NaN|undefined|null|Infinity/.test(PA.sceneSvg(eye, v, on, ms, 400)));
});

test('결정 시점 확대 그림: 기준 구종과의 간격과 앞뒤 거리를 적고, 비교를 고르면 두 구종만 보입니다', () => {
  const v = PA.parse(answer())[2026].R;
  v.types.forEach((t, i) => { t.c = [[1, 6.5, 120], [4, 7.2, 124], [-8, 8.4, 150]][i]; });
  const all = PA.closeup(v, PA.onOf(null), 0, 0), two = PA.closeup(v, PA.onOf(v.pairs[0]), 0, 0);
  assert.match(all, /포심<\/tspan><tspan dx="8">기준/);
  assert.match(all, /슬라이더<\/tspan><tspan dx="8">5cm, 0\.7m 뒤/);     // 표에 쓰는 값(4.6)을 그대로 씀
  assert.match(all, /커브<\/tspan><tspan dx="8">31cm, 1\.9m 뒤/);        // 표에 없는 비교는 위치로 계산
  assert.ok(!two.includes('커브') && (two.match(/pa-tn-dot/g) || []).length === 2);
  assert.match(all, /숫자는 포심과의 간격/);
  assert.match(PA.closeup(v, (k) => (k === 'FF' ? 0.13 : 1), 0, 0), /숫자는 슬라이더와의 간격/);
  const L = PA.spread([{ y: 95 }, { y: 96 }, { y: 97 }, { y: 98 }], 20, 30, 100).map((l) => l.y);
  assert.ok(L.every((y, i) => y >= 30 && y <= 100 && (i === 0 || y - L[i - 1] >= 20)), String(L));   // 끝에 몰려도 겹치지 않음
  const r = (h) => Number(h.match(/ r="([\d.]+)"/)[1]);
  assert.ok(r(two) > r(all));
  assert.equal((PA.sceneSvg('batter', v, () => 1, null, PA.WIDE).match(/<svg/g) || []).length, 1);
  assert.equal((PA.sceneSvg('batter', v, () => 1, null, 400).match(/<svg/g) || []).length, 1);   // 좁은 화면의 확대 그림은 조작부 아래에 따로
  assert.match(PA.nearSvg('batter', v, () => 1, 400), /결정 시점의 공 위치\(정면\)/);
  assert.equal(PA.nearSvg('batter', v, () => 1, PA.WIDE) + PA.nearSvg('side', v, () => 1, 400), '');
});

test('존별 성적 카드에 탭으로 들어 있고, 탭 순서는 궤적이 먼저입니다', () => {
  const page = readFileSync(new URL('../dashboard_js/pages/player-analytics.html', import.meta.url), 'utf8');
  const card = page.slice(page.indexOf('id="pa-zc-card"'), page.indexOf('id="pa-fc-card"'));
  const tab = (t) => card.indexOf(`role="tab" data-tab="${t}"`);
  assert.ok(tab('tn') > 0 && tab('tn') < tab('zc'));
  assert.match(card, /id="pa-tn-content"/);
  assert.ok(page.indexOf('player-analytics/scene.js') < page.indexOf('player-analytics/tunnel.js') && page.includes('player-analytics/scene.js'));
  assert.ok(!page.includes('pa-tn-section'));
});

test('궤적이 있는 투수도 카드는 닫힌 채로 시작합니다', () => {
  const page = readFileSync(new URL('../dashboard_js/pages/player-analytics.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../dashboard_js/css/player-analytics.css', import.meta.url), 'utf8');
  const at = page.indexOf('async function setupTunnelCard('), setup = page.slice(at, page.indexOf('// ---- 퓨처스', at));
  assert.ok(at > 0 && !setup.includes('showZoneTab('));   // showZoneTab 은 카드를 엽니다
  assert.match(setup, /switchZoneCard\(seeing\)/);         // 먼저 켜 둔 때만 열린 채로 둡니다
  assert.ok(!/data-tab[^{]*#pa-zc-switch[^{]*\{ display: none/.test(css));   // 스위치를 감추지 않습니다
});
