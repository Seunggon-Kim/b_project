// GET /stats/war 와 선수 통계 WAR 칸·가치 보기입니다(2026-12-24). 선수와 값은 지어낸 것입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

import { war, WAR_COLS } from '../src/routes/war.js';

const db = (rows, seen = []) => ({
  prepare(sql) { return { bind(...p) { seen.push([sql, p]); return this; }, async raw() { return rows; } }; },
});
const req = (q) => new Request(`https://x.test/stats/war${q}`);

test('응답: 역할마다 표와 칸이 다르고 시즌 하나만 줍니다', async () => {
  const seen = [];
  const res = await war(req('?season=2026&role=bat'), { MYSQL: db([[1, '홍길동', 'LG', 500, 20.1, 1, 0, -3, -2, 18, 1, 3.4]], seen) });
  assert.equal(res.status, 200);
  const b = await res.json();
  assert.deepEqual([b.season, b.role, b.cols, b.rows.length], [2026, 'bat', WAR_COLS.bat, 1]);
  assert.match(seen[0][0], /FROM batter_war_season w/);
  assert.match(seen[0][0], /JOIN kbo_official_batter_stats o/);
  assert.deepEqual(seen[0][1], [2026]);
  await war(req('?season=2026&role=pit'), { MYSQL: db([], seen) });
  assert.match(seen[1][0], /FROM pitcher_war_season w/);
});

test('잘못된 값은 400 이고 DB 에 묻지 않습니다', async () => {
  const seen = [];
  for (const q of ['', '?season=26&role=bat', '?season=all&role=bat', '?season=2026', '?season=2026&role=B']) {
    assert.equal((await war(req(q), { MYSQL: db([], seen) })).status, 400, q);
  }
  assert.equal(seen.length, 0);
});

test('질의 칸은 표 DDL 에 있습니다', () => {
  const ddl = readFileSync(new URL('../migration/mysql/war_season.sql', import.meta.url), 'utf8');
  for (const c of [...WAR_COLS.bat, ...WAR_COLS.pit]) {
    if (c !== 'name' && c !== 'team') assert.match(ddl, new RegExp('`' + c + '`'), c);
  }
});

const ctx = vm.createContext({ console, URLSearchParams });
for (const f of ['stats/columns.js', 'stats/data.js', 'stats/arsenal.js', 'stats/pctboard.js', 'stats/rollboard.js',
  'stats/swtake.js', 'player-stats/page.js']) {
  vm.runInContext(readFileSync(`dashboard_js/js/${f}`, 'utf8'), ctx);
}
const { columns: C, data: D, playerPage: P } = ctx.TeamStats;
const plain = (x) => JSON.parse(JSON.stringify(x));

test('칸: 두 탭 대시보드 끝에 WAR 이 있고 툴팁 첫 문장이 정해져 있습니다', () => {
  for (const tab of ['bat', 'pit']) {
    assert.equal(C.PGROUPS[tab].dash.at(-1), 'war');
    assert.ok(C.pdef(tab, 'war').desc.startsWith('수비 기여를 뺀 WAR 입니다.'), tab);
    // 시작 시즌은 툴팁이 since 로 따로 적습니다.
    assert.doesNotMatch(C.pdef(tab, 'war').desc, /부터 있습니다/, tab);
    assert.equal(C.pdef(tab, 'war').kind, 'f1');
  }
  assert.deepEqual(plain(C.PGROUPS.bat.val), ['pa', 'wbat', 'wrun', 'wpos', 'wrep', 'war']);
  assert.match(C.pdef('bat', 'wbat').desc, /고의4구/);
});

test('팀 통계 칸에는 WAR 이 없습니다', () => {
  assert.equal(C.def('bat', 'war'), null);
  assert.ok(!C.GROUPS.bat.dash.includes('war') && !C.GROUPS.pit.dash.includes('war'));
});

test('가치 보기는 타격 탭에만 있고 WAR 순으로 섭니다', () => {
  assert.equal(P.parseState('?tab=bat&group=val').group, 'val');
  assert.equal(P.parseState('?tab=pit&group=val').group, 'dash');
  assert.deepEqual(plain(P.defaultSort('bat', 'val', C.PGROUPS.bat.val, null)), { key: 'war', dir: 'desc' });
});

test('WAR 은 2008년부터, 그 칸이 있는 보기에서만 받습니다', () => {
  const st = (group, season = 2026, tab = 'bat') => ({ tab, group, season });
  assert.equal(P.needWar(st('dash')), true);
  assert.equal(P.needWar(st('val')), true);
  assert.equal(P.needWar(st('custom', 2026, 'pit')), true);
  assert.equal(P.needWar(st('std')), false);
  assert.equal(P.needWar(st('dash', 2007)), false);
});

test('선수 줄에 ID 로 붙이고, 주루는 도루와 병살의 합입니다', () => {
  const values = { 7: { bat: 20, sb_runs: 1.5, gdp_runs: -0.5, pos: 3, lg: -2, rep: 18, war: 3.7 } };
  const rows = P.addWar([{ id: '7' }, { id: 8 }], values);
  assert.deepEqual(plain(rows[0]), { id: '7', wbat: 20, wrun: 1, wpos: 3, wrep: 16, war: 3.7 });
  assert.equal(rows[1].war, null);
});

test('투수는 WAR 만 붙입니다', () => {
  const [r] = P.addWar([{ id: 9 }], { 9: { war_sp: 2, war_rp: 0.5, war: 2.5 } });
  assert.equal(r.war, 2.5);
  assert.equal(r.wbat, null);
});

test('받기: 배열 줄을 ID 로 묶고, 실패하면 이유를 돌려줍니다', async () => {
  const urls = [];
  const ok = async (u) => { urls.push(u); return { ok: true, json: async () => ({ cols: ['player_id', 'war'], rows: [[7, 3.7]] }) }; };
  const got = await D.loadWar('https://api', 2026, 'bat', { fetch: ok });
  assert.equal(urls[0], 'https://api/stats/war?season=2026&role=bat');
  assert.deepEqual(plain(got), { values: { 7: { player_id: 7, war: 3.7 } }, errors: [] });
  const bad = await D.loadWar('https://api', 2026, 'pit', { fetch: async () => ({ ok: false, status: 500 }) });
  assert.deepEqual(plain(bad), { values: {}, errors: [{ what: 'WAR', error: 'HTTP 500' }] });
});

test('화면: 가치 단추와 수비 제외 문구가 있습니다', () => {
  const html = readFileSync('dashboard_js/pages/player-stats.html', 'utf8');
  assert.match(html, /data-group="val" id="group-val"/);
  assert.match(html, /id="ts-note"[^>]*hidden[^>]*>[^<]*수비 제외/);
});
