// 상대 전적 화면: 계산과 그리기(dashboard_js/js/matchup/view.js), 페이지 연결, 메뉴(2026-12-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import '../dashboard_js/js/player-analytics/movement.js';
import '../dashboard_js/js/matchup/view.js';

const M = globalThis.Matchup;
const W = { 2025: { '1B': 0.9, '2B': 1.2, '3B': 1.6, HR: 2, BB: 0.7, HBP: 0.75 }, 2026: { '1B': 0.8, '2B': 1.1, '3B': 1.5, HR: 1.9, BB: 0.6, HBP: 0.65 } };
const ball = (o = {}) => { const p = ['포심 패스트볼', 145, '볼', 0, 0, 0.1, 2.5, -10, 40, 3.4, 1.6]; Object.entries(o).forEach(([k, v]) => { p[k] = v; }); return p; };
const pa = (o) => ({ d: 20250501, g: 'g1', st: '문학', inn: '1회말', out: 0, base: '', me: 'SSG', op: 'KIA', sm: 0, so: 0, res: '삼진', c: 'SO', desc: '삼진 아웃', p: [ball(), ball({ 2: '헛스윙', 4: 2 })], ...o });
const PAS = [
  pa({}), pa({ g: 'g1', inn: '3회말', c: 'HR', res: '홈런', p: [ball({ 2: '타격' })] }),
  pa({ d: 20260502, g: 'g2', c: 'BB', res: '볼넷' }), pa({ d: 20260702, g: 'g3', c: '1B', res: '안타', base: '2', out: 2, p: [ball({ 2: '타격', 5: null, 6: null, 7: null, 8: null })] }),
];
const setup = (pas = PAS, state = {}) => { M.setData({ w: W, pas, bat: {}, pit: {}, zt: 3.5, zb: 1.5 }); Object.assign(M.S, { yr: '', by: 'year', view: 'catcher', more: false, sel: '', sub: -1, ball: -1, col: 'res' }, state); };
const rowsOf = (html) => [...html.split('<tbody>')[1].split('</tbody>')[0].matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((c) => c[1].replace(/<[^>]*>/g, '')));

test('합계: 타수·안타와 해마다 다른 wOBA 가중치', () => {
  setup();
  const t = M.tally(PAS);
  assert.deepEqual([t.pa, t.ab, t.h, t.hr, t.bb, t.so], [4, 3, 2, 1, 1, 1]);
  assert.equal(M.ops(t), (3 / 4 + 5 / 3).toFixed(3));
  assert.equal(M.woba(t), ((2 + 0.6 + 0.8) / 4).toFixed(3).replace(/^0/, ''));
  M.setData({ w: {}, pas: PAS, bat: {}, pit: {} });
  assert.equal(M.woba(M.tally(PAS)), '-');   // 가중치를 못 읽으면 숫자를 지어내지 않습니다
});

test('월별: 여러 해의 같은 달을 한 줄로 합칩니다', () => {
  setup(PAS, { by: 'month' });
  assert.deepEqual(rowsOf(M.period(PAS)).map((r) => r.slice(0, 2)), [['5월', '3'], ['7월', '1']]);
  setup(PAS, { by: 'year' });
  assert.deepEqual(rowsOf(M.period(PAS)).map((r) => r.slice(0, 2)), [['2026', '2'], ['2025', '2']]);
});

test('상황별: 주자·2사·2스트라이크로 나눕니다', () => {
  setup();
  assert.deepEqual(rowsOf(M.situ(PAS)).map((r) => r.slice(0, 2)), [['주자 없음', '3'], ['주자 있음', '1'], ['득점권(주자 2·3루)', '1'], ['2사', '1'], ['2스트라이크에서 끝난 타석', '2']]);
});

test('투구 위치: 추적된 공만 세고, 투수 시점은 좌우를 뒤집습니다', () => {
  setup();
  const html = M.loc(M.pitches(PAS));
  assert.match(html, /투구 6개 중 5개가 추적되었습니다\./);
  const x = (h) => Number(/class="d"[^>]*cx="([\d.]+)"/.exec(h)[1]);
  M.S.view = 'pitcher';
  assert.ok(Math.abs(x(html) + x(M.loc(M.pitches(PAS))) - 300) < 0.2);
});

test('추적: 고른 기록에 위치도 무브먼트도 없으면 그림 대신 안내문을 보여 줍니다', () => {
  setup();
  assert.equal(M.tracked(M.pitches(PAS)), true);
  assert.equal(M.tracked(M.pitches([PAS[3]])), false);
  assert.match(M.NO_TRACK, /2016년 6월부터/);
});

test('선수 전체 성적: 문자중계가 있는 2008년부터, 투수는 상대 타자 기준으로 바꿉니다', () => {
  const s = { season: 2025, plate_appearance: 500, at_bat: 430, hits: 130, double: 20, triple: 1, home_run: 30, base_on_balls: 60, hit_by_pitch: 5, strikeout: 100, sacrifice_fly: 4, sacrifice_bunts: 1, total_batters_faced: 700 };
  const p = { batter_seasons: [s, { ...s, season: 2007 }], pitcher_seasons: [s] };
  assert.deepEqual(M.seasonsOf(p, 'b'), { 2025: { pa: 500, ab: 430, h: 130, b2: 20, b3: 1, hr: 30, bb: 60, hbp: 5, so: 100, sf: 4 } });
  assert.deepEqual([M.seasonsOf(p, 'p')[2025].pa, M.seasonsOf(p, 'p')[2025].ab], [700, 630]);
  assert.deepEqual(M.seasonsOf({}, 'b'), {});
});

test('가중치: 표의 행을 결과별 값으로 바꿉니다', () => {
  assert.deepEqual(M.weightsOf([{ season: 2025, fg_w1B: 0.9, fg_w2B: 1.2, fg_w3B: 1.6, fg_wHR: 2, fg_wBB: 0.7, fg_wHBP: 0.75 }]), { 2025: W[2025] });
  assert.deepEqual(M.weightsOf(null), {});
});

test('스트라이크존: 추적된 공의 평균이고, 없으면 기본값입니다', () => {
  assert.deepEqual(M.zoneOf([pa({ p: [ball({ 9: 3.6, 10: 1.8 }), ball({ 9: 3.4, 10: 1.6 }), ball({ 9: null, 10: null })] })]), { zt: 3.5, zb: 1.7000000000000002 });
  assert.deepEqual(M.zoneOf([]), { zt: 3.5, zb: 1.5 });
});

test('목록 정렬: 숫자는 큰 순서, 값이 없으면 늘 맨 아래입니다', () => {
  const r = (name, o) => ({ who: { name, team: '', throw: 'R', bat: 'R' }, y0: 2010, y1: 2020, pa: 10, ab: 10, h: 3, b2: 0, b3: 0, hr: 0, bb: 0, hbp: 0, so: 0, sf: 0, wn: 2.7, ...o });
  const rows = [r('가', { h: 2 }), r('나', { ab: 0, h: 0, wn: null }), r('다', { h: 5, wn: 4 })];
  const names = (k, asc) => M.sorted(rows, { k, asc }, 'p').map(([x]) => x.who.name).join('');
  assert.deepEqual([names(12, false), names(12, true), names(16, false), names(0, true)], ['다가나', '가다나', '다가나', '가나다']);
});

test('공 목록: 추적이 없는 타석은 위치·무브먼트 칸과 그림을 뺍니다', () => {
  setup(PAS, { by: 'game', sel: 'g1', sub: 0 });
  assert.match(M.pitRow(PAS[0]), /좌우 위치 \(cm\)/);
  assert.doesNotMatch(M.pitRow(PAS[3]), /cm\)|<svg/);
});

test('글자: DB 와 검색 결과의 글자를 HTML 로 읽지 않습니다', () => {
  const bad = '<img src=x onerror=1>';
  setup([pa({ res: bad, st: bad, me: bad, op: bad, desc: bad, p: [ball({ 0: bad, 2: bad })] })], { by: 'game', sel: 'g1', sub: 0 });
  const list = M.data().pas, all = M.period(list) + M.types(M.pitches(list)) + M.loc(M.pitches(list)) + M.mvmt(M.pitches(list));
  assert.ok(!all.includes('<img'), all.match(/.{60}<img/)?.[0]);
});

test('페이지: 스크립트 순서와 화면이 쓰는 자리', () => {
  const html = readFileSync('dashboard_js/pages/matchup.html', 'utf8'), js = readFileSync('dashboard_js/js/matchup/page.js', 'utf8');
  const at = (f) => html.indexOf(`js/${f}.js`);
  for (const f of ['config', 'theme-toggle', 'nav', 'chart-tip', 'player-analytics/movement', 'matchup/view', 'matchup/page']) assert.ok(at(f) > 0, f);
  assert.ok(at('config') < at('matchup/page') && at('matchup/view') < at('matchup/page') && at('player-analytics/movement') < at('matchup/view'));
  for (const id of ['in-b', 'in-p', 'ls-b', 'ls-p', 'yr', 'app']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /css\/matchup\.css/);
  assert.doesNotMatch(html + js + readFileSync('dashboard_js/js/matchup/view.js', 'utf8'), /https:\/\/(bstats\.pages\.dev|kbo-api)/);
});

test('메뉴: 모든 페이지가 같은 9개 링크를 같은 순서로 둡니다', () => {
  const want = ['홈', '팀 통계', '선수 통계', '선수 분석', '상대 전적', '아티클', '요인 통계', '데이터 탐색', '데이터 관리'];
  const pages = readdirSync('dashboard_js/pages').filter((f) => f.endsWith('.html')).map((f) => `dashboard_js/pages/${f}`);
  for (const f of ['dashboard_js/index.html', ...pages]) {
    const html = readFileSync(f, 'utf8');
    const nav = /<nav class="nav">([\s\S]*?)<\/nav>/.exec(html)[1];
    assert.deepEqual([...nav.matchAll(/class="nav-link[^"]*">([^<]+)</g)].map((m) => m[1]), want, f);
    assert.match(nav, f.endsWith('index.html') ? /href="pages\/matchup"/ : /href="matchup"/, f);
  }
  assert.match(readFileSync('dashboard_js/pages/matchup.html', 'utf8'), /href="matchup" class="nav-link active"/);
});

test('메뉴: 접히는 폭이 CSS 와 nav.js 에서 같습니다', () => {
  const css = readFileSync('dashboard_js/css/style.css', 'utf8'), js = readFileSync('dashboard_js/js/nav.js', 'utf8');
  const fold = Number(/@media \(max-width: (\d+)px\) \{\s*\/\* JS 활성 시/.exec(css)[1]);
  assert.ok(fold >= 920, `9개가 한 줄에 들어가지 않는 폭: ${fold}`);
  assert.ok(js.includes(`(min-width: ${fold + 1}px)`));
  assert.ok(css.includes(`@media (min-width: ${fold + 1}px) and (max-width: 1400px)`));
});
