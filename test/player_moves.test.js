// 이적 표(player_moves, 2026-12-22)를 지금 소속에 얹는 순수 함수입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMove, latestSeason, loadMoves, MOVES_SQL } from '../src/routes/players.js';

const MOVES = [
  { move_id: 1, player_id: 62404, from_team: '삼성', to_team: 'SSG', move_type: 'FA', season: 2027, announced: '2026-12-03' },
  { move_id: 2, player_id: 100, from_team: 'KT', to_team: '해외', move_type: '해외', season: 2027, announced: '2026-12-01' },
  { move_id: 3, player_id: 200, from_team: 'LG', to_team: '두산', move_type: 'FA', season: 2027, announced: '2026-12-10' },
  { move_id: 4, player_id: 200, from_team: '두산', to_team: '키움', move_type: '트레이드', season: 2027, announced: '2026-12-20' },
  { move_id: 5, player_id: 300, from_team: 'NC', to_team: '롯데', move_type: '트레이드', season: 2026, announced: '2025-12-01' },
];

test('이적: 마지막 기록 시즌보다 뒤 시즌이면 새 팀·현역', () => {
  const r = applyMove({ player_id: 62404, team_id: '삼성', is_active: 1 }, MOVES, 2026);
  assert.equal(r.team_id, 'SSG');
  assert.equal(r.is_active, 1);
  assert.deepEqual(r.move, { season: 2027, from_team: '삼성', to_team: 'SSG', move_type: 'FA', announced: '2026-12-03' });
});

test('이적: 그 시즌 기록이 생기면 기록이 이어받음(덮지 않음)', () => {
  assert.deepEqual(applyMove({ player_id: 62404 }, MOVES, 2027), { move: null });
  // 지난 겨울 이적(2026)은 2026 기록이 있으니 쓰지 않습니다.
  assert.deepEqual(applyMove({ player_id: 300 }, MOVES, 2026), { move: null });
});

test('이적: 해외·은퇴는 현역에서 빼고 소속은 그대로', () => {
  const r = applyMove({ player_id: 100, team_id: 'KT', is_active: 1 }, MOVES, 2026);
  assert.equal(r.is_active, 0);
  assert.equal(r.team_id, undefined);
  assert.equal(r.move.to_team, '해외');
});

test('이적: 여러 번 옮기면 가장 늦은 발표', () => {
  assert.equal(applyMove({ player_id: 200 }, MOVES, 2026).team_id, '키움');
});

test('이적: 1군 기록이 없는 선수도 씀', () => {
  assert.equal(applyMove({ player_id: 62404 }, MOVES, null).team_id, 'SSG');
});

test('마지막 기록 시즌: 타자·투수 중 큰 값, 없으면 null', () => {
  assert.equal(latestSeason([{ season: 2024 }], [{ season: '2026' }]), 2026);
  assert.equal(latestSeason([], []), null);
});

test('이적 줄 읽기: 표가 없으면 빈 목록, 같은 ID 는 한 번', async () => {
  const broken = { prepare() { throw new Error("Table 'player_moves' doesn't exist"); } };
  assert.deepEqual(await loadMoves(broken, [1]), []);
  let seen = null;
  const db = { prepare(sql) { return { bind(...a) { seen = { sql, a }; return { all: async () => ({ results: [MOVES[0]] }) }; } }; } };
  assert.deepEqual(await loadMoves(db, [62404, '62404', 7]), [MOVES[0]]);
  assert.equal(seen.sql, MOVES_SQL + '(?,?)');
  assert.deepEqual(seen.a, [62404, 7]);
  assert.deepEqual(await loadMoves(db, []), []);
});
