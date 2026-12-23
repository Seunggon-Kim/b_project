import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

import { NAVER_STOP_MESSAGE } from '../src/lib/respond.js';
import { schedule } from '../src/routes/schedule.js';

// 네이버 스포츠를 그때그때 부르던 두 경로를 껐습니다(2026-12-23).
// 네이버가 답하지 않고, robots.txt 도 자동 수집을 허용하지 않습니다.

test('/schedule 은 외부를 부르지 않고 410·no-store 를 돌려줍니다', async () => {
  const realFetch = globalThis.fetch;
  let called = 0;
  globalThis.fetch = async () => { called += 1; throw new Error('호출하면 안 됩니다'); };
  try {
    const res = await schedule(new Request('https://x/schedule?date=2026-07-01'), {});
    assert.equal(res.status, 410);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await res.json(), { error: NAVER_STOP_MESSAGE });
    assert.equal(called, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('Worker 코드에 네이버 API 주소가 없습니다', () => {
  const bad = readdirSync('src', { recursive: true })
    .map((f) => `src/${String(f).replaceAll('\\', '/')}`)
    .filter((f) => f.endsWith('.js') && readFileSync(f, 'utf8').includes('api-gw.sports.naver.com'));
  assert.deepEqual(bad, []);
});

test('홈 화면이 일정 API 를 부르지 않습니다', () => {
  const html = readFileSync('dashboard_js/index.html', 'utf8');
  assert.ok(!html.includes("ep: 'schedule'"));
  assert.ok(!html.includes('games-grid'));
});
