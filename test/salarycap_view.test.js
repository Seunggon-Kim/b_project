// 팀 통계 '샐러리캡' 탭 화면 조립(dashboard_js/js/team-stats/cap.js, 2026-12-21).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// 브라우저 스크립트라 window 대신 빈 문맥에 차례로 싣습니다(페이지와 같은 순서).
const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/table.js', 'team-stats/cap.js', 'team-stats/page.js']) {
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
