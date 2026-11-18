// ソースの規則の試験（ARCHITECTURE D1、D8、D9）。計算（src/）は時計・乱数・環境に依存するAPIと通信を使わず、
// 画面（ui/）は src/api.js だけを使い、領域どうしは互いのファイルを import しない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posix } from 'node:path';
import { blankStrings, importSpecifiers, listFiles, readText, stripComments } from '../helpers/source.js';

const srcFiles = listFiles('src', ['.js']);
const uiFiles = listFiles('ui', ['.js', '.html', '.css']);
const uiScripts = uiFiles.filter((f) => f.endsWith('.js'));
const AREA_DIRS = ['src/person/', 'src/activity/', 'src/life/'];

const BANNED_IN_SRC = [
  [/\bMath\.random\b/, 'Math.random'],
  [/\bDate\b/, 'Date'],
  [/\bperformance\b/, 'performance'],
  [/\bset(?:Timeout|Interval|Immediate)\b/, 'timers'],
  [/\brequestAnimationFrame\b/, 'requestAnimationFrame'],
  [/\bfetch\b/, 'fetch'],
  [/\bXMLHttpRequest\b/, 'XMLHttpRequest'],
  [/\bWebSocket\b/, 'WebSocket'],
  [/\bEventSource\b/, 'EventSource'],
  [/\b(?:localStorage|sessionStorage|indexedDB)\b/, 'storage'],
  [/\b(?:document|window|navigator|globalThis|self)\b/, 'browser globals'],
  [/\bprocess\b/, 'process'],
  [/\brequire\s*\(/, 'require'],
  [/\bimport\s*\(/, 'dynamic import'],
  [/\beval\s*\(/, 'eval'],
  [/\bnew\s+Function\b/, 'new Function'],
  [/\bIntl\b/, 'Intl'],
  [/\btoLocale\w*/, 'toLocale…'],
  [/\bcrypto\b/, 'crypto'],
  [/\bMath\.(?:exp|expm1|log|log1p|log2|log10|pow|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|cbrt|hypot)\b/, 'engine-dependent Math function (use detmath)'],
  [/\*\*/, 'exponent operator ** (use detmath.pow)'],
];

test('core: 計算のソースは時計・乱数・環境に依存するAPIを使わない（D8）', () => {
  assert.ok(srcFiles.length > 0);
  const found = [];
  for (const file of srcFiles) {
    const code = stripComments(readText(file));
    // 名前の禁止は文字列の中の語に当てない（例: 人物の値 'self'）。node: の import は文字列で見る。
    const bare = blankStrings(code);
    for (const [pattern, name] of BANNED_IN_SRC) {
      if (pattern.test(bare)) found.push(`${file}: ${name}`);
    }
    if (/['"]node:/.test(code)) found.push(`${file}: node: import`);
  }
  assert.deepEqual(found, []);
});

test('AT17（一部）: 計算と画面のソースは通信・ログイン・外部AIを使わない', () => {
  const found = [];
  for (const file of [...srcFiles, ...uiFiles]) {
    const code = stripComments(readText(file));
    if (/https?:\/\//i.test(code)) found.push(`${file}: absolute URL`);
    if (/\b(?:XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/.test(code)) found.push(`${file}: network API`);
    if (/\b(?:login|oauth|signin|apiKey|api_key)\b/i.test(code)) found.push(`${file}: login or key`);
  }
  assert.deepEqual(found, []);
});

test('AT33: ソース・画面・調整値に MBTI の入力・表示・生成・計算項目がない', () => {
  const files = [...srcFiles, ...uiFiles, ...listFiles('params', ['.json']), ...listFiles('tools', ['.js'])];
  const found = files.filter((file) => /mbti/i.test(readText(file)));
  assert.deepEqual(found, []);
});

function resolve(from, spec) {
  return posix.normalize(posix.join(posix.dirname(from), spec));
}

test('core: 計算のソースは相対パスの src/ の中だけを import し、領域どうし・核から領域へは import しない（D1）', () => {
  const found = [];
  for (const file of srcFiles) {
    for (const spec of importSpecifiers(readText(file))) {
      if (!spec.startsWith('./') && !spec.startsWith('../')) { found.push(`${file}: bare import ${spec}`); continue; }
      const target = resolve(file, spec);
      if (!target.startsWith('src/')) found.push(`${file}: outside src ${target}`);
      const ownArea = AREA_DIRS.find((d) => file.startsWith(d));
      const targetArea = AREA_DIRS.find((d) => target.startsWith(d));
      if (targetArea && ownArea !== targetArea && file !== 'src/areas.js') found.push(`${file}: imports another area ${target}`);
      if (file.startsWith('src/core/') && target === 'src/areas.js') found.push(`${file}: core imports the area list`);
    }
  }
  assert.deepEqual(found, []);
});

test('core: 画面は src/api.js 以外の src/ を import しない（D9）', () => {
  const found = [];
  for (const file of uiScripts) {
    for (const spec of importSpecifiers(readText(file))) {
      if (!spec.startsWith('./') && !spec.startsWith('../')) { found.push(`${file}: bare import ${spec}`); continue; }
      const target = resolve(file, spec);
      if (!target.startsWith('ui/') && target !== 'src/api.js') found.push(`${file}: ${target}`);
    }
  }
  assert.deepEqual(found, []);
});

test('core: 計算のソースは仕様の写し（docs/spec）を読み込まない（D11）', () => {
  const found = srcFiles.filter((file) => /docs\/spec|params\.json|research-data|stats-sample/.test(readText(file)));
  assert.deepEqual(found, []);
});

test('core: 禁止の一覧は違反の例を見つけ、許した書き方は通す', () => {
  const violations = ['Math.random()', 'new Date()', 'Date.now()', 'setTimeout(f, 1)', "fetch('a')", 'x ** 2', 'Math.pow(2, 3)', 'Math.exp(1)',
    'localStorage.getItem(k)', 'window.x', "import fs from 'node:fs'", 'eval(s)', 'new Function(s)', 'n.toLocaleString()', 'globalThis.a'];
  const banned = (sample) => {
    const code = stripComments(sample);
    return BANNED_IN_SRC.some(([pattern]) => pattern.test(blankStrings(code))) || /['"]node:/.test(code);
  };
  for (const sample of violations) assert.ok(banned(sample), sample);
  for (const sample of ['`${window.x}`', 'f(self)', 'const a = `x${new Date()}y`;']) assert.ok(banned(sample), sample);
  const allowed = ['Math.floor(x)', 'Math.sqrt(x)', 'Math.round(x)', 'Math.imul(a, b)', 'a * b', '/* new Date() */ 1', '// Math.random\n1', 'updated + 1',
    "const role = 'self';", 'const t = `self ${n}`;', 'x = "window"', "const r = /['\"]/; self2"];
  for (const sample of allowed) assert.ok(!banned(sample), sample);
});

test('core: 規則の試験の補助はコメントだけを除き、import を見つける', () => {
  assert.equal(stripComments('a // Date\nb /* Math.random */ c').includes('Date'), false);
  assert.ok(stripComments("const s = 'http://x'; // c").includes('http://x'));
  assert.ok(stripComments('const r = /a\\/\\/b/; d').includes('d'));
  assert.deepEqual(importSpecifiers("import a from './a.js';\nimport { b } from \"../b.js\";\nexport { c } from './c.js';\nimport './d.js';"), ['./a.js', '../b.js', './c.js', './d.js']);
});
