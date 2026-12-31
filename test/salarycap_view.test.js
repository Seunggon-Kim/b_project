// 팀 통계 '샐러리캡' 탭 화면 조립(dashboard_js/js/team-stats/cap.js, 2026-12-21).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 브라우저 스크립트라 window 대신 빈 문맥에 차례로 싣습니다(페이지와 같은 순서).
const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/logo.js', 'team-stats/cap.js', 'team-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const K = ctx.TeamStats.cap;
const page = ctx.TeamStats.page;

const src = { title: 'KBO 발표', date: '2026-12-15', url: 'https://www.koreabaseball.com/x?bdSe=1' };
const DATA = {
  seasons: [
    { season: 2025, cap: 1371165, floor: null, floor_estimated: false, note: '', source: src },
    { season: 2026, cap: 1439723, floor: null, floor_estimated: false, note: '', source: src },
    { season: 2027, cap: 1511709, floor: 606538, floor_estimated: false, note: '', source: src },
  ],
  teams: [
    { season: 2026, team: '키움', total: 489044, source: src },
    { season: 2026, team: 'SSG', total: 1236846, source: src },
    { season: 2025, team: 'SSG', total: 1311300, source: src },
  ],
  estimate: { season: 2026, as_of: '2026-10-18', teams: [
    { team: 'SSG', total: 1157300, counted: 40, eligible: 59, foreign: 8, rookie: 4,
      players: [{ player_id: '1', name: '<b>가</b>', position: '투수', salary: 300000, status: 'in', rank: 1 },
        { player_id: '2', name: '나', position: '', salary: null, salary_usd: 1000000, status: 'foreign' }] },
  ] },
};

test('금액은 억·만으로 씁니다', () => {
  assert.equal(K.eok(1236846), '123억 6,846만');
  assert.equal(K.eok(-202877), '-20억 2,877만');
  assert.equal(K.eok(20000), '2억');
  assert.equal(K.eok(5000, true), '+5,000만');
  assert.equal(K.eok(null), '-');
});

test('합계가 있는 시즌만 고르고, 최근 시즌부터', () => {
  assert.deepEqual([...K.seasonsWithTotals(DATA)], [2026, 2025]);
});

test('시즌 자료: 여유·다음 시즌 상한·하한 대비·추정', () => {
  const m = K.model(DATA, 2026);
  assert.deepEqual([...m.teams.map(t => t.team)], ['SSG', '키움']);
  const ssg = m.teams[0];
  assert.equal(ssg.room, 1439723 - 1236846);
  assert.equal(ssg.roomNext, 1511709 - 1236846);
  assert.equal(ssg.floorNext, 1236846 - 606538);
  assert.equal(ssg.est, 1157300);
  assert.equal(ssg.gap, 1236846 - 1157300);
  assert.equal(m.teams[1].floorNext, 489044 - 606538);
  assert.equal(m.teams[1].est, null);
  assert.deepEqual([...m.history.SSG.map(h => h.season)], [2026, 2025]);
  // 추정이 없는 시즌입니다.
  const m25 = K.model(DATA, 2025);
  assert.equal(m25.est, null);
  assert.equal(m25.teams[0].roomNext, 1439723 - 1311300);
  assert.equal(m25.teams[0].floorNext, null);
});

test('구단 전체 화면: 그림·표·규정과 출처 링크', () => {
  const h = K.allHtml(K.model(DATA, 2026));
  assert.match(h, /<svg /);
  assert.match(h, /data-tip="est"/);
  assert.match(h, /2027 하한 대비/);
  assert.match(h, /href="https:\/\/www\.koreabaseball\.com\/x\?bdSe=1"/);
  const h25 = K.allHtml(K.model(DATA, 2025));
  assert.doesNotMatch(h25, /data-tip="est"/);
  assert.match(h25, /선수별 연봉 자료가 없어/);
});

test('펼친 구단 카드: 지표·명단(이름 이스케이프, 외국인 달러)·연도별 합계', () => {
  const m = K.model(DATA, 2026);
  const h = K.openCard(m, 'SSG');
  assert.match(h, /sc-open-card/);
  assert.match(h, /sc-kpis/);
  assert.match(h, /KBO 발표 합계/);
  assert.match(h, /&lt;b&gt;가&lt;\/b&gt;/);
  assert.match(h, /1,000,000달러/);
  assert.match(h, /외국인 제외/);
  assert.match(h, /연도별 합계/);
  assert.match(K.openCard(m, '키움'), /명단을 보여 주지 않습니다/);
  assert.equal(K.openCard(m, '없는팀'), '');
});

test('주소: 샐러리캡 탭은 묶음·기간·정렬을 쓰지 않습니다', () => {
  const st = page.parseState('?tab=cap&season=2025&team=SSG&group=adv&start=2025-04-01&end=2025-04-30&sort=x');
  assert.equal(st.tab, 'cap');
  assert.equal(page.toSearch(st), '?tab=cap&season=2025&team=SSG');
  assert.equal(page.dataReady({ tab: 'cap' }, { cap: null }), false);
  assert.equal(page.dataReady({ tab: 'cap' }, { cap: { ok: false } }), true);
});

test('막대를 누르면 그래프와 구단 표 사이에 선수별 연봉 카드가 펼쳐집니다(evan 26-12-21)', () => {
  const m = K.model(DATA, 2026);
  const shut = K.allHtml(m);
  assert.match(shut, /<g class="sc-row" data-open="SSG">/);
  assert.doesNotMatch(shut, /sc-open-card/);
  const open = K.allHtml(m, 'SSG');
  // 그림 카드 → 펼친 명단 카드 → 구단별 합계 표 순서입니다.
  const iChart = open.indexOf('<svg '), iCard = open.indexOf('sc-open-card'), iTable = open.indexOf('구단별 합계와 여유');
  assert.ok(iChart < iCard && iCard < iTable, [iChart, iCard, iTable].join(','));
  assert.match(open, /SSG 2026 샐러리캡/);
  assert.match(open, /선수별 연봉/);
  assert.match(open, /&lt;b&gt;가&lt;\/b&gt;/);
  assert.match(open, /<g class="sc-row sc-row-on" data-open="SSG">/);
  assert.match(open, /data-open="">닫기</);
  // 따로 된 구단 화면은 없고, 펼친 카드가 구단 화면입니다(evan 26-12-21: ?team= 도 같은 페이지).
  assert.doesNotMatch(open, /구단 화면 전체 보기|← 구단 전체/);
  assert.equal(K.teamHtml, undefined);
  // 명단이 없는 구단은 안내 문구, 없는 구단은 카드 없음.
  assert.match(K.allHtml(m, '키움'), /명단을 보여 주지 않습니다/);
  assert.doesNotMatch(K.allHtml(m, '없는팀'), /sc-open-card/);
});

test('계약금 몫·계약 현황(2026-12-21): 명단에 계약금 칸, 카드에 계약 표, 누적은 연봉+계약금', () => {
  const D = JSON.parse(JSON.stringify(DATA));
  const ssg = D.estimate.teams[0];
  ssg.players[0].bonus = 50000; ssg.players[0].pay = 350000; ssg.bonus_total = 50000; ssg.total = 1207300;
  ssg.contracts = [
    { contract_id: 1, player_id: '1', name: '<b>가</b>', type: 'FA', signed_team: 'SSG', first: 2024, last: 2027, years: 4,
      total: 1100000, bonus: 200000, bonus_year: 50000, option_max: 100000, source: { title: '기사', date: '2023-12-01', url: 'https://n.test/a' } },
    { contract_id: 2, player_id: '9', name: '다', type: '다년', signed_team: 'NC', first: 2026, last: 2027, years: 2,
      total: 50000, bonus: null, bonus_year: null, option_max: null, source: null },
  ];
  const h = K.openCard(K.model(D, 2026), 'SSG');
  assert.match(h, /<th>계약금 몫<\/th>/);
  assert.match(h, /5억/);
  assert.match(h, /35억/);   // 누적 = 연봉 30억 + 계약금 몫 5억
  assert.match(h, /계약 현황/);
  assert.match(h, /2024~2027/);
  assert.match(h, /110억/);
  assert.match(h, /20억 \(연 5억\)/);
  assert.match(h, /href="https:\/\/n\.test\/a"/);
  assert.match(h, /미공개/);
  assert.match(h, /NC에서 계약/);
  assert.doesNotMatch(h, /<b>가<\/b>/);
  // 옵션이 없는 계약은 0만 대신 없음으로 적습니다.
  ssg.contracts[0].option_max = 0; ssg.contracts[0].option_year = 0;
  const zero = K.openCard(K.model(D, 2026), 'SSG');
  assert.match(zero, /<td>없음<\/td><td class="sc-left"><a href="https:\/\/n\.test\/a"/);
  assert.doesNotMatch(zero, /<td>0만/);
  // 계약이 없는 구단은 안내 문구
  assert.match(K.openCard(K.model(DATA, 2026), 'SSG'), /이 시즌에 걸린 FA·다년 계약 자료가 없습니다/);
});

test('그래프: 추정이 발표보다 크면 진한 막대는 발표까지, 넘친 부분은 점선 상자', () => {
  const D = JSON.parse(JSON.stringify(DATA));
  D.estimate.teams[0].total = 1300000; // SSG 발표 1,236,846 보다 큼
  const m = K.model(D, 2026);
  const svg = K.chartSvg(m);
  assert.match(svg, /class="sc-over"/);
  assert.match(K.allHtml(m), /추정이 발표보다 큰 부분/);
  assert.doesNotMatch(K.chartSvg(K.model(DATA, 2026)), /sc-over/);
});

test('예외 선수(evan 26-12-21): 고르면 그 구단 추정에서 보수 50%를 빼고, 주소 ex= 로 남깁니다', () => {
  const D = JSON.parse(JSON.stringify(DATA));
  const ssg = D.estimate.teams[0];
  ssg.players[0].pay = 350000; ssg.players[0].bonus = 50000; ssg.players[0].tenure = 19;
  ssg.total = 1300000;
  const m0 = K.model(D, 2026);
  const t0 = m0.teams.find(t => t.team === 'SSG');
  assert.equal(t0.est, 1300000);
  assert.equal(t0.ex, null);
  const m = K.model(D, 2026, { SSG: '1' });
  const t = m.teams.find(x => x.team === 'SSG');
  assert.equal(t.est, 1300000 - 175000);
  assert.equal(t.ex.name, '<b>가</b>');
  assert.equal(t.ex.cut, 175000);
  assert.equal(t.gap, 1236846 - 1125000);
  // 산정 밖(외국인) 선수나 없는 선수는 무시
  assert.equal(K.model(D, 2026, { SSG: '2' }).teams.find(x => x.team === 'SSG').ex, null);
  const h = K.openCard(m, 'SSG');
  assert.match(h, /data-ex="SSG:1"[^>]*>지정됨</);
  assert.match(h, /7시즌↑/);
  assert.match(h, /예외 선수 &lt;b&gt;가&lt;\/b&gt; 50%/);
  assert.match(K.openCard(m0, 'SSG'), /data-ex="SSG:1"[^>]*>지정</);
  // 주소
  const st = page.parseState('?tab=cap&season=2026&ex=SSG:1,%EB%91%90%EC%82%B0:76232,bad');
  assert.deepEqual({ ...st.ex }, { SSG: '1', 두산: '76232' });
  assert.match(page.toSearch(st), /ex=SSG%3A1%2C%EB%91%90%EC%82%B0%3A76232/);
  assert.doesNotMatch(page.toSearch(Object.assign({}, st, { tab: 'bat' })), /ex=/);
});

// 옵션 범위(evan 26-12-23): 구단 카드에만 '옵션을 모두 받으면'을 보이고, 예외 선수는 옵션도 50%만 셉니다.
test('옵션 범위: 옵션을 더해 상위 선수를 다시 고르고, 예외 선수는 옵션까지 절반', () => {
  const P = (id, pay, option, status, rank) => ({ player_id: id, name: `선수${id}`, position: '투수', salary: pay, bonus: 0, pay, option, status, rank });
  const C = (id, option, option_years, years) => ({ contract_id: id, player_id: String(id), name: `선수${id}`, type: 'FA', signed_team: 'SSG', first: 2025, last: 2027, years,
    total: 100000, bonus: null, bonus_year: null, option_max: option, option_years, option_year: option === null ? null : option / option_years, source: null });
  const team = { team: 'SSG', total: 90000, bonus_total: 0, counted: 2, eligible: 3, foreign: 0, rookie: 0,
    players: [P('1', 50000, 10000, 'in', 1), P('2', 40000, 0, 'in', 2), P('3', 35000, 9000, 'out', 3)],
    contracts: [C(1, 40000, 4, 3), C(3, 27000, 3, 3), C(2, null, 3, 3)] };
  const D = Object.assign({}, DATA, { estimate: { season: 2026, as_of: null, teams: [team] } });
  // 옵션을 더하면 3번(4.4억)이 2번(4억)을 밀어냅니다.
  const m = K.model(D, 2026);
  assert.equal(m.teams[0].est, 90000);
  assert.equal(m.teams[0].estMax, 60000 + 44000);
  assert.equal(K.model(D, 2026, { SSG: '1' }).teams[0].estMax, 30000 + 44000);
  const h = K.openCard(m, 'SSG');
  assert.match(h, /옵션을 모두 받으면 10억 4,000만/);
  assert.match(h, /4억 \(4년, 연 1억\)/);
  assert.match(h, /2억 7,000만 \(연 9,000만\)/);
  assert.match(h, /옵션이 공개되지 않은 계약 1건/);
  // 전체 화면의 그래프·구단 표에는 넣지 않습니다.
  assert.doesNotMatch(K.allHtml(m, null), /옵션을 모두 받으면/);
  // 옵션 자료가 없으면(예전 API) 줄을 빼고 그대로 보입니다.
  const old = K.model(DATA, 2026);
  assert.equal(old.teams[0].estMax, null);
  assert.doesNotMatch(K.openCard(old, 'SSG'), /옵션을 모두 받으면/);
});

test('좁은 화면 막대(2026-12-31): 발표 합계, 추정, 상한·하한을 모두 그리고 누르면 구단 카드가 열립니다', () => {
  const D = JSON.parse(JSON.stringify(DATA));
  D.estimate.teams[0].total = 1300000;
  const s = K.narrowBars(K.model(D, 2026), 'SSG'), row = s.split('<button').find((x) => x.includes('data-open="SSG"'));
  assert.match(row, /sc-row-on" data-open="SSG" aria-expanded="true"/);
  assert.match(row, /123\.7억 · <span>여유/);
  assert.match(row, /background:#bfdbfe.*background:#3b82f6|background:#3b82f6.*background:#bfdbfe/);
  assert.match(row, /class="sc-more"/);
  assert.equal((row.match(/class="sc-line/g) || []).length, 3);      // 2026 상한, 2027 상한, 2027 하한
  assert.equal((row.match(/sc-dash/g) || []).length, 2);
  assert.doesNotMatch(s, /width:-|NaN|undefined/);
  assert.doesNotMatch(K.narrowBars(K.model(DATA, 2025), ''), /sc-more|#bfdbfe/);
});

test('색: 여유는 색이 없고 상한을 넘은 값만 빨강입니다(evan 26-12-31)', () => {
  const D = JSON.parse(JSON.stringify(DATA));
  assert.doesNotMatch(K.allHtml(K.model(D, 2026), 'SSG'), /sc-pos|sc-neg|sc-exceed|059669/);
  D.seasons.find((x) => x.season === 2026).cap = 1000000;
  const m = K.model(D, 2026), h = K.allHtml(m, 'SSG');
  assert.match(K.chartSvg(m), /<tspan fill="var\(--over\)"[^>]*>초과 23\.7억/);
  assert.match(K.narrowBars(m, ''), /<span class="sc-exceed">초과 23\.7억/);
  assert.match(h, /<td class="sc-exceed">-23억 6,846만/);
  assert.match(h, /<b class="sc-exceed">-23억 6,846만/);
});

test("계약 유형: 자료의 '다년'은 '비FA 다년 계약'으로 적습니다(evan 26-12-31)", () => {
  assert.deepEqual(['FA', '다년', '<b>'].map(K.typeText), ['FA', '비FA 다년 계약', '&lt;b&gt;']);
});
