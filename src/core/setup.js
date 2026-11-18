// 開始設定の入口（ARCHITECTURE D9）。人物の setup.quickStart・setup.describe を呼ぶ。
// quickStart の結果には、渡したシードを必ず入れる（人物の領域は seeds を返さなくてよい）。

import { loadParamSet } from './params.js';
import { buildRegistry } from './registry.js';

function setupEntry(areas) {
  const setup = buildRegistry(areas).finalize().setup;
  if (!setup) throw new Error('the person area has not registered setup');
  return setup;
}

function checkSeeds(seeds) {
  for (const key of ['person', 'v', 'world']) {
    const s = seeds && seeds[key];
    if (!Number.isInteger(s) || s < 0 || s > 0xffffffff) throw new TypeError(`seeds.${key} must be a 32-bit unsigned integer`);
  }
}

// QS1の開始設定 { seeds, person, runSetup, provenance }。
export function quickStartWith({ params, seeds, areas }) {
  checkSeeds(seeds);
  const out = setupEntry(areas).quickStart({ params: loadParamSet(params).values.person, seeds });
  if (!out || typeof out !== 'object') throw new TypeError('setup.quickStart must return an object');
  return { ...out, seeds: { person: seeds.person, v: seeds.v, world: seeds.world } };
}

export function describeSetupWith({ params, setup, areas }) {
  return setupEntry(areas).describe({ params: loadParamSet(params).values.person, setup });
}
