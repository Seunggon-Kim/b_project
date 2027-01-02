// 다크 모드 드롭다운 규칙(2027-01-02)입니다. 홈 검색 목록이 정의한 적 없는 변수(--card-bg)를 써서
// 다크 모드에서 흰 바탕에 흰 글씨로 나온 일이 있어 만들었습니다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = 'dashboard_js/css/';
const style = readFileSync(DIR + 'style.css', 'utf8');
const all = readdirSync(DIR).filter((n) => n.endsWith('.css')).map((n) => readFileSync(DIR + n, 'utf8')).join('\n');
// 강조색이라 두 테마에서 같은 값을 써도 읽히는 것만 예외입니다.
const SAME_IN_BOTH = ['--primary-color'];

test('배경색 변수: 정의하지 않은 변수에 기본값만 적어 두지 않는다(다크 모드에서도 밝은 색이 나온다)', () => {
  const bad = [...all.matchAll(/background(?:-color)?:\s*var\((--[\w-]+)\s*,/g)].map((m) => m[1])
    .filter((v) => !SAME_IN_BOTH.includes(v) && !new RegExp(`${v}\\s*:`).test(all));
  assert.deepEqual(bad, []);
});

test('다크 모드: 브라우저가 그리는 목록·스크롤바·달력도 어둡게 한다', () => {
  assert.match(style, /\[data-theme="dark"\] \{[^}]*color-scheme: dark;/);
});

test('다크 모드: select 목록은 불투명한 바탕과 밝은 글씨를 쓴다', () => {
  const m = style.match(/html\[data-theme="dark"\] :is\(option, optgroup\) \{([^}]*)\}/);
  assert.ok(m, 'option·optgroup 규칙이 없습니다');
  assert.match(m[1], /background-color: var\(--bg-secondary\);/);
  assert.match(style, /\[data-theme="dark"\] \{[^}]*--bg-secondary: #[0-9a-f]{6};/);
});
