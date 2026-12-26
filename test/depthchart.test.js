// 뎁스차트 계산과 응답을 봅니다(2026-12-26). 이름과 기록은 모두 지어낸 것입니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SPOTS, actualOf, depthChart, nextOf, sameNames, shares, tally } from '../src/routes/depthchart.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);
const U = (player_id, team_id, pos, n, is_foreign = 0) => ({ season: 2026, player_id, team_id, pos, n, is_foreign });
// 두 구단의 자리마다 붙박이 선수를 한 명씩 둡니다. 번호는 LG 100번대, KT 200번대이고 끝자리가 자리입니다.
const REGULARS = ['LG', 'KT'].flatMap((t, i) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((pos) => U((i + 1) * 100 + pos, t, pos, pos === 10 ? 600 : 5000)));
const P = (player_id, team_id, player_name = `선수${player_id}`, birthday = '19950101') => ({ player_id, team_id, player_name, birthday });
const F = (player_id, vol, war) => ({ player_id, base_season: 2026, vol, war });
const people = (usage) => [...new Map(usage.map((u) => [u.player_id, P(u.player_id, u.team_id)])).values()];

/** 붙박이에 usage 를 더해 다음 시즌을 계산합니다. */
function next(usage = [], opt = {}) {
  const rows = [...REGULARS, ...usage], base = tally(rows), arms = { LG: { SP: [], RP: [] }, KT: { SP: [], RP: [] } };
  return nextOf({
    season: 2026, base, arms, players: people(rows), moves: [], bat: [], pit: [], wrc: [], foreign: [], roster: [], military: [], contracts: [], ...opt,
  });
}
const at = (r, team, spot, id) => r.teams[team][spot].players.find((x) => x.player_id === id);
const spotsOf = (r, id) => Object.entries(r.teams).flatMap(([t, s]) => SPOTS.filter((p) => s[p].players.some((x) => x.player_id === id)).map((p) => `${t}${p}`));

test('3% 기준: 수비 자리는 구단 평균 수비 타석, 지명타자는 구단 평균 지명타자 타석으로 정합니다', () => {
  const base = tally(REGULARS);
  near(base.leastField, 150);
  near(base.leastDh, 18);
  assert.deepEqual(shares({ 3: 149, 4: 150 }, base).map((x) => x.pos), [4]);
  assert.deepEqual(shares({ 3: 149, 10: 17 }, base), []);
  assert.deepEqual(shares({ 0: 300 }, base), [], '수비도 한 경기의 타석만으로는 올리지 않습니다');
});

test('몫: 지명타자 몫을 먼저 떼고 나머지를 수비 타석 비율로 나눕니다. 합은 1입니다', () => {
  const base = tally(REGULARS), r = shares({ 3: 900, 4: 300, 6: 100, 10: 50, 0: 150 }, base);
  assert.deepEqual(r.map((x) => [x.pos, x.main]), [[3, true], [4, false], [10, false]]);
  near(r[0].part, 0.75 * 0.75);
  near(r[2].part, 0.25);
  near(r.reduce((a, x) => a + x.part, 0), 1);
  assert.deepEqual(shares({ 10: 40, 0: 5 }, base), [{ pos: 10, part: 1, main: true }], '수비 자리가 기준에 못 미치면 지명타자가 전부입니다');
});

test('지난 시즌: 시즌 중에 옮긴 야수는 두 팀에 나눠 올리고 기준도 팀마다 봅니다', () => {
  const base = tally([...REGULARS, U(1, 'LG', 3, 1000), U(1, 'KT', 3, 500), U(1, 'KT', 4, 100)]);
  const r = actualOf(base, { LG: { SP: [], RP: [] }, KT: { SP: [], RP: [] } });
  const x = r.LG[3].find((q) => q.player_id === 1);
  assert.deepEqual([x.n, x.share, x.main], [1000, 1000 / 6000, true]);
  assert.equal(r.KT[3].find((q) => q.player_id === 1).n, 500);
  assert.ok(!r.KT[4].some((q) => q.player_id === 1));
  assert.deepEqual(r.LG[3].map((q) => q.player_id), [103, 1], '많이 나온 순서입니다');
});

test('다음 시즌: 예측 타석과 WAR 을 맡은 몫대로 나누고, 합계에는 모두 넣습니다', () => {
  const r = next([U(1, 'LG', 3, 900), U(1, 'LG', 4, 300)], { bat: [F(1, 400, 2), F(103, 500, 1.5)], wrc: [{ player_id: 1, base_season: 2026, wrc_plus: 120 }] });
  const a = at(r, 'LG', 3, 1), b = at(r, 'LG', 4, 1);
  assert.deepEqual([a.vol, a.war, a.main, a.wrc], [300, 1.5, true, 120]);
  assert.deepEqual([b.vol, b.war, b.main], [100, 0.5, false]);
  near(a.share, 900 / 5900);
  near(r.teams.LG[3].war, 3);
  assert.equal(r.teams.LG[3].plus, false);
});

test('다음 시즌: 예측이 없는 타자는 숫자를 비우고 지난 시즌 타석 순으로 뒤에 둡니다. +는 붙지 않습니다', () => {
  const r = next([U(1, 'LG', 3, 200), U(2, 'LG', 3, 900)], { bat: [F(1, 100, 0.2)] });
  assert.deepEqual(r.teams.LG[3].players.map((x) => [x.player_id, x.war]), [[1, 0.2], [103, null], [2, null]]);
  assert.equal(r.teams.LG[3].plus, false);
});

test('소속: 이적한 구단으로 옮기고, 은퇴·해외·무소속은 뺍니다', () => {
  const usage = [1, 2, 3, 4].map((id) => U(id, 'LG', 5, 1000));
  const move = (move_id, player_id, to_team, season = 2027) => ({ move_id, player_id, season, from_team: 'LG', to_team, announced: '2026-12-01' });
  const players = [...people(REGULARS), P(1, 'LG'), P(2, 'LG'), P(3, 'LG'), P(4, null)];
  const r = next(usage, { players, moves: [move(1, 1, 'KT'), move(2, 2, '은퇴'), move(3, 3, '해외')] });
  assert.deepEqual([1, 2, 3, 4].map((id) => spotsOf(r, id)), [['KT5'], [], [], []]);
  near(at(r, 'KT', 5, 1).share, 1000 / 9000, '지금 팀 기록이 없으면 그 자리를 맡았던 팀의 비율입니다');
});

test('군 복무로 빠지는 시즌이면 예측이 없는 타자도 뺍니다', () => {
  const usage = [1, 2, 3].map((id) => U(id, 'LG', 5, 1000));
  const military = [{ player_id: 1, out_from: 2027, out_to: 2028 }, { player_id: 2, out_from: 2024, out_to: 2026 }, { player_id: 3, out_from: null, out_to: null }];
  const pit = [{ ...F(1, 60, 1), role: 'RP' }];
  const r = next(usage, { military, pit });
  assert.deepEqual([1, 2, 3].map((id) => spotsOf(r, id)), [[], ['LG5'], ['LG5']]);
});

test('국내 투수는 예측이 있는 선수만, 예측의 역할 한 곳에 전부 올립니다', () => {
  const r = next([], { pit: [{ ...F(101, 120, 2.5), role: 'SP' }] });
  assert.deepEqual(spotsOf(r, 101), ['LGSP']);
  assert.deepEqual(spotsOf(r, 201), []);
  assert.deepEqual([at(r, 'LG', 'SP', 101).vol, r.teams.LG.SP.war], [120, 2.5]);
});

const HIRE = (player_id, team_id, more = {}) => ({ kind: '외국인', player_id, player_name: `외국인${player_id ?? more.pos}`, team_id, quota: '외국인', is_new: 0, pos: null, ...more });
const ABROAD = (player_id, role, more = {}) => ({ player_id, base_season: 2026, role, vol_mix: 500, war_mix: 3, vol_dom: 400, war_dom: 2, ...more });

test('외국인: 명단에 있는 선수만 올리고 자리의 맨 위에 둡니다', () => {
  const r = next([U(1, 'LG', 3, 2000, 1), U(2, 'LG', 3, 2000, 1)], { roster: [HIRE(1, 'KT')], foreign: [ABROAD(1, 'BAT'), ABROAD(2, 'BAT')], bat: [F(203, 600, 1)] });
  assert.deepEqual(r.teams.KT[3].players.map((x) => [x.player_id, x.foreign, x.war]), [[1, true, 3], [203, false, 1]]);
  assert.deepEqual(spotsOf(r, 2), []);
});

test('외국인 타자의 둘째 자리는 몫이 30% 이상일 때만 올리고, 남은 자리의 합은 예측 전체입니다', () => {
  const opt = { roster: [HIRE(1, 'LG')], foreign: [ABROAD(1, 'BAT')] };
  const small = next([U(1, 'LG', 3, 2000, 1), U(1, 'LG', 7, 800, 1)], opt);
  assert.deepEqual(spotsOf(small, 1), ['LG3']);
  assert.deepEqual([at(small, 'LG', 3, 1).vol, at(small, 'LG', 3, 1).war], [500, 3]);
  const big = next([U(1, 'LG', 3, 2000, 1), U(1, 'LG', 7, 1000, 1)], opt);
  assert.deepEqual(spotsOf(big, 1), ['LG3', 'LG7']);
  near(at(big, 'LG', 3, 1).war + at(big, 'LG', 7, 1).war, 3);
});

test('외국인: 아시아쿼터는 dom, 예측이 없거나 새로 온 선수는 이름만 두고 합계에 +를 붙입니다', () => {
  const roster = [HIRE(1, 'LG', { pos: 'SP' }), HIRE(2, 'LG', { pos: 'RP', quota: '아시아쿼터' }), HIRE(3, 'KT', { pos: 'RP', quota: '아시아쿼터' }), HIRE(null, 'KT', { pos: '8', is_new: 1 }),
    HIRE(4, 'KT', { pos: 'SP' })];
  const r = next([], { roster, foreign: [ABROAD(1, 'SP'), ABROAD(2, 'SP'), ABROAD(4, 'RP', { vol_mix: null, war_mix: null })] });
  assert.equal(at(r, 'LG', 'SP', 1).war, 3);
  assert.equal(at(r, 'LG', 'SP', 2).war, 2, '예측이 있으면 자리는 예측의 역할을 따릅니다');
  assert.deepEqual([r.teams.LG.SP.plus, r.teams.KT.RP.plus, r.teams.KT[8].plus], [false, true, true]);
  assert.deepEqual([at(r, 'KT', 'RP', 4).war, at(r, 'KT', 'RP', 3).vol, at(r, 'KT', 8, null).name], [null, null, '외국인8']);
});

test('발표되지 않은 외국인 자리가 있는 구단을 셉니다', () => {
  const full = ['SP', 'SP', 'RP'].map((pos) => HIRE(null, 'LG', { pos })).concat(HIRE(null, 'LG', { pos: 'RP', quota: '아시아쿼터' }));
  assert.deepEqual(next([], { roster: full }).open, ['KT']);
  assert.deepEqual(next([], { roster: full.slice(1) }).open, ['LG', 'KT']);
  assert.deepEqual(next([], { roster: full.slice(0, 3) }).open, ['LG', 'KT']);
});

test('FA 표시: 명단에 있으면 붙고, 계약이나 이적이 들어오면 사라집니다. 소속이 비어도 뛰던 팀에 둡니다', () => {
  const usage = [U(1, 'LG', 5, 1000)], roster = [{ kind: 'FA', player_id: 1, player_name: '선수1' }], players = [...people(REGULARS), P(1, null)];
  const a = next(usage, { roster, players });
  assert.deepEqual([spotsOf(a, 1), at(a, 'LG', 5, 1).fa, at(a, 'LG', 5, 105).fa], [['LG5'], true, false]);
  assert.equal(at(next(usage, { roster, contracts: [{ player_id: 1 }] }), 'LG', 5, 1).fa, false);
  const moved = next(usage, { roster, moves: [{ move_id: 1, player_id: 1, season: 2027, from_team: 'LG', to_team: 'KT' }] });
  assert.deepEqual([spotsOf(moved, 1), at(moved, 'KT', 5, 1).fa], [['KT5'], false]);
});

test('같은 이름: 태어난 해, 해가 같으면 월, 월도 같으면 일까지 적습니다', () => {
  const tag = (...days) => { const r = sameNames(days.map((birthday, i) => ({ player_id: i + 1, name: '가나다', birthday }))); return days.map((_, i) => r[i + 1]?.tag); };
  assert.deepEqual(tag('20020305', '20030305'), ['02년생', '03년생']);
  assert.deepEqual(tag('20020305', '20021105'), ['02년 3월생', '02년 11월생']);
  assert.deepEqual(tag('20020305', '20020309', '19990101'), ['02년 3월 5일생', '02년 3월 9일생', '99년생']);
  assert.deepEqual(tag('20020305'), [undefined]);
  assert.equal(sameNames([{ player_id: 1, name: '가', birthday: '20020305' }, { player_id: 2, name: '가', birthday: '20030305' }])[1].birth, '2002.03.05');
  assert.deepEqual(sameNames([1, 1].map((player_id) => ({ player_id, name: '가', birthday: '20020305' }))), {}, '두 자리에 올린 한 선수는 겹친 것이 아닙니다');
});

// ---- 경로 ----
const TABLES = {
  usage: [...REGULARS, U(1, 'LG', 3, 1000), U(2, 'LG', 5, 1000), U(3, 'LG', 1, 300), U(3, 'KT', 1, 100)],
  players: [...people(REGULARS), P(1, 'LG', '홍길동', '20020305'), P(2, 'LG', '홍길동', '19990101'), P(3, 'KT', '임꺽정')],
  innings: [{ player_id: 3, ip_sp: 80, ip_rp: 0 }, { player_id: 101, ip_sp: 940, ip_rp: 0 }],
  bat: [F(1, 401.26, 1.23456)], pit: [{ ...F(3, 90.4, 1), role: 'SP' }], wrc: [{ player_id: 1, base_season: 2026, wrc_plus: 99.6 }], foreign: [ABROAD(9, 'BAT')],
  roster: [], military: [{ player_id: 102, out_from: 2027, out_to: 2028, status: '복무 중', source_url: 'https://x.test/a' }], contracts: [], moves: [],
};
const KEY = [[/FROM player_moves/, 'moves'], [/^SELECT player_id, player_name/, 'players'], [/^SELECT season, team_id/, 'usage'], [/FROM pitcher_war_season/, 'innings'],
  [/FROM batter_war_forecast/, 'bat'], [/FROM pitcher_war_forecast/, 'pit'], [/FROM batter_wrc_forecast/, 'wrc'], [/FROM foreign_war_forecast/, 'foreign'],
  [/FROM depth_roster/, 'roster'], [/FROM player_military/, 'military'], [/FROM fa_contracts/, 'contracts']];
const get = (t) => depthChart(new Request('https://x.test/stats/depth_chart'), { MYSQL: { prepare(sql) {
  const key = KEY.find(([re]) => re.test(sql))[1];
  return { bind() { return this; }, async all() { if (t[key] instanceof Error) throw t[key]; return { results: t[key] }; } };
} } });

test('응답: 이름을 붙이고 수를 맞춥니다. 두 팀에서 던진 투수의 이닝은 상대한 타석으로 나눕니다', async () => {
  const b = await (await get(TABLES)).json();
  assert.deepEqual([b.season, b.next_season, b.open], [2026, 2027, ['LG', 'KT']]);
  assert.deepEqual(Object.keys(b.actual.LG), SPOTS.slice().sort((x, y) => (Number(x) || 99) - (Number(y) || 99)));
  assert.deepEqual(b.actual.LG[3][1], { player_id: 1, name: '홍길동', tag: '02년생', birth: '2002.03.05', main: true, n: 1000, share: 17 });
  assert.deepEqual(b.actual.LG.SP.map((x) => [x.player_id, x.n, x.share]), [[101, 940, 94], [3, 60, 6]]);
  assert.deepEqual(b.actual.KT.SP.map((x) => [x.player_id, x.n, x.share]), [[3, 20, 100]]);
  assert.deepEqual(b.next.LG[3].players[0], {
    player_id: 1, name: '홍길동', tag: '02년생', birth: '2002.03.05', main: true, foreign: false, fa: false, vol: 401, war: 1.2346, wrc: 100, share: 17,
  });
  assert.deepEqual(b.next.KT.SP.players.map((x) => [x.player_id, x.vol, x.share, x.tag]), [[3, 90, 100, null]]);
});

test('병역의 상태·기간·출처와 빠진 선수는 나가지 않습니다', async () => {
  const text = await (await get(TABLES)).text(), b = JSON.parse(text);
  assert.doesNotMatch(text, /out_from|out_to|status|복무|x\.test|military/);
  assert.ok(b.actual.LG[2].some((x) => x.player_id === 102));
  assert.doesNotMatch(JSON.stringify(b.next), /"player_id":102\b/);
  assert.deepEqual(b.next.LG[2], { war: 0, plus: false, players: [] });
});

test('예측·명단·병역을 못 읽거나 기준 시즌이 다르면 next 만 비웁니다', async () => {
  for (const k of ['bat', 'pit', 'wrc', 'foreign', 'roster', 'military', 'contracts']) {
    const r = await get({ ...TABLES, [k]: new Error('no table') }), b = await r.json();
    assert.deepEqual([r.status, b.next, b.open, b.actual.LG[3].length], [200, null, [], 2], k);
  }
  for (const k of ['bat', 'pit', 'wrc', 'foreign']) {
    assert.equal((await (await get({ ...TABLES, [k]: [] })).json()).next, null, k);
    assert.equal((await (await get({ ...TABLES, [k]: TABLES[k].map((x) => ({ ...x, base_season: 2025 })) })).json()).next, null, k);
  }
  assert.ok((await (await get({ ...TABLES, moves: new Error('x') })).json()).next, '이적을 못 읽으면 이적 없이 보입니다');
});

test('기용 기록을 못 읽으면 오류이고, 비었으면 빈 응답입니다', async () => {
  for (const k of ['usage', 'players', 'innings']) assert.ok((await get({ ...TABLES, [k]: new Error('x') })).status >= 500, k);
  assert.deepEqual(await (await get({ ...TABLES, usage: [] })).json(), { season: null, next_season: null, open: [], actual: {}, next: null });
});
