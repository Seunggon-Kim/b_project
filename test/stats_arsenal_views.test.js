// 선수 통계 '구종' 묶음 Savant 보기(구종별 성적·구종 구성)의 순수 함수입니다(2026-12-19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load(...files) {
  const ctx = { URLSearchParams };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f });
  return ctx;
}
const ctx = load('dashboard_js/js/stats/metrics.js', 'dashboard_js/js/stats/arsenal.js');
const A = ctx.TeamStats.arsenal;

const COLS = ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'pfx_x_cm', 'pfx_z_cm', 'vaa', 'rel_x_cm', 'rel_z_cm',
  'pa', 'ab', 'h', 'b1', 'b2', 'b3', 'hr', 'bb', 'hbp', 'sf', 'so', 'pd_n', 'sw', 'wh', 'ts_n', 'ts_so', 'rv', 'rv_n', 'throws'];
function row(id, code, n, o) {
  const d = Object.assign({ pitcher_ID: String(id), pitch_code: code, n: n, n_trk: n, speed: 145, pfx_x_cm: -10, pfx_z_cm: 25,
    vaa: -4.8, rel_x_cm: -40, rel_z_cm: 180, pa: 0, ab: 0, h: 0, b1: 0, b2: 0, b3: 0, hr: 0, bb: 0, hbp: 0, sf: 0, so: 0,
    pd_n: 0, sw: 0, wh: 0, ts_n: 0, ts_so: 0, rv: 0, rv_n: n, throws: 'R' }, o || {});
  return COLS.map(c => d[c]);
}
// 투수 1: 포심 200구(타석 50, 타수 40, 안타 10 = 1B 6·2B 2·3B 0·HR 2, 볼넷 8, 몸에 맞는 볼 1, 희생플라이 1, 삼진 12,
//          스윙 100·헛스윙 20, 2스트라이크 60·그중 삼진 12, 가치 +3.0), 슬라이더 100구.
// 투수 2: 좌투, 포심 30구(Qualified 미달 시험), 싱커 120구.
const ARS = { cols: COLS, rows: [
  row(1, 'FF', 200, { pa: 50, ab: 40, h: 10, b1: 6, b2: 2, hr: 2, bb: 8, hbp: 1, sf: 1, so: 12, sw: 100, wh: 20, ts_n: 60, ts_so: 12, rv: 3.0 }),
  row(1, 'SL', 100, { speed: 132, pfx_x_cm: 8, pfx_z_cm: 5, vaa: -7.2 }),
  row(2, 'FF', 30, { throws: 'L', speed: 150, pfx_x_cm: 12 }),
  row(2, 'SI', 120, { throws: 'L', speed: 147, pfx_x_cm: 30, pfx_z_cm: 10, vaa: -5.6 }),
] };
const PITCHERS = [{ id: '1', name: '가', team: '두산' }, { id: '2', name: '나', team: 'LG' }, { id: '3', name: '집계없음', team: 'KT' }];
const W = { fg_wBB: 0.7, fg_wHBP: 0.72, fg_w1B: 0.9, fg_w2B: 1.25, fg_w3B: 1.6, fg_wHR: 2.0 };

test('구종별 성적: Savant 와 같은 정의로 계산합니다', () => {
  const rows = A.statsRows(PITCHERS, ARS, W, {});
  const ff = rows.find(r => r.id === '1' && r.code === 'FF');
  assert.equal(ff.pitch, '포심');
  assert.equal(ff.rv100.toFixed(2), '1.50');
  assert.equal(ff.rv, 3);
  assert.equal(ff.pct.toFixed(1), (100 * 200 / 300).toFixed(1));
  assert.equal(ff.ba.toFixed(3), (10 / 40).toFixed(3));
  assert.equal(ff.slg.toFixed(3), ((6 + 2 * 2 + 4 * 2) / 40).toFixed(3));
  const woba = (0.7 * 8 + 0.72 * 1 + 0.9 * 6 + 1.25 * 2 + 2.0 * 2) / (40 + 8 + 1 + 1);
  assert.equal(ff.woba.toFixed(4), woba.toFixed(4));
  assert.equal(ff.whiff, 20);
  assert.equal(ff.kpct, 24);
  assert.equal(ff.putaway, 20);
  assert.equal(ff.kmh, 145);
  assert.equal(ff.vaa, -4.8);
  // 집계가 없는 투수는 줄이 없습니다.
  assert.ok(!rows.some(r => r.id === '3'));
});

test('VAA 는 포심·싱커만, 추적 50구 미만은 추적 칸을 비웁니다', () => {
  const rows = A.statsRows(PITCHERS, ARS, W, {});
  assert.equal(rows.find(r => r.code === 'SL').vaa, null);
  const ff2 = rows.find(r => r.id === '2' && r.code === 'FF');
  assert.equal(ff2.kmh, null);
  assert.equal(ff2.pct.toFixed(1), '20.0');
});

test('거르기: 구종, Qualified(팀 경기당 2.5구), 최소 투구 수, 최소 PA', () => {
  assert.deepEqual([...A.statsRows(PITCHERS, ARS, W, { pt: 'SI' })].map(r => r.id), ['2']);
  // 팀 경기 40 → 100구 이상만(포심 200·슬라이더 100·싱커 120). 포심 30구는 빠집니다.
  const q = A.statsRows(PITCHERS, ARS, W, { mp: 'q', gamesOf: () => 40 });
  assert.deepEqual([...q.map(r => r.id + r.code)].sort(), ['1FF', '1SL', '2SI']);
  assert.equal(A.qualMin(40), 100);
  assert.equal(A.statsRows(PITCHERS, ARS, W, { mp: 150 }).length, 1);
  assert.equal(A.statsRows(PITCHERS, ARS, W, { mpa: 10 }).length, 1);
  // 팀 경기 수를 모르면 Qualified 로 거르지 않습니다.
  assert.equal(A.statsRows(PITCHERS, ARS, W, { mp: 'q', gamesOf: () => null }).length, 4);
});

test('구종 구성: 투수 한 줄, 구사율·구속 값과 칠하기, 손 거르기', () => {
  const pct = A.arsenalRows(PITCHERS, ARS, { val: 'pct' });
  assert.equal(pct.rows.length, 2);
  const p1 = pct.rows.find(r => r.id === '1');
  assert.equal(p1.ff.toFixed(1), '66.7');
  assert.equal(p1.si, null);
  assert.ok(!pct.codes.includes('KN'));
  // 포심 구사율 66.7(투수 1)·20.0(투수 2): 투수 1 이 평균보다 높아 빨강(+), 투수 2 는 파랑(-).
  assert.ok(p1.heat.ff > 0 && pct.rows.find(r => r.id === '2').heat.ff < 0);
  const kmh = A.arsenalRows(PITCHERS, ARS, { val: 'kmh' });
  assert.equal(kmh.rows.find(r => r.id === '2').ff, null);
  assert.equal(A.arsenalRows(PITCHERS, ARS, { val: 'pct', hand: 'L' }).rows.length, 1);
  assert.deepEqual([...A.arsenalRows(PITCHERS, ARS, { val: 'vaa' }).codes], ['FF', 'SI']);
});

test('칠하기 값은 -1~1 로 자르고, 표준편차가 0 이면 칠하지 않습니다', () => {
  assert.equal(A.heat(10, { mean: 0, sd: 1 }), 1);
  assert.equal(A.heat(-10, { mean: 0, sd: 1 }), -1);
  assert.equal(A.heat(1, { mean: 0, sd: 1 }), 0.5);
  assert.equal(A.heat(1, { mean: 1, sd: 0 }), null);
  assert.equal(A.textColor('#EEE716'), '#111');
  assert.equal(A.textColor('#D22D49'), '#fff');
});

// --- 표 그리기 확장(table.js) ---
const tctx = load('dashboard_js/js/stats/columns.js', 'dashboard_js/js/stats/table.js');
const T = tctx.TeamStats.table;
const COLS2 = [{ key: 'a', label: 'A', kind: 'int' }, { key: 'b', label: 'B', kind: 'f1' }];
const ROWS2 = [{ team: '두산', a: 3, b: 1.5 }, { team: 'LG', a: 1, b: 2.5 }, { team: 'KT', a: 2, b: null }];

test('선택 항목이 없으면 표가 예전과 같습니다(묶음 줄·농도·칠하기 없음)', () => {
  const h = T.renderTable({ cols: COLS2, rows: ROWS2, sort: { key: 'a', dir: 'desc' } });
  assert.doesNotMatch(h, /ts-colgroups|style="background|ts-badge/);
  assert.match(h, /<td class="ts-team">두산<\/td><td>3<\/td><td>1.5<\/td>/);
});

test('묶음 머리글·앞 칸 html·정렬 칸 농도·칸 칠하기', () => {
  const h = T.renderTable({
    cols: COLS2, rows: ROWS2, sort: { key: 'a', dir: 'desc' },
    idCols: [{ key: 'team', label: '팀', cls: 'ts-team', html: r => '<i>' + r.team + '</i>' }],
    groups: [{ label: '묶음1', span: 1 }, { label: '묶음2', span: 1 }],
    shadeSorted: true,
    heat: (r, c) => (c.key === 'b' && r.b !== null ? (r.b > 2 ? 1 : -0.5) : null),
  });
  assert.match(h, /<tr class="ts-colgroups"><th colspan="2"><\/th><th colspan="1">묶음1<\/th><th colspan="1">묶음2<\/th><\/tr>/);
  assert.match(h, /<td class="ts-team"><i>두산<\/i><\/td>/);
  // 정렬 칸(a): 1위가 가장 짙고(0.85) 마지막이 가장 옅습니다.
  assert.match(h, /<td style="background:rgba\(214, ?39, ?40, ?0\.85\);color:#fff">3<\/td>/);
  // 칠하기: +1 은 빨강, -0.5 는 파랑, 값 없음은 칠하지 않음.
  assert.match(h, /LG.*<td style="background:rgba\(214, ?39, ?40, ?0\.80\);color:#fff">2\.5<\/td>/);
  assert.match(h, /두산.*<td style="background:rgba\(41, ?98, ?255, ?0\.40\)">1\.5<\/td>/);
  assert.match(h, /KT.*<td>-<\/td><\/tr>/);
});
