// 아티클 '퓨처스 기록과 이듬해 1군 성적의 관계'입니다(2026-12-31).
// 글에 적은 숫자는 계산 스크립트가 만든 dashboard_js/data/futures_link_summary.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/article/futures-link.js', 'utf8'), ctx);
const F = ctx.FuturesLinkArticle;
const plain = (x) => JSON.parse(JSON.stringify(x));
const S = JSON.parse(readFileSync('dashboard_js/data/futures_link_summary.json', 'utf8'));
const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const view = html.slice(html.indexOf('<section id="view-futures-link"')).split('</section>')[0];

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = F.facts(S);
  const marked = [...view.matchAll(/<span data-fact="([\w.]+)">([^<]*)<\/span>/g)];
  assert.ok(marked.length >= 12);
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  // 표시하지 않은 소수를 문장에 적으면 여기서 걸립니다.
  const text = view.slice(0, view.indexOf('id="fl-check"')).replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]+>/g, ' ');
  assert.deepEqual(text.match(/\d+\.\d+/g), null);
});

test('글의 주장이 계산 값과 맞습니다', () => {
  const m = [...Object.values(S.bat.metrics), ...Object.values(S.pit.metrics)];
  assert.equal(Math.max(...m.map((x) => x.r)), S.bat.metrics.k.r, '타자 삼진 비율이 가장 높습니다');
  assert.equal(Math.min(...m.map((x) => x.r)), S.pit.metrics.era.r, '평균자책점이 가장 낮습니다');
  assert.ok(m.every((x) => x.r < x.base_r), '모두 1군끼리 이은 값보다 낮습니다');
});

test('다시 뽑기는 파이썬 계산과 같은 값을 냅니다', () => {
  const f = JSON.parse(readFileSync('test/fixtures/futures_link_interval.json', 'utf8'));
  assert.deepEqual(plain(F.interval(f.points).map((v) => Number(v.toFixed(4)))), f.interval);
  assert.deepEqual(plain(F.interval(f.points.slice().reverse())), plain(F.interval(f.points)));
});

const data = { role: 'pit', cols: ['player_id', 'season', 'size_f', 'size_m', 'k_f', 'k_m', 'bb_f', 'bb_m', 'era_f', 'era_m'],
  rows: [[1, 2020, 90, 90, 1, 2, 0, 0, 1, 1], [1, 2021, 89, 90, 1, 2, 0, 0, 1, 1], [2, 2020, 90, 60, 1, 2, 0, 0, 1, 1], [3, 2020, 120, 90, null, 2, null, 0, 2, 2]], names: {} };

test('거르기: 투수 기준은 이닝이고 표의 크기는 아웃 수입니다', () => {
  const pick = (m, a, b) => plain(F.points(data, m, a, b).map((p) => [p.id, p.season]));
  assert.deepEqual(pick('era', 30, 30), [[1, 2020], [3, 2020]]);
  assert.deepEqual(pick('era', 20, 20), [[1, 2020], [1, 2021], [2, 2020], [3, 2020]]);
  assert.deepEqual(pick('k', 30, 30), [[1, 2020]]);          // 상대 타자 수를 모르는 줄은 K%·BB% 에서만 뺍니다
});

test('상관계수와 기울기', () => {
  const r = F.regression([[0, 1], [1, 3], [2, 5]]);
  assert.deepEqual([r.n, r.r, r.slope, r.intercept], [3, 1, 2, 1]);
  assert.equal(F.regression([[1, 1], [1, 2]]).r, null);
});

test('축 눈금: 좁은 화면에서는 눈금을 줄이고, 자료를 모두 덮습니다', () => {
  const wide = F.ticks([-12.9, 17.4], 7), narrow = F.ticks([-12.9, 17.4], 4);
  assert.deepEqual(plain([wide[0], wide.at(-1), wide.length]), [-15, 20, 8]);
  assert.ok(narrow.length < wide.length && narrow[0] <= -12.9 && narrow.at(-1) >= 17.4);
  assert.deepEqual(plain(F.ticks([-0.11, 0.12], 4)), [-0.2, -0.1, 0, 0.1, 0.2]);
});

test('그림은 화면 너비 그대로 그려 휴대폰에서 글자가 작아지지 않습니다', () => {
  const pts = [[0, 1], [1, 3], [2, 4]].map(([x, y], i) => ({ id: i, season: 2020, name: '가', x, y }));
  const svg = F.scatterSvg(pts, { name: '삼진 비율', unit: '%p' }, 320);
  assert.match(svg, /viewBox="0 0 320 /);
  assert.equal((svg.match(/<circle/g) || []).length, 3);
  assert.match(F.forestSvg(S, 320), /viewBox="0 0 320 /);
});

test('글 목록과 주소에 이어져 있고, 탭이 다른 글과 섞이지 않습니다', () => {
  assert.match(html, /const ARTICLE_IDS = \[[^\]]*'futures-link'/);
  assert.match(html, /'futures-link': 'view-futures-link'/);
  assert.ok(html.includes("document.querySelectorAll('#view-article .atab')"));
  assert.ok(!html.includes("document.querySelectorAll('.atab')"));
  assert.doesNotMatch(view, /매일|실시간|CSV|내려받기|—/);
});

test('좁은 화면에서 상관계수 글자가 겹치지 않습니다', () => {
  for (const w of [280, 316, 390, 800]) {
    const rows = [...F.forestSvg(S, w).matchAll(/<text class="fl-val" x="([\d.]+)" y="([\d.]+)" text-anchor="middle">/g)];
    assert.equal(rows.length, 14);
    for (let i = 0; i < rows.length; i += 2) {
      assert.equal(rows[i][2], rows[i + 1][2]);
      assert.ok(Math.abs(rows[i][1] - rows[i + 1][1]) >= 32, `${w}: ${rows[i][1]}, ${rows[i + 1][1]}`);
    }
  }
});

test('산점도 파일에서 다시 센 값이 요약과 같습니다', () => {
  for (const role of ['bat', 'pit']) {
    const d = JSON.parse(readFileSync(`dashboard_js/data/futures_link_${role}.json`, 'utf8'));
    for (const [key, m] of Object.entries(S[role].metrics)) {
      const p = F.points(d, key, ...S[role].min), r = F.regression(plain(p).map((x) => [x.x, x.y]));
      assert.equal(r.n, m.n, `${role} ${key}`);
      assert.ok(Math.abs(r.r - m.r) < 0.001, `${role} ${key}`);
      assert.ok(plain(p).every((x) => x.name !== '이름 없음'), role);
    }
  }
});

test('두 화면은 새 API 를 부르지 않습니다', () => {
  for (const f of ['article/futures-link.js', 'dataops/tracking-view.js']) {
    assert.doesNotMatch(readFileSync(`dashboard_js/js/${f}`, 'utf8'), /KBO_API_BASE/, f);
  }
});
