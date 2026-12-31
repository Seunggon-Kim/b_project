// 데이터 탐색의 갱신 주기 글자와 계보 그림의 JSON 파일 상자를 봅니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = p => readFileSync(new URL('../dashboard_js/' + p, import.meta.url), 'utf8');
const ctx = vm.createContext({ console });
ctx.window = ctx;
for (const f of ['model', 'view', 'schedule']) vm.runInContext(read(`js/lineage/${f}.js`), ctx);
const L = ctx.Lineage;
const real = JSON.parse(read('data/table_lineage.json'));

const lin = stopped => ({
  jobs: [{ id: 'daily', stopped }, { id: 'weekly', stopped }],
  scripts: [{ path: 'a.py', jobs: ['daily'] }, { path: 'b.py', jobs: ['weekly', 'daily'] }, { path: 'c.py', jobs: [] }],
  tables: [{ name: 'one', written_by: ['a.py'], stopped }, { name: 'two', written_by: ['b.py'], stopped },
    { name: 'old', written_by: ['c.py'], stopped: true }, { name: 'hand', written_by: [] }],
});

test('갱신 주기: 도는 작업은 주기, 멈춘 작업은 멈췄다고 적습니다', () => {
  const f = L.schedule.updateText;
  assert.equal(f(lin(false), 'one'), '매일 갱신');
  assert.equal(f(lin(false), 'two'), '매일·매주 갱신');
  assert.equal(f(lin(true), 'one'), '예약을 멈췄습니다. 그 전에는 매일 갱신했습니다.');
  assert.equal(f(lin(false), 'old'), '예약을 멈췄습니다.');
});

test('갱신 주기: 손으로 넣는 표와 모르는 표는 null 입니다', () => {
  assert.equal(L.schedule.updateText(lin(false), 'hand'), null);
  assert.equal(L.schedule.updateText(lin(false), 'nope'), null);
  assert.equal(L.schedule.updateText(null, 'one'), null);
});

test('JSON 파일은 계산 표 칸에 놓이고 재료 표·화면과 이어집니다', () => {
  const g = L.model.buildGraph(real, {});
  const n = g.nodes['file:tracking_check.json'];
  assert.equal(n.col, 'derived');
  assert.ok(g.edges.some(e => e.from === 'table:play_by_play' && e.to === n.id));
  assert.ok(g.edges.some(e => e.from === n.id && e.to === 'page:pages/data-ops.html'));
  const html = L.view.detailHtml(n, real, { graph: g, status: null, rows: null });
  assert.match(html, /tracking_check\.py/);
  assert.match(html, /play_by_play/);
  assert.doesNotMatch(html, /data-show-table/);
});
