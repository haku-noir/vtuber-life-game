// 試験の補助（核）: params/*.json を読み込む。src/ はファイルを読まないので、試験と画面が読んで渡す（ARCHITECTURE D9、D11）。

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { PARAM_FILES, loadParamSet } from '../../src/core/params.js';

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export function readJson(relativePath) {
  return JSON.parse(readFileSync(join(repoRoot, relativePath), 'utf8'));
}

// 計算用の調整値のファイルの中身 { core, person, activity, life }。
export function loadParamFiles() {
  return Object.fromEntries(PARAM_FILES.map((area) => [area, readJson(`params/${area}.json`)]));
}

// 検査済みの調整値の組 { values, hash }。
export function loadParams() {
  return loadParamSet(loadParamFiles());
}
