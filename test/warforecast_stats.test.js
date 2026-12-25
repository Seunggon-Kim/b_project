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
