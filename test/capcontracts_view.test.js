// 팀 통계 '샐러리캡' 탭의 다음 시즌 계약 화면(dashboard_js/js/team-stats/capcontracts.js, 2026-12-30). 이름과 금액은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/cap.js', 'team-stats/capcontracts.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const F = ctx.TeamStats.capContracts, K = ctx.TeamStats.cap, page = ctx.TeamStats.page;
const deal = (extra) => ({
  contract_id: 1, player_id: '1', name: '가나', type: 'FA', signed_team: 'SSG', first: 2027, last: 2030, years: 4, total: 670000, bonus: 380000,
  salary: 200000, guaranteed: null, salary_years: null, option_max: 90000, option_years: 4, option_year: 22500, average: 145000, with_option: false,
  source: { title: 't', date: '2026-12-01', url: 'https://news.test/"1' }, ...extra,
});
const team = (name, carried, started, extra) => ({ team: name, count: 1, total: carried + started, carried, started, option_total: 22500, open_fa: [], contracts: [deal({ signed_team: name })], ...extra });
const DATA = {
  season: 2027, cap: 1511709, floor: 606538, floor_estimated: false,
  teams: [
    team('SSG', 525000, 575000, {
      count: 4, open_fa: ['<i>라</i>'],
      contracts: [deal(), deal({ name: '<b>나</b>', signed_team: 'KT', salary_years: 3, years: 2, option_max: null, option_year: null }),
        deal({ name: '다', with_option: true, bonus: null, salary: null, option_max: null, option_year: null }),
        deal({ name: '마', bonus: null, salary: null, guaranteed: 470000, average: 117500, source: null })],
    }),
    team('LG', 596000, 0), team('롯데', 0, 0, { count: 0, option_total: 0, contracts: [] }),
  ],
};

test('그림과 표: 합계를 적고, 남은 금액과 하한선은 두지 않습니다', () => {
  const h = F.html(DATA, '');
  assert.match(h, /2027 상한 151\.2억/);
  assert.match(h, /110\.0억/);
  assert.match(h, /<td>52억 5,000만<\/td><td>57억 5,000만<\/td><td><strong>110억<\/strong><\/td><td>2억 2,500만<\/td>/);
  assert.match(h, /계약이 없는 선수는 빠져 있고/);
  assert.match(h, /실제 연봉/);
  assert.match(h, /하한액은 60억 6,538만/);
  assert.doesNotMatch(h, /여유|상한까지|하한까지|하한 \d|undefined|NaN|—/);
  assert.equal((h.match(/data-open="/g) || []).length, 6);   // 넓은 화면 그림과 좁은 화면 그림
  const none = F.html({ ...DATA, floor: null }, '');
  assert.doesNotMatch(none, /하한액은/);
});

test('막대: 이어지는 계약과 새 계약을 나누고 0은 그리지 않습니다', () => {
  for (const [f, attr] of [[F.chartSvg, 'fill="'], [F.narrowBars, 'background:']]) {
    const s = f(DATA, 'LG');
    assert.equal(s.split(`${attr}#3b82f6`).length - 1, 2);
    assert.equal(s.split(`${attr}#d97706`).length - 1, 1);
    assert.equal((s.match(/sc-row-on/g) || []).length, 1);
    assert.doesNotMatch(s, /width[=:]"?-|undefined|NaN/);
  }
  assert.match(F.chartSvg(DATA, ''), /<title>SSG 이어지는 계약 52억 5,000만, 새 계약 57억 5,000만<\/title>/);
});

test('구단 카드: 계약마다 평균을 적고, 나눈 방법과 미계약 FA 를 알립니다', () => {
  const h = F.openCard(DATA, 'SSG');
  assert.match(h, /&lt;b&gt;나&lt;\/b&gt;.*KT에서 계약.*연봉 3년으로 나눔/);
  assert.match(h, />다 <span class="sc-tag">옵션 포함<\/span>/);
  assert.match(h, /보장액 47억/);
  assert.match(h, /'연봉 3년으로 나눔'은/);
  assert.match(h, /11억 7,500만/);
  assert.match(h, /아직 계약하지 않은 FA: &lt;i&gt;라&lt;\/i&gt;/);
  assert.match(h, /이 구단에 남는다는 뜻은 아닙니다/);
  assert.doesNotMatch(h, /<b>나|"1"|data-ex=|undefined|null/);
  assert.equal(F.openCard(DATA, '없음'), '');
  const empty = F.openCard(DATA, '롯데');
  assert.match(empty, /2027년에 걸린 계약 자료가 없습니다/);
  assert.doesNotMatch(empty, /0만/);
  assert.doesNotMatch(empty, /아직 계약하지 않은 FA/);
});

test('구단 카드: 옵션이 없는 계약은 0만 대신 없음으로, 금액을 모르는 계약은 미공개로 적습니다', () => {
  const card = (option_max) => F.openCard({ ...DATA, teams: [team('KT', 145000, 0, { option_total: 0, contracts: [deal({ signed_team: 'KT', option_max, option_year: option_max })] })] }, 'KT');
  assert.match(card(0), /<td>없음<\/td><td class="sc-left"><a href/);
  assert.doesNotMatch(card(0), /<td>0만|미공개/);
  assert.match(card(null), /미공개<\/span><\/td><td class="sc-left"><a href/);
});

test('받기: 빈 응답과 오류는 ok 가 false 입니다', async () => {
  const res = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 503, json: async () => body });
  assert.equal((await F.load('b', res(DATA))).data.season, 2027);
  assert.equal((await F.load('b', res({ season: null, teams: [] }))).ok, false);
  assert.deepEqual({ ...(await F.load('b', res({}, false))) }, { ok: false, error: 'HTTP 503' });
  assert.equal((await F.load('b', res({}))).ok, false);
  assert.equal((await F.load('b', async () => { throw new Error('끊김'); })).error, '끊김');
});

test('다음 시즌은 합계가 나온 시즌 다음 해에 상한액이 있을 때만 있습니다', () => {
  const caps = { seasons: [{ season: 2026 }, { season: 2027 }], teams: [{ season: 2026 }, { season: 2025 }] };
  assert.equal(K.nextSeason(caps), 2027);
  assert.equal(K.nextSeason({ ...caps, seasons: [{ season: 2026 }] }), null);
  assert.equal(K.nextSeason(undefined), null);
  const cap = { ok: true, data: caps };
  assert.equal(page.dataReady({ tab: 'cap', season: 2027 }, { cap, capContracts: null }), false);
  assert.equal(page.dataReady({ tab: 'cap', season: 2027 }, { cap, capContracts: { ok: false } }), true);
  assert.equal(page.dataReady({ tab: 'cap', season: 2026 }, { cap, capContracts: null }), true);
});

test('다음 시즌 주소는 샐러리캡 탭에서만 받습니다', () => {
  assert.equal(page.aheadCap({ tab: 'cap', season: 2027 }, 2026), true);
  assert.equal(page.aheadCap({ tab: 'bat', season: 2027 }, 2026), false);
  assert.equal(page.aheadCap({ tab: 'cap', season: 2028 }, 2026), false);
  assert.equal(page.toSearch({ tab: 'cap', season: 2027, team: 'SSG' }), '?tab=cap&season=2027&team=SSG');
});

test('도움말은 샐러리캡 탭에서 찾고, 파일은 cap.js 다음에 실립니다', () => {
  for (const [, key] of F.html(DATA, '').matchAll(/data-tip="(\w+)"/g)) assert.ok(K.TIPS[key].desc, key);
  const html = readFileSync('dashboard_js/pages/team-stats.html', 'utf8');
  const at = (f) => html.indexOf(`team-stats/${f}.js"`);
  assert.ok(at('cap') > 0 && at('cap') < at('capcontracts') && at('capcontracts') < at('page'));
});
