// 팀 기록실 '샐러리캡' 카드(2026-12-21)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/team-record/capcard.js', 'utf8'), ctx);
const C = ctx.TeamRecordCap;
const plain = (x) => JSON.parse(JSON.stringify(x));

const SRC = { title: 'KBO, 2026년 구단별 연봉 상위 40명 합계 금액 발표', date: '2026-12-15', url: 'https://example.test/12273' };
const DATA = {
  seasons: [
    { season: 2025, cap: 1371165, floor: null, floor_estimated: false },
    { season: 2026, cap: 1439723, floor: null, floor_estimated: false },
    { season: 2027, cap: 1511709, floor: 606538, floor_estimated: false },
    { season: 2028, cap: 1587294, floor: 636865, floor_estimated: true },
  ],
  teams: [
    { season: 2025, team: '두산', total: 1200000, source: SRC },
    { season: 2026, team: '두산', total: 1184409, source: SRC },
    { season: 2026, team: 'LG', total: 1500000, source: SRC },
  ],
};

test('보일지: 지금 뛰는 구단을 지금 이름으로 볼 때만', () => {
  assert.equal(C.teamFor({ current_name: '두산' }, ''), '두산');
  assert.equal(C.teamFor({ current_name: '두산' }, '두산'), '두산');
  assert.equal(C.teamFor({ current_name: '두산' }, 'OB'), null);
  assert.equal(C.teamFor({ current_name: null, last_season: 2007 }, '현대'), null);
  assert.equal(C.teamFor({}, ''), null);
});

test('연도별 줄: 최근 시즌부터, 여유 = 상한 − 합계, 비율', () => {
  const rows = C.rows(DATA, '두산');
  assert.deepEqual(plain(rows.map((r) => r.season)), [2026, 2025]);
  assert.equal(rows[0].room, 1439723 - 1184409);
  assert.equal(rows[0].ratio.toFixed(3), (1184409 / 1439723).toFixed(3));
  assert.equal(C.rows(DATA, 'KT').length, 0);
});

test('다음 시즌: 합계가 있는 마지막 시즌 뒤의 상한·하한(계산값 표시)', () => {
  const n = C.next(DATA);
  assert.deepEqual(plain(n.map((s) => s.season)), [2027, 2028]);
  assert.equal(n[1].floor_estimated, true);
});

test('글자: 억 한 자리, 여유는 부호, 넘으면 초과', () => {
  assert.equal(C.eok1(1184409), '118.4억');
  assert.equal(C.roomText(255314), '여유 25.5억');
  assert.equal(C.roomText(-60277), '초과 6.0억');
});

test('카드 HTML: 표·막대·다음 시즌·출처·명단 링크, 없으면 빈 글자', () => {
  const h = C.cardHtml(DATA, '두산');
  assert.match(h, /118\.4억/);
  assert.match(h, /144\.0억/);
  assert.match(h, /여유 25\.5억/);
  assert.match(h, /class="trc-bar"/);
  assert.match(h, /2027 상한 <strong>151\.2억<\/strong> · 하한 <strong>60\.7억<\/strong>/);
  assert.match(h, /2028 상한 <strong>158\.7억<\/strong> · 하한 <strong>63\.7억<\/strong>\(계산값\)/);
  assert.match(h, /href="https:\/\/example\.test\/12273"/);
  assert.match(h, /team-stats\?tab=cap&amp;team=%EB%91%90%EC%82%B0/);
  // 상한을 넘은 해는 초과로 칠합니다.
  assert.match(C.cardHtml(DATA, 'LG'), /trc-over[^>]*>초과 6\.0억/);
  assert.equal(C.cardHtml(DATA, 'KT'), '');
  assert.equal(C.cardHtml(null, '두산'), '');
});
