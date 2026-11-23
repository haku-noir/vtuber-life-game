// 開始設定の入口（ARCHITECTURE D9）。人物の setup と年代の worldSetup を順に呼び、開始設定
// { seeds, person, runSetup, provenance, world, link? } を組み立てる。quickStart の結果には、渡したシードを必ず入れる
// （人物の領域は seeds を返さなくてよい）。開始前の操作（ランダム変更・項目の変更・確認・たねコード。CHARACTER D5〜D7）、
// 別年代の開始設定（ERA D10）、ゲームを作る前の読取り（setupView。DREAM の全体構成の変更8）もここにある。

import { canonicalJson, checkJson, deepFreeze, hash32 } from './hash.js';
import { loadParamSet } from './params.js';
import { buildRegistry } from './registry.js';
import { rolledSeed } from './rng.js';

// 世界の項目（年代の領域の開始設定の部分）の key は world. で始まる。人物の quickStart には渡さない。
const WORLD_PREFIX = 'world.';

function tablesOf(areas) {
  return buildRegistry(areas).finalize();
}

function setupOf(tables) {
  if (!tables.setup) throw new Error('the person area has not registered setup');
  return tables.setup;
}

function needSetupOp(tables, name) {
  const fn = setupOf(tables)[name];
  if (typeof fn !== 'function') throw new TypeError(`the person area has not registered setup.${name}`);
  return fn;
}

function checkSeeds(seeds) {
  for (const key of ['person', 'v', 'world']) {
    const s = seeds && seeds[key];
    if (!Number.isInteger(s) || s < 0 || s > 0xffffffff) throw new TypeError(`seeds.${key} must be a 32-bit unsigned integer`);
  }
}

function plain(value, name) {
  try {
    checkJson(value);
  } catch (error) {
    throw new TypeError(`${name} must be JSON data: ${error.message}`);
  }
  return JSON.parse(JSON.stringify(value));
}

// 開始設定の入力 choices = { entry, roll, fixed }（CHARACTER D5）。省けば QS1（roll 0、固定なし）。
function normalizeChoices(choices) {
  if (choices === undefined || choices === null) return null;
  if (typeof choices !== 'object' || Array.isArray(choices)) throw new TypeError('choices must be an object');
  const roll = choices.roll ?? 0;
  if (!Number.isSafeInteger(roll) || roll < 0) throw new TypeError('choices.roll must be a non-negative integer');
  const fixed = choices.fixed ?? [];
  if (!Array.isArray(fixed) || !fixed.every((f) => f && typeof f === 'object' && typeof f.key === 'string')) throw new TypeError('choices.fixed must be a list of { key, how, ... }');
  return plain({ ...choices, roll, fixed }, 'choices');
}

// 由来に残した開始設定の入力（人物が provenance.vChoices に置く。CHARACTER D5）。
function choicesOfSetup(setup) {
  const vc = setup && setup.provenance && setup.provenance.vChoices;
  return vc && typeof vc === 'object' ? normalizeChoices(vc) : null;
}

// 年代の worldSetup.build で世界の部分を作る（ERA D1、D4、D10）。Vシードは引き直しの回数で作り直したもの。
// 固定した世界の項目 world.avatar.mode は上書き overrides.avatarMode にする（CHARACTER D5）。
function buildWorld(tables, values, { seeds, person, runSetup, choices, base }) {
  if (!tables.worldSetup) return null;
  const roll = choices ? choices.roll : 0;
  const avatar = choices ? choices.fixed.find((f) => f.key === 'world.avatar.mode' && typeof f.id === 'string') : undefined;
  const overrides = avatar ? { avatarMode: avatar.id } : {};
  const world = tables.worldSetup.build({
    params: values[tables.worldSetup.area] ?? {},
    seeds: { person: seeds.person, v: rolledSeed(seeds.v, roll), world: seeds.world },
    person,
    runSetup,
    base: base ?? null,
    overrides,
  });
  const out = plain(world, 'setup.world');
  if (!out || typeof out !== 'object' || Array.isArray(out)) throw new TypeError('worldSetup.build must return an object');
  return out;
}

// 人物の quickStart の後に世界の部分を作る。choices の世界の項目は人物に渡さない。
function assemble(tables, values, { seeds, choices }) {
  checkSeeds(seeds);
  const c = normalizeChoices(choices);
  const args = { params: values.person, seeds: { person: seeds.person, v: seeds.v, world: seeds.world } };
  if (c) args.choices = { ...c, fixed: c.fixed.filter((f) => !f.key.startsWith(WORLD_PREFIX)) };
  const out = setupOf(tables).quickStart(args);
  if (!out || typeof out !== 'object') throw new TypeError('setup.quickStart must return an object');
  const world = buildWorld(tables, values, { seeds, person: out.person, runSetup: out.runSetup, choices: c, base: null });
  return { ...out, seeds: { person: seeds.person, v: seeds.v, world: seeds.world }, world };
}

// たねコードの生成器の印（CHARACTER D7）: 人物と年代の領域の版と、params/person.json・params/era.json の値の
// 正規化JSONのハッシュの19ビット。
export function generatorMark(tables, values) {
  const version = (id) => (tables.areas.find((a) => a.id === id) ?? { version: null }).version;
  const text = canonicalJson({ person: version('person'), era: version('era'), params: { person: values.person ?? {}, era: values.era ?? {} } });
  return hash32(text, 0x5eed) & 0x7ffff;
}

// QS1〜QS3・たねの開始設定（quickStart）。choices を省けば QS1。
export function quickStartWith({ params, seeds, choices, areas }) {
  return assemble(tablesOf(areas), loadParamSet(params).values, { seeds, choices });
}

// 確認カード・人物ダイジェスト用の表示。年代の describe の行を world に足す（年代がなければ null）。
export function describeSetupWith({ params, setup, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const person = setupOf(tables).describe({ params: values.person, setup });
  const world = tables.worldSetup && setup.world ? tables.worldSetup.describe({ params: values[tables.worldSetup.area] ?? {}, setup }) : null;
  return { ...person, world: world === undefined ? null : world };
}

// 別年代の開始設定（ERA D10）。人物の relocate で開始年だけを変え、年代が元の世界 base から新しい世界を作り、
// link に元の人生の id と開始年を持たせる。シードと開始設定の入力（vChoices）は元のまま。
export function relocateWith({ tables, values, setup, startYear, baseRunId }) {
  const relocate = needSetupOp(tables, 'relocate');
  const out = relocate({ params: values.person, setup, startYear });
  if (!out || typeof out !== 'object' || !out.person || !out.runSetup) throw new TypeError('setup.relocate must return { person, runSetup, provenance }');
  const seeds = setup.seeds;
  const world = buildWorld(tables, values, { seeds, person: out.person, runSetup: out.runSetup, choices: choicesOfSetup(setup), base: setup.world ?? null });
  return {
    ...out,
    seeds: { person: seeds.person, v: seeds.v, world: seeds.world },
    world,
    link: { kind: 'alternate_era', baseRunId, baseStartYear: setup.person.startYear },
  };
}

// 開始前の設定の項目（CHARACTER D5、D8）。人物の項目に、年代の開始前の項目（モデルの方式など）を足す。
export function setupOptionsWith({ params, setup, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const person = plain(needSetupOp(tables, 'options')({ params: values.person, setup }), 'setup.options');
  if (tables.worldSetup && tables.worldSetup.options) {
    const items = plain(tables.worldSetup.options({ params: values[tables.worldSetup.area] ?? {}, setup }), 'worldSetup.options');
    if (!Array.isArray(items)) throw new TypeError('worldSetup.options must return a list of items');
    person.items = [...(Array.isArray(person.items) ? person.items : []), ...items];
  }
  return deepFreeze(person);
}

// Vの設定をランダムに変える（rerollSetup）。人物が新しい choices を返し、核が開始設定を作り直す（世界の部分も）。
export function rerollSetupWith({ params, setup, locks, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const choices = needSetupOp(tables, 'reroll')({ params: values.person, setup, locks: locks ?? [] });
  return assemble(tables, values, { seeds: setup.seeds, choices });
}

// 項目ごとの変更（pickSetupItem）。{ key, id | text | blank } を人物が choices にし、核が作り直す。
export function pickSetupItemWith({ params, setup, key, id, text, blank, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const choices = needSetupOp(tables, 'pick')({ params: values.person, setup, key, id, text, blank });
  return assemble(tables, values, { seeds: setup.seeds, choices });
}

// 開始前の確認 { errors, confirms, notes }（CHARACTER D6）。
export function checkSetupWith({ params, setup, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  return deepFreeze(plain(needSetupOp(tables, 'check')({ params: values.person, setup }), 'setup.check'));
}

// たねコードを作る（CHARACTER D7）。{ code, notice }。
export function encodeSetupSeedWith({ params, setup, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const mark = generatorMark(tables, values);
  return deepFreeze(plain(needSetupOp(tables, 'encodeSeed')({ params: values.person, setup, mark }), 'setup.encodeSeed'));
}

// たねコードから開始設定を作る。人物が { ok, seeds, choices, notices } を返し、核が組み立てる。
// 読めなければ { ok: false, reason }（例外は投げない）。nameStatus は画面が名前の台帳から作る id→状態の表。
export function decodeSetupSeedWith({ params, code, nameStatus, areas }) {
  const tables = tablesOf(areas);
  const values = loadParamSet(params).values;
  const mark = generatorMark(tables, values);
  const r = needSetupOp(tables, 'decodeSeed')({ params: values.person, code, nameStatus: nameStatus ?? null, mark });
  if (!r || r.ok !== true) return deepFreeze({ ok: false, reason: r && typeof r.reason === 'string' ? r.reason : 'unreadable' });
  const setup = assemble(tables, values, { seeds: r.seeds, choices: r.choices });
  return deepFreeze({ ok: true, setup, notices: plain(r.notices ?? [], 'notices') });
}

// ゲームを作る前の読取り（setupView）。その領域の調整値だけから作り、凍結した写しを返す。
export function setupViewWith({ params, name, areas }) {
  const tables = tablesOf(areas);
  const view = tables.setupViews.get(name);
  if (!view) throw new RangeError(`no such setup view: ${name}`);
  const values = loadParamSet(params).values;
  const out = view.build({ params: values[view.area] ?? {} });
  return deepFreeze(plain(out === undefined ? null : out, `setup view ${name}`));
}
