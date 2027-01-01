// 아티클 '빠른 공을 던지는 투수는 동작이 다를까'입니다(2027-01-01).
// 글에 적은 숫자와 주장은 dashboard_js/data/biomechanics_article.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/article/biomechanics.js', 'utf8'), ctx);
const raw = readFileSync('dashboard_js/data/biomechanics_article.json', 'utf8'), A = ctx.BiomechanicsArticle, D = JSON.parse(raw);
const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const view = html.slice(html.indexOf('<section id="view-biomechanics"')).split('</section>')[0];
const strip = (s) => s.replace(/<[^>]+>/g, '');

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = A.facts(D), marked = [...view.matchAll(/<t?span data-fact="([\w.]+)">([^<]*)<\/t?span>/g)];
  assert.equal(marked.length, 48);
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  const rest = strip(view.replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '')).replaceAll('CC BY-NC-SA 4.0', '').replaceAll('CC Attribution 4.0 International', '');
  assert.equal(rest.match(/\d+\.\d+/g), null, '표시하지 않은 소수가 없습니다');
  assert.ok(view.includes(`투수 ${D.pitchers}명의 패스트볼 ${D.pitches}개`));
});

test('글의 주장이 계산 값과 맞습니다', () => {
  const of = (n) => D.effects.find((e) => e.name === n), cross0 = (q) => q.lo < 0 && q.hi > 0;
  assert.deepEqual(D.effects.filter((e) => e.velo.clear).map((e) => e.name), ['골반과 몸통이 틀어진 각도', '어깨가 젖혀진 최대 각도']);
  assert.ok(D.effects.every((e) => !e.load.clear), '팔꿈치 부담과 뚜렷한 값은 없습니다');
  assert.ok(of('보폭').velo.v > 0 && of('앞무릎이 펴진 각도').velo.v > 0);
  assert.ok(of('앞무릎이 펴진 각도').load.lo > 0 && of('어깨가 젖혀진 최대 각도').load.hi < 0, '두 경향이 보입니다');
  assert.ok(D.low_vs_rest.lo > 0 && cross0(D.fifth_vs_third) && D.groups[2].angle.toFixed(0) === '170');
  assert.equal(D.corr[0].name, '체중');
  for (const [k, n] of [['separation', '골반과 몸통이 틀어진 각도'], ['shoulder', '어깨가 젖혀진 최대 각도']]) assert.ok(D.trimmed[k] > 0 && D.trimmed[k] < of(n).velo.v, '조금 줄었지만 남습니다');
  assert.ok(D.shoulder_load_same_velo_per10.hi < 0 && view.includes('결론에는 넣지 않았습니다'));
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  assert.ok(sum(D.hist.velo.n) === D.pitchers && sum(D.hist.load.n) === D.pitchers && sum(D.levels.map((l) => l.n)) === D.pitchers);
  const mid = D.hist.load.n.filter((_, i) => D.hist.load.edges[i] >= 77 && D.hist.load.edges[i + 1] <= 154);
  assert.ok(sum(mid) >= 95, '대부분 80~150Nm 입니다');
});

test('그림: 값과 95% 구간이 축 안에 있고 모두 그립니다', () => {
  for (const k of ['velo', 'load']) for (const e of D.effects) assert.ok(e[k].lo >= A.AXIS[k][0] && e[k].hi <= A.AXIS[k][1] && e[k].lo < e[k].v && e[k].v < e[k].hi, e.name);
  for (const c of D.corr) assert.ok(c.r > A.CORR[0] && c.r < A.CORR[1]);
  for (const g of D.groups) assert.ok(g.lo > A.VELO[0] && g.hi < A.VELO[1]);
  const count = (s, c) => (s.match(new RegExp(c, 'g')) || []).length;
  for (const W of [760, 300]) {
    for (const k of ['velo', 'load']) {
      assert.equal(count(A.histSvg(D, k, W), 'class="tn-bar"'), D.hist[k].n.filter(Boolean).length);
      assert.equal(count(A.effectSvg(D, k, W), 'class="bm-dot'), 6);
    }
    assert.equal(count(A.corrSvg(D, W), '<rect'), D.corr.length);
    assert.equal(count(A.groupSvg(D, W), 'class="bm-dot'), 5);
  }
});

test('출처, 라이선스, 가공했다는 사실을 글과 모든 그림에 적습니다', () => {
  const cards = view.split('<div class="chart-card">').slice(1);
  assert.equal(cards.length, 7);
  for (const s of [...cards, view.slice(view.indexOf('class="gl-src"'))]) {
    assert.ok(s.includes(D.source_url) && s.includes(D.license_url) && s.includes(D.license) && s.includes('가공했습니다'));
  }
});

test('뼈 그림: 파일이 있고, 설명과 표시, 뼈 모형의 출처가 있습니다', () => {
  const imgs = [...view.matchAll(/<img src="\.\.\/(assets\/article\/biomechanics\/[a-z]+\.webp)" alt="([^"]+)" width="720" height="560" loading="lazy"><svg viewBox="0 0 720 560" aria-hidden="true">/g)];
  assert.equal(imgs.length, 8);
  for (const [, f, alt] of imgs) assert.ok(existsSync(`dashboard_js/${f}`) && alt.length > 15, f);
  for (const card of view.split('<div class="chart-card">').filter((c) => c.includes('bm-bones'))) {
    assert.ok(strip(card).includes('BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'));
    assert.ok(card.includes('https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html') && card.includes('https://creativecommons.org/licenses/by/4.0/') && card.includes('자세를 바꾸고'));
  }
  for (const e of D.effects) assert.ok(view.includes(`<b>${e.name}</b>`), e.name);
  assert.ok(view.includes('실제 투수의 모습이 아닙니다') && view.includes('인대는 위치를 알리려고 그려 넣었습니다'));
});

test('투수별 값은 넣지 않습니다', () => {
  assert.doesNotMatch(raw, /user|session|투수별_평균/);
  const longest = (v) => (Array.isArray(v) ? Math.max(v.length, ...v.map(longest)) : v && typeof v === 'object' ? Math.max(0, ...Object.values(v).map(longest)) : 0);
  assert.ok(longest(D) <= 15, '100명의 값을 늘어놓은 칸이 없습니다');
});

test('목록 카드, 주소, 화면 구역이 이어져 있습니다', () => {
  assert.match(html, /<a class="article-card" href="#biomechanics">/);
  assert.match(html, /const ARTICLE_IDS = \[[^\]]*'biomechanics'/);
  assert.match(html, /'biomechanics': 'view-biomechanics'/);
  assert.match(html, /id === 'biomechanics'\) window\.BiomechanicsArticle\.open\(\)/);
  for (const f of ['js/article/biomechanics.js', 'css/article-biomechanics.css']) assert.ok(html.includes(`../${f}`) && existsSync(`dashboard_js/${f}`));
});

test('쓰지 않기로 한 말이 없습니다', () => {
  for (const [, , h] of view.matchAll(/<h([1-3])>(.*?)<\/h\1>/g)) assert.doesNotMatch(strip(h), /다$/, `소제목은 '~다'로 끝내지 않습니다: ${h}`);
  assert.doesNotMatch(strip(view), /—|직구|최초|처음으로 밝|[\u3040-\u30ff\u4e00-\u9fff]/);
});
