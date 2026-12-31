// 팀 통계 '지명·이적' 탭 화면(dashboard_js/js/team-stats/ 의 draft·deals·timeline.js, 2026-12-30). 이름과 기록은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/draft.js', 'team-stats/deals.js', 'team-stats/timeline.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { draft, deals, timeline } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));     // vm 안에서 만든 배열은 원형이 달라 그대로 견줄 수 없습니다
const text = (h) => h.replace(/<br>/g, ' / ').replace(/<[^>]+>/g, '');
const body = (h, n = 0) => [...h.split('<tbody>')[n + 1].split('</tbody>')[0].matchAll(/<tr.*?<\/tr>/g)].map((m) => [...m[0].matchAll(/<td.*?<\/td>/g)].map((c) => text(c[0])));

const P = (team, name, war, x = {}) => ({ year: 2020, held_on: '2019-08-26', kind: '2차', round: 2, overall: 11, team, from_team: null, player_id: war === null ? null : 7,
  name, position: '투수', school: '가나고', signed: true, war: war || 0, war_team: war || 0, last_team: war === null ? null : team, ...x });
const picks = () => ({ season: 2026, years: [2019, 2020], picks: [
  P('LG', '김하나', 6), P('LG', '김두리', -1.5, { overall: 5, round: 1, war_team: 0.5, last_team: 'KT' }), P('LG', '김세찌', null, { kind: '1차', round: null, overall: null, held_on: '2019-07-01' }),
  P('KT', '이하나', 2, { year: 2019, held_on: '2018-09-10', from_team: 'NC' }), P('KT', '이두리', null, { signed: false }),
  P('KT', '이세찌', null, { year: 2027, held_on: '2026-09-21', kind: '전면' }),
] });
const I = (from, to, name, war, x = {}) => ({ item: '선수', role: null, from, to, player_id: war === null ? null : 9, name, position: '내야수', pick_year: null, pick_round: null, pick_owner: null,
  pick_player: null, pick_team: null, amount: null, announced: null, source_url: null, war, ...x });
const cash = (from, to, amount, role = null) => I(from, to, null, null, { item: '돈', role, amount });
const pickRight = (from, to, x) => I(from, to, null, 1.2, { item: '지명권', pick_year: 2022, pick_round: 3, pick_owner: from, pick_player: '박지명', pick_team: to, ...x });
const X = (kind, announced, items, net, x = {}) => ({ deal_id: 1, kind, season: 2021, announced, note: null, source_url: 'https://news.test/a?b=1&c=2', played: true, items, net, ...x });
const moves = () => ({ season: 2026, deals: [
  X('트레이드', '2021-05-12', [I('LG', 'KT', '가선수', 7), pickRight('LG', 'KT'), I('KT', 'LG', '나선수', 1.9), cash('KT', 'LG', 10000)], { KT: 6.3, LG: -6.3 }),
  X('2차드래프트', '2019-11-20', [I('NC', 'LG', '다선수', -0.5), cash('LG', 'NC', 30000)], { LG: -0.5, NC: 0.5 }, { note: '1라운드' }),
  X('FA', '2020-12-10', [I('NC', 'KT', '라선수', 8, { role: 'FA', amount: 400000 }), I('KT', 'NC', '마선수', 2.5, { role: '보상선수', announced: '2020-12-20' }), cash('KT', 'NC', 23000, '보상금')], { KT: 5.5, NC: -5.5 }),
  X('트레이드', '2026-12-21', [I('LG', 'NC', '바선수', null)], null, { season: 2027, played: false }),
] });
const both = () => ({ ok: true, draft: { ok: true, data: picks() }, deals: { ok: true, data: moves() } });
const st = (x = {}) => ({ dview: 'cmp', team: '', year: null, mk: '', sort: '', dir: '', all: false, ...x });

test('지명 성과: 구단마다 세고, 끝나지 않은 지명 연도는 뺍니다', () => {
  const rows = body(draft.html(both(), st()));
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[2], r[4], r[5], r[6], r[7]]), [
    ['1', 'LG', '4.5', '6.5', '1명', '2명', '김하나 6.0 (2020 2R 11순위)'], ['2', 'KT', '2.0', '2.0', '0명', '1명', '이하나 2.0 (2019 2R 11순위)']]);
  assert.deepEqual(body(draft.html(both(), st()), 1), [['LG', '0.0', '4.5'], ['KT', '2.0', '0.0']]);
  assert.match(draft.html(both(), st()), /2027년 지명자는 아직/);
});

test('지명 성과: 정렬해도 순위 번호는 값이 높은 순서이고, 연도를 고르면 그해만 셉니다', () => {
  assert.deepEqual(body(draft.html(both(), st({ sort: 'five', dir: 'asc' }))).map((r) => r.slice(0, 2)), [['2', 'KT'], ['1', 'LG']]);
  assert.deepEqual(body(draft.html(both(), st({ year: 2019 }))).map((r) => [r[1], r[2]]), [['KT', '2.0']]);
  // 이적 표의 정렬 칸은 지명 표에 영향을 주지 않습니다.
  assert.deepEqual(body(draft.html(both(), st({ sort: 'net', dir: 'asc' }))).map((r) => r[1]), ['LG', 'KT']);
});

test('이적 손익: 트레이드와 2차 드래프트만 세고, FA 는 넣지 않으며, 모든 구단의 합은 0 입니다', () => {
  const rows = body(draft.html(both(), st()), 2);
  assert.deepEqual(rows, [
    ['1', 'KT', '+6.3', '1', '+6.3', '0', '0.0'],
    ['2', 'NC', '+0.5', '0', '0.0', '1', '+0.5'],
    ['3', 'LG', '-6.8', '1', '-6.3', '1', '-0.5']]);
  assert.ok(Math.abs(deals.byTeam(moves()).reduce((a, r) => a + r.net, 0)) < 1e-9);
});

test('FA: 영입한 선수와 보상선수가 새 구단에서 낸 WAR 만 적고, 내준 구단을 깎지 않습니다', () => {
  const h = draft.html(both(), st());
  assert.deepEqual(body(h, 3), [['KT', '1명', '8.0', '0명', '-'], ['NC', '0명', '-', '1명', '2.5']]);
  assert.deepEqual(body(h, 4), [
    ['라선수', 'FA', 'NC → KT', '2020.12.10', '8.0', '40억 원', '기사'], ['마선수', '보상선수', 'KT → NC', '2020.12.20', '2.5', '-', '기사']]);
  assert.deepEqual(body(draft.html(both(), st({ sort: 'comp', dir: 'desc' })), 3).map((r) => r[0]), ['NC', 'KT']);
  // 구단을 고르면 그 구단이 받은 선수만 봅니다.
  assert.deepEqual(body(draft.html(both(), st({ team: 'NC' })), 4).map((r) => r[0]), ['마선수']);
  assert.match(draft.html(both(), st({ team: 'LG' })), /이 구단이 받은 FA나 보상선수가 없습니다/);
  assert.doesNotMatch(h.split('FA와 보상선수의 WAR')[1], /sc-pos|sc-neg|손익 합계/);
});

test('FA: 첫 시즌이 끝나지 않은 계약은 세지 않습니다', () => {
  const c = both();
  c.deals.data.deals.push(X('FA', '2026-12-05', [I('LG', 'KT', '사선수', null, { role: 'FA', amount: 100000 })], null, { season: 2027, played: false }));
  assert.deepEqual(body(draft.html(c, st()), 3)[0], ['KT', '1명', '8.0', '0명', '-']);
  assert.match(text(timeline.html(c, st())), /사선수 LG → KT총액 10억 원 · 2027시즌부터 적용 · 아직 기록 없음/);
});

const boxes = (h) => h.split('<div class="dm-deal">').slice(1).map((x) => text(x.split('<p class="sc-note">')[0]));
test('거래 상자: 손익이 큰 순서이고, 종류와 구단으로 좁힙니다', () => {
  const all = boxes(draft.html(both(), st()));
  assert.deepEqual(all, [
    'KT +6.3가선수(내야수) 7.0 / 2022년 3라운드 지명권 → 박지명 1.2트레이드 /  2021.05.12 /  기사LG -6.3나선수(내야수) 1.9 / 현금 1억 원',
    'NC +0.5양도금 3억 원2차 드래프트 /  2019.11.20 /  기사LG -0.5다선수(내야수) -0.5']);
  // 연표에서 쓰는 종류(FA)가 주소에 남아 있으면 전체를 봅니다.
  assert.equal(boxes(draft.html(both(), st({ mk: 'fa' }))).length, 2);
  assert.equal(boxes(draft.html(both(), st({ team: 'LG' }))).length, 2);
  assert.match(draft.html(both(), st({ mk: 'second', team: 'KT' })), /조건에 맞는 거래가 없습니다/);
});

test('거래 상자: 세 구단 거래, 다시 넘긴 지명권, 받은 것이 없는 구단', () => {
  const c = both();
  c.deals.data.deals = [X('트레이드', '2021-05-12', [I('LG', 'KT', '가선수', 3), I('KT', 'NC', '나선수', 1), pickRight('NC', 'KT', { pick_team: 'SSG', war: null })], { KT: 2, NC: 1, LG: -3 })];
  const [b] = boxes(draft.html(c, st()));
  assert.match(b, /^KT \+2\.0가선수\(내야수\) 3\.0 \/ 2022년 3라운드 지명권 → SSG에 다시 넘김/);
  assert.match(b, /LG -3\.0받은 것 없음NC \+1\.0나선수/);
  assert.match(text(timeline.html(c, st())), /가선수\(LG → KT\), 나선수\(KT → NC\)/);
});

test('구단별 이력: 요약, 지명 순서, 지명권·입단·1군 기록 표시', () => {
  const h = draft.html(both(), st({ dview: 'team', team: 'LG' }));
  assert.deepEqual([...h.matchAll(/<div class="sc-kpi">(.*?)<\/div>/g)].map((m) => text(m[1])), ['지명 통산 WAR4.5', '지명 구단 WAR6.5', 'WAR 5 이상1명', '이적 손익-6.8']);
  assert.deepEqual(body(h).map((r) => [r[0], r[1], ...r.slice(4)]), [
    ['1차', '김세찌', '-', '-'], ['1R 5순위', '김두리', '-1.5', '0.5'], ['2R 11순위', '김하나', '6.0', '6.0']]);
  assert.ok(!/href[^>]*>김세찌/.test(h) && /href="player-analytics\?id=7">김하나/.test(h));
  const kt = draft.html(both(), st({ dview: 'team', team: 'KT' }));
  assert.match(text(kt), /2027년 신인지명아직 1군 기록 없음/);
  assert.match(text(kt), /이하나NC 지명권/);
  assert.match(text(kt), /이두리입단하지 않음/);
  assert.match(kt, /<details class="dm-det" open><summary>2020년/);
});

test('구단별 이력: 구단을 고르지 않았거나 없는 이름이면 목록의 첫 구단입니다', () => {
  assert.deepEqual(plain(draft.teams(both())), ['KT', 'LG', 'NC']);
  assert.equal(draft.teamOf(both(), st()), 'KT');
  assert.equal(draft.teamOf(both(), st({ team: '없음' })), 'KT');
  assert.match(draft.html(both(), st({ dview: 'team' })), /KT 신인지명/);
});

const lines = (h) => [...h.matchAll(/<div class="dm-ev">(.*?)<\/div><\/div>/g)].map((m) => text(m[1]));
test('연표: 새로운 일부터, 보상선수는 발표한 날에 따로 적습니다', () => {
  const l = lines(timeline.html(both(), st({ all: true })));
  assert.deepEqual(l.map((x) => x.slice(0, 5)), ['12.21', '09.21', '05.12', '12.20', '12.10', '11.20', '08.26', '07.01', '09.10']);
  assert.equal(l[0], '12.21트레이드바선수 LG → NC2027시즌부터 적용 · 아직 기록 없음 · 기사');
  assert.equal(l[2], '05.12트레이드가선수·2022년 3라운드 지명권(박지명)(LG) ↔ 나선수·현금 1억 원(KT)손익 KT +6.3 · LG -6.3 · 기사');
  assert.equal(l[3], '12.20보상선수마선수 KT → NC라선수 FA 보상 · 새 구단에서 WAR 2.5 · 기사');
  assert.equal(l[4], '12.10FA라선수 NC → KT총액 40억 원 · 보상금 2억 3000만 원 · 새 구단에서 WAR 8.0 · 기사');
  assert.match(l[6], /2020년 신인 2차 지명 3명/);
  assert.match(l[6], /통산 WAR 상위: 김하나\(LG\) 6\.0$/);
});

test('연표: 최근 세 해만 보이다가 모두 보고, 구단과 종류로 좁힙니다', () => {
  const years = (x) => [...timeline.html(both(), st(x)).matchAll(/<h4>(\d+)<\/h4>/g)].map((m) => m[1]);
  assert.deepEqual(years({}), ['2026', '2021', '2020']);
  assert.match(timeline.html(both(), st()), /data-all="1">2018년까지 모두 보기/);
  assert.deepEqual(years({ all: true }), ['2026', '2021', '2020', '2019', '2018']);
  assert.deepEqual(years({ mk: 'second' }), ['2019']);
  assert.deepEqual(lines(timeline.html(both(), st({ team: 'NC', all: true }))).map((x) => x.slice(5, 9)), ['트레이드', '보상선수', 'FA라선', '2차 드']);
  assert.match(timeline.html(both(), st({ team: '없음' })), /조건에 맞는 지명이나 이적이 없습니다/);
});

test('한쪽 주소만 실패하면 그 카드에만 적고, 다시 받을 때 받은 쪽은 두 번 받지 않습니다', async () => {
  const wire = { season: 2026, years: [2020], keys: ['year', 'team', 'war'], picks: [[2020, 'LG', 1.5]] }, called = [];
  const net = (bad) => async (url) => { called.push(url.split('/').pop()); const k = url.endsWith('draft') ? wire : moves(); return url.endsWith(bad) ? { ok: false, status: 503 } : { ok: true, json: async () => plain(k) }; };
  const first = await draft.load('b', null, net('deals'));
  assert.deepEqual([first.ok, first.draft.ok, first.deals.error], [false, true, 'HTTP 503']);
  assert.deepEqual(plain(first.draft.data.picks), [{ year: 2020, team: 'LG', war: 1.5 }]);
  const again = await draft.load('b', first, net('없음'));
  assert.deepEqual([again.ok, called], [true, ['draft', 'roster_deals', 'roster_deals']]);

  const c = both();
  c.deals = { ok: false, error: 'x' };
  for (const dview of ['cmp', 'team', 'line']) assert.equal((draft.html(c, st({ dview })).match(/이적 자료를 불러오지 못했습니다/g) || []).length, 1, dview);
  assert.match(draft.html(c, st()), /지명 연도별 통산 WAR/);
  const d = both();
  d.draft = { ok: false, error: 'x' };
  for (const dview of ['cmp', 'team', 'line']) assert.equal((draft.html(d, st({ dview })).match(/신인지명 자료를 불러오지 못했습니다/g) || []).length, 1, dview);
  assert.match(draft.html(d, st()), /손익이 컸던 거래/);
  assert.deepEqual((await draft.load('b', null, async () => ({ ok: true, json: async () => ({}) }))).draft.error, '응답 모양이 다릅니다');
});

test('글자는 바꿔 적고, http 가 아닌 출처는 링크로 만들지 않습니다', () => {
  const c = both();
  c.deals.data.deals = [X('트레이드', '2021-05-12', [I('LG', 'KT', '<b>가</b>', 7)], { KT: 7, LG: -7 }, { source_url: 'javascript:alert(1)' })];
  for (const dview of ['cmp', 'line']) {
    const h = draft.html(c, st({ dview }));
    assert.ok(!h.includes('<b>가</b>') && !h.includes('javascript:'), dview);
  }
});

test('금액과 도움말', () => {
  assert.deepEqual([30000, 23000, 5000, 0].map(deals.won), ['3억 원', '2억 3000만 원', '5000만 원', '0 원']);
  for (const [k, t] of Object.entries(draft.TIPS)) assert.ok(t.html || (t.label && t.desc), k);
  const used = new Set([...`${draft.html(both(), st())}`.matchAll(/data-tip="(\w+)"/g)].map((m) => m[1]));
  for (const k of used) assert.ok(draft.TIPS[k], k);
});

test('휴대폰: 지명 성과에서 정렬한 칸이 구단 옆으로 옵니다', () => {
  const keys = (x) => [...draft.html(both(), st(x)).split('</thead>')[0].matchAll(/data-key="(\w+)"/g)].map((m) => m[1]).join();
  assert.equal(keys({ sort: 'played' }), 'war,own,five,played');
  assert.equal(keys({ sort: 'played', phone: true }), 'played,war,own,five');
  assert.deepEqual(body(draft.html(both(), st({ sort: 'played', phone: true })))[0].slice(0, 4), ['1', 'LG', '2명', '4.5']);
});
