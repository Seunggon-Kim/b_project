// test/pitcharsenal.test.js
// GET /stats/pitch_arsenal?season= (선수 통계 투구 탭 구종 묶음, 2026-12-19).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { pitchArsenal, ARSENAL_SEASON_COLS } from '../src/routes/pitcharsenal.js';

function db(rows, seen = []) {
  return {
    prepare(sql) {
      return {
        bind(...p) { seen.push([sql, p]); return this; },
        async raw() { return rows; },
      };
    },
  };
}
const req = (q) => new Request(`https://x.test/stats/pitch_arsenal${q}`);

test('열 순서는 cols 와 같고, 시즌 하나만 묶어 읽습니다', async () => {
  const seen = [];
  const rows = [['68220', 'FF', 1230, 1230, 148.416, -15.053, 25.262, -4.834, -36.761, 180.447]];
  const res = await pitchArsenal(req('?season=2024'), { MYSQL: db(rows, seen) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.season, 2024);
  assert.deepEqual(body.cols.slice(0, 10), ['pitcher_ID', 'pitch_code', 'n', 'n_trk', 'speed', 'pfx_x_cm', 'pfx_z_cm',
    'vaa', 'rel_x_cm', 'rel_z_cm']);
  // 구종별 성적 칸(2026-12-19): 타석 결과·선구·2스트라이크·구종 가치.
  assert.deepEqual(body.cols.slice(10), ['pa', 'ab', 'h', 'b1', 'b2', 'b3', 'hr', 'bb', 'hbp', 'sf', 'so',
    'pd_n', 'sw', 'wh', 'ts_n', 'ts_so', 'rv', 'rv_n', 'o_n', 'o_sw', 'throws']);
  assert.deepEqual(body.cols, ARSENAL_SEASON_COLS);
  assert.deepEqual(body.rows, rows);
  assert.match(seen[0][0], /SELECT s\.pitcher_ID, s\.pitch_code, s\.n, .* s\.rv, s\.rv_n, s\.o_n, s\.o_sw, p\.throw AS throws FROM pitch_arsenal_season s/);
  // 투수 손(구종 구성 보기의 손 고르기)은 players 를 붙여 받습니다.
  assert.match(seen[0][0], /LEFT JOIN players p ON p\.player_id = s\.pitcher_ID WHERE s\.season = \?/);
  assert.deepEqual(seen[0][1], [2024]);
});

test('시즌이 없거나 이상하면 400 이고 DB 를 읽지 않습니다', async () => {
  const boom = { prepare() { throw new Error('읽으면 안 됨'); } };
  for (const q of ['', '?season=', '?season=abc', '?season=20', '?season=99999']) {
    const res = await pitchArsenal(req(q), { MYSQL: boom });
    assert.equal(res.status, 400, q);
  }
});

test('그 시즌 집계가 없으면 rows 는 빈 배열', async () => {
  const body = await (await pitchArsenal(req('?season=2015'), { MYSQL: db([]) })).json();
  assert.deepEqual(body.rows, []);
});
