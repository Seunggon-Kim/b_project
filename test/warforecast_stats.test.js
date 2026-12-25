// 선수 통계 '예측' 묶음의 '타석·WAR' 보기입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/data.js', 'stats/arsenal.js', 'stats/pctboard.js', 'stats/rollboard.js',
  'stats/swtake.js', 'stats/forecast.js', 'stats/warforecast.js', 'stats/table.js', 'player-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { warForecast: W, table: T, playerPage: P } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));

const year = (season, war) => ({ season, vol: 518.2, vol_lo: 350, vol_hi: 650, war, lo: war - 2, hi: war + 2, chance: 0.968 });
const away = (season) => ({ season, note: '군 복무' });
const DATA = { base_season: 2026, seasons: [2027, 2028, 2029], players: [
  { player_id: 1, name: '홍길동', team: '두산', pos: '외야수', age: 27, base_war: 3.94, base_vol: 497, note: null, forecast: [year(2027, 4.12), year(2028, 3.8), year(2029, 3.5)] },
  { player_id: 2, name: '임꺽정', team: 'LG', pos: '포수', age: 23, base_war: 0.4, base_vol: 120, note: null, forecast: [away(2027), away(2028), year(2029, 1.2)] },
  { player_id: 3, name: '장길산', team: 'LG', pos: '내야수', age: 24, base_war: 5, base_vol: 600, note: '미필', forecast: [year(2027, 5), year(2028, 5), year(2029, -0.04)] },
] };

test("주소의 fv=war 가 '타석·WAR' 보기이고, 없으면 지금처럼 wRC+ 입니다", () => {
  assert.equal(P.parseState('?tab=bat&group=fc').fv, '');
  const st = P.parseState('?tab=bat&group=fc&fv=war');
  assert.equal(st.fv, 'war');
  assert.match(P.toSearch(st), /group=fc&fv=war/);
  assert.doesNotMatch(P.toSearch(P.parseState('?tab=bat&group=fc')), /fv/);
  assert.equal(P.parseState('?tab=bat&group=fc&fv=zz').fv, '');
  assert.equal(P.parseState('?tab=bat&group=dash&fv=war').fv, '', '다른 묶음에서는 뜻이 없습니다');
});

test('칸과 처음 정렬: 2027 WAR 이 높은 순이고 군 복무는 맨 아래입니다', () => {
  const rows = W.rows(DATA), keys = P.visibleKeys('bat', 'fc', 2026, null, 'war');
  assert.deepEqual(plain(keys), ['fw_age', 'fw_base', 'fw_1', 'fw_2', 'fw_3']);
  assert.deepEqual(plain(P.visibleKeys('bat', 'fc', 2026, null, '')), ['fc_age', 'fc_base', 'fc_1', 'fc_2', 'fc_3']);
  assert.deepEqual(plain(P.pickSort({ tab: 'bat', group: 'fc', sort: '', dir: '' }, keys, rows)), { key: 'fw_1', dir: 'desc' });
  for (const dir of ['desc', 'asc']) assert.equal(T.sortRows(rows, 'fw_1', dir, 'f1').at(-1).id, 2);
  assert.equal(keys.map((k) => W.def(k, 2026).label).join(), '나이,2026 WAR,2027 예측,2028 예측,2029 예측');
});

test('칸 모양: WAR, 범위, 타석과 가능성', () => {
  const cols = W.keys().map((k) => W.def(k, 2026));
  const html = T.renderTable({ cols, rows: W.rows(DATA), league: null, sort: { key: 'fw_1', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td class="fc-cell">4.1 <small class="fc-range">2.1~6.1</small><small class="fc-vol">518타석<span class="fc-sep">, </span><span class="fc-ch">가능성 97%</span></small></td>'));
  assert.equal(html.split('<span class="fc-away">군 복무</span>').length - 1, 2);
  assert.ok(html.includes('<td>3.9</td>') && html.includes('<td>27</td>'));
  assert.ok(html.includes('0.0 <small') && !html.includes('-0.0'));
});

test('제목과 문구', () => {
  assert.equal(W.title({ team: 'LG', pos: '' }, 2026, 2), '타자 타석·WAR 예측 (2026 시즌까지의 기록, LG, 2명)');
  assert.equal(W.LINE, '100타석 이상 들어섰을 때의 값입니다. 가능성은 그해 100타석 이상 들어설 확률입니다.');
  assert.deepEqual(W.helpText().split('\n').slice(0, 2), ['예측 읽는 법', W.LINE]);
});

test('화면 파일: 보기 단추, 한 줄 문구 자리, 스크립트 순서', () => {
  const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8');
  assert.match(html, /id="fv-group" hidden/);
  assert.match(html, /<button type="button" class="tabbtn" data-fv="">wRC\+<\/button>\s*<button type="button" class="tabbtn" data-fv="war">타석·WAR<\/button>/);
  assert.match(html, /<p class="ts-lead" id="ts-lead" hidden><\/p>/);
  assert.ok(html.indexOf('js/stats/warforecast.js') < html.indexOf('js/player-stats/page.js'));
  const css = readFileSync('dashboard_js/css/stats.css', 'utf8');
  assert.match(css, /\.fc-vol \{ display: block;/);
  // 휴대폰에서는 이름 칸 옆에 남는 폭이 좁아 타석과 가능성을 두 줄로 나눕니다.
  assert.match(css, /\.ts-table \.fc-sep \{ display: none; \}/);
  assert.match(css, /\.ts-table \.fc-ch \{ display: block; \}/);
  assert.match(css, /th\[data-key\^="fw_"\]/);
});

// --- 투구 탭: 선발과 구원 ---
const V = ctx.TeamStats.pitForecast;
const ip = (season, war) => ({ season, vol: 161.4, vol_lo: 95.2, vol_hi: 200, war, lo: war - 1.5, hi: war + 1.6, chance: 0.952 });
const ARMS = { base_season: 2026, seasons: [2027, 2028, 2029], players: [
  { player_id: 11, name: '가투수', team: 'LG', pos: '투수', role: 'SP', age: 27, base_war: 4.5, base_vol: 158.7, note: null, forecast: [ip(2027, 3.71), ip(2028, 3.5), ip(2029, 3.2)] },
  { player_id: 12, name: '나투수', team: '두산', pos: '투수', role: 'SP', age: 24, base_war: 2, base_vol: 120, note: '미필', forecast: [away(2027), away(2028), ip(2029, 2)] },
  { player_id: 13, name: '다투수', team: 'LG', pos: '투수', role: 'RP', age: 30, base_war: 1, base_vol: 60, note: null, forecast: [ip(2027, 1), ip(2028, 1), ip(2029, 1)] },
] };

test("투구 탭의 '예측'은 선발이 처음이고 fv=rp 가 구원입니다. 탭에 맞지 않는 값은 무시합니다", () => {
  const st = P.parseState('?tab=pit&group=fc');
  assert.deepEqual([st.tab, st.group, st.fv], ['pit', 'fc', '']);
  assert.equal(P.parseState('?tab=pit&group=fc&fv=rp').fv, 'rp');
  assert.match(P.toSearch(P.parseState('?tab=pit&group=fc&fv=rp')), /tab=pit&group=fc&fv=rp/);
  assert.equal(P.parseState('?tab=pit&group=fc&fv=war').fv, '');
  assert.equal(P.parseState('?tab=bat&group=fc&fv=rp').fv, '');
  const slots = [['bat', ''], ['bat', 'war'], ['pit', ''], ['pit', 'rp']].map(([t, fv]) => P.forecastSlot(t, fv));
  assert.deepEqual(slots, ['forecast', 'warForecast', 'pitForecast', 'pitForecast'], '선발과 구원은 한 번 받은 자료를 함께 씁니다');
  assert.equal(P.dataReady({ tab: 'pit', group: 'fc', season: 2026, fv: 'rp' }, { season: { 2026: {} }, warForecast: {} }), false);
  assert.equal(P.dataReady({ tab: 'pit', group: 'fc', season: 2026, fv: 'rp' }, { season: { 2026: {} }, pitForecast: {} }), true);
});

test('투수 표: 역할로 거르고, 2027 WAR 순이며, 군 복무는 맨 아래입니다', () => {
  const sp = V.SP.rows(ARMS), keys = P.visibleKeys('pit', 'fc', 2026, null, '');
  assert.deepEqual([sp.map((r) => r.id).join(), V.RP.rows(ARMS).map((r) => r.id).join()], ['11,12', '13']);
  assert.deepEqual(plain(keys), ['fw_age', 'fw_base', 'fw_1', 'fw_2', 'fw_3']);
  assert.deepEqual(plain(P.pickSort({ tab: 'pit', group: 'fc', sort: '', dir: '' }, keys, sp)), { key: 'fw_1', dir: 'desc' });
  for (const dir of ['desc', 'asc']) assert.equal(T.sortRows(sp, 'fw_1', dir, 'f1').at(-1).id, 12);
  const cols = keys.map((k) => V.SP.def(k, 2026));
  const html = T.renderTable({ cols, rows: sp, league: null, sort: { key: 'fw_1', dir: 'desc' }, idCols: [{ key: 'name', label: '이름', cls: 'n' }] });
  assert.ok(html.includes('<td class="fc-cell">3.7 <small class="fc-range">2.2~5.3</small><small class="fc-vol">161이닝<span class="fc-sep">, </span><span class="fc-ch">가능성 95%</span></small></td>'));
});

test('투수 문구: 두 표의 한 줄과 제목', () => {
  const line = '30이닝 이상 던졌을 때의 값입니다. 가능성은 그해 30이닝 이상 던질 확률입니다.';
  assert.equal(V.SP.LINE, line);
  assert.equal(V.RP.LINE, line + ' 구원투수는 선수끼리의 예측 차이가 예측 오차보다 작습니다. 순위보다 범위를 봐 주십시오.');
  assert.equal(V.SP.title({ team: 'LG', pos: '' }, 2026, 2), '선발투수 이닝·WAR 예측 (2026 시즌까지의 기록, LG, 2명)');
  assert.equal(V.RP.title({ team: '', pos: '' }, 2026, 72), '구원투수 이닝·WAR 예측 (2026 시즌까지의 기록, 72명)');
  for (const v of [V.SP, V.RP]) {
    const text = v.helpText() + v.keys().map((k) => v.def(k, 2026).desc).join();
    assert.ok(!text.includes('타석') && !text.includes('타자'), text);
    assert.match(text, /30이닝/);
  }
});

test('화면 파일: 투구 탭의 보기 단추', () => {
  const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8'), js = readFileSync('dashboard_js/js/player-stats/page.js', 'utf8');
  assert.match(html, /data-fv="" data-fv-tab="pit" hidden>선발<\/button>\s*<button type="button" class="tabbtn" data-fv="rp" data-fv-tab="pit" hidden>구원<\/button>/);
  assert.doesNotMatch(js, /\$\('group-fc'\)\.hidden/);
});
