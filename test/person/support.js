// 人物の領域の試験の補助（試験の関数は持たない）。調整値の読込みと、多数の人物の見本。

import { loadParams } from '../helpers/params.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStart } from '../../src/person/quickstart.js';

export const PARAMS = loadParams().values.person;

export function setupFor(master) {
  const seeds = seedsFromMaster(master);
  return { seeds, ...quickStart({ params: PARAMS, seeds }) };
}

// 元の値 0..n-1 から作った開始設定の見本（同じ試験ファイルの中で使い回す）。
const samples = new Map();
export function sample(n) {
  if (!samples.has(n)) {
    const list = [];
    for (let i = 0; i < n; i += 1) list.push(setupFor(i));
    samples.set(n, list);
  }
  return samples.get(n);
}

export function allBackgroundIds(params = PARAMS) {
  return params.background.categories.flatMap((c) => c.candidates.map((x) => x.id));
}
