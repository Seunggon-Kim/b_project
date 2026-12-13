import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 선수 분석의 투수 Standard 표는 머리글과 값 목록을 따로 적습니다.
// 블론세이브 값만 내리고 머리글을 남겨, 이닝부터 한 칸씩 밀려 보인 적이 있습니다.
test('투수 Standard 표: 머리글 수와 값 칸 수가 같습니다', () => {
  const html = readFileSync(new URL('../dashboard_js/pages/player-analytics.html', import.meta.url), 'utf8');
  const heads = html.match(/const detailedHeaders = \[([\s\S]*?)\];/)[1].match(/'[^']+'/g).map(s => s.slice(1, -1));
  const keys = html.match(/const detailedMapping = \[([\s\S]*?)\];/)[1].match(/key: '[^']+'/g).map(s => s.slice(6, -1));
  assert.equal(heads.length, keys.length);
  assert.equal(keys[heads.indexOf('IP')], 'innings_pitched');
  assert.equal(keys[heads.indexOf('SO')], 'strikeout');
});
