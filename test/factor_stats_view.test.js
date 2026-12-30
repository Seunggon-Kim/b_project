// 요인 통계 화면(js/factor-stats/view.js)의 표와 그림입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/factor-stats/view.js', 'utf8'), ctx);
const V = ctx.window.FactorStats;
const count = (s, re) => (s.match(re) || []).length;

const pf = (season, stadium, run, extra) => ({ season, stadium, games: 72, run_pf: run, single_pf: 1000, double_pf: 1100, triple_pf: null,
  hr_pf: 2000 - run, slg_pf: 1000, captured_at: '2026-12-30 02:53:01', yrs: 3, window: '2024,2025,2026', ...extra });
const PF = [pf(2026, '고척스카이돔', 838), pf(2026, '사직야구장', 1154), pf(2026, '대전 한화생명 볼파크', 1112, { yrs: 2 }),
  pf(2025, '사직야구장', 1117, { window: '2023,2024,2025' }), pf(2008, '사직야구장', 1026, { window: '2008,2009,2010' }), pf(2010, '사직야구장', 1026, { window: '2008,2009,2010' })];

test('구장은 고른 지표가 높은 순서이고 값이 없으면 맨 뒤입니다', () => {
  const names = (m, rows = PF) => [...V.pfRows(rows, 2026, m)].map(r => r.stadium);
  assert.deepEqual(names('run_pf'), ['사직야구장', '대전 한화생명 볼파크', '고척스카이돔']);
  assert.deepEqual(names('hr_pf'), ['고척스카이돔', '대전 한화생명 볼파크', '사직야구장']);
  assert.equal(names('run_pf', [...PF, pf(2026, '가', null)]).at(-1), '가');
});

test('파크 팩터 표: 100 보다 크면 오른쪽, 작으면 왼쪽 막대이고 빈 값은 – 입니다', () => {
  const h = V.pfTable(V.pfRows(PF, 2026, 'run_pf'), 'run_pf');
  assert.match(h, /<i class="h" style="width:19\.25%">/); // 115.4 → 15.4 / 40 의 절반
  assert.match(h, /<i class="p" style="width:20\.25%">/); // 83.8
  assert.equal(count(h, />–</g), 3);
  assert.equal(count(h, /<td class="v on">/g), 3);
  assert.match(V.pfTable([pf(2026, '가', 1900)], 'run_pf'), /width:50\.00%/); // 눈금 밖은 끝에서 멈춤
  assert.doesNotMatch(V.pfTable([pf(2026, '<b>', 1000)], 'run_pf'), /<b>/);
});

test('구장 로고 파일이 있습니다', () => {
  const src = readFileSync('dashboard_js/js/factor-stats/view.js', 'utf8');
  const codes = [...src.slice(src.indexOf('const LOGOS'), src.indexOf('const TREND_FROM')).matchAll(/'([A-Z]{2})'/g)].map(m => m[1]);
  assert.ok(codes.length >= 14);
  for (const c of codes) assert.ok(existsSync(`dashboard_js/assets/logos/${c}.png`), c);
});

test('표 설명: 묶은 기간과, 햇수가 모자란 구장을 적습니다', () => {
  const n = V.pfNote(V.pfRows(PF, 2026, 'run_pf'), 2026);
  assert.match(n, /2024~2026년 기록을 묶어/);
  assert.match(n, /대전 한화생명 볼파크만 2년 치/);
  assert.match(n, /2026-12-30에 갱신/);
  const one = V.pfNote([pf(2015, '사직야구장', 1120, { yrs: 1, window: '2015' })], 2015);
  assert.match(one, /2015년 기록으로 계산/);
  assert.doesNotMatch(one, /년 치/);
  assert.match(n, /2026년 경기만 센 값/);
  assert.equal(V.pfNote([], 2026), '');
});

test('연도별 그래프: 2010년부터 그리고, 2008년을 고르면 같은 묶음인 2010년에 점을 찍습니다', () => {
  const h = V.trend(PF, V.pfRows(PF, 2026, 'run_pf'), 2026, 'run_pf', 340);
  assert.equal(count(h, /<svg /g), 3);
  assert.match(h, /viewBox="0 0 340 104"/);
  assert.equal(count(h, /data-tip="사직야구장/g), 3); // 2010·2025·2026
  assert.match(h, /data-tip="사직야구장\n2025년 득점 111\.7\n2023~2025년 기록"/);
  const old = V.trend(PF, V.pfRows(PF, 2008, 'run_pf'), 2008, 'run_pf', 146);
  assert.doesNotMatch(old, />2018</); // 좁으면 가운데 연도를 뺍니다
  assert.equal(count(old, /<circle /g), 1);
  assert.equal(V.trend(PF, [], 2026, 'run_pf', 340), '');
  assert.equal(V.trend(PF, V.pfRows(PF, 2026, 'triple_pf'), 2026, 'triple_pf', 340), '');
});

const RE = [];
[0, 100, 10, 1, 110, 101, 11, 111].forEach((b, i) => [0, 1, 2].forEach(o => RE.push({ base_state: b, outs_before: o, re_value: (i + 1) * 0.3 / (o + 1), n_obs: 1234 })));

test('득점 기대값 표: 24칸이고, 고른 플레이의 전과 후 두 칸에 테두리가 있습니다', () => {
  const h = V.reTable(RE, [0.1, 2.4], 0);
  assert.equal(count(h, /<td/g), 24);
  assert.equal(count(h, /class="sel"/g), 2);
  assert.match(h, /1,234/);
  assert.equal(count(V.reTable(RE.slice(1), [0.1, 2.4], 0), /<td>–<\/td>/g), 1);
});

test('플레이의 득점 가치 = 후 - 전 + 낸 점수, 화면의 세 자리 값끼리 셈이 맞습니다', () => {
  const rows = [{ base_state: 100, outs_before: 0, re_value: 0.9484, n_obs: 1 }, { base_state: 10, outs_before: 1, re_value: 0.8046, n_obs: 1 },
    { base_state: 111, outs_before: 0, re_value: 2.468, n_obs: 1 }, { base_state: 1, outs_before: 2, re_value: 0.398, n_obs: 1 }];
  assert.ok(Math.abs(V.playValue(rows, 0).value + 0.1438) < 1e-9);
  assert.match(V.playCard(rows, 0), /0\.948점[\s\S]*0\.805점[\s\S]*−0\.143점/);
  assert.match(V.playCard(rows, 3), /\+1점[\s\S]*−1\.070점/);
  assert.equal(V.playValue(rows, 1), null);
  assert.match(V.playCard(rows, 1), /자료가 없습니다/);
});

test('주자 그림: 채운 칸 수가 주자 수와 같습니다', () => {
  for (const [code, n] of [[0, 0], [1, 1], [10, 1], [100, 1], [110, 2], [101, 2], [11, 2], [111, 3]]) assert.equal(count(V.diamond(code), /class="f"/g), n);
});
