// 상대 전적 API: GET /matchup, GET /players/:id/opponents (2026-12-31).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

import {
  matchup, opponents, matchupSql, opponentsSql, paClass, resultText, teamName, buildPas,
} from '../src/routes/matchup.js';
import { PA_LISTS, codeOf } from '../src/routes/palog.js';

const COLS = ['pbp_id', 'game_date', 'gameID', 'pa_number', 'pitch_number', 'stadium', 'inning', 'inning_topbot', 'home', 'away', 'balls', 'strikes', 'outs',
  'pitch_type', 'speed', 'pitch_result', 'pa_result', 'description', 'on_1b_id', 'on_2b_id', 'on_3b_id', 'score_away', 'score_home',
  'px', 'pz', 'pfx_x', 'pfx_z', 'sz_top', 'sz_bot', 'batter', 'batter_ID', 'pitcher_ID'];
const BASE = { game_date: 20250401, gameID: '20250401HTSK02025', pa_number: 1, pitch_number: 1, stadium: '문학', inning: 1, inning_topbot: '말', home: 'SK', away: 'HT', balls: 0, strikes: 0, outs: 0,
  pitch_type: '직구', speed: 145.6, pitch_result: '볼', pa_result: '', description: '', score_away: 1, score_home: 0, batter: '최정', batter_ID: 10, pitcher_ID: 20 };

function sqlite(rows) {
  const db = new DatabaseSync(':memory:');
  db.function('FLOOR', (x) => Math.floor(x));
  db.exec(`CREATE TABLE play_by_play (${COLS.join(', ')})`);
  db.exec('CREATE TABLE players (player_id INTEGER, player_name, team_id, throw, bat)');
  db.exec('CREATE TABLE kbo_woba_weights_by_season (season INTEGER, fg_w1B REAL, fg_w2B REAL, fg_w3B REAL, fg_wHR REAL, fg_wBB REAL, fg_wHBP REAL)');
  rows.forEach((r, i) => {
    const v = { pbp_id: i + 1, ...BASE, ...r };
    db.prepare(`INSERT INTO play_by_play VALUES (${COLS.map(() => '?').join(',')})`).run(...COLS.map((c) => v[c] ?? null));
  });
  return db;
}
const lite = (sql) => sql.replace(/AS SIGNED\)/g, 'AS INTEGER)');
// 라우트가 쓰는 연결 모양입니다. 진짜 SQL 을 sqlite 에서 돌립니다.
const env = (db, seen = []) => ({ MYSQL: { prepare: (sql) => {
  let p = [];
  const run = () => { seen.push([sql, p]); return db.prepare(lite(sql)).all(...p); };
  return { bind(...a) { p = a; return this; }, async all() { return { results: run() }; }, async first() { return run()[0] || null; } };
} } });
const get = (fn, url, e, params = {}) => fn(new Request(`https://x.test${url}`), e, {}, params);

test('타석 분류: 선수 분석(palog)과 같은 목록으로 나눕니다', () => {
  const want = { 1: '1B', 2: '2B', 3: '3B', H: 'HR', B: 'BB', P: 'HBP', F: 'SF', K: 'SO', O: 'OUT' };
  const all = [...Object.values(PA_LISTS).flat(), '2루타', '3루타', '홈런', '필드 아웃', '실책'];
  for (const r of all) {
    const c = codeOf(r);
    assert.equal(paClass(r), c === 'X' ? (PA_LISTS.CI.includes(r) ? 'CI' : 'SH') : want[c], r);
  }
});

test('범타 이름: 설명에서 뜬공·직선타·땅볼을 읽습니다', () => {
  assert.equal(resultText('필드 아웃', '중견수 플라이 아웃'), '뜬공');
  assert.equal(resultText('필드 아웃', '유격수 라인드라이브 아웃'), '직선타');
  assert.equal(resultText('포스 아웃', '2루수 땅볼로 출루'), '땅볼');
  assert.equal(resultText('필드 아웃', '투수 번트 아웃'), '땅볼');
  assert.equal(resultText('필드 아웃', '?'), '범타');
  assert.equal(resultText('홈런', '좌중간 플라이'), '홈런');
});

test('팀 이름: 그 시즌에 쓰던 이름입니다', () => {
  assert.deepEqual([['SK', 2020], ['SK', 2021], ['WO', 2009], ['WO', 2018], ['WO', 2019], ['HT', 2010], ['ZZ', 2010]].map(([c, y]) => teamName(c, y)),
    ['SK', 'SSG', '히어로즈', '넥센', '키움', 'KIA', 'ZZ']);
});

test('타석 만들기: 마지막 공의 상황과 설명, 공마다 cm 로 바꾼 무브먼트', () => {
  const [a] = buildPas([
    { ...BASE, px: 0.5, pz: 2.5, pfx_x: -4, pfx_z: 10, sz_top: 3.4, sz_bot: 1.6 },
    { ...BASE, pitch_number: 2, balls: 1, outs: 2, on_1b_id: 5, on_3b_id: 6, pitch_type: '포크', speed: null, pitch_result: '타격', pa_result: '필드 아웃',
      description: '3루주자 홈인;최정 : 우익수 플라이 아웃 (우익수);' },
  ]);
  assert.deepEqual(a, { d: 20250401, g: '20250401HTSK02025', st: '문학', inn: '1회말', out: 2, base: '13', me: 'SSG', op: 'KIA', sm: 0, so: 1,
    res: '뜬공', c: 'OUT', desc: '우익수 플라이 아웃',
    p: [['포심 패스트볼', 146, '볼', 0, 0, 0.5, 2.5, -10.16, 25.4, 3.4, 1.6], ['스플리터', 0, '타격', 1, 0, null, null, null, null, null, null]] });
});

test('타석 만들기: 결과가 없는 타석은 빼고, 공 없는 고의4구는 셉니다', () => {
  const pas = buildPas([
    { ...BASE },
    { ...BASE, pa_number: 2, pitch_type: null, pitch_result: null, pa_result: '자동 고의4구', description: null },
  ]);
  assert.equal(pas.length, 1);
  assert.deepEqual([pas[0].c, pas[0].p, pas[0].desc], ['BB', [], '자동 고의4구']);
});

test('GET /matchup: 두 선수의 정규시즌 타석을 날짜 순서로 줍니다', async () => {
  const db = sqlite([
    { game_date: 20260501, gameID: '20260501A', pa_result: '홈런', pitch_result: '타격' },
    { pa_number: 3, pitch_number: 2, pa_result: '삼진', pitch_result: '헛스윙' }, { pa_number: 3, pitch_number: 1 },
    { gameID: '77772025', pa_result: '홈런' }, { pitcher_ID: 21, pa_result: '홈런' }, { batter_ID: 11, pa_result: '홈런' },
  ]);
  const seen = [];
  const res = await get(matchup, '/matchup?batter=10&pitcher=20', env(db, seen));
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual([body.batter, body.pitcher], [10, 20]);
  assert.deepEqual(body.pas.map((x) => [x.d, x.c, x.p.map((p) => p[2])]), [[20250401, 'SO', ['볼', '헛스윙']], [20260501, 'HR', ['타격']]]);
  assert.match(res.headers.get('cache-control'), /s-maxage=\d+/);
  assert.equal(seen.length, 1);   // DB 는 한 번만 읽습니다
});

test('GET /matchup: 숫자가 아닌 선수 번호는 DB 를 읽지 않고 400 입니다', async () => {
  const seen = [];
  for (const q of ['', '?batter=10', '?batter=10&pitcher=2x', '?batter=1e3&pitcher=20', '?batter=-1&pitcher=20']) assert.equal((await get(matchup, `/matchup${q}`, env(sqlite([]), seen))).status, 400, q);
  assert.equal(seen.length, 0);
});

function opponentDb() {
  const db = sqlite([
    { pa_result: '홈런' }, { pa_number: 2, pa_result: '볼넷' }, { pa_number: 3, pa_result: '희생플라이' }, { pa_number: 4, pa_result: '희생번트' }, { pa_number: 5, pa_result: '안타' },
    { pa_number: 5, pitch_number: 9, pa_result: '' }, { gameID: '55552025', pa_result: '홈런' },
    { game_date: 20260501, gameID: '20260501A', pa_result: '2루타' }, { game_date: 20260501, gameID: '20260501A', pa_number: 2, pa_result: '낫아웃 출루' },
    { pitcher_ID: 21, pa_result: '몸에 맞는 볼' }, { pitcher_ID: 0, pa_result: '안타' }, { pitcher_ID: null, pa_result: '안타' },
    { pitcher_ID: 20, batter_ID: 11, pa_result: '3루타' },
  ]);
  const p = db.prepare('INSERT INTO players VALUES (?,?,?,?,?)');
  [[10, '최정', 'SSG', 'R', 'R'], [11, '타자둘', null, 'R', 'L'], [20, '양현종', 'KIA', 'L', 'L'], [21, '투수둘', '', 'R', 'R']].forEach((r) => p.run(...r));
  const w = db.prepare('INSERT INTO kbo_woba_weights_by_season VALUES (?,?,?,?,?,?,?)');
  w.run(2025, 0.9, 1.2, 1.6, 2, 0.7, 0.75); w.run(2026, 0.8, 1.1, 1.5, 1.9, 0.6, 0.65);
  return db;
}

test('GET /players/:id/opponents: 상대마다 더한 성적을 타석 많은 순서로 줍니다', async () => {
  const res = await get(opponents, '/players/10/opponents?role=batter', env(opponentDb()), { id: '10' });
  const body = await res.json();
  assert.equal(body.n, 2);
  const wn = body.rows[0].wn;
  assert.ok(Math.abs(wn - (2 + 0.7 + 0.9 + 1.1)) < 1e-9, String(wn));   // 해마다 그해 가중치
  assert.deepEqual({ ...body.rows[0], wn: 0 }, { id: 20, name: '양현종', team: 'KIA', throw: 'L', bat: 'L', pa: 7, ab: 4, h: 3, b2: 1, b3: 0, hr: 1, bb: 1, hbp: 0, so: 1, sf: 1, wn: 0, y0: 2025, y1: 2026 });
  assert.deepEqual([body.rows[1].id, body.rows[1].team, body.rows[1].pa, body.rows[1].ab, body.rows[1].hbp], [21, '', 1, 0, 1]);
});

test('GET /players/:id/opponents: 투수는 상대 타자를 셉니다', async () => {
  const body = await (await get(opponents, '/players/20/opponents?role=pitcher', env(opponentDb()), { id: '20' })).json();
  assert.deepEqual(body.rows.map((r) => [r.id, r.name, r.pa, r.b3]), [[10, '최정', 7, 0], [11, '타자둘', 1, 1]]);
});

test('GET /players/:id/opponents: 가중치가 없는 시즌이 끼면 wOBA 분자는 null 입니다', async () => {
  const db = opponentDb();
  db.exec('DELETE FROM kbo_woba_weights_by_season WHERE season = 2026');
  const body = await (await get(opponents, '/players/10/opponents?role=batter', env(db), { id: '10' })).json();
  assert.deepEqual(body.rows.map((r) => r.wn), [null, 0.75]);
});

test('GET /players/:id/opponents: 20명까지만 주고 n 은 모두 셉니다', async () => {
  const db = sqlite(Array.from({ length: 25 }, (_, i) => ({ pitcher_ID: 100 + i, pa_result: '안타' })));
  for (let i = 0; i < 25; i += 1) db.prepare("INSERT INTO players VALUES (?, 'x', '', 'R', 'R')").run(100 + i);
  const body = await (await get(opponents, '/players/10/opponents?role=batter', env(db), { id: '10' })).json();
  assert.deepEqual([body.n, body.rows.length], [25, 20]);
});

test('GET /players/:id/opponents: 무거운 질의라 엣지에 일주일 두고, 잘못된 값은 400 입니다', async () => {
  const seen = [], e = env(opponentDb(), seen);
  const res = await get(opponents, '/players/10/opponents?role=batter', e, { id: '10' });
  assert.match(res.headers.get('cache-control'), /max-age=60, s-maxage=604800, /);
  for (const [q, id] of [['', '10'], ['?role=x', '10'], ['?role=batter', '1x']]) assert.equal((await get(opponents, `/players/${id}/opponents${q}`, e, { id })).status, 400);
  assert.equal(seen.length, 1);
});

test('DB 실패는 503 이고 캐시하지 않습니다', async () => {
  const e = { MYSQL: { prepare: () => ({ bind() { return this; }, async all() { throw new Error('끊김'); } }) } };
  for (const res of [await get(matchup, '/matchup?batter=1&pitcher=2', e), await get(opponents, '/players/1/opponents?role=batter', e, { id: '1' })]) {
    assert.equal(res.status, 503);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
});

test('주소가 등록되어 있고, 질의에 시즌 정규시즌 조건이 있습니다', () => {
  const src = readFileSync('src/index.js', 'utf8');
  assert.match(src, /router\.add\('GET', '\/matchup', matchup\)/);
  assert.match(src, /router\.add\('GET', '\/players\/:id\/opponents', opponents\)/);
  for (const sql of [matchupSql(), opponentsSql('batter'), opponentsSql('pitcher')]) assert.match(sql, /gameID NOT LIKE '7777%'/);
});
