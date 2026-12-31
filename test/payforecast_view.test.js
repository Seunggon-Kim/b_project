// 팀 통계 '연봉 효율' 탭의 '연봉 예상' 화면 조립(dashboard_js/js/team-stats/payforecast.js, 2026-12-31). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/cap.js', 'team-stats/pay.js', 'team-stats/payforecast.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const V = ctx.TeamStats.payForecast;
const page = ctx.TeamStats.page;

const pl = (id, name, team, kind, pay, lo, mid, hi, extra = {}) => ({ player_id: id, name, team, kind, pay, war: 1.25, lo, mid, hi, why: null, actual: null, source: null, ...extra });
const src = { title: '제목 "따옴표"', date: '2026-12-24', url: 'https://news.test/1?a=1&b=2' };
const DATA = {
  season: 2027, base_season: 2026, min_salary: 3300, known: { count: 3, inside: 1 },
  players: [
    pl(1, '<b>가</b>', 'KT', 'pit', 30500, 45300, 59400, 91000, { actual: 100000, source: src }),
    pl(2, '나', 'LG', 'bat', 9700, 9900, 12000, 15000, { actual: 9000 }),
    pl(3, '다', 'LG', 'bat', 4200, null, null, null, { why: '군 복무' }),
    pl(4, '라', 'KT', 'bat', 3000, 3300, 3300, 4200, { actual: 3300 }),
  ],
};
const st = (x = {}) => ({ view: 'expect', team: '', kind: '', term: '', sort: '', dir: '', all: false, ...x });
const body = (h) => h.slice(h.indexOf('<tbody>'));
const names = (h) => [...body(h).matchAll(/player-analytics\?id=(\d+)/g)].map((m) => Number(m[1]));

test('금액: 1억 미만은 만 단위, 그 이상은 반올림하지 않은 억 단위', () => {
  assert.deepEqual([3300, 9999, 10000, 14400, 14500, 30500, 59400, 100000, null].map(V.money), ['3,300만', '9,999만', '1억', '1.44억', '1.45억', '3.05억', '5.94억', '10억', '-']);
});

test('처음에는 올해 연봉이 높은 순서이고, 예상으로 정렬하면 빈 값이 맨 아래입니다', () => {
  assert.deepEqual(names(V.html(DATA, st())), [1, 2, 3, 4]);
  assert.match(V.html(DATA, st()), /2027년 연봉 예상/);
  assert.deepEqual(names(V.html(DATA, st({ sort: 'diff', dir: 'asc' }))), [4, 2, 1, 3]);
  assert.deepEqual(names(V.html(DATA, st({ team: 'LG', kind: 'bat' }))), [2, 3]);
  // 다른 보기에서 고른 '다년 계약·그 밖'은 이 보기에 쓰지 않습니다.
  assert.equal(names(V.html(DATA, st({ term: 'multi' }))).length, 4);
  assert.doesNotMatch(V.html(DATA, st({ term: 'multi' })), /pv-part/);
});

test('예상 칸: 범위, 가운데 값, 군 복무', () => {
  const h = body(V.html(DATA, st()));
  assert.match(h, /<b>4\.53억~9\.1억<\/b><small class="pv-sub">가운데 5\.94억<\/small>/);
  assert.match(h, /9,900만~1\.5억/);
  assert.match(h, /-<small class="pv-sub">군 복무<\/small>/);
  assert.match(h, /&lt;b&gt;가&lt;\/b&gt;/);
  assert.doesNotMatch(h, /null|undefined|NaN/);
});

test('발표된 연봉: 범위 밖이면 알리고, 기사가 있으면 링크를 겁니다', () => {
  const h = body(V.html(DATA, st()));
  assert.equal((h.match(/예상보다 높음/g) || []).length, 1);
  assert.equal((h.match(/예상보다 낮음/g) || []).length, 1);
  assert.match(h, /href="https:\/\/news\.test\/1\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer" title="제목 &quot;따옴표&quot;">12월 24일 기사</);
});

test('표 위의 글: 발표된 선수가 없으면 그 줄을 뺍니다', () => {
  assert.match(V.html(DATA, st()), /발표된 선수는 3명이고 그중 1명이 예상 범위에 들었습니다/);
  assert.doesNotMatch(V.html({ ...DATA, known: { count: 0, inside: 0 } }, st()), /발표된 선수는/);
});

test('휴대폰용 예상 칸이 구단 바로 다음에 하나 더 있습니다', () => {
  const h = V.html(DATA, st());
  const heads = [...h.slice(h.indexOf('<thead>'), h.indexOf('</thead>')).matchAll(/<th class="([^"]*)"/g)].map((m) => m[1]);
  assert.match(heads[heads.findIndex((c) => c.includes('ts-pteam')) + 1], /pv-phone/);
  assert.equal((body(h).match(/<td class="pv-phone/g) || []).length, 4);
  assert.equal((body(h).match(/<td class="pv-wide-col/g) || []).length, 4);
});

test('도움말: 머리글의 도움말이 모두 있고, 여섯 가지를 적습니다', () => {
  const h = V.html(DATA, st()), T = ctx.TeamStats.pay.TIPS;
  for (const [, k] of h.matchAll(/data-tip="(\w+)"/g)) assert.ok(T[k], k);
  assert.match(h, /class="fc-help" data-tip="xhelp"/);
  assert.equal((T.xhelp.html.match(/<li>/g) || []).length, 6);
  for (const w of ['WAR', '10명 중 8명', '한 번', '낮게', '미계약 FA', '고치지']) assert.ok(T.xhelp.html.includes(w), w);
});

test('주소와 자료: 이 보기는 자기 자료만 있으면 그립니다', () => {
  const q = '?tab=pay&team=KT&view=expect&kind=bat&sort=diff&dir=asc&all=1';
  assert.equal(page.toSearch(page.parseState(q)), q);
  assert.equal(page.dataReady({ tab: 'pay', view: 'expect' }, { pay: { ok: true }, payForecast: null }), false);
  assert.equal(page.dataReady({ tab: 'pay', view: 'expect' }, { pay: null, payForecast: { ok: false } }), true);
  assert.deepEqual([{ ok: true }, { ok: false }, null].map((x) => page.payFailed({ tab: 'pay', view: 'expect' }, { pay: { ok: false }, payForecast: x })), [false, true, false]);
  assert.equal(page.payFailed({ tab: 'pay', view: 'last' }, { pay: { ok: false }, payForecast: { ok: true } }), true);
  assert.equal(page.payFailed({ tab: 'draft', view: 'last' }, { pay: { ok: false }, payForecast: null }), false);
  assert.equal(page.dataReady({ tab: 'pay', view: 'next' }, { pay: null, payForecast: { ok: true } }), false);
});

test('자료 받기: 응답 모양이 다르거나 실패하면 까닭을 줍니다', async () => {
  const f = (status, b) => async (u) => ({ ok: status === 200 && u === 'b/stats/salary_forecast', status, json: async () => b });
  assert.equal((await V.load('b', f(200, DATA))).ok, true);
  assert.equal((await V.load('b', f(500, {}))).error, 'HTTP 500');
  assert.equal((await V.load('b', f(200, {}))).ok, false);
});
