// 아티클 '1루 주자는 타자를 어떻게 돕는가'입니다(2027-01-03).
// 글에 적은 숫자와 주장은 dashboard_js/data/first_base_runner_article.json 과 같아야 합니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/article/first-base-runner.js', 'utf8'), ctx);
const A = ctx.FirstBaseRunnerArticle, D = JSON.parse(readFileSync('dashboard_js/data/first_base_runner_article.json', 'utf8'));
const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const view = html.slice(html.indexOf('<section id="view-first-base-runner"')).split('</section>')[0];
const strip = (s) => s.replace(/<[^>]+>/g, ''), base = (b) => D.pa.bases.find((r) => r.base === b);
const above0 = ([v, e]) => v - e > 0, has0 = ([v, e]) => Math.abs(v) < e;

test('글의 숫자는 모두 계산 값과 같습니다', () => {
  const facts = A.facts(D), marked = [...view.matchAll(/<span data-fact="([\w.]+)">([^<]*)<\/span>/g)];
  for (const [, key, text] of marked) assert.equal(text, facts[key], key);
  assert.deepEqual(Object.keys(facts).filter((k) => !marked.some((m) => m[1] === k)), [], '쓰지 않는 값이 없습니다');
  assert.equal(strip(view.replace(/<span data-fact[^>]*>[^<]*<\/span>/g, '')).match(/\d+\.\d+|\d+푼|\d+리/g), null, '표시하지 않은 값이 없습니다');
});

test('타율 차이를 푼과 리로 읽습니다', () => {
  assert.deepEqual([0.0221, 0.0201, 0.0008, -0.0063, 0.0098, 0.1052, -0.0996].map(A.pun), ['2푼 2리', '2푼', '1리', '6리', '1푼', '1할 5리', '1할']);
});

test('가설 1의 판정이 계산 값과 맞습니다', () => {
  const { out, same_col, expect, guess } = D.loc;
  assert.ok(above0(out.first) && above0(out.risp) && out.risp[0] < 0.015, '바깥쪽은 늘었지만 작습니다');
  assert.ok(has0(same_col.first) && same_col.risp[0] + same_col.risp[1] < 0, '1루는 그대로, 득점권은 조금 퍼졌습니다');
  assert.ok(expect[0] + expect[1] < 0, '예상하기 쉬운 코스에서 타자의 이득이 늘지 않았습니다');
  assert.ok(guess.hit - guess.always < 0.02);
  assert.ok(D.pa.avg.first[0] > 3 * D.pa.avg.risp[0]);
});

test('구종의 변화가 코스의 변화보다 크고, 득점권에서는 해마다 나타납니다', () => {
  const { fb, fb0, years } = D.mix, { gain } = D.loc;
  assert.ok(Math.abs(fb.risp[0]) > 5 * D.loc.out.risp[0] && Math.abs(fb0.risp[0]) > Math.abs(fb.risp[0]));
  for (const i of [0, 1]) assert.ok(above0(gain.before[i]) && gain.after[i][0] >= gain.before[i][0], '구종을 맞춰도 타자의 이득이 줄지 않습니다');
  assert.ok(Object.values(years).length === 10 && Object.values(years).every(([, r]) => r[0] + r[1] < 0));
});

test('가설 2의 판정이 계산 값과 맞습니다', () => {
  const { singles: s, hand, blowout, parts } = D.pa;
  assert.ok(above0(base(1).bip) && has0(base(3).bip), '1루에서만 올랐습니다');
  assert.ok([4, 5, 6].every((b) => above0(base(b).bip)) && [2, 3, 7].filter((b) => has0(base(b).bip)).length === 2, '3루 주자가 있을 때도 올랐습니다');
  assert.ok(s[1].우전 > s[3].우전 && s[3].우전 > s[0].우전 && s[3].중전 < s[0].중전);
  assert.ok(hand.좌[0] - hand.우[0] > Math.hypot(hand.좌[1], hand.우[1]), '좌타자의 효과가 더 큽니다');
  assert.ok(Math.abs(blowout.big[0] - blowout.rest[0]) < blowout.big[1], '점수 차가 커도 구분되지 않습니다');
  assert.ok(Math.abs(parts.total[0] - parts.k[0] - parts.hr[0] - parts.bip[0]) < 0.0002, '나눈 값의 합이 전체와 같습니다');
  assert.ok(above0(parts.k) && above0(parts.bip) && has0(parts.hr));
  for (const h of ['좌', '우']) assert.ok(above0(D.loc.side[h].third) && D.loc.rf[h].third < D.loc.rf[h].first, '3루 쪽 공이 늘고 우전 단타는 적습니다');
});

test('그림의 점, 구간, 막대가 모두 축 안에 있습니다', () => {
  for (const q of [D.loc.out, D.mix.fb, D.mix.fb0]) for (const [v, e] of [q.first, q.risp]) assert.ok((v - e) * 100 > A.CHANGE[0] && (v + e) * 100 < A.CHANGE[1]);
  for (const { bip: [v, e] } of D.pa.bases) assert.ok(v - e > A.LIFT[0] && v + e < A.LIFT[1]);
  for (const k of ['0', '1', '3']) for (const dir of ['우전', '중전', '좌전']) assert.ok(D.pa.singles[k][dir] < A.MAXS);
  for (const W of [760, 290]) {
    assert.equal((A.changeSvg(D, W).match(/class="mc-dot/g) || []).length, 6);
    assert.equal((A.basesSvg(D, W).match(/class="mc-dot/g) || []).length, 7);
    assert.equal((A.singlesSvg(D, W).match(/class="fb-bar/g) || []).length, 9);
  }
});

test('목록 카드, 주소, 화면 구역이 이어져 있습니다', () => {
  assert.match(html, /<a class="article-card" href="#first-base-runner">/);
  assert.match(html, /const ARTICLE_IDS = \[[^\]]*'first-base-runner'/);
  assert.match(html, /'first-base-runner': 'view-first-base-runner'/);
  assert.match(html, /id === 'first-base-runner'\) window\.FirstBaseRunnerArticle\.open\(\)/);
  assert.ok(existsSync('dashboard_js/assets/article/thumb_first_base_runner.svg') && existsSync('dashboard_js/css/article-first-base.css'));
});

test('본문은 3,300자 이내이고, 쓰지 않기로 한 말이 없습니다', () => {
  const body = view.replace(/<div class="chart-card">[\s\S]*?<div id="[\w-]+" class="[\w-]+"><\/div><\/div>/g, '').replace(/<p class="gl-src">[\s\S]*?<\/p>/, '').replace(/<a class="back-link"[\s\S]*?<\/a>/, '').replace(/<span class="material[^>]*>[^<]*<\/span>/g, '');
  const n = strip(body).replace(/\s+/g, ' ').trim().length;
  assert.ok(n <= 3300, `${n}자`);
  assert.doesNotMatch(strip(view), /—|직구|투심/);
  // 특정 구단이 아니라 리그 전체를 다룬 글이라 구단 이름을 쓰지 않습니다.
  assert.doesNotMatch(strip(view), /KIA|삼성|LG|두산|KT|SSG|롯데|한화|NC|키움/);
});
