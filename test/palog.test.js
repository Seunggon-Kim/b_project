// test/palog.test.js
// GET /players/:id/pa_log?season= (선수 분석 Percentile 카드 '롤링' 탭, 2026-12-19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { paLog, codeOf, PA_LISTS } from '../src/routes/palog.js';

const JS = readFileSync(new URL('../src/routes/pitchTrend.js', import.meta.url), 'utf8');
function jsList(name) {
  const body = JS.match(new RegExp(`^const ${name} = \\[(.*?)\\];`, 'ms'))[1];
  return body.split(',').map((s) => s.trim()).filter(Boolean)
    .flatMap((p) => (p.startsWith('...') ? jsList(p.slice(3)) : [p.replace(/'/g, '')]));
}

test('분류 목록은 선수 분석 시즌별 구종 추이(pitchTrend.js)와 글자 그대로 같습니다', () => {
  for (const name of ['B1', 'BB', 'SO', 'HBP', 'SF', 'SAC', 'CI']) {
    assert.deepEqual([...PA_LISTS[name]], jsList(name), name);
  }
});

test('타석 결과 → 글자 코드', () => {
  const cases = [['안타', '1'], ['내야안타', '1'], ['번트 안타', '1'], ['2루타', '2'], ['3루타', '3'], ['홈런', 'H'],
    ['볼넷', 'B'], ['고의4구', 'B'], ['자동 고의4구', 'B'], ['몸에 맞는 볼', 'P'], ['희생플라이', 'F'], ['희생플라이 실책', 'F'],
    ['희생번트', 'X'], ['희생번트 야수선택', 'X'], ['타격방해', 'X'], ['삼진', 'K'], ['낫아웃 출루', 'K'],
    ['땅볼 아웃', 'O'], ['실책', 'O'], ['야수선택', 'O'], ['병살타', 'O']];
  for (const [r, c] of cases) assert.equal(codeOf(r), c, r);
});

function db(rows, seen = []) {
  return {
    prepare(sql) {
      return {
        bind(...p) { seen.push([sql, p]); return this; },
        async all() { return { results: sql.includes('FROM players') ? [] : rows }; },
        async first() { return sql.includes('FROM players') ? { player_id: '52605' } : null; },
      };
    },
  };
}
const req = (q) => new Request(`https://x.test/players/52605/pa_log${q}`);

test('응답: 코드 글자와 날짜가 바뀌는 자리만', async () => {
  const seen = [];
  const rows = [
    { game_date: 20240323, pa_result: '안타' }, { game_date: 20240323, pa_result: '삼진' },
    { game_date: 20240324, pa_result: '홈런' }, { game_date: 20240324, pa_result: '볼넷' },
    { game_date: 20240326, pa_result: '희생번트' },
  ];
  const res = await paLog(req('?season=2024'), { MYSQL: db(rows, seen) }, {}, { id: '52605' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.season, 2024);
  assert.equal(body.codes, '1KHBX');
  assert.deepEqual(body.days, [[0, 20240323], [2, 20240324], [4, 20240326]]);
  const q = seen.find(([sql]) => sql.includes('FROM play_by_play'));
  assert.match(q[0], /WHERE pbp\.batter_ID = \?/);
  assert.match(q[0], /pa_result IS NOT NULL AND pbp\.pa_result <> ''/);
  assert.match(q[0], /ORDER BY pbp\.pbp_id/);
  assert.deepEqual(q[1], [52605, 20240000, 20250000]);
});

test('시즌이 없거나 이상하면 400, 기록 없는 시즌은 빈 글자', async () => {
  for (const s of ['', '?season=', '?season=abc', '?season=24']) {
    assert.equal((await paLog(req(s), { MYSQL: db([]) }, {}, { id: '52605' })).status, 400, s);
  }
  const body = await (await paLog(req('?season=2007'), { MYSQL: db([]) }, {}, { id: '52605' })).json();
  assert.equal(body.codes, '');
  assert.deepEqual(body.days, []);
});
