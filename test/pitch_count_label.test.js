// 화면 글은 '공 수' 대신 '투구 수'를 씁니다(evan 2027-01-01). 코드 주석은 보지 않습니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

await import('../dashboard_js/js/player-analytics/trend.js');
const T = globalThis.PlayerAnalytics.trend;
const root = new URL('../', import.meta.url);
// '공 수직'·'공 수평' 같은 말은 잡지 않습니다.
const BAD = /(^|[^가-힣])공 수(?![가-힣])|(^|[^가-힣])공 수(?=입니다|와|로 )|투구수/;

test("화면 파일과 컬럼 설명에 '공 수'가 없습니다", () => {
  const files = readdirSync(new URL('dashboard_js/', root), { recursive: true }).map(String)
    .filter((f) => /\.(js|html|json)$/.test(f)).map((f) => 'dashboard_js/' + f.replace(/\\/g, '/'));
  const hit = [];
  for (const f of [...files, 'database/column_descriptions.json']) {
    readFileSync(new URL(f, root), 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (!/공 수|투구수/.test(line)) return;
      const s = line.replace(/^\s*(\/\/|\/?\*).*$/, '').replace(/\s\/\/ .*$/, '').replace(/\/\*.*?\*\//g, '');
      if (BAD.test(s)) hit.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(hit, []);
});

test('구종 추이 투구 수: 투수와 타자 화면의 이름과 설명이 다르고, 상대한이 겹치지 않습니다', () => {
  try {
    T.setRole('pitcher');
    assert.equal(T.metric('n').label, '투구 수');
    assert.equal(T.metric('n').tip, '이 구종의 투구 수입니다.');
    T.setRole('batter');
    assert.equal(T.metric('n').label, '상대 투구 수');
    assert.equal(T.metric('n').tip, '이 타자가 상대한 이 구종의 투구 수입니다.');
  } finally { T.setRole('pitcher'); }
});

test('타자 화면 표: 머리글 설명이 모두 상대한 투구 수입니다', () => {
  const row = { season: 2026, pitch_type: '포심', bat_side: 'R', n: 10, pa: 3, ab: 3, h: 1, z_n: 5, o_n: 5, pd_n: 10, rv: 1, rv_n: 10 };
  try {
    T.setRole('batter');
    const table = T.tableHtml({ rows: [row] }, '', '', 'n', true, {});
    const pd = T.pdTableHtml({ rows: [row] });
    const rv = T.rvTableHtml({ rows: [row] }, true, {});
    assert.match(table, /이 타자가 상대한 이 구종의 투구 수입니다/);
    assert.match(table, /우투수를 상대한 투구 수입니다/);
    assert.match(pd, /그 시즌 상대한 투구 수입니다/);
    assert.match(rv, /상대한 이 구종의 투구 수입니다/);
    assert.doesNotMatch(table + pd + rv, /상대한 상대한|던진 공|그 시즌 투구 수/);
  } finally { T.setRole('pitcher'); }
});
