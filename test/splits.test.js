// '구종별 성적'(js/stats/splits.js 와 요인 통계·선수 분석 연결)의 계산과 표입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const DIR = 'dashboard_js/data/pitch_splits/';
const read = n => JSON.parse(readFileSync(DIR + n, 'utf8'));
function page(fetchImpl) {
  const ctx = { window: { fetch: fetchImpl, addEventListener() {} }, console };
  vm.createContext(ctx);
  for (const f of ['stats/arsenal', 'stats/splits', 'factor-stats/splits', 'player-analytics/splits']) vm.runInContext(readFileSync(`dashboard_js/js/${f}.js`, 'utf8'), ctx);
  return ctx.window;
}
const W = page(), S = W.TeamStats.splits, F = W.FactorSplits, P = W.PlayerAnalytics.splits, D = read('league.json');
const plain = x => JSON.parse(JSON.stringify(x));
const count = (s, re) => (s.match(re) || []).length;
const row = (head, o) => [...head, ...S.KEYS.map(k => o[k] || 0)];
const wt = { bb: 0.7, hbp: 0.7, b1: 0.9, b2: 1.2, b3: 1.6, hr: 2 };

test('지표: 개수 합에서 타율·장타율·wOBA·헛스윙·삼진·RV/100 을 냅니다', () => {
  const x = S.calc({ n: 200, rv: 1, sw: 50, wh: 10, pa: 40, ab: 35, b1: 5, b2: 2, b3: 0, hr: 1, bb: 4, so: 10, hbp: 1, sf: 0 }, wt);
  assert.equal(S.fmt('ba', x.ba), '.229');
  assert.equal(S.fmt('slg', x.slg), '.371');
  assert.equal(S.fmt('woba', x.woba), S.fmt('woba', (0.7 * 5 + 4.5 + 2.4 + 2) / 40));
  assert.deepEqual([S.fmt('whiff', x.whiff), S.fmt('k', x.k), S.fmt('rv', x.rv)], ['20.0%', '25.0%', '+0.50']);
  assert.deepEqual([S.fmt('rv', -0.001), S.fmt('rv', -1.2), S.fmt('ba', null), S.fmt('ba', 1)], ['0.00', '−1.20', '–', '1.000']);
  assert.equal(S.calc({}, wt), null);
  assert.equal(S.calc({ ...Object.fromEntries(S.KEYS.map(k => [k, 0])), n: 3 }, wt).ba, null);
});

test('구간 이름: 첫 경계 미만, 사이, 마지막 경계 이상이고 음수는 빼기 기호입니다', () => {
  assert.deepEqual(plain(S.labels([-5, 0], 'cm')), ['−5cm 미만', '−5~0cm', '0cm 이상']);
});

test('줄 더하기: 뒤쪽 0 을 뗀 줄도 세고, 손으로 거르며, 투수 줄은 한 칸 짧습니다', () => {
  const L = [[2026, 'FF', 'R', 'L', 0, 10], [2026, 'FF', 'L', 'L', 0, 5], row([2026, 'FF', 'R', 'R', 1], { n: 7, so: 2 }), [2026, 'SI', 'R', 'R', 0, 99]];
  const all = S.sum(L, 'FF', '', '')[2026];
  assert.deepEqual([all.all.n, all.bands[0].n, all.bands[1].so, all.all.hbp], [22, 15, 2, 0]);
  assert.equal(S.sum(L, 'FF', 'R', 'L')[2026].all.n, 10);
  assert.equal(S.sum([[2026, 'FF', 'L', 0, 4], [2026, 'FF', 'R', 0, 3]], 'FF', '', 'L', true)[2026].all.n, 4);
  assert.deepEqual(plain(S.sum(undefined, 'FF', '', '')), {});
});

const opts = o => ({ season: 2026, seasons: [2025, 2026], cut: 'v', edges: [140, 150], weights: { 2025: wt, 2026: wt }, metric: 'whiff', ...o });
const few = { n: 30, sw: 10, wh: 9, pa: 5, ab: 5 }, many = { n: 400, sw: 200, wh: 20, pa: 100, ab: 90, b1: 20 }, good = { n: 400, sw: 200, wh: 60, pa: 100, ab: 90, b1: 20 };
const LG = S.sum([row([2026, 'FF', 'R', 'R', 0], few), row([2026, 'FF', 'R', 'R', 1], many), row([2026, 'FF', 'R', 'R', 2], good)], 'FF', '', '');

test('구간표: 고른 지표 열에만 색을 넣고, 타석이 적은 줄은 흐리게 두고 칠하지 않습니다', () => {
  const h = S.bandTable(opts({ data: LG }));
  assert.equal(count(h, /<tr/g), 5); // 머리글, 구간 셋, 전체
  assert.match(h, /<tr class="low"><th scope="row">140km\/h 미만<\/th>/);
  assert.equal(count(h, /background:rgba\(var\(--spl-bad\)/g), 1);
  assert.equal(count(h, /background:rgba\(var\(--spl-good\)/g), 1);
  assert.match(h, /data-v="whiff" aria-pressed="true"/);
  assert.equal(count(h, /aria-pressed="true"/g), 1);
  assert.match(S.bandTable(opts({ data: LG, season: 2024 })), /공이 없습니다/);
});

test('선수 구간표: 같은 구간의 KBO 값을 작게 적고 그 값과 견줍니다', () => {
  const mine = S.sum([row([2026, 'FF', 'R', 1], good)], 'FF', '', '', true);
  const h = S.bandTable(opts({ data: mine, league: LG }));
  assert.match(h, /--spl-good\),[\d.]+\)">30\.0%<small>10\.0%<\/small>/);
  assert.doesNotThrow(() => S.bandTable(opts({ data: mine, league: {} })));
  assert.match(S.bandTable(opts({ data: mine, league: {} })), />30\.0%<small>–<\/small>/);
});

test('연도별 표: 기록이 있는 해만 열로 두고 타석이 적은 칸도 값을 적되 색은 뺍니다', () => {
  const h = S.yearTable(opts({ data: LG }));
  assert.equal(count(h, /<th scope="col">/g), 2);
  assert.match(h, /<td class="na" data-tip="2026년 140km\/h 미만[^"]*스윙 10번, 5타석">90\.0%<\/td>/);
  assert.equal(count(h, /class="na"/g), 1);
  // 투수의 헛스윙/스윙은 타석이 아니라 스윙 수로 봅니다.
  const mine = S.sum([row([2026, 'FF', 'R', 1], { n: 60, sw: 25, wh: 10, pa: 8, ab: 8, b1: 2 })], 'FF', '', '', true), y = opts({ data: mine, league: LG });
  assert.match(S.yearTable(y), /<td style="background[^>]*>40\.0%/);
  assert.match(S.yearTable({ ...y, metric: 'ba' }), /<td class="na" data-tip[^>]*>\.250</);
  assert.match(h, /data-tip="2026년 140~150km\/h/);
});

test('투구 순서표: 순서마다 평균 구속과 성적을 적고 같은 순서의 KBO 값과 견줍니다', () => {
  const o = (head, x, vs) => [...row(head, x), vs];
  const mine = S.sum([o([2026, 'FF', 'R', 0], good, 58000), o([2026, 'FF', 'R', 3], few, 4200)], 'FF', '', '', true);
  const kbo = S.sum([o([2026, 'FF', 'R', 'R', 0], many, 58400)], 'FF', 'R', '');
  const h = S.bandTable(opts({ data: mine, league: kbo, order: true }));
  assert.match(h, /투구 순서<\/th><th scope="col">투구 수<\/th><th scope="col">구속 <small>km\/h/);
  assert.match(h, /1~30구<\/th><td>400<\/td><td>145\.0<small>146\.0<\/small><\/td>/);
  assert.match(h, /--spl-good\),[\d.]+\)">30\.0%<small>10\.0%<\/small>/);
  assert.match(h, /<tr class="low"><th scope="row">91구 이상<\/th><td>30<\/td><td>140\.0<small>–<\/small>/);
  assert.match(h, /전체<\/th><td>430<\/td><td>144\.7<small>146\.0/);
  assert.equal(count(h, /<tr/g), 4);
});

test('전체 시즌: 가중치를 준 시즌만 더하고 wOBA 는 시즌마다 그해 가중치로 셉니다', () => {
  const w = { 2025: wt, 2026: { ...wt, b1: 1.8 } }, a = { n: 10, pa: 4, ab: 4, b1: 1 };
  const d = S.sum([2024, 2025, 2026].map(y => row([y, 'FF', 'R', 0], a)), 'FF', '', '', true, w)[S.ALL];
  assert.equal(d.all.n, 20);
  assert.equal(S.calc(d.all).woba.toFixed(4), ((0.9 + 1.8) / 8).toFixed(4));
  assert.equal(S.sum([row([2026, 'FF', 'R', 0], a)], 'FF', '', '', true)[S.ALL], undefined);
});

test('무브먼트 지도: 공이 아주 적은 칸은 빼고, 고른 칸을 맨 나중에 그립니다', () => {
  const rows = [row([2026, 'R', 'R', 10, 25], good), row([2026, 'R', 'R', 5, 25], few), [2026, 'R', 'R', -30, 0, 2], row([2025, 'R', 'R', 0, 0], many)];
  const map = S.cells(rows, 2026, '', ''), svg = S.mapSvg({ map, w: wt, metric: 'whiff', width: 800, pick: '10,25' });
  assert.equal(map.list.length, 2);
  assert.equal(S.cellId(map.top), '10,25');
  assert.equal(count(svg, /data-cell=/g), 2);
  assert.ok(svg.lastIndexOf('data-cell="10,25"') > svg.lastIndexOf('data-cell="5,25"'));
  assert.match(svg, /class="spl-c dim"[^>]*aria-label="[^"]*50타석 미만\)"/);
  assert.match(S.cellCard(map, wt, '10,25'), /수직 25~30cm, 수평 10~15cm<br>투구 400개\(92\.6%\)/);
  assert.equal(S.cellCard(map, wt, '0,0'), '');
  assert.match(S.mapSvg({ map: S.cells(rows, 2020, '', ''), w: wt, metric: 'ba', width: 800 }), /공이 없습니다/);
});

test('투수 지도: 5cm 칸을 10cm 로 묶고, 기록이 적은 칸은 색을 빼며, 같은 칸의 KBO 값과 견줍니다', () => {
  const weights = { 2025: wt, 2026: wt }, more = { weights, size: 10, seasons: [2026] };
  const league = S.cells([row([2026, 'R', 'R', -5, 15], many), row([2026, 'R', 'R', -10, 10], many), row([2025, 'R', 'R', -5, 15], good)], S.ALL, 'R', '', more);
  assert.deepEqual([league.all.n, league.list.length, league.top.x, league.top.z], [800, 1, -10, 10]);
  const map = S.cells([row([2026, 'FF', 'R', -10, 10], good), row([2026, 'FF', 'R', 0, 10], few), row([2026, 'SI', 'R', 0, 10], good)], S.ALL, 'FF', '', { ...more, mine: true });
  const o = { map, league, metric: 'whiff', width: 800, pick: '-10,10' }, svg = S.mapSvg(o);
  assert.match(svg, /data-cell="-10,10" aria-label="[^"]*30\.0%, KBO 10\.0%"><rect[^>]*--spl-good[^>]*><text[^>]*>30\.0<\/text><\/g>/);   // 칸에는 본인 값만 적습니다.
  assert.match(svg, /class="spl-c dim"[^>]*aria-label="[^"]*스윙 20번 미만\)/);
  assert.match(S.mapSvg({ ...o, metric: 'ba' }), /aria-label="[^"]*30타석 미만\)/);
  assert.match(S.cellCard(map, undefined, '-10,10', league, 'KBO 우투수'), /수평 −10~0cm.*KBO 우투수<\/dd>.*<dd>30\.0%<\/dd><dd>10\.0%<\/dd>/);
});

test('무브먼트 지도는 ±50cm 정사각형이고, 투수가 던지지 않은 칸에는 KBO 값을 적습니다', () => {
  const box = svg => { const g = /class="grid" d="([^"]+)"/.exec(svg)[1].match(/-?[\d.]+/g).map(Number), x = g.filter((_, i) => i % 2 === 0), y = g.filter((_, i) => i % 2); return [Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)]; };
  for (const width of [330, 720]) for (const type of S.TYPES) {
    const svg = S.mapSvg({ map: S.cells(read(`map_${type}.json`), 2026, '', '', { size: width < S.NARROW ? 10 : 5 }), w: D.weights[2026], metric: 'whiff', width }), b = box(svg);
    assert.ok(Math.abs(b[0] - b[1]) < 0.2, `${type} ${b}`);
    assert.ok(svg.includes('>−40<') && svg.includes('>40<') && /class="m"[^>]*>50</.test(svg) === (width > 500) && !/class="m"[^>]*>60</.test(svg) && !svg.includes('>·<'), type);
    for (const m of svg.matchAll(/<rect [^>]*width="([\d.]+)" height="([\d.]+)"/g)) assert.equal(m[1], m[2]);
  }
  const mk = read('p/54443.json'), st = { view: 'map', type: 'SL', mapSeason: S.ALL, side: '', metric: 'whiff', cell: '10' }, pic = P.mapOf(mk, D, st, read('map_SL.json'));
  const svg = S.mapSvg({ ...pic, metric: 'whiff', width: 720, pick: '-10,0' });
  assert.equal(count(svg, /class="spl-c[^"]* kbo/g), pic.league.list.filter(c => !pic.map.list.some(a => S.cellId(a) === S.cellId(c))).length);
  assert.ok(count(svg, /class="spl-c[^"]* kbo/g) > 10 && /class="own" d="M/.test(svg));
  assert.doesNotMatch(svg, /class="spl-c kbo[^>]*><rect[^>]*style=/);
  const five = P.mapOf(mk, D, { ...st, cell: '5' }, read('map_SL.json'), 720), ten = P.mapOf(mk, D, { ...st, cell: '5' }, read('map_SL.json'), 262);
  assert.deepEqual([five.map.size, ten.map.size, five.map.all.n], [5, 10, pic.map.all.n]);   // 휴대폰은 늘 10cm 칸입니다.
  assert.equal(five.map.by['-5,0'].n, 99);
  const phone = S.mapSvg({ ...pic, metric: 'whiff', width: 262, pick: '-10,0' });   // 휴대폰은 본인 값만 짧게 적습니다.
  assert.match(phone, /data-cell="-10,0"[^>]*>(?:<rect[^>]*>)<text[^>]*>30<\/text><\/g>/);
  assert.match(S.cellCard(pic.map, pic.w, '20,20', pic.league, pic.who), /던지지 않은 구간입니다.*<dt>타율<\/dt><dd>–<\/dd><dd>\.\d{3}<\/dd>/);
});

test('실제 자료: 승인한 시안과 같은 값이고, 모든 조합에 깨진 글자가 없습니다', () => {
  const st = { view: 'band', cut: 'v', type: 'FF', season: 2026, hand: '', side: '', metric: 'whiff' };
  const h = F.view(st, D);
  assert.match(h, /154km\/h 이상<\/th><td>3,201<\/td><td>3\.6%<\/td><td>\.237<\/td><td>\.375<\/td><td>\.322<\/td><td class="on" style="[^"]+">22\.8%<\/td><td>29\.2%<\/td><td>\+0\.70/);
  assert.match(h, /전체<\/th><td>88,350</);
  assert.deepEqual(plain(F.VIEWS.map(v => v[0])), ['band', 'year', 'map']);   // 투구 순서는 선수 분석에만 둡니다(evan).
  let n = 0;
  for (const type of S.TYPES) for (const season of D.seasons) for (const hand of ['', 'R', 'L']) for (const side of ['', 'L']) for (const view of ['band', 'year', 'map']) for (const cut of ['v', 'z', 'x']) {
    const t = F.view({ ...st, type, season, hand, side, view, cut, metric: 'rv' }, D) + F.bar({ ...st, view, cut }, D.seasons);
    assert.doesNotMatch(t, /NaN|undefined|Infinity|null/, [type, season, hand, side, view, cut].join());
    n++;
  }
  assert.equal(n, 8 * 10 * 3 * 2 * 3 * 3);
  for (const type of S.TYPES) {
    const rows = read(`map_${type}.json`);
    for (const season of D.seasons) {
      const map = S.cells(rows, season, '', '');
      assert.doesNotMatch(S.mapSvg({ map, w: D.weights[season], metric: 'woba', width: 360, pick: map.top && S.cellId(map.top) }), /NaN|undefined|Infinity/);
    }
  }
});

test('선수 카드: 없는 구종·시즌은 그 투수가 던진 것으로 바꾸고, 모든 투수 파일이 그려집니다', () => {
  const koo = read('p/65933.json'), st = { view: 'band', cut: 'v', type: 'ST', season: 2022, side: '', metric: 'whiff' };
  const h = P.html(koo, D, st);
  assert.equal(st.type, P.choices(koo, '').types[0]);
  assert.match(h, /KBO 좌투수 평균/);
  const mk = read('p/54443.json'), sl = { view: 'order', cut: 'v', type: 'SL', season: 2025, mapSeason: S.ALL, side: '', metric: 'whiff', cell: '10' };   // evan 이 승인한 시안의 값
  assert.match(P.html(mk, D, sl), /31~60구<\/th><td>78<\/td><td>126\.9<small>134\.1<\/small><\/td><td>\.200<small>\.248<\/small>/);
  // 2025 슬라이더는 모든 줄이 30타석 미만이라 색이 없습니다. 이때는 범례와 색 설명도 두지 않습니다(evan).
  assert.doesNotMatch(P.html(mk, D, sl), /spl-lg|색이 들어|색은/);
  assert.match(P.html(mk, D, { ...sl, season: S.ALL }), /spl-lg[\s\S]*--spl-good/);
  const pic = P.mapOf(mk, D, sl, read('map_SL.json'));
  assert.match(S.cellCard(pic.map, pic.w, '-10,0', pic.league, pic.who), /투구 274개\(26\.4%\), 69타석/);
  const maps = Object.fromEntries(S.TYPES.map(t => [t, read(`map_${t}.json`)]));
  for (const f of readdirSync(DIR + 'p')) {
    const p = read('p/' + f);
    for (const view of ['band', 'year', 'map', 'order']) for (const cut of ['v', 'x']) for (const season of [2026, S.ALL]) {
      const s = { view, cut, type: '', season, mapSeason: season, side: '', metric: 'woba' };
      let h = P.html(p, D, s);
      if (view === 'map' && cut === 'v') {
        const m = P.mapOf(p, D, s, maps[s.type]), pick = m.map.top && S.cellId(m.map.top);
        h += S.mapSvg({ ...m, metric: 'woba', width: 360, pick }) + S.cellCard(m.map, m.w, pick, m.league, m.who);
      }
      assert.doesNotMatch(h, /NaN|undefined|Infinity|null/, [f, view, cut, season].join());
    }
  }
});

test('파일 받기: 한 번 받은 파일은 다시 받지 않고, 실패하면 다음에 다시 받습니다', async () => {
  const calls = [];
  const w = page(u => { calls.push(u); return calls.length === 1 ? Promise.reject(new Error('x')) : Promise.resolve({ ok: true, json: () => Promise.resolve([1]) }); });
  const load = w.TeamStats.splits.load;
  assert.equal(await load('league.json'), null);
  assert.deepEqual(plain(await load('league.json')), [1]);
  await load('league.json');
  assert.deepEqual(calls, ['../data/pitch_splits/league.json', '../data/pitch_splits/league.json']);
});

test('두 화면이 스크립트와 스타일을 싣고, 타자 화면에서는 카드를 숨깁니다', () => {
  const fs = readFileSync('dashboard_js/pages/factor-stats.html', 'utf8'), pa = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  for (const t of [fs, pa]) {
    assert.ok(t.indexOf('js/stats/arsenal.js') < t.indexOf('js/stats/splits.js') && t.includes('css/splits.css'));
  }
  assert.ok(fs.includes('js/factor-stats/splits.js') && fs.includes('data-panel="splits"') && fs.includes('id="panel-splits"'));
  assert.ok(pa.includes('js/player-analytics/splits.js') && pa.includes('splits.show(') && pa.includes('splits.hide('));
});
