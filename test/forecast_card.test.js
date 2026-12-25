// 선수 분석의 wRC+ 예측 카드입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/forecast.js', 'player-analytics/forecast.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const F = ctx.TeamStats.forecast;
const A = ctx.PlayerAnalytics.forecast;
const plain = (x) => JSON.parse(JSON.stringify(x));

const year = (season, wrc) => ({ season, wrc, lo: wrc - 30, hi: wrc + 30 });
const away = (season) => ({ season, note: '군 복무' });
const PLAIN = [year(2027, 120.4), year(2028, 118), year(2029, 115)];
const BACK = [away(2027), away(2028), year(2029, 101)];

const card = (forecast, history) => ({ base_season: 2026, note: null, forecast,
  history: history || [{ season: 2022, wrc: 80 }, { season: 2023, wrc: 95 }, { season: 2025, wrc: 110 }, { season: 2026, wrc: 131 }],
  comps: [{ player_id: 7, name: '가<타자', season: 2015, wrc: 142.6 }, { player_id: 8, name: '나타자', season: 2012, wrc: null }] });
const count = (s, w) => s.split(w).length - 1;

test('그래프: 빈 시즌에서 기록 선이 끊기고 예측은 마지막 기록에서 이어집니다', () => {
  const svg = A.chartSvg(card(PLAIN), 800);
  assert.equal(count(svg, 'class="pa-fc-line"'), 2);
  assert.equal(count(svg, 'pa-fc-dash'), 1);
  assert.equal(count(svg, 'class="pa-fc-band"'), 1);
  assert.equal(count(svg, 'class="pa-fc-pt"'), 4);
  assert.equal(count(svg, 'pa-fc-pt--new'), 3);
  assert.ok(svg.includes('data-tip="2027년 예측\nwRC+ 120\n80% 구간 90~150"') && !svg.includes('NaN'));
});

test("그래프: '군 복무'면 점선과 띠를 끊고, 돌아온 해는 세로선으로 범위를 보입니다", () => {
  const back = A.chartSvg(card(BACK), 800);
  assert.equal(count(back, 'pa-fc-dash') + count(back, 'class="pa-fc-band"'), 0);
  assert.equal(count(back, 'class="pa-fc-bar"'), 1);
  assert.equal(count(back, 'pa-fc-pt--new'), 1);
  const all = A.chartSvg(card([away(2027), away(2028), away(2029)]), 800);
  assert.ok(!all.includes('pa-fc-pt--new') && !all.includes('NaN'));
});

test('그래프: 기록이 한 해뿐이거나 폭이 좁아도 그립니다', () => {
  const svg = A.chartSvg(card(PLAIN, [{ season: 2026, wrc: 131 }]), 200);
  assert.ok(svg.includes('viewBox="0 0 280 260"') && !svg.includes('NaN'));
});

test('카드: 값과 범위, 군 복무, 비슷했던 타자', () => {
  const html = A.bodyHtml(card(BACK));
  assert.equal(count(html, '<b class="pa-fc-away">군 복무</b>'), 2);
  assert.ok(html.includes('<b>101</b><span class="pa-fc-range">71~131</span>'));
  assert.ok(html.includes('<a class="player-link" href="player-analytics?id=7">가&lt;타자</a> 2015년 <span>wRC+ 143</span></li>'));
  assert.ok(html.includes('>나타자</a> 2012년</li>'));
});

test('긴 설명은 카드에 늘어놓지 않고 제목 옆 도움말에 담습니다', () => {
  const html = A.bodyHtml(card(PLAIN));
  A.NOTES.forEach(n => assert.ok(!html.includes(n)));
  assert.deepEqual(A.helpText().split('\n'), ['예측 읽는 법', ...A.NOTES]);
  const page = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.match(page, /<button type="button" class="fc-help" id="pa-fc-help" aria-label="예측 설명" aria-describedby="pa-fc-help-text">/);
});

test('두 화면이 같은 한계 문구를 적습니다', () => {
  assert.deepEqual(plain(F.NOTES), plain(A.NOTES));
  assert.equal(F.helpText(), A.helpText());
  assert.match(F.NOTES[0], /74%, 2년 뒤 64%, 3년 뒤 58%/);
});

test('화면 파일: 자리와 스크립트, 퓨처스 보기에서 감추기', () => {
  const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.ok(html.indexOf('id="pa-pct-card"') < html.indexOf('id="pa-fc-card"'));
  assert.ok(html.indexOf('id="pa-fc-card"') < html.indexOf('id="pa-fut-section"'));
  assert.match(html, /player-analytics\/forecast\.js/);
  assert.match(readFileSync('dashboard_js/css/player-analytics.css', 'utf8'), /\.pa-futures > \.pa-card--fc \{ display: none; \}/);
});
