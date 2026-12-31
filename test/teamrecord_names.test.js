// 팀 기록실 정식 구단 이름·시즌 표시(정규시즌 1위·한국시리즈 우승, 2026-12-21)의 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(readFileSync('dashboard_js/js/team-record/names.js', 'utf8'), ctx);
const N = ctx.TeamRecordNames;

test('정식 이름: 지금 이름·옛 이름·없어진 구단, 모르면 그대로', () => {
  assert.equal(N.fullName('두산'), '두산 베어스');
  assert.equal(N.fullName('OB'), 'OB 베어스');
  assert.equal(N.fullName('KIA'), 'KIA 타이거즈');
  assert.equal(N.fullName('해태'), '해태 타이거즈');
  assert.equal(N.fullName('MBC'), 'MBC 청룡');
  assert.equal(N.fullName('SK'), 'SK 와이번스');
  assert.equal(N.fullName('우리'), '우리 히어로즈');
  assert.equal(N.fullName('히어로즈'), '히어로즈');
  assert.equal(N.fullName('청보'), '청보 핀토스');
  assert.equal(N.fullName('쌍방울'), '쌍방울 레이더스');
  assert.equal(N.fullName('없는팀'), '없는팀');
  // 23개 이름(지금 10 + 옛 8 + 없어진 5)이 다 있습니다.
  assert.equal(Object.keys(N.FULL_NAMES).length, 23);
});

test('시즌 표시: 정규시즌 1위·우승·통합우승, 양대리그는 리그 1위', () => {
  const ch = { seasons: [1985, 2002, 2014], no_series: [1985] };
  assert.deepEqual(JSON.parse(JSON.stringify(N.marks({ season: 2014, rank: 1, league: '단일' }, ch))), ['first', 'ks']);
  assert.deepEqual(JSON.parse(JSON.stringify(N.marks({ season: 2002, rank: 2, league: '단일' }, ch))), ['ks']);
  assert.deepEqual(JSON.parse(JSON.stringify(N.marks({ season: 2016, rank: 9 }, ch))), []);
  assert.deepEqual(JSON.parse(JSON.stringify(N.marks({ season: 1985, rank: 1 }, ch))), ['first', 'combined']);
  assert.match(N.marksHtml({ season: 1999, rank: 1, league: '드림' }, null), />리그 1위</);
  const h = N.marksHtml({ season: 2014, rank: 1, league: '단일' }, ch);
  assert.match(h, /tr-badge tr-b-first[^>]*>정규 1위</);
  assert.match(h, /tr-badge tr-b-ks[^>]*>한국시리즈 우승</);
  assert.match(N.marksHtml({ season: 1985, rank: 1 }, ch), />통합우승</);
  assert.equal(N.marksHtml({ season: 2016, rank: 9 }, ch), '');
});

test('통산 전적: 2008년 전부터 뛴 팀은 시작 해를 적고, 기록이 없는 팀은 기록 없음', () => {
  const plain = (x) => JSON.parse(JSON.stringify(x));
  const c = { wins: 1358, losses: 1236, draws: 48 };
  assert.deepEqual(plain(N.careerRows([{ season: 2026 }, { season: 2008 }], 1982, c, '0.524')),
    [['통산 전적 (2008년부터)', '1358승 1236패 48무'], ['통산 승률 (2008년부터)', '0.524']]);
  assert.deepEqual(plain(N.careerRows([{ season: 2016 }, { season: 2015 }], 2015, c, '0.500'))[0], ['통산 전적', '1358승 1236패 48무']);
  assert.deepEqual(plain(N.careerRows([], 1985, { wins: 0 }, '-')), [['통산 전적', '기록 없음'], ['통산 승률', '기록 없음']]);
});
