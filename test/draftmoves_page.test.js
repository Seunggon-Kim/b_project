// 팀 통계 '지명·이적' 탭의 주소와 페이지 연결(dashboard_js/js/team-stats/page.js, pages/team-stats.html, 2026-12-30).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console, URLSearchParams });
vm.runInContext(readFileSync('dashboard_js/js/team-stats/page.js', 'utf8'), ctx);
const { page } = ctx.TeamStats;

test('주소: 보기마다 쓰는 값만 남고 다시 읽으면 같습니다', () => {
  const s = (q) => page.parseState(q), round = (q) => page.toSearch(s(q));
  assert.equal(round('?tab=draft'), '?tab=draft');
  for (const q of ['?tab=draft&team=KT&view=team', '?tab=draft&view=line&kind=trade&all=1', '?tab=draft&year=2020&kind=fa&sort=net&dir=asc']) assert.equal(decodeURIComponent(round(q)), q);
  assert.equal(round('?tab=draft&view=team&year=2020&kind=fa&season=2025&start=2025-05-01&end=2025-05-10'), '?tab=draft&view=team');
  assert.deepEqual([s('?tab=draft&view=next').dview, s('?tab=draft&kind=bat').mk, s('?tab=draft&year=20').year], ['cmp', '', null]);
  assert.equal(s('?tab=pay&view=next&kind=bat').view, 'next');
  assert.equal(page.dataReady(s('?tab=draft'), {}), false);
});

test('HTML: 탭·보기·고르기 자리가 있고, 스크립트는 page.js 보다 먼저 싣습니다', () => {
  const html = readFileSync('dashboard_js/pages/team-stats.html', 'utf8'), js = readFileSync('dashboard_js/js/team-stats/page.js', 'utf8');
  for (const id of new Set([...js.matchAll(/\$\('((?:ts-)?draft[\w-]*)'\)/g)].map((m) => m[1]))) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /data-tab="draft">지명·이적</);
  assert.deepEqual([...html.matchAll(/id="ts-draft-view"[\s\S]*?<\/div>/g)][0][0].match(/data-view="\w+"/g), ['data-view="cmp"', 'data-view="team"', 'data-view="line"']);
  const at = (f) => html.indexOf(`js/team-stats/${f}.js`);
  for (const f of ['draft', 'deals', 'timeline']) assert.ok(at(f) > 0 && at(f) < at('page'), f);
});
