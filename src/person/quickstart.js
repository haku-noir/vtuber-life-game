// QS1〜QS3・たね: 全初期項目を決め、その由来を記録する（PERSON D9、D11、CHARACTER D5、仕様33.1〜33.5）。
// 人物は人物シードだけ、Vの設定は「引き直しの回数で作り直したVシード」と人物と固定した項目から決まる。
// 人物の値を上書きする引数は持たない（AT138）。choices を省けば QS1（引き直し0回、固定なし）。

import { RefusedError } from '../core/engine.js';
import { rolledSeed } from '../core/rng.js';
import { fixedErrors, fixedMap, normalizeChoices, setupErrors } from './choices.js';
import { ITEMS, STYLE_PRIMARY, STYLE_SECONDARY } from './items.js';
import { generatePerson } from './person.js';
import { generateV } from './vsetup.js';

export const GENERATOR = 'person-1';
// プレイヤーが決めた項目の根拠区分。
export const PLAYER_CLASS = 'プレイヤー';

function checkSeeds(seeds) {
  if (!seeds || typeof seeds !== 'object') throw new TypeError('quickStart needs seeds');
  for (const key of ['person', 'v']) {
    const s = seeds[key];
    if (!Number.isInteger(s) || s < 0 || s > 0xffffffff) throw new TypeError(`seeds.${key} must be a 32-bit unsigned integer`);
  }
}

// 由来の記録。プレイヤーが決めた項目（pick・free・blank）は決め方を player、上書きを true にし、
// ロックや依存で残した項目（kept）は元の決め方のまま kept を足す。人物の項目は開始時に生成して固定する。
export function buildProvenance({ runSetup, householdProvenance, choices = normalizeChoices(null) }) {
  const byKey = new Map(choices.fixed.map((f) => [f.key, f]));
  const items = {};
  const playerOverrides = [];
  for (const it of ITEMS) {
    let cls = it.class;
    let stats = [...it.stats];
    let method = it.method;
    if (it.key === 'person.household') {
      cls = householdProvenance.class;
      stats = [...householdProvenance.stats];
    }
    if (it.key === 'v.characterProfile.formerTitle' && runSetup.characterProfile.formerTitle === null) method = 'derived';
    // 見せたいキャラは、ランダム変更（引き直し1回以上）では自然体の割合と候補の一様で引く（EXPRESSION D3）。
    if ((it.key === STYLE_PRIMARY || it.key === STYLE_SECONDARY) && choices.roll > 0) method = 'weighted';
    const p = { layer: it.layer, method, class: cls, from: [...it.from], basis: it.basis, stats, override: false };
    const f = byKey.get(it.key);
    if (f && f.how !== 'kept') {
      p.method = 'player';
      p.class = PLAYER_CLASS;
      p.override = true;
      playerOverrides.push(it.key);
    } else if (f) {
      p.kept = true;
    }
    items[it.key] = p;
  }
  const vChoices = { entry: choices.entry, roll: choices.roll, fixed: [...choices.fixed, ...choices.worldFixed].map((f) => ({ ...f })) };
  return { entry: choices.entry, generator: GENERATOR, personFixedAtStart: true, playerOverrides, items, vChoices };
}

function refuse(errors) {
  const e = new RefusedError('setup_invalid', `開始設定を作れません: ${errors.map((x) => x.text).join(' / ')}`);
  e.errors = errors;
  return e;
}

// 差込口 setup.quickStart。params は人物の調整値（params/person.json の値）、seeds は { person, v, world }。
// choices の誤り（CHARACTER D6 の「始められない理由」）があれば、開始設定を作らず RefusedError で拒む。
export function quickStart({ params, seeds, choices }) {
  checkSeeds(seeds);
  const c = normalizeChoices(choices);
  const { person, householdProvenance } = generatePerson(params, seeds.person);
  const before = fixedErrors(params, person, c);
  if (before.length > 0) throw refuse(before);
  const runSetup = generateV(params, rolledSeed(seeds.v, c.roll), person, fixedMap(c), { drawStyle: c.roll > 0 });
  const after = setupErrors(params, runSetup);
  if (after.length > 0) throw refuse(after);
  const provenance = buildProvenance({ runSetup, householdProvenance, choices: c });
  return { person, runSetup, provenance };
}
