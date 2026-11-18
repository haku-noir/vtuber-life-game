// 試験の補助（核）: ソースの規則の試験（ARCHITECTURE D8、D9）のためのファイル一覧とコメントの除去。

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { repoRoot } from './params.js';

// repo の直下からの相対パスの一覧（区切りは /）。フォルダがなければ空。
export function listFiles(relativeDir, extensions) {
  const base = join(repoRoot, relativeDir);
  if (!existsSync(base)) return [];
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else if (extensions.some((ext) => name.endsWith(ext))) out.push(relative(repoRoot, full).split(sep).join('/'));
    }
  };
  walk(base);
  return out;
}

export function readText(relativePath) {
  return readFileSync(join(repoRoot, relativePath), 'utf8');
}

// JavaScript のコメントを空白に置き換える（文字列・テンプレート・正規表現の中は残す簡易版）。
export function stripComments(text) {
  let out = '';
  let i = 0;
  let quote = null;
  let prevSignificant = '';
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (quote) {
      out += c;
      if (c === '\\') { out += n ?? ''; i += 2; continue; }
      if (c === quote) quote = null;
      i += 1;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && n === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) {
        out += text[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      i += 2;
      out += ' ';
      continue;
    }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '/' && !/[\w)\]$]/.test(prevSignificant)) quote = '/';
    if (!/\s/.test(c)) prevSignificant = c;
    out += c;
    i += 1;
  }
  return out;
}

// コメントを除いたコードの、文字列とテンプレートの文字の部分を空白にする（`${…}` の中の式と正規表現は残す）。
// 名前の禁止（D8）は文字列の中の語（例: 'self'）に当てない。
export function blankStrings(code) {
  const out = [];
  let i = 0;
  let prev = '';
  const quoted = (q) => {
    out.push(q);
    i += 1;
    while (i < code.length && code[i] !== q) {
      if (code[i] === '\\') { out.push('  '); i += 2; continue; }
      out.push(code[i] === '\n' ? '\n' : ' ');
      i += 1;
    }
    out.push(q);
    i += 1;
  };
  const regex = () => {
    let inClass = false;
    out.push('/');
    i += 1;
    while (i < code.length) {
      const c = code[i];
      out.push(c);
      i += 1;
      if (c === '\\') { out.push(code[i] ?? ''); i += 1; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      else if (c === '\n') break;
    }
  };
  const template = () => {
    out.push('`');
    i += 1;
    while (i < code.length) {
      const c = code[i];
      if (c === '\\') { out.push('  '); i += 2; continue; }
      if (c === '`') { out.push('`'); i += 1; return; }
      if (c === '$' && code[i + 1] === '{') {
        out.push('${');
        i += 2;
        scan(true);
        continue;
      }
      out.push(c === '\n' ? '\n' : ' ');
      i += 1;
    }
  };
  const scan = (untilBrace) => {
    let depth = 0;
    while (i < code.length) {
      const c = code[i];
      if (c === "'" || c === '"') { quoted(c); prev = c; continue; }
      if (c === '`') { template(); prev = '`'; continue; }
      if (c === '/' && !/[\w)\]$'"`]/.test(prev)) { regex(); prev = '/'; continue; }
      if (untilBrace) {
        if (c === '{') depth += 1;
        if (c === '}') {
          if (depth === 0) { out.push('}'); i += 1; prev = '}'; return; }
          depth -= 1;
        }
      }
      out.push(c);
      if (!/\s/.test(c)) prev = c;
      i += 1;
    }
  };
  scan(false);
  return out.join('');
}

// import／export … from の指定子の一覧。
export function importSpecifiers(text) {
  const code = stripComments(text);
  const specs = [];
  const re = /(?:^|[\s;])(?:import|export)\s[^'"`]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;])import\s*['"]([^'"]+)['"]/g;
  let m;
  while ((m = re.exec(code)) !== null) specs.push(m[1] ?? m[2]);
  return specs;
}
