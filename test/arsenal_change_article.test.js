// 아티클 '구종 하나를 바꾸면 다른 구종도 바뀔까'입니다(2026-12-31).
// 글에 적은 숫자와 주장은 dashboard_js/data/arsenal_change_article.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
for (const f of ['stats/arsenal', 'article/arsenal-change']) vm.runInContext(readFileSync(`dashboard_js/js/${f}.js`, 'utf8'), ctx);
const A = ctx.ArsenalChangeArticle, D = JSON.parse(readFileSync('dashboard_js/data/arsenal_change_article.json', 'utf8'));
const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const view = html.slice(html.indexOf('<section id="view-arsenal-change"')).split('</section>')[0];
const strip = (s) => s.replace(/<[^>]+>/g, ''), of = (c) => D.corr.find((r) => r.code === c);

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = A.facts(D), marked = [...view.matchAll(/<span data-fact="([\w.]+)">([^<]*)<\/span>/g)];
  assert.ok(marked.length >= 22);
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  assert.equal(strip(view.replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '')).match(/\d+\.\d+/g), null, '표시하지 않은 소수가 없습니다');
  assert.ok(view.includes(`${D.min_pitches}구 이상`) && view.includes(`${D.seasons[0]}~${D.seasons[1]}년`));
});

test('글의 주장이 계산 값과 맞습니다', () => {
  const near0 = (q) => q.lo < 0 && q.hi > 0, [ch, si, fs, sl, cu] = ['CH', 'SI', 'FS', 'SL', 'CU'].map(of);
  for (const r of [ch, si]) for (const k of ['up', 'side']) assert.ok(r[k].lo > 0.1 && r[k].r > 0.35, `${r.code} ${k}: 포심과 함께 움직입니다`);
  assert.ok(near0(cu.up) && near0(cu.side), '커브는 수직과 수평 모두 0이 구간에 듭니다');
  assert.ok(fs.up.lo > 0 && fs.up.r < 0.3 && near0(fs.side), '스플리터는 수직에서만 약한 관계입니다');
  assert.ok(sl.up.r < 0.2 && sl.side.r > sl.up.r && sl.side.lo > 0, '슬라이더는 수평이 조금 더 뚜렷합니다');
  assert.ok(sl.up.same > 50 && sl.up.same < 55 && ch.up.same > 60);
  assert.ok(Math.min(ch.up.low, ch.up.high, ch.up.trim, ch.up.cross) > 0.3, '포심이 덜 솟는 투수, 더 솟는 투수로 나누거나 크게 바뀐 경우를 빼도 관계가 남습니다');
  assert.ok(Math.abs(D.teammate.r) < 0.1 && D.teammate.n > 300);
  const [ff, c, s] = D.case.types;
  assert.deepEqual([ff.code, c.code, s.code], ['FF', 'CH', 'SL']);
  assert.ok(ff.dz > 0 && ff.dz === c.dz && s.dz < 0 && Math.abs(ff.speed[1] - ff.speed[0]) < 0.3);
  assert.ok(D.case.types.every((t) => Math.min(...t.n) >= D.min_pitches));
});

test('포심이 크게 바뀐 경우와 두 구종의 차이를 적은 글이 계산 값과 맞습니다', () => {
  const { big, counter } = D, [ff, c, s] = D.case.types;
  assert.ok(big.cm === 2 && view.includes('2cm 이상') && big.median <= 1);
  assert.ok(big.CH.lo > 0 && big.CH.same > 85 && big.CH.same < 90, '체인지업은 거의 같은 쪽입니다');
  assert.ok(big.SL.lo < 0 && big.SL.hi > 0, '슬라이더는 95% 구간에 0이 듭니다');
  for (const k of ['CH', 'SL']) {
    const r = D.scatter[k].filter((x) => Math.abs(x[2]) >= big.cm), mean = (f) => r.reduce((a, x) => a + f(x), 0) / r.length;
    assert.equal(r.length, big[k].n);
    assert.ok(Math.abs(mean((x) => Math.abs(x[2])) - big[k].ff) < 0.01 && Math.abs(mean((x) => x[3] * Math.sign(x[2])) - big[k].other) < 0.01, k);
  }
  assert.ok(Math.abs(ff.dz - c.dz) < 0.05 && ff.dz - s.dz > 3);
  const p = D.scatter.CH.find((x) => x[0] === counter.name && x[1] === counter.seasons[0]);
  assert.deepEqual([p[2], p[3]], [counter.FF, counter.CH]);
  assert.ok(counter.FF < 0 && counter.CH > 0 && view.includes(`${counter.team} ${counter.name}는 ${counter.seasons[0]}년과 ${counter.seasons[1]}년`));
});

test('점 그림의 상관계수와 기울기는 점에서 다시 계산한 값과 같고, 점은 모두 축 안에 있습니다', () => {
  for (const c of ['CH', 'SL']) {
    const r = D.scatter[c], q = of(c).up, m = (i) => r.reduce((a, x) => a + x[i], 0) / r.length, mx = m(2), my = m(3);
    const s = (f) => r.reduce((a, x) => a + f(x[2] - mx, x[3] - my), 0), xy = s((x, y) => x * y), xx = s((x) => x * x), yy = s((x, y) => y * y);
    assert.equal(r.length, q.n);
    assert.ok(Math.abs(xy / Math.sqrt(xx * yy) - q.r) < 0.002 && Math.abs(xy / xx - q.slope) < 0.005, c);
    assert.ok(r.every((x) => Math.abs(x[2]) < A.LIM && Math.abs(x[3]) < A.LIM));
    for (const W of [360, 280]) assert.equal((A.scatterSvg(D, c, W).match(/class="tn-pt"/g) || []).length, r.length);
  }
});

test('상관계수 그림: 95% 구간이 축 안에 있고 다섯 구종의 두 값을 모두 그립니다', () => {
  for (const r of D.corr) for (const k of ['up', 'side']) assert.ok(r[k].lo >= A.RANGE[0] && r[k].hi <= A.RANGE[1] && r[k].lo < r[k].r && r[k].r < r[k].hi, r.code);
  for (const W of [760, 300]) assert.equal((A.corrSvg(D, W).match(/class="mc-dot/g) || []).length, 10);
});

test('선수 그림: 화살표의 끝이 적은 변화와 맞고 그림 안에 있습니다', () => {
  for (const W of [760, 300]) {
    const s = A.caseSvg(D.case, W), [, , w, h] = s.match(/viewBox="([\d ]+)"/)[1].split(' ').map(Number);
    const from = [...s.matchAll(/class="mc-from" cx="([\d.]+)" cy="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const tip = [...s.matchAll(/class="mc-head" d="M([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const k = (from[1][0] - from[0][0]) / (D.case.types[1].x - D.case.types[0].x);
    D.case.types.forEach((t, i) => {
      assert.ok(Math.abs((from[i][1] - tip[i][1]) / k - t.dz) < 0.05 && Math.abs((tip[i][0] - from[i][0]) / k - t.dx) < 0.05, t.code);
      assert.ok(tip[i][0] > 0 && tip[i][0] < w && tip[i][1] > 26 && tip[i][1] < h - 44);
    });
  }
});

test('목록 카드, 주소, 화면 구역이 이어져 있습니다', () => {
  assert.match(html, /<a class="article-card" href="#arsenal-change">/);
  assert.match(html, /const ARTICLE_IDS = \[[^\]]*'arsenal-change'/);
  assert.match(html, /'arsenal-change': 'view-arsenal-change'/);
  assert.match(html, /id === 'arsenal-change'\) window\.ArsenalChangeArticle\.open\(\)/);
  assert.ok(html.indexOf('js/stats/arsenal.js') < html.indexOf('js/article/arsenal-change.js'));
  assert.ok(existsSync('dashboard_js/assets/article/thumb_arsenal_change.svg'));
});

test('본문은 공백을 넣어 3,000자 이내이고, 쓰지 않기로 한 말이 없습니다', () => {
  const body = view.replace(/<div class="chart-card">[\s\S]*?<div id="[\w-]+" class="[\w-]+"><\/div><\/div>/g, '').replace(/<p class="gl-src">[\s\S]*?<\/p>/, '').replace(/<a class="back-link"[\s\S]*?<\/a>/, '');
  const n = strip(body).replace(/\s+/g, ' ').trim().length;
  assert.ok(n <= 3000, `${n}자`);
  assert.doesNotMatch(strip(view), /—|가로 무브먼트|세로 무브먼트|직구|투심|포크/);
});
