// 선수 통계 '백분위' 묶음(Savant Percentile Rankings 순위표 모양, 2026-12-20)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/stats/pctboard.js', 'utf8'), ctx);
const B = ctx.TeamStats.pctboard;

const COLS = ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'sw', 'wh', 'rv', 'rv_n', 'o_n', 'o_sw'];
const ars = (rows) => ({ cols: COLS, rows: rows.map((r) => COLS.map((c) => r[c] ?? null)) });

test('칸: 투수 9칸·타자 10칸, pr_ 키, 머리글 설명', () => {
  assert.equal(B.keys('pit').join(','), 'pr_prv,pr_fbrv,pr_brrv,pr_osrv,pr_kpct,pr_bbpct,pr_whiff,pr_chase,pr_velo');
  assert.equal(B.keys('bat').join(','), 'pr_brv,pr_woba,pr_wrcp,pr_obp,pr_slg,pr_iso,pr_bbpct,pr_kpct,pr_chase,pr_whiff');
  const d = B.def('pit', 'pr_bbpct');
  assert.equal(d.label, 'BB%');
  assert.equal(d.better, 'high');
  assert.match(d.desc, /낮을수록 백분위가 높습니다/);
  assert.equal(B.def('pit', 'kpct'), null);
});

test('투수 값: 구종 묶음별 Run Value, Whiff·Chase 합, 포심 구속은 추적 50구 이상', () => {
  const list = [
    { pitch_code: 'FF', rv: 5, rv_n: 500, sw: 200, wh: 40, o_n: 150, o_sw: 45, speed: 148.2, n_trk: 480 },
    { pitch_code: 'SL', rv: 3, rv_n: 300, sw: 100, wh: 35, o_n: 120, o_sw: 40 },
    { pitch_code: 'CH', rv: -1, rv_n: 100, sw: 50, wh: 15, o_n: 60, o_sw: 20 },
    { pitch_code: 'SI', rv: 2, rv_n: 0 },   // 잰 공이 없으면 가치에 넣지 않음
  ];
  const v = B.pitValues({ kpct: 25, bbpct: 7 }, list);
  assert.equal(v.prv, 7);
  assert.equal(v.fbrv, 5);
  assert.equal(v.brrv, 3);
  assert.equal(v.osrv, -1);
  assert.equal(v.whiff.toFixed(4), (100 * 90 / 350).toFixed(4));
  assert.equal(v.chase.toFixed(4), (100 * 105 / 330).toFixed(4));
  assert.equal(v.velo, 148.2);
  assert.equal(B.pitValues({}, [{ pitch_code: 'FF', speed: 150, n_trk: 49 }]).velo, null);
});

test('백분위: 비교 대상은 pool, 보이는 줄은 shown, BB% 는 낮을수록 높음', () => {
  const pool = [1, 2, 3, 4, 5].map((i) => ({ id: String(i), name: 'p' + i, team: i < 3 ? 'A' : 'B', kpct: 10 * i, bbpct: 2 * i }));
  const rowsArs = ars(pool.map((p, i) => ({ pitcher_ID: Number(p.id), pitch_code: 'FF', rv: i, rv_n: 100, sw: 100, wh: 10 * (i + 1),
    o_n: 100, o_sw: 20 + i, speed: 140 + i, n_trk: 100 })));
  const out = B.rows('pit', pool, pool.filter((p) => p.team === 'A'), rowsArs);
  assert.equal(out.length, 2);
  const p1 = out.find((r) => r.id === '1');
  // K% 10 은 다섯 명 가운데 가장 낮음 → (0 + 0.5) / 5 = 10
  assert.equal(p1.pr_kpct, 10);
  // BB% 2 는 가장 낮아 좋음 → (4 + 0.5) / 5 = 90
  assert.equal(p1.pr_bbpct, 90);
  assert.equal(p1.raw.velo, 140);
  assert.equal(B.heat(100), 1);
  assert.equal(B.heat(50), 0);
  assert.equal(B.heat(null), null);
});

test('백분위는 1부터 100까지입니다: 비교 대상이 많아도 맨 아래가 0 이 되지 않습니다', () => {
  const pool = Array.from({ length: 300 }, (_, i) => ({ id: String(i), kpct: i, obp: i }));
  const out = B.rows('bat', pool, pool, {});
  assert.equal(out[0].pr_obp, 1);      // 0.17 → 1
  assert.equal(out[299].pr_obp, 100);
  assert.equal(out[299].pr_kpct, 1);   // K% 는 높을수록 나쁨
  assert.equal(out[150].pr_obp, 50);
  assert.ok(out.every((r) => r.pr_obp >= 1 && r.pr_obp <= 100));
  assert.match(B.def('bat', 'pr_obp').desc, /1~100/);
});

test('타자 값: batter_values 의 rv·Chase·Whiff, 나머지는 선수 통계 줄', () => {
  const v = B.batValues({ woba: 0.4, wrcp: 150, obp: 0.4, slg: 0.5, iso: 0.2, bbpct: 12, kpct: 15 },
    { rv: 30.5, sw: 1000, wh: 200, o_n: 900, o_sw: 250 });
  assert.equal(v.brv, 30.5);
  assert.equal(v.whiff, 20);
  assert.equal(v.chase.toFixed(4), (100 * 250 / 900).toFixed(4));
  assert.equal(B.batValues({}, null).brv, null);
  const pool = [{ id: '1', kpct: 10 }, { id: '2', kpct: 20 }];
  const out = B.rows('bat', pool, pool, { 1: { rv: 5 }, 2: { rv: -5 } });
  assert.equal(out[0].pr_brv, 75);   // rv 높을수록 좋음
  assert.equal(out[0].pr_kpct, 75);  // K% 낮을수록 좋음
});
