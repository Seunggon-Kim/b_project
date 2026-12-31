// 선수 통계 투구 > 구종 > '구종 구분' 보기(2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import '../dashboard_js/js/stats/columns.js';
import '../dashboard_js/js/stats/data.js';
import '../dashboard_js/js/stats/arsenal.js';
import '../dashboard_js/js/stats/tunnel.js';
import '../dashboard_js/js/player-stats/page.js';

const TS = globalThis.TeamStats;
const cols = ['pitcher_ID', 'side', 'code_a', 'code_b', 'n_a', 'n_b', 'err', 'gap_dec_cm', 'gap_home_cm', 'late_ms'];
// err 는 포심·슬라이더 16줄(1번 47.6, 나머지 30)과 포심·커브 1줄입니다.
const data = { cols, rows: [[1, 'R', 'FF', 'SL', 300, 150, 47.6, 4.6, 32.9, 40]] };
for (let i = 2; i <= 16; i += 1) data.rows.push([i, i % 2 ? 'R' : 'L', 'FF', 'SL', 200, i === 3 ? 80 : 120, 30, 5, 30, 40]);
data.rows.push([2, 'R', 'FF', 'CU', 200, 200, 12, 9, 40, 80]);

test('구종 구분 줄: 손·비교 구종·최소 투구 수로 고르고, 리그 평균은 모든 줄로 냅니다', () => {
  const who = Array.from({ length: 16 }, (_, i) => ({ id: String(i + 1), name: '투수' + (i + 1), team: 'LG' }));
  const rows = TS.tunnel.rows(who, data, { pr: '', vs: 'R', tn: 100 });
  assert.equal(rows.length, 8);                                    // 홀수 8명 − 80구(3번) + 2번의 FF·CU
  const me = rows.find((r) => r.id === '1');
  assert.deepEqual([me.a, me.b, me.na, me.nb, me.tn, me.terr, me.tlate], ['FF', 'SL', 300, 150, 150, 95.2, 40]);
  assert.ok(Math.abs(me.tdiff - (95.2 - 62.2)) < 1e-9 && Math.abs(me.tlg - 62.2) < 1e-9);   // 리그 대비도 두 배입니다
  assert.equal(rows.find((r) => r.b === 'CU').tdiff, null);
  assert.equal(TS.tunnel.rows(who, data, { pr: 'FF-CU', vs: 'R', tn: 100 }).length, 1);
  assert.equal(TS.tunnel.rows(who.slice(1), data, { pr: '', vs: 'R', tn: 60 }).length, 8);
  assert.deepEqual(TS.tunnel.options(TS.tunnel.parse(data)), [['FF-SL', '포심 vs 슬라이더']]);
});

test('궤적 겹침: err 에 2를 곱하고 100에서 자릅니다. 이름과 말풍선도 같은 말을 씁니다', () => {
  assert.deepEqual([0, 9.2, 43.5, 50, 51.3].map(TS.tunnel.overlap), [0, 18.4, 87, 100, 100]);
  const row = TS.tunnel.rows([{ id: '1' }], { cols, rows: [[1, 'R', 'FF', 'SI', 90, 80, 50.8, 2, 9, 3]] }, { pr: '', vs: 'R', tn: 60 })[0];
  assert.equal(row.terr, 100);
  assert.match(TS.tunnel.shade(100), /rgb\(29,78,216\)/);
  const D = ['terr', 'tlg', 'tdiff'].map((k) => TS.columns.pdef('pit', k));
  assert.equal(D[0].label, '궤적 겹침');
  for (const d of D) assert.ok(d.desc.includes('겹') && !/오답률|50%/.test(d.label + d.desc + (d.formula || '')), d.label);
});

test('구종 구분 주소와 칸: 잘못된 값은 기본값, 기본값은 주소에 적지 않습니다', () => {
  const P = TS.playerPage, C = TS.columns;
  const q = '?tab=pit&group=pitch&view=tunnel&pr=FF-SL&vs=L&tn=150&season=2026';
  assert.equal(P.toSearch(P.parseState(q)), q);
  const bad = P.parseState('?tab=pit&group=pitch&view=tunnel&pr=SL-FF&vs=x&tn=7');
  assert.deepEqual([bad.pr, bad.vs, bad.tn], ['', 'R', 100]);
  assert.deepEqual([...C.pitchKeys('tunnel')], ['tn', 'terr', 'tlg', 'tdiff', 'tdec', 'thome', 'tlate']);
  const r = { na: 396, nb: 112, terr: 95.2, tlg: 65.4, tdiff: 29.8, tdec: 4.6, thome: 32.9, tlate: 40 };
  assert.deepEqual(C.pitchKeys('tunnel').map((k) => C.pdef('pit', k).html(r).replace(/<[^>]+>/g, '')), ['396구 vs 112구', '95.2%', '65.4%', '+29.8%p', '4.6cm', '32.9cm', '0.040초']);
  assert.equal(C.pdef('pit', 'tdiff').html({ tdiff: null }), '-');
  // 옅은 칸은 검은 글자, 짙은 칸은 흰 글자입니다.
  assert.match(TS.tunnel.shade(40), /#0f172a/);
  assert.match(TS.tunnel.shade(96), /#fff/);
  assert.equal(P.defaultSort('pit', 'pitch', C.pitchKeys('tunnel'), [r]).key, 'tdiff');
  assert.equal(P.defaultSort('pit', 'pitch', C.pitchKeys('stats'), [{ rv: 1 }]).key, 'rv');
});

test('구종 구분 표 위 안내: 용어와 결정 시점을 설명하고, 순위가 성적이 아니라고 알리고, 다른 보기에서는 숨깁니다', () => {
  assert.match(TS.tunnel.LEAD, /리그 평균보다 많이 겹칩니다\. 성적이 좋다는 뜻은 아닙니다/);
  assert.ok(TS.tunnel.LEAD.startsWith(TS.tunnel.WHAT), '값의 뜻부터 알립니다');
  const page = readFileSync(new URL('../dashboard_js/js/player-stats/page.js', import.meta.url), 'utf8');
  assert.ok(page.includes("isTunnel(st) && y >= TS.tunnel.FIRST_SEASON ? `${TS.tunnel.TERM}<br>${TS.tunnel.CUTOFF}.<br>${TS.tunnel.LEAD}` : ''"));
  // 0.167초의 근거는 터널링 아티클과 같은 글입니다.
  const article = readFileSync(new URL('../dashboard_js/pages/article.html', import.meta.url), 'utf8');
  assert.ok(article.includes(TS.tunnel.CUTOFF.match(/<a .*<\/a>/)[0]));
  assert.ok(TS.tunnel.TERM.includes('href="article#tunneling"') && article.includes("'tunneling': 'view-tunneling'"));
  assert.match(page, /\$\('ts-lead'\)\.hidden = !\(lead \|\|/);
});

test('loadTunnel: 빈 시즌은 오류가 아니고, 실패하면 이름을 붙여 알립니다', async () => {
  const fake = (body) => async () => ({ ok: true, status: 200, json: async () => body });
  assert.deepEqual(await TS.data.loadTunnel('https://x', 2016, { fetch: fake({ season: 2016, cols, rows: [] }) }), { tunnel: { cols, rows: [] }, errors: [] });
  const bad = await TS.data.loadTunnel('https://x', 2026, { fetch: async () => ({ ok: false, status: 503 }) });
  assert.equal(bad.errors[0].what, '구종 구분');
});
