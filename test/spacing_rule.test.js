// 화면 여백 규칙(2026-12-22)입니다. 여백(margin·padding·gap)은 style.css 의 간격 변수(--sp-*, 4px 단위)만 씁니다.
// px·rem 숫자를 바로 적으면 실패합니다. -1px·-2px 처럼 테두리를 겹치는 값만 예외입니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'dashboard_js';
const PROP = /(?<![-\w])((?:margin|padding)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?|(?:row-|column-)?gap)\s*:\s*([^;{}"'`\n<>]+)/g;
const LEN = /(?<![\w.#-])(-?)(\d*\.?\d+)(px|rem)\b/g;

function walk(dir, ext) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p, ext) : (ext.some((e) => p.endsWith(e)) ? [p] : []);
  });
}

const FILES = [
  ...walk(join(ROOT, 'css'), ['.css']),
  ...walk(join(ROOT, 'pages'), ['.html']),
  ...walk(join(ROOT, 'js'), ['.js']),
  join(ROOT, 'index.html'),
];

test('간격 변수: 4px 단위 단계가 style.css 에 있다', () => {
  const css = readFileSync(join(ROOT, 'css/style.css'), 'utf8');
  for (const [k, v] of [[1, 4], [2, 8], [3, 12], [4, 16], [6, 24], [8, 32], [12, 48], [16, 64]]) {
    assert.match(css, new RegExp(`--sp-${k}: ${v}px;`));
  }
});

test('여백 규칙: margin·padding·gap 에 px·rem 숫자를 바로 쓰지 않는다', () => {
  const bad = [];
  for (const f of FILES) {
    const text = readFileSync(f, 'utf8');
    for (const m of text.matchAll(PROP)) {
      for (const l of m[2].matchAll(LEN)) {
        const px = Number(l[2]) * (l[3] === 'rem' ? 16 : 1);
        if (l[1] === '-' && px <= 3) continue; // 테두리 겹치기
        if (px === 0) continue;
        bad.push(`${f}: ${m[0].trim()}`);
      }
    }
  }
  assert.deepEqual(bad, [], `간격 변수(var(--sp-*))를 쓰십시오:\n${bad.join('\n')}`);
});
