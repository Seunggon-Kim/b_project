// 아티클 '피치 터널링, 타자에게 얼마나 통할까'입니다(2026-12-31).
// 글에 적은 숫자와 주장은 dashboard_js/data/tunnel_article.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['stats/arsenal', 'stats/tunnel', 'player-analytics/scene', 'player-analytics/tunnel', 'article/tunneling']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}.js`, 'utf8'), ctx);
}
const A = ctx.TunnelingArticle, D = JSON.parse(readFileSync('dashboard_js/data/tunnel_article.json', 'utf8'));
const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const view = html.slice(html.indexOf('<section id="view-tunneling"')).split('</section>')[0];
const ov = ctx.TeamStats.tunnel.overlap;
const strip = (s) => s.replace(/<[^>]+>/g, '');

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = A.facts(D), marked = [...view.matchAll(/<span data-fact="([\w.]+)">([^<]*)<\/span>/g)];
  assert.ok(marked.length >= 24);
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  // 표시하지 않은 소수는 정의와 가정(결정 시점, 공 지름, 눈의 오차)뿐입니다.
  const rest = strip(view.replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '')).match(/\d+\.\d+/g);
  assert.deepEqual([...new Set(rest)].sort(), ['0.150', '0.167', '0.3', '7.3']);
  assert.ok(view.includes(`투수 ${D.next.pitchers}명, ${D.next.rows.length}쌍`));
});

test('글의 주장이 계산 값과 맞습니다', () => {
  const [a, b] = D.pitchers.map((p) => A.viewOf(p).pairs[0]), top = D.league.reduce((m, r) => (r[2] > m[2] ? r : m));
  const [p, q] = D.pitchers.map(A.fourSeam);
  assert.ok(Math.abs(p.speed - q.speed) < 2 && Math.abs(p.z - q.z) < 6 && Math.abs(p.x - q.x) < 9, '포심 구속과 공을 놓는 위치가 비슷한 두 투수입니다');
  assert.ok(a.dec < 7.3 && b.dec > 3 * a.dec && Math.abs(a.home - b.home) < Math.abs(a.dec - b.dec) / 3, '홈 간격의 차이는 결정 시점보다 훨씬 작습니다');
  assert.ok(a.home > 3 * a.dec && b.home - b.dec < 3, '앞 투수는 결정 시점 뒤에, 뒤 투수는 그 전에 벌어집니다');
  assert.ok(a.e > ov(D.rhb_slider) && b.e < ov(D.rhb_slider), '리그 평균의 위아래');
  assert.ok(Math.min(a.na, a.nb, b.na, b.nb) >= 150, '구종마다 150구 이상');
  assert.equal(top[0], 'SI', '싱커가 포심과 가장 많이 겹칩니다');
  assert.ok(Math.abs(D.sinker_speed_gap) < 1 && view.includes('평균 구속 차이도 1km/h가 안 됩니다'), '포심과 싱커의 구속 차이');
  assert.ok(D.chase.diff.every((x, i, v) => !i || x <= v[i - 1]), '가까울수록 유인구 스윙이 많습니다');
  assert.ok(D.chase.lo[0] > 0 && D.chase.zone_lo < 0 && D.chase.zone_hi > 0, '유인구는 차이가 있고 존 안은 뚜렷하지 않습니다');
  assert.ok(D.next.whiff_ci[0] > 0 && D.next.no_speed_ci[0] < 0 && D.next.no_speed_ci[1] > 0, '구속을 빼면 0이 구간에 듭니다');
  assert.equal(D.next.r2_before, D.next.r2_after);
  assert.equal(D.chase.n.reduce((x, y) => x + y, 0), D.chase.total);
});

test('궤적 겹침: 글과 그림이 선수 통계·선수 분석과 같은 함수로 바꾼 값을 씁니다', () => {
  assert.ok(html.indexOf('js/stats/tunnel.js') > 0 && html.indexOf('js/stats/tunnel.js') < html.indexOf('js/article/tunneling.js'));
  assert.match(view, /완전히 겹치면 100%, 전혀 겹치지 않으면 0%/);
  assert.ok(!/오답률|동전/.test(strip(view)));
  D.pitchers.forEach((p) => { const i = p.pairs.cols.indexOf('err'), v = ov(p.pairs.rows[0][i]); assert.ok(A.pitcherHtml(p).includes(`궤적 겹침 ${v.toFixed(1)}%`), p.name); });
  for (const W of [760, 340]) { const s = A.leagueSvg(D.league, W); for (const r of D.league) assert.ok(s.includes(`궤적 겹침 ${ov(r[2]).toFixed(1)}%`) && s.includes(`${ov(r[2]).toFixed(1)}%</text>`), r[0]); }
  // 이듬해와 견준 값은 궤적 겹침이 아니므로 그 절에서는 이 말을 쓰지 않습니다.
  const next = view.slice(view.indexOf('<h2>터널링만으로 성적을'), view.indexOf('<h2>읽을 때'));
  assert.ok(next.length > 500 && !next.includes('겹침'));
});

test('점 그림의 상관계수는 점에서 다시 계산한 값과 같고, 점은 모두 축 안에 있습니다', () => {
  const r = D.next.rows, s = (i, j) => r.reduce((v, x) => v + x[i] * x[j], 0);
  assert.equal((s(2, 3) / Math.sqrt(s(2, 2) * s(3, 3))).toFixed(2), D.next.whiff.toFixed(2));
  for (const x of r) assert.ok(x[2] >= A.RANGE.x[0] && x[2] <= A.RANGE.x[1] && x[3] >= A.RANGE.y[0] && x[3] <= A.RANGE.y[1], x.join());
  assert.equal((A.nextSvg(D.next, 760).match(/class="tn-pt"/g) || []).length, r.length);
});

test('공 간격 그림: 두 투수가 같은 비율이고, 그린 거리가 적은 숫자와 맞습니다', () => {
  for (const p of D.pitchers) {
    const v = A.viewOf(p), q = v.pairs[0], c = [...A.gapSvg(v).matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const cm = (i) => Math.hypot(c[i][0] - c[i + 1][0], c[i][1] - c[i + 1][1]) / A.CM;
    assert.ok(Math.abs(cm(0) - q.dec) < 0.15 && Math.abs(cm(2) - q.home) < 0.15, p.name);
    assert.ok(c.every((x) => x[1] > 60 && x[1] < 200), '공이 칸을 벗어나지 않습니다');
  }
});

test('본문은 공백을 넣어 3,000자 이내이고, 쓰지 않기로 한 말이 없습니다', () => {
  const body = view.replace(/<div class="chart-card">[\s\S]*?<div id="[\w-]+" class="[\w-]+"><\/div><\/div>/g, '').replace(/<p class="gl-src">[\s\S]*?<\/p>/, '').replace(/<a class="back-link"[\s\S]*?<\/a>/, '');
  assert.ok(strip(body).replace(/\s+/g, ' ').trim().length <= 3000);
  assert.doesNotMatch(strip(view), /구종 짝|터널링 지표|—|가로 무브먼트|세로 무브먼트/);
});

test('야구장 그림은 공이 지나가는 곳만 잘라 보이고, 두 공이 그 안에 있습니다', () => {
  for (const p of D.pitchers) {
    const h = A.pitcherHtml(p), [x, y, w, k] = h.match(/<svg viewBox="([\d ]+)" class="pa-tn-scene"/)[1].split(' ').map(Number);
    assert.notEqual(k, 440, '궤적 카드의 그림 크기가 바뀌면 자르기도 다시 정합니다');
    const lens = h.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" class="pa-tn-lens"/).slice(1).map(Number);
    assert.ok(lens[0] - lens[2] > x && lens[0] + lens[2] < x + w && lens[1] - lens[2] > y && lens[1] + lens[2] < y + k);
  }
});
