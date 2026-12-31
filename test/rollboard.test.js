// 선수 통계 '롤링' 묶음(Savant Rolling Windows 모양: THEN·NOW·Δ 카드, 2026-12-21)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/columns.js', 'utf8'), ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/rollboard.js', 'utf8'), ctx);
const B = ctx.TeamStats.rollboard;

const plain = (x) => JSON.parse(JSON.stringify(x));

test('지표: wOBA·타율·장타율, 모르는 값은 wOBA', () => {
  assert.deepEqual(plain(B.METRICS.map((m) => m[0])), ['woba', 'ba', 'slg']);
  assert.equal(B.metricOf('slg'), 'slg');
  assert.equal(B.metricOf('xwoba'), 'woba');
  assert.equal(B.metricOf(''), 'woba');
});

test('API 줄을 구간 × 선수로 묶습니다', () => {
  const m = B.byWin([{ player_id: '1', win: 50, woba: 0.4 }, { player_id: '1', win: 250, woba: 0.3 }, { player_id: '2', win: 50 }]);
  assert.deepEqual(Object.keys(m[50]).sort(), ['1', '2']);
  assert.equal(m[250]['1'].woba, 0.3);
  assert.deepEqual(plain(m[100]), {});
});

const shown = [{ id: '1', name: 'a', team: 'LG' }, { id: '2', name: 'b', team: 'KT' }, { id: '3', name: 'c', team: 'NC' }, { id: '4', name: 'd', team: 'SSG' }];
const data = {
  1: { woba: 0.45, t_woba: 0.3, ba: 0.3, t_ba: 0.3 },
  2: { woba: 0.25, t_woba: 0.35 },
  3: { woba: 0.33, t_woba: null }, // 2N 미만: 빠짐
  4: { woba: 0.3, t_woba: 0.28 },
};

test('카드 줄: THEN·NOW 가 다 있는 선수, Δ = NOW − THEN, 타자는 Δ 큰 순', () => {
  const rows = B.cardRows(shown, data, 'woba', 'bat');
  assert.deepEqual(plain(rows.map((r) => r.id)), ['1', '4', '2']);
  assert.equal(rows[0].then, 0.3);
  assert.equal(rows[0].now, 0.45);
  assert.equal(rows[0].d.toFixed(3), '0.150');
  assert.equal(rows[0].name, 'a');
  // 이 구간 기록이 없는 선수(shown 에만 있음)는 빠집니다.
  assert.equal(B.cardRows(shown, {}, 'woba', 'bat').length, 0);
});

test('투수는 Δ 작은(− 큰) 순이 위입니다(낮을수록 좋음)', () => {
  const rows = B.cardRows(shown, data, 'woba', 'pit');
  assert.deepEqual(plain(rows.map((r) => r.id)), ['2', '4', '1']);
});

test('위 5·아래 5, 열 줄 이하면 겹치지 않게 나눕니다', () => {
  const r = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i) }));
  let s = B.split(r(30));
  assert.deepEqual(plain(s.top.map((x) => x.id)), ['0', '1', '2', '3', '4']);
  assert.deepEqual(plain(s.bottom.map((x) => x.id)), ['25', '26', '27', '28', '29']);
  s = B.split(r(7));
  assert.equal(s.top.length, 4);
  assert.deepEqual(plain(s.bottom.map((x) => x.id)), ['4', '5', '6']);
  s = B.split(r(1));
  assert.equal(s.top.length, 1);
  assert.equal(s.bottom.length, 0);
  assert.equal(B.split([]).top.length, 0);
});

test('Δ 글자·화살표: 셋째 자리로 반올림해 0 이면 – ', () => {
  assert.equal(B.fmtVal(0.456), '.456');
  assert.equal(B.fmtVal(1.032), '1.032');
  assert.equal(B.fmtVal(null), '-');
  assert.equal(B.fmtDelta(0.28), '+.280');
  assert.equal(B.fmtDelta(-0.1734), '-.173');
  assert.equal(B.fmtDelta(0.0004), '.000');
  assert.equal(B.arrow(0.28), '↑');
  assert.equal(B.arrow(-0.01), '↓');
  assert.equal(B.arrow(-0.0004), '–');
});

test('Δ 색: 타자는 +, 투수는 − 가 빨강(좋아짐), 기준 폭에서 가장 진함', () => {
  assert.equal(B.heat('bat', 'woba', 0.05), 0.5);
  assert.equal(B.heat('pit', 'woba', 0.05), -0.5);
  assert.equal(B.heat('bat', 'slg', 0.5), 1);
  assert.equal(B.heat('bat', 'woba', null), null);
});

test('설명 창: THEN·NOW·Δ 뜻, 투수는 피지표', () => {
  assert.deepEqual(plain(B.keys()), ['rl_then', 'rl_now', 'rl_d']);
  assert.match(B.def('bat', 'rl_then', 'woba').desc, /바로 앞/);
  assert.match(B.def('bat', 'rl_now', 'ba').desc, /마지막/);
  assert.match(B.def('pit', 'rl_now', 'ba').desc, /피안타율/);
  assert.match(B.def('pit', 'rl_d', 'woba').desc, /−면/);
  assert.equal(B.def('bat', 'woba', 'woba'), null);
});

test('카드 HTML: 제목·버튼·THEN NOW Δ, 점선 줄, 펼치면 전체', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: String(i), name: 'p' + i, then: 0.3, now: 0.3 + (6 - i) / 100, d: (6 - i) / 100 }));
  const who = (r) => '<b>' + r.name + '</b>';
  const shut = B.cardHtml({ tab: 'bat', win: 50, metric: 'woba', rows, open: false, who });
  assert.match(shut, /50타석 wOBA/);
  assert.match(shut, /data-rl-toggle="50"/);
  assert.match(shut, />전체 보기</);
  assert.match(shut, /data-col="rl_then"[^>]*>THEN</);
  assert.equal((shut.match(/<b>p/g) || []).length, 10);
  assert.match(shut, /rl-gap/);
  assert.match(shut, /\+\.060 ↑/);
  const open = B.cardHtml({ tab: 'bat', win: 50, metric: 'woba', rows, open: true, who });
  assert.equal((open.match(/<b>p/g) || []).length, 12);
  assert.doesNotMatch(open, /rl-gap/);
  assert.match(open, />접기</);
  assert.match(open, /rl-open/);
  // 투수 카드 제목은 타자 수·피지표입니다.
  assert.match(B.cardHtml({ tab: 'pit', win: 100, metric: 'ba', rows: [], open: false, who }), /100타자 피안타율/);
  // 줄이 없으면 안내 문구, 버튼은 없습니다.
  const none = B.cardHtml({ tab: 'bat', win: 250, metric: 'woba', rows: [], open: false, who });
  assert.match(none, /500타석 이상인 선수가 없습니다/);
  assert.doesNotMatch(none, /data-rl-toggle/);
});

test('설명: 표 위에는 한 문장, 나머지는 ? 단추. 타자는 타석, 투수는 상대 타자·음수 빨강', () => {
  assert.equal(B.lead('bat'), '바로 앞 구간과 비교해 성적이 크게 오르거나 떨어진 선수를 찾는 표입니다.');
  assert.match(B.lead('pit'), /떨어진 투수를 찾는/);
  const bat = B.helpText('bat');
  assert.equal(bat.split('\n')[0], '롤링 읽는 법');
  for (const w of ['THEN은', 'NOW는', 'Δ는']) assert.ok(bat.split('\n').some((l) => l.startsWith(w)), w);
  assert.match(bat, /바로 앞 N타석/);
  assert.match(bat, /2N타석 이상/);
  assert.doesNotMatch(bat, /음수면/);
  const pit = B.helpText('pit');
  assert.match(pit, /바로 앞 N타자/);
  assert.match(pit, /2N명 이상/);
  assert.match(pit, /음수면 빨강/);
});
