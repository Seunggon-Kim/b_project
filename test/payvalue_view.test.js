// 팀 통계 '연봉 효율' 탭 화면 조립(dashboard_js/js/team-stats/pay.js, 2026-12-26). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/cap.js', 'team-stats/pay.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const V = ctx.TeamStats.pay;
const page = ctx.TeamStats.page;

const pl = (id, name, team, kind, pay, war, diff, extra = {}) => ({ player_id: id, name, team, kind, pay, war, diff, multi: false, played: true, avg_unknown: false, ...extra });
const DATA = {
  season: 2026, min_salary: 3000, price: 51300, price_multi: 94453, price_single: 22900,
  teams: [{ team: 'KT', players: 2, pay: 1000000, over: 900000, war: 25, diff: 382500 }, { team: 'LG', players: 2, pay: 1200000, over: 1100000, war: 14, diff: -381800 }],
  players: [
    pl(1, '<b>가</b>', 'KT', 'bat', 25000, 7, 336000),
    pl(2, '나', 'LG', 'pit', 3000, 0, 0, { played: false }),
    pl(3, '다', 'LG', 'bat', 200000, 1, -145700, { multi: true, avg_unknown: true }),
  ],
  next: { seasons: [2027, 2028, 2029], contracts: [
    { player_id: 1, name: '가', team: 'KT', kind: 'bat', first: 2026, last: 2031, years: 6, total: 900000, pay_year: 150000, from: 2027, to: 2029, away: [2028], war: 8.25, diff: 299000, diff_lo: -318000, diff_hi: 907000, why: null },
    { player_id: 3, name: '다', team: 'LG', kind: 'pit', first: 2027, last: 2027, years: 1, total: 100000, pay_year: null, from: 2027, to: 2027, away: [], war: 1, diff: null, diff_lo: null, diff_hi: null, why: '계약 평균을 알 수 없음' },
  ] },
};
const st = (x = {}) => ({ view: 'last', team: '', kind: '', term: '', sort: '', dir: '', all: false, ...x });
const body = (h) => h.slice(h.indexOf('<tbody>'));
const names = (h) => [...body(h).matchAll(/player-analytics\?id=(\d+)/g)].map((m) => Number(m[1]));

test('지난 시즌 평가: 1승 값 한 줄, 금액 차이 순서, 표시', () => {
  const h = V.html(DATA, st());
  assert.match(h, /5\.1억 원/);
  assert.match(h, /9\.4억 원/);
  assert.match(h, /2\.3억 원/);
  assert.deepEqual(names(h), [1, 2, 3]);
  assert.match(h, /&lt;b&gt;가&lt;\/b&gt;/);
  assert.match(h, /1군 기록 없음/);
  assert.match(h, /계약 평균을 알 수 없음/);
  assert.match(h, /class="sc-pos">\+33\.6억/);
  assert.match(h, /class="sc-neg">-14\.6억/);
  assert.doesNotMatch(h, /[-+]0\.0억/);
});

test('고르기: 구단, 타자·투수, 다년 계약. 순위는 전체 순위 그대로입니다', () => {
  assert.deepEqual(names(V.html(DATA, st({ team: 'LG' }))), [2, 3]);
  assert.deepEqual(names(V.html(DATA, st({ kind: 'pit' }))), [2]);
  assert.deepEqual(names(V.html(DATA, st({ term: 'single' }))), [1, 2]);
  const h = V.html(DATA, st({ term: 'multi' }));
  assert.deepEqual(names(h), [3]);
  assert.match(body(h), /class="ts-rank">3</);
  // 좁힌 표는 머리글에 '전체 순위'라고 적습니다. 낮은 순으로 정렬해도 순위는 같습니다(evan 26-12-30).
  assert.match(h, /data-tip="rank"><span class="pv-all">전체 <\/span>순위</);
  assert.match(V.html(DATA, st()), /data-tip="rank">순위</);
  const up = V.html(DATA, st({ sort: 'diff', dir: 'asc' }));
  assert.deepEqual([...body(up).matchAll(/class="ts-rank">(\d+)</g)].map((m) => m[1]), ['3', '2', '1']);
  assert.match(V.html(DATA, st({ team: 'KT', kind: 'pit' })), /조건에 맞는 선수가 없습니다/);
});

test('정렬: 모르는 칸은 금액 차이로 돌아갑니다', () => {
  assert.deepEqual({ ...V.sortOf(st()) }, { key: 'diff', dir: 'desc' });
  assert.deepEqual({ ...V.sortOf(st({ sort: 'wrcp', dir: 'asc' })) }, { key: 'diff', dir: 'desc' });
  assert.deepEqual(names(V.html(DATA, st({ sort: 'pay', dir: 'desc' }))), [3, 1, 2]);
});

test('처음에는 50명만 보이고 단추로 모두 봅니다', () => {
  const many = { ...DATA, players: Array.from({ length: 60 }, (_, i) => pl(i + 1, `선수${i}`, 'KT', 'bat', 5000, 1, 60 - i)) };
  const h = V.html(many, st());
  assert.equal(names(h).length, 50);
  assert.match(h, /data-all="1"[^>]*>60명 모두 보기/);
  assert.equal(names(V.html(many, st({ all: true }))).length, 60);
});

test('남은 계약 평가: 기간, 범위, 빈 까닭, 군 복무로 뺀 해', () => {
  const h = V.html(DATA, st({ view: 'next', term: 'single' }));
  assert.deepEqual(names(h), [1, 3]);
  assert.match(h, /2026~2031/);
  assert.match(h, /총액 90억/);
  assert.match(h, /2028년 군 복무 제외/);
  assert.match(h, /-31\.8억 ~ \+90\.7억/);
  assert.match(h, /계약 평균을 알 수 없음/);
  assert.match(h, /2029년까지/);
  assert.doesNotMatch(h, /80%/);
  assert.doesNotMatch(h, /<svg/);
  assert.match(V.html({ ...DATA, next: null }, st({ view: 'next' })), /예측 자료를 불러오지 못했습니다/);
});

test('남은 계약 평가: 휴대폰용 금액 차이 칸이 구단 바로 다음에 하나 더 있습니다', () => {
  const h = V.html(DATA, st({ view: 'next' }));
  const heads = [...h.slice(h.indexOf('<thead>'), h.indexOf('</thead>')).matchAll(/<th class="([^"]*)"/g)].map((m) => m[1]);
  const at = heads.findIndex((c) => c.includes('ts-pteam'));
  assert.match(heads[at + 1], /pv-phone/);
  assert.equal(heads.filter((c) => /pv-phone/.test(c)).length, 1);
  assert.equal(heads.filter((c) => /pv-wide-col/.test(c)).length, 1);
  assert.equal((body(h).match(/<td class="pv-phone/g) || []).length, 2);
  assert.equal((body(h).match(/<td class="pv-wide-col/g) || []).length, 2);
  assert.doesNotMatch(V.html(DATA, st()), /pv-phone|pv-wide-col/);
});

test('점 그림: 구단마다 점 하나, 고른 구단 표시, 글자끼리 겹치지 않음', () => {
  const teams = [[78, 14], [80, 14.5], [81, 15], [100, 20], [101, 20.2], [60, 25], [61, 25.1], [120, 18], [119, 18.3], [90, 22]]
    .map(([o, w], i) => ({ team: `팀${i}`, players: 60, pay: o * 1e4, over: o * 1e4, war: w, diff: 0 }));
  for (const size of ['wide', 'narrow']) {
    const s = V.dotSvg({ ...DATA, teams }, '팀3', size);
    assert.equal((s.match(/<circle/g) || []).length, 10);
    assert.equal((s.match(/pv-on/g) || []).length, 1);
    assert.doesNotMatch(s, /NaN|undefined/);
    const box = [...s.matchAll(/data-box="([^"]+)"/g)].map((m) => m[1].split(',').map(Number));
    assert.equal(box.length, 10);
    for (let i = 0; i < 10; i++) for (let j = 0; j < i; j++) {
      const [a, b] = [box[i], box[j]];
      assert.ok(a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3], `${size} ${i} ${j}`);
    }
  }
});

test('점 그림: 가로축이 무엇인지 최저 연봉 금액과 함께 적습니다', () => {
  const h = V.html(DATA, st());
  assert.match(h, /선수마다 보수에서 최저 연봉 3,000만 원을 뺀 뒤 구단별로 더한 금액입니다/);
  assert.equal(h.split('>최저 연봉을 뺀 보수 합계</text>').length - 1, 2);      // 넓은 그림과 좁은 그림
  assert.doesNotMatch(h + V.TIPS.help.html + V.TIPS.diff.desc + V.TIPS.ndiff.desc, /넘는 보수/);
});

test('주소: 고른 상태를 남기고, 다른 탭 주소는 그대로입니다', () => {
  const q = '?tab=pay&team=KT&view=next&kind=bat&sort=war&dir=asc&all=1';
  assert.equal(page.toSearch(page.parseState(q)), q);
  assert.equal(page.toSearch(page.parseState('?tab=pay&season=2025&group=adv&term=multi&start=2025-04-01&end=2025-04-30')), '?tab=pay&term=multi');
  assert.equal(page.toSearch(page.parseState('?tab=pay&view=x&kind=y&term=z&all=9')), '?tab=pay');
  assert.equal(page.toSearch(page.parseState('?tab=bat&season=2025&view=next&kind=bat')), '?tab=bat&group=dash&season=2025');
  assert.equal(page.dataReady({ tab: 'pay' }, { pay: null }), false);
  assert.equal(page.dataReady({ tab: 'pay' }, { pay: { ok: false } }), true);
});

test('자료 받기: 응답 모양이 다르거나 실패하면 까닭을 줍니다', async () => {
  const f = (status, b) => async () => ({ ok: status === 200, status, json: async () => b });
  assert.equal((await V.load('b', f(200, DATA))).ok, true);
  assert.equal((await V.load('b', f(500, {}))).error, 'HTTP 500');
  assert.equal((await V.load('b', f(200, {}))).ok, false);
});

test('도움말: 다섯 가지를 모두 적습니다', () => {
  const t = V.TIPS.help.html;
  for (const w of ['1승 값', '수비', '마이너스', '샐러리캡', '옵션']) assert.ok(t.includes(w), w);
  assert.equal((t.match(/<li>/g) || []).length, 5);
});

test("여러 해 계약 선수에는 '다년 계약'을 붙이고, 구단에는 로고를 답니다(evan 26-12-31)", () => {
  const h = V.html(DATA, st());
  assert.equal((h.match(/<span class="sc-tag">다년 계약<\/span>/g) || []).length, 1);
  assert.match(h, /LG · 다년 계약<\/small>/);
  assert.match(h, /<td class="ts-pteam"><img class="ts-logo" src="\.\.\/assets\/logos\/KT\.png" alt="">KT</);
});

test('휴대폰: 남은 계약 평가에서 정렬한 칸이 이름 옆으로 옵니다', () => {
  const keys = (x) => { const h = V.html(DATA, st({ view: 'next', ...x })); return [...h.slice(h.indexOf('<thead>'), h.indexOf('</thead>')).matchAll(/data-key="(\w+)"/g)].map((m) => m[1]).join(); };
  assert.equal(keys({ sort: 'war' }), 'diff,pay,war,diff');
  assert.equal(keys({ sort: 'war', phone: true }), 'war,diff,pay,diff');
  assert.equal(keys({ phone: true }), 'diff,pay,war,diff');
  const row = body(V.html(DATA, st({ view: 'next', sort: 'war', phone: true }))).split('</tr>')[0];
  assert.match(row, /ts-pteam">.*?<\/td><td>8\.3<\/td><td class="pv-phone/);
});
