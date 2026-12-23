import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  KBO_TEAM_CODE, standings, storedStandings,
} from '../src/routes/standings.js';

const STORED = [
  { season: 2026, franchise_id: 'SS', team_name: '삼성', rank: 2, games: 144,
    wins: 83, losses: 58, draws: 3, pct: '0.589', gb: '8' },
  { season: 2026, franchise_id: 'KT', team_name: 'KT', rank: 1, games: 144,
    wins: 90, losses: 49, draws: 5, pct: '0.647', gb: '0' },
];

test('저장된 순위를 화면 모양으로 바꾸고 순위대로 정렬합니다', () => {
  const rows = storedStandings(STORED);
  assert.deepEqual(rows[0], {
    rank: 1, team: 'KT', code: 'KT', games: '144', wins: '90', losses: '49',
    draws: '5', pct: '0.647', gb: '0', last10: '', streak: '',
  });
  assert.equal(rows[1].code, 'SS');
  assert.deepEqual(storedStandings(null), []);
});

// 1군 순위는 외부를 부르지 않고 team_season_rank 만 읽습니다(2026-12-23).
async function call(env) {
  const realFetch = globalThis.fetch;
  let called = 0;
  globalThis.fetch = async () => { called += 1; throw new Error('호출하면 안 됩니다'); };
  try {
    const res = await standings(null, env);
    return { res, body: await res.json(), called };
  } finally {
    globalThis.fetch = realFetch;
  }
}
const dbWith = (rows) => ({
  MYSQL: { prepare: () => ({ all: async () => ({ results: rows }) }) },
});

test('/standings 는 외부를 부르지 않고 저장된 순위를 시즌과 함께 보냅니다', async () => {
  const { res, body, called } = await call(dbWith(STORED));
  assert.equal(called, 0);
  assert.equal(res.status, 200);
  assert.equal(body.source, 'team_season_rank');
  assert.equal(body.stored, true);
  assert.equal(body.season, 2026);
  assert.equal(body.count, 2);
  assert.deepEqual(body.teams.map((t) => t.team), ['KT', '삼성']);
});

test('저장된 순위가 없거나 DB 를 못 읽으면 503 이고 캐시하지 않습니다', async () => {
  const broken = { MYSQL: { prepare: () => { throw new Error('연결 실패'); } } };
  for (const [env, msg] of [[dbWith([]), /순위/], [broken, /연결 실패/]]) {
    const { res, body, called } = await call(env);
    assert.equal(called, 0);
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(body.count, 0);
    assert.deepEqual(body.teams, []);
    assert.match(body.error, msg);
  }
});

test('현재 열 팀이 원본과 같은 코드를 씁니다', () => {
  // 원본 api/main.py:1399-1402 와 같아야 합니다. 하나라도 다르면
  // 로고가 깨지고 /standings 의 code 필드가 어긋납니다.
  const now = {
    LG: 'LG', KT: 'KT', 두산: 'OB', 삼성: 'SS', KIA: 'HT',
    롯데: 'LT', SSG: 'SK', NC: 'NC', 키움: 'WO', 한화: 'HH',
  };
  for (const [team, code] of Object.entries(now)) {
    assert.equal(KBO_TEAM_CODE[team], code, team);
  }
});

test('옛 이름도 같은 프랜차이즈 코드를 씁니다', () => {
  // 1982~2014 기록을 넣으면서 더했습니다. 이게 없으면 홈 화면 개인
  // 순위에서 옛 시즌을 골랐을 때 코드가 빈 문자열이 되어 로고가
  // 조용히 안 나옵니다. 로고 파일은 코드별이라 그대로 씁니다.
  const old = {
    MBC: 'LG', OB: 'OB', 해태: 'HT', 빙그레: 'HH', SK: 'SK',
    우리: 'WO', 히어로즈: 'WO', 넥센: 'WO',
    삼미: 'HD', 청보: 'HD', 태평양: 'HD', 현대: 'HD', 쌍방울: 'SB',
  };
  for (const [team, code] of Object.entries(old)) {
    assert.equal(KBO_TEAM_CODE[team], code, team);
  }
});
