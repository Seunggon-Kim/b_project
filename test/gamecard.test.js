// 투수 게임 카드(게임 로그 표의 Card 단추, 2027-01-01).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

for (const f of ['futtables', 'quicklook', 'movement', 'arsenal', 'gamelog', 'gamepas', 'gamecard']) await import(`../dashboard_js/js/player-analytics/${f}.js`);
const { gamecard: C, gamelog: G } = globalThis.PlayerAnalytics;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const LOG = { game_id: '20260417HTOB02026', game_date: 20260417, home: 'OB', away: 'HT', side: 'A', w: 1, l: 0, sv: 0, hld: 0, gs: 1,
  outs: 15, h: 5, r: 0, er: 0, hr: 0, bb: 2, so: 8, np: 4, tbf: 2, home_r: 3, away_r: 7 };
const p = (o) => ({ pitch_type: '직구', px: 0, pz: 2.5, sz_top: 3.5, sz_bot: 1.5, speed: 150, pfx_x: 5, pfx_z: 15, pitch_result: '타격',
  game_date: 20260417, bat_side: 'R', balls: 0, strikes: 0, inning: 1, game_no: '0', ...o });
const PLAYER = { player_id: '51648', player_name: '이의리', throw: 'L', birthday: 20020616 };
const card = (pitches, all = pitches, log = LOG) => C.html({ player: PLAYER, log, pitches, all, photo: '/photo/51648' });
const text = (h) => h.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('더블헤더는 경기 순번으로 나누고, 순번이 없는 옛 응답이면 섞지 않습니다', () => {
  const one = { ...LOG, game_id: '20260417HTOB12026' }, two = { ...LOG, game_id: '20260417HTOB22026' };
  const all = [p({ game_no: '1' }), p({ game_no: '2' }), p({ game_no: '2' }), p({ game_date: 20260418 })];
  assert.deepEqual([one, two].map((g) => C.pitchesOf(g, [one, two], all).length), [1, 2]);
  const old = all.map(({ game_no: _, ...q }) => q);
  assert.equal(C.pitchesOf(one, [one, two], old).length, 0);
  assert.equal(C.pitchesOf(LOG, [LOG], old).length, 3);
  assert.equal(C.pitchesOf(LOG, [LOG], []).length, 0);
});

test('머리글과 기록 줄: 투수 팀 점수가 먼저이고 나이는 경기 날 기준입니다', () => {
  const t = text(card([p({ pitch_result: '헛스윙' }), p({ pitch_result: '스트라이크' }), p({ pitch_result: '볼' }), p()]));
  assert.match(t, /이의리\|KIA, 좌투, 23세\|KIA 7 : 3 두산\|2026-04-17 원정, 선발, 승리투수/);
  assert.match(t, /타자\|2\|투구 수\|4\|헛스윙\|1\|CSW%\|50\.0/);
  assert.ok(!t.includes('가운데 추적 기록이'));
  assert.match(text(card([p()])), /투구 4개 가운데 추적 기록이 있는 1개만/);
});

test('구종별 기록: 선구 지표 분모가 사이트의 다른 화면과 같습니다', () => {
  const ps = [p({ pitch_result: '헛스윙', px: 2 }), p({ pitch_result: '볼', px: 2 }), p({ pitch_result: '파울' }), p({ pitch_result: '스트라이크', speed: 146 })];
  const row = text(C.typeTable(globalThis.PlayerAnalytics.arsenal.groups(ps), ps, [...ps, p({ speed: 144 })])).split('포심 패스트볼|')[1].split('|');
  // 공 4, 100%, 149.0(시즌 148.0), 최고 150, 수직 38.1, 수평 12.7, Strike 75, Zone 50, Chase 50, Whiff 50, CSW 50
  assert.deepEqual(row.slice(0, 12), ['4', '100.0', '149.0', '+1.0', '150', '38.1', '12.7', '75.0', '50.0', '50.0', '50.0', '50.0']);
});

test('투구 순서: 이닝 구분선은 이닝이 바뀌는 자리에만, 이닝이 없으면 넣지 않습니다', () => {
  const ps = [1, 1, 1, 2, 2, 4].map((inning) => p({ inning })), gs = globalThis.PlayerAnalytics.arsenal.groups(ps);
  assert.deepEqual(C.innings(ps).map((q) => [q.inning, q.from, q.to]), [[1, 0, 2], [2, 3, 4], [4, 5, 5]]);
  const svg = C.flowSvg(gs, ps, 800);
  assert.equal(svg.match(/pa-gc-inn"/g).length, 2 * 3);   // 두 자리 × 그림 셋
  assert.deepEqual([...svg.matchAll(/>(\d+)회</g)].map((m) => m[1]), ['1', '2', '4']);
  const old = C.flowSvg(gs, ps.map((q) => ({ ...q, inning: undefined })), 800);
  assert.ok(!old.includes('pa-gc-inn') && !/NaN|undefined/.test(old));
  assert.ok(!/NaN|undefined/.test(C.flowSvg(gs.slice(0, 1), [p()], 300)));
  assert.match(C.pitchText(p({ balls: 2, strikes: 1 }), 36), /37구 포심 패스트볼<\/b> 1회, 150km\/h, 수직 38\.1cm, 수평 12\.7cm \(2-1, 타격\)/);
});

test('구종 끄기: 두 탭에 같은 단추가 있고, 눈금은 켜 둔 공에 맞춥니다', () => {
  const ps = [p({ speed: 150 }), p({ speed: 151 }), p({ speed: 120, pitch_type: '커브' })], gs = globalThis.PlayerAnalytics.arsenal.groups(ps), h = card(ps);
  assert.deepEqual([...h.matchAll(/data-key="([^"]+)" aria-pressed="true"/g)].map((m) => m[1]), ['포심 패스트볼', '커브']);
  assert.equal(h.match(/data-pt="커브"/g).length, 3);   // 무브먼트 점과 시즌 평균 원, 위치 점
  const ticks = (svg) => [...svg.split('수직 무브먼트')[0].matchAll(/text-anchor="end">(-?\d+)</g)].map((m) => Number(m[1]));
  assert.ok(Math.min(...ticks(C.flowSvg(gs, ps, 800))) <= 120);
  assert.ok(Math.min(...ticks(C.flowSvg(gs.slice(0, 1), ps, 800))) >= 148);
  assert.ok(!/NaN|undefined|Infinity|<circle/.test(C.flowSvg([], ps, 800)));
});

test('구간 표: 25구씩(30구 이하는 10구씩) 나누고, 3구 미만 구간은 첫 구간 대비 변화에 쓰지 않습니다', () => {
  assert.deepEqual(C.spans(91), [[0, 25], [25, 50], [50, 75], [75, 91]]);
  assert.deepEqual(C.spans(78), [[0, 25], [25, 50], [50, 78]]);
  assert.deepEqual([C.spans(25), C.spans(3)], [[[0, 10], [10, 20], [20, 25]], [[0, 3]]]);
  const ps = Array.from({ length: 20 }, (_, i) => p({ speed: i < 10 ? 150 : 147, pitch_type: i === 0 || i === 19 ? '커브' : '직구' }));
  const t = text(C.flowTable(globalThis.PlayerAnalytics.arsenal.groups(ps), ps));
  assert.match(t, /포심 패스트볼\|구속\|150\.0\|9구\|147\.0\|9구\|-3\.0/);
  assert.match(t, /커브\|구속\|150\.0\|1구\|147\.0\|1구\|-\|/);
  assert.match(t, /첫 구간 대비 변화/);
});

test('측정 치우침: 3.8cm 부터 알리고, 옛 구단 이름과 더블헤더를 맞춥니다', () => {
  const track = (...rows) => ({ seasons: { 2026: { flow: { games: { rows } } }, 2019: { flow: { games: { rows } } } } });
  assert.equal(C.biasText(track([20260417, '잠실', 'KIA', '두산', 9, 4.95, 1]), LOG), '이 경기는 모든 투수의 수평 무브먼트가 1루 쪽으로 12.6cm 치우쳐 측정됐습니다.');
  assert.match(C.biasText(track([20260417, '잠실', 'KIA', '두산', 9, -2, -2]), LOG), /3루 쪽으로 5\.1cm, 수직 무브먼트가 아래로 5\.1cm/);
  assert.equal(C.biasText(track([20260417, '잠실', 'KIA', '두산', 9, 1.4, 1.4]), LOG), '');
  const g = { game_id: '20190329SKWO22019', game_date: 20190329, home: 'WO', away: 'SK' }, r = (x) => [20190329, '고척', 'SSG', '넥센', 9, x, 0];
  assert.match(C.biasText(track(r(0), r(3)), g), /7\.6cm/);
  assert.equal(C.biasText(track(r(3)), g), '');   // 두 경기 가운데 어느 쪽인지 모르면 알리지 않습니다
  assert.deepEqual([C.biasText(null, LOG), C.biasText({ seasons: {} }, LOG)], ['', '']);
});

test('게임 로그 표: Card 칸은 투수의 2016년부터이고 모든 줄의 칸 수가 같습니다', () => {
  const cells = (h) => h.split('<tr').slice(1).map((r) => (r.match(/<t[hd]/g) || []).length + (r.includes('colspan="2"') ? 1 : 0));
  const now = G.tableHtml('pitcher', [LOG], 2026), old = G.tableHtml('pitcher', [LOG], 2015);
  assert.match(now, /WHIP<\/th><th scope="col" class="pa-gl-card"/);
  assert.match(now, /data-game="20260417HTOB02026"/);
  assert.equal(new Set(cells(now)).size, 1);
  assert.ok(!old.includes('pa-gl-card') && new Set(cells(old)).size === 1);
  assert.ok(!G.tableHtml('batter', [{ ...LOG, pa: 4, ab: 4, b2: 0, b3: 0, rbi: 0, sb: 0, hbp: 0, sf: 0 }], 2026).includes('pa-gl-card'));
});

test('구종 하나, 한쪽 타자, 빠진 값에도 깨지지 않습니다', () => {
  for (const ps of [[p()], [p({ bat_side: null, speed: null, pfx_x: null, pfx_z: null, balls: null, strikes: null })]]) {
    assert.ok(!/NaN|undefined|null|Infinity/.test(card(ps).replace('this.onerror=null', '')));
    const gs = globalThis.PlayerAnalytics.arsenal.groups(ps);
    assert.ok(!/NaN|undefined|null|Infinity/.test(C.flowSvg(gs, ps, 320) + C.flowTable(gs, ps) + C.pitchText(ps[0], 0)));
  }
});

test('화면 연결: 스크립트 순서와, 카드 안에서도 보이는 말풍선', () => {
  const page = read('dashboard_js/pages/player-analytics.html'), at = (f) => page.indexOf(`player-analytics/${f}.js`);
  for (const f of ['futtables', 'quicklook', 'movement', 'arsenal', 'gamelog']) assert.ok(at(f) > 0 && at(f) < at('gamecard'), f);
  assert.match(read('dashboard_js/js/chart-tip.js'), /closest\('dialog\[open\]'\)/);
});
