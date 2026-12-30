// 아티클 목록입니다(2026-12-30, evan): 썸네일, 설명, 태그 카드를 두 칸으로 놓습니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const html = readFileSync('dashboard_js/pages/article.html', 'utf8');
const cards = [...html.matchAll(/<a class="article-card" href="#([\w-]+)">([\s\S]*?)<\/a>/g)];

test('카드마다 썸네일 파일, 제목, 설명, 태그가 있고 여는 글이 있습니다', () => {
  assert.ok(cards.length >= 4);
  for (const [, id, body] of cards) {
    const src = body.match(/<img class="ac-thumb" src="\.\.\/(assets\/article\/[\w.]+)" alt=""/);
    assert.ok(src && existsSync(`dashboard_js/${src[1]}`), `${id} 썸네일`);
    assert.match(body, /class="ac-title">[^<]+</);
    assert.match(body, /class="ac-desc">[^<]+</);
    assert.match(body, /class="ac-tags"><span>[^<]+<\/span>/);
    assert.ok(html.includes(`'${id}'`) || html.includes(`"${id}"`), `${id} 글`);
  }
});

// 트랙맨이나 호크아이 같은 투구 추적 자료와 헷갈리지 않게 '타석별 기록'이라고 씁니다.
test("화면에 'play-by-play 원천 데이터'라고 적지 않습니다", () => {
  for (const f of ['article', 'factor-stats']) {
    assert.doesNotMatch(readFileSync(`dashboard_js/pages/${f}.html`, 'utf8'), /play-by-play|원천 데이터/i, f);
  }
});

// 포수 미트 글 두 편은 시리즈입니다(evan 26-12-30). 카드와 글 제목 앞에 같은 이름과 편수를 적습니다.
test('미트 글은 목록과 글 제목에 1편, 2편으로 나옵니다', () => {
  const ids = cards.map((c) => c[1]).filter((id) => id.startsWith('mitt-'));
  assert.deepEqual(ids, ['mitt-distance', 'mitt-draft']);
  ids.forEach((id, i) => {
    const title = cards.find((c) => c[1] === id)[2].match(/class="ac-title">([^<]+)</)[1];
    assert.ok(title.startsWith(`포수 미트로 잰 제구 ${i + 1}편: `), `${id} 카드`);
    const view = html.slice(html.indexOf(`<section id="view-${id}"`)).split('</section>')[0];
    assert.ok(view.includes(`</span> ${title}</h1>`), `${id} 글`);
  });
});

// '뒤짐', '뒤진'은 비속어로도 들려 '유리, 같음, 불리'로 씁니다(evan 26-12-30).
test("카운트를 '뒤짐', '뒤진'이라고 적지 않습니다", () => {
  for (const f of ['pages/article.html', 'js/article/good-location.js', 'js/stats/columns.js']) {
    assert.doesNotMatch(readFileSync(`dashboard_js/${f}`, 'utf8'), /뒤짐|뒤진|앞섬|앞선 카운트/, f);
  }
});
