// 아티클 '같은 회전인데 왜 다르게 휠까'입니다(2027-01-02). 글에 적은 숫자와 주장은 dashboard_js/data/ssw_article.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['stats/arsenal', 'article/ssw']) vm.runInContext(readFileSync(`dashboard_js/js/${f}.js`, 'utf8'), ctx);
const A = ctx.SswArticle, D = JSON.parse(readFileSync('dashboard_js/data/ssw_article.json', 'utf8'));
const html = readFileSync('dashboard_js/pages/article.html', 'utf8'), view = html.slice(html.indexOf('<section id="view-ssw"')).split('</section>')[0];
const T = (c) => D.types.find((t) => t.code === c), R = (c) => D.results.find((r) => r.code === c), zero = (q) => q.lo <= 0 && q.hi >= 0, zs = (q) => q.slo <= 0 && q.shi >= 0;

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = A.facts(D), marked = [...view.matchAll(/<span data-fact="([\w.]+)">([^<]*)<\/span>/g)];
  assert.ok(marked.length >= 53);
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  const rest = view.replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]+>/g, '');
  assert.equal(rest.match(/\d+\.\d+/g), null, '표시하지 않은 소수가 없습니다');
  assert.ok(D.first === '2026-03-27' && D.last === '2026-09-20' && Math.floor(D.pitches / 10000) === 65);
});

test('두 싱커는 회전이 비슷하고 실제로 휜 곳만 다릅니다', () => {
  const [a, b] = D.pair;
  assert.ok(a.hand === b.hand && Math.abs(a.rpm - b.rpm) < 10 && Math.abs(a.speed - b.speed) < 1 && Math.abs(a.clock - b.clock) < 3);
  assert.ok(D.pair_d.spin < 4 && D.pair_d.real > 15 && a.arm > a.sarm && a.up < a.sup && a.gb < b.gb);
});

test('두 투수의 그립과 자세를 적은 글이 계산 값과 맞습니다', () => {
  const [a, b] = D.pair, g = D.grip;
  assert.ok(g.two.gap < g.one.gap - 2 && a.gap > g.two.gap + 2 && g.one.n > 900 && g.two.n > 50, '줄었다가 다시 커졌습니다');
  assert.ok(a.mix.FF > a.mix.SI && g.mix25.SI > g.mix25.FF && a.rv < b.rv && a.gb < b.gb && b.mix.SI > 40 && a.angle < b.angle && a.height > b.height);
});

test('구종별 크기와 방향을 적은 글이 계산 값과 맞습니다', () => {
  assert.deepEqual(D.types.map((t) => t.code).filter((c, i) => i < 2 || i === 7), ['SI', 'ST', 'FF']);
  for (const c of ['SI', 'CH', 'FS']) assert.ok(T(c).arm > 3 && T(c).up < -3, `${c}: 암 사이드 아래`);
  assert.ok(T('ST').arm < -3 && T('ST').up > 3 && Math.hypot(T('CU').arm, T('CU').up) < 1);
  assert.ok(D.two.spin * 4 < D.two.real && D.two.near > 90 && Math.min(...Object.values(D.rel.r)) >= 0.8);
});

test('성적과의 관계를 적은 글이 계산 값과 맞습니다', () => {
  assert.ok(R('SI').gb.lo > 0 && R('CH').gb.lo > 0 && R('SL').gb.hi < 0 && R('CU').gb.hi < 0);
  assert.ok(R('ST').whiff.lo > 0 && R('FF').whiff.lo > 0 && R('FC').whiff.hi < 0 && R('SL').whiff.hi < 0 && zero(R('SI').whiff) && zero(R('CH').whiff));
  assert.equal(D.results.length, 7);
  for (const r of D.results) {
    assert.ok(zero(r.rv) && zs(r.rv), `${r.code}: 막은 점수와는 관계가 보이지 않습니다`);
    if (r.code !== 'FF') for (const k of ['gb', 'whiff']) assert.ok(zs(r[k]), `${r.code} ${k}: 움직임을 맞추면 0에 걸칩니다`);
  }
  for (const k of ['gb', 'whiff']) { const q = R('FF')[k]; assert.ok(!zs(q) && q.flo <= 0 && q.fhi >= 0, `포심 ${k}: 팔 각도까지 맞추면 0에 걸칩니다`); }
  const [hi, lo] = D.cutter; assert.ok(hi.rv > lo.rv && hi.lo < lo.hi, '커터 두 묶음의 구간이 겹칩니다');
});

test('그림: 95% 구간이 축 안에 있고 모든 구종을 그립니다', () => {
  for (const r of D.results) for (const k of ['gb', 'whiff', 'rv']) assert.ok(r[k].lo > A.RANGE[0] && r[k].hi < A.RANGE[1]);
  for (const W of [400, 260]) {
    assert.equal((A.corrSvg(D, 'gb', W).match(/class="sw-dot/g) || []).length, 7);
    assert.equal((A.barSvg(D, W).match(/class="sw-bar"/g) || []).length, 8);
    assert.equal((A.waySvg(D, W).match(/class="sw-end"/g) || []).length, 8);
    for (const s of [A.pairSvg(D, W), A.wakeSvg(true, W), A.wakeSvg(false, W), A.waySvg(D, W)]) assert.doesNotMatch(s, /NaN|undefined/);
  }
  assert.equal((A.table(D).match(/<tr>/g) || []).length, 11);
});

test('목록 카드와 글 제목이 같고 파일이 모두 있습니다', () => {
  const title = html.split('<a class="article-card" href="#ssw">')[1].match(/class="ac-title">([^<]+)</)[1];
  assert.ok(view.includes(`<h1>${title}</h1>`));
  for (const f of ['css/article-ssw.css', 'js/article/ssw.js', 'assets/article/thumb_ssw.svg', 'assets/article/ssw_two_seam_grip.jpg']) assert.ok(existsSync(`dashboard_js/${f}`) && html.includes(`../${f}`), f);
  assert.doesNotMatch(view, /[—–]|물론|따라서/);
});
