// 선수 분석의 wRC+ 예측 카드입니다(2026-12-25). 이름과 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/forecast.js', 'stats/warforecast.js', 'player-analytics/forecast.js']) {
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
  assert.ok(html.includes('<span class="pa-fc-year">2029년</span><b>101</b></div><div class="pa-fc-range">예상 범위<br><strong>71~131</strong></div></div>'));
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

const WAR = A.UNITS.war;
const warYear = (season, war) => ({ season, vol: 518.2, vol_lo: 350, vol_hi: 650, war, lo: war - 2.1, hi: war + 2.1, chance: 0.968 });
const warCard = (forecast) => ({ base_season: 2026, note: null, forecast, comps: [],
  history: [{ season: 2024, war: -0.6 }, { season: 2025, war: 2.5 }, { season: 2026, war: 3.94 }] });

test('타석·WAR 카드: 값, 범위, 타석과 가능성', () => {
  const html = A.bodyHtml(warCard([warYear(2027, 4.12), away(2028), warYear(2029, -0.02)]), WAR);
  assert.ok(html.includes('<b>4.1</b></div><div class="pa-fc-range">예상 범위<br><strong>2.0~6.2</strong><br>518타석<br>가능성 97%</div>'));
  assert.ok(html.includes('<b class="pa-fc-away">군 복무</b>') && html.includes('<b>0.0</b>'));
  assert.ok(html.includes('100타석 이상 들어섰을 때의 값이고, 가능성은 그럴 확률입니다.') && !html.includes('리그 평균'));
  assert.ok(!html.includes('비슷했던'));
});

test('타석·WAR 그래프: 0 이 기준선이고 음수 시즌까지 담습니다', () => {
  const svg = A.chartSvg(warCard([warYear(2027, 4.12), warYear(2028, 3.8), warYear(2029, 3.5)]), 800, WAR);
  const labels = [...svg.matchAll(/text-anchor="end">(-?\d+)</g)].map((m) => Number(m[1]));
  assert.deepEqual(labels, [-2, 0, 2, 4, 6, 8]);
  assert.equal(count(svg, 'class="pa-fc-avg"'), 1);
  assert.equal(count(svg, 'class="pa-fc-band"'), 1);
  assert.ok(svg.includes('data-tip="2027년 예측\nWAR 4.1\n80% 구간 2.0~6.2\n518타석, 가능성 97%"') && !svg.includes('NaN'));
  assert.ok(svg.includes('data-tip="2026년 기록\nWAR 3.9"'));
});

test('타석·WAR 도움말은 선수 통계와 같은 말입니다', () => {
  assert.equal(A.helpText(WAR), ctx.TeamStats.warForecast.helpText());
});

test('화면 파일: 단추는 두 예측이 다 있을 때만 켭니다', () => {
  const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.match(html, /<span class="pa-fc-seg hidden" id="pa-fc-seg">/);
  assert.match(html, /seg\.classList\.toggle\('hidden', !both\)/);
  assert.match(readFileSync('dashboard_js/js/api.js', 'utf8'), /\/war-forecast`/);
});

test('화면 파일: 자리와 스크립트, 퓨처스 보기에서 감추기', () => {
  const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.ok(html.indexOf('id="pa-pct-card"') < html.indexOf('id="pa-fc-card"'));
  assert.ok(html.indexOf('id="pa-fc-card"') < html.indexOf('id="pa-fut-section"'));
  assert.match(html, /player-analytics\/forecast\.js/);
  assert.match(readFileSync('dashboard_js/css/player-analytics.css', 'utf8'), /\.pa-futures > \.pa-card--fc \{ display: none; \}/);
});

test('투수 카드: 이닝과 가능성, 비슷했던 투수 5명의 링크와 그해 WAR', () => {
  const f = (season, war) => ({ season, vol: 161.4, vol_lo: 95.2, vol_hi: 200, war, lo: war - 1.5, hi: war + 1.6, chance: 0.952 });
  const data = { kind: 'pit', role: 'SP', base_season: 2026, note: null, forecast: [f(2027, 3.71), f(2028, 3.5), away(2029)],
    history: [{ season: 2024, war: 2.1 }, { season: 2025, war: -0.3 }, { season: 2026, war: 4.5 }],
    comps: [{ player_id: 7, name: '가<투수', season: 2015, war: 3.52 }, { player_id: 8, name: '나투수', season: 2012, war: null }] };
  const u = A.UNITS.pit, html = A.bodyHtml(data, u), svg = A.chartSvg(data, 760, u);
  assert.equal(u.tab, '이닝·WAR 예측');
  assert.ok(html.includes('<b>3.7</b></div><div class="pa-fc-range">예상 범위<br><strong>2.2~5.3</strong><br>161이닝<br>가능성 95%</div>'));
  assert.ok(html.includes('<b>비슷했던 투수</b>'));
  assert.ok(html.includes('<a class="player-link" href="player-analytics?id=7">가&lt;투수</a> 2015년 <span>WAR 3.5</span></li>'));
  assert.ok(html.includes('<a class="player-link" href="player-analytics?id=8">나투수</a> 2012년</li>'));
  assert.ok(html.includes('30이닝 이상 던졌을 때의 값이고, 가능성은 그럴 확률입니다.') && !html.includes('타석') && !html.includes('타자'));
  assert.ok(svg.includes('161이닝, 가능성 95%') && svg.includes('aria-label="시즌별 WAR 기록과 예측"'));
  assert.equal(A.helpText(u), ctx.TeamStats.pitForecast.SP.helpText(), '선수 통계의 도움말과 같은 말입니다');
});

test('투수 화면은 투수 예측만 받고, 타자 카드의 비슷했던 타자는 그대로입니다', () => {
  const page = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.match(page, /setupForecastCard\(playerId, isPitcher\)/);
  assert.match(page, /isPitcher \? null : API\.getPlayerForecast\(playerId\)/);
  assert.ok(A.bodyHtml(card(PLAIN)).includes('<b>비슷했던 타자</b>') && A.bodyHtml(card(PLAIN)).includes('<span>wRC+ 143</span>'));
});

test("화면 파일: 두 예측을 바꿔 보는 카드의 제목은 '성적 예측'이고, 단추는 제목 묶음 밖(오른쪽)에 있습니다(evan 2026-12-30)", () => {
  const html = readFileSync('dashboard_js/pages/player-analytics.html', 'utf8');
  assert.match(html, /both \? '성적 예측' : unit\.tab/);
  assert.match(html, /id="pa-fc-tag"><\/span><\/span>\s*<span class="pa-fc-seg hidden"/);
});
