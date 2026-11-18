// QS1: 入力なしで全初期項目を決め、その由来を記録する（PERSON D9、D11、仕様33.1〜33.3）。
// 人物は人物シードだけ、Vの設定はVシードと人物から決まる。人物の値を上書きする引数は持たない（AT138）。

import { ITEMS } from './items.js';
import { generatePerson } from './person.js';
import { generateV } from './vsetup.js';

export const GENERATOR = 'person-1';

function checkSeeds(seeds) {
  if (!seeds || typeof seeds !== 'object') throw new TypeError('quickStart needs seeds');
  for (const key of ['person', 'v']) {
    const s = seeds[key];
    if (!Number.isInteger(s) || s < 0 || s > 0xffffffff) throw new TypeError(`seeds.${key} must be a 32-bit unsigned integer`);
  }
}

// 由来の記録。QS1では上書きはなく、人物の項目は開始時に生成して固定する。
export function buildProvenance({ runSetup, householdProvenance }) {
  const items = {};
  for (const it of ITEMS) {
    let cls = it.class;
    let stats = [...it.stats];
    let method = it.method;
    if (it.key === 'person.household') {
      cls = householdProvenance.class;
      stats = [...householdProvenance.stats];
    }
    if (it.key === 'v.characterProfile.formerTitle' && runSetup.characterProfile.formerTitle === null) method = 'derived';
    items[it.key] = { layer: it.layer, method, class: cls, from: [...it.from], basis: it.basis, stats, override: false };
  }
  return { entry: 'QS1', generator: GENERATOR, personFixedAtStart: true, playerOverrides: [], items };
}

// 差込口 setup.quickStart。params は人物の調整値（params/person.json の値）、seeds は { person, v, world }。
export function quickStart({ params, seeds }) {
  checkSeeds(seeds);
  const { person, householdProvenance } = generatePerson(params, seeds.person);
  const runSetup = generateV(params, seeds.v, person);
  const provenance = buildProvenance({ runSetup, householdProvenance });
  return { person, runSetup, provenance };
}
