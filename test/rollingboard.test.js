// GET /stats/rolling (선수 통계 '롤링' 묶음, 2026-12-20).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { rollingBoard, ROLLING_COLS } from '../src/routes/rollingBoard.js';

function db(rows, seen = []) {
  return {
    prepare(sql) {
      return { bind(...p) { seen.push([sql, p]); return this; }, async all() { return { results: rows }; } };
    },
  };
}
const req = (q) => new Request(`https://x.test/stats/rolling${q}`);

test('응답: 시즌·역할·구간 줄, 숫자로 바꿈', async () => {
  const seen = [];
  const res = await rollingBoard(req('?season=2026&role=P&window=100'),
    { MYSQL: db([{ player_id: 68220, woba: '0.281', ba: 0.2, slg: 0.31, s_pa: 640, s_woba: 0.27, s_ba: 0.21, s_slg: 0.3, last_date: 20260930 }], seen) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.role, 'P');
  assert.equal(body.window, 100);
  assert.equal(body.rows[0].player_id, '68220');
  assert.equal(body.rows[0].woba, 0.281);
  assert.match(seen[0][0], /FROM rolling_leaderboard\s+WHERE season = \? AND role = \? AND win = \?/);
  assert.deepEqual(seen[0][1], [2026, 'P', 100]);
});

test('THEN(t_*) 칸도 내보냅니다', () => {
  for (const c of ['t_woba', 't_ba', 't_slg']) assert.ok(ROLLING_COLS.includes(c), c);
});

test('window 를 빼면 세 구간을 한 번에, 줄마다 win', async () => {
  const seen = [];
  const res = await rollingBoard(req('?season=2025&role=B'),
    { MYSQL: db([{ player_id: 1, win: 50, woba: 0.4, t_woba: 0.3 }, { player_id: 1, win: 250, woba: 0.35, t_woba: null }], seen) });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.window, null);
  assert.deepEqual(body.rows.map((r) => r.win), [50, 250]);
  assert.equal(body.rows[0].t_woba, 0.3);
  assert.equal(body.rows[1].t_woba, null);
  assert.doesNotMatch(seen[0][0], /win = \?/);
  assert.deepEqual(seen[0][1], [2025, 'B']);
});

test('잘못된 값은 400', async () => {
  for (const q of ['', '?season=26&role=B&window=50', '?season=2026&role=X&window=50', '?season=2026&role=B&window=60', '?season=2026&role=B&window=']) {
    assert.equal((await rollingBoard(req(q), { MYSQL: db([]) })).status, 400, q);
  }
});

test('칸은 표 DDL 에 있습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/rolling_leaderboard.sql', import.meta.url), 'utf8')
    + readFileSync(new URL('../migration/mysql/rolling_leaderboard_v2.sql', import.meta.url), 'utf8');
  for (const c of ROLLING_COLS) assert.match(ddl, new RegExp('`' + c + '`'), c);
});
