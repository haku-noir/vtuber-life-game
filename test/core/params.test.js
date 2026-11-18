import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARAM_FILES, loadParamSet, paramValue, unwrap, validateParamsFile } from '../../src/core/params.js';
import { loadParamFiles, loadParams, readJson } from '../helpers/params.js';

test('core: params/ の全ファイルが形の検査を通る（値・由来・区分・暫定の印）', () => {
  for (const area of [...PARAM_FILES, 'ui']) {
    assert.deepEqual(validateParamsFile(readJson(`params/${area}.json`), area), [], area);
  }
});

test('core: 核の調整値が読め、凍結されている', () => {
  const { values, hash } = loadParams();
  assert.equal(values.core.run.periodMonths, 180);
  assert.equal(values.core.speed.msPerMonthAt1x, 20000);
  assert.deepEqual(values.core.speed.multipliers, [0.5, 1, 2, 4]);
  assert.equal(paramValue(values, 'core.choices.maxMajorPerMonth'), 1);
  assert.throws(() => paramValue(values, 'core.nothing'), RangeError);
  assert.ok(Object.isFrozen(values.core.speed.multipliers));
  assert.match(hash, /^[0-9a-f]{16}$/);
});

const base = () => ({
  schema: 'vtl-params-1',
  area: 'core',
  entries: { 'a.b': { value: 1, from: 'P-22 x', class: '仮置き', provisional: true } },
});

test('core: 形の誤りを見つける', () => {
  const cases = [
    [(f) => { delete f.entries['a.b'].from; }, /from is missing/],
    [(f) => { f.entries['a.b'].class = '適当'; }, /class must be/],
    [(f) => { f.entries['a.b'].provisional = 'yes'; }, /provisional/],
    [(f) => { f.entries['a.b'].extra = 1; }, /unknown field/],
    [(f) => { f.entries['a.b'].value = Number.NaN; }, /not JSON data/],
    [(f) => { delete f.entries['a.b'].value; }, /value is missing/],
    [(f) => { f.entries.a = { value: 1, from: 'x', class: '仮置き', provisional: false }; }, /also a prefix/],
    [(f) => { f.entries['bad name'] = { value: 1, from: 'x', class: '仮置き', provisional: false }; }, /bad name/],
    [(f) => { f.schema = 'other'; }, /schema/],
    [(f) => { f.area = 'life'; }, /area/],
  ];
  for (const [mutate, pattern] of cases) {
    const file = base();
    mutate(file);
    const errors = validateParamsFile(file, 'core');
    assert.ok(errors.some((e) => pattern.test(e)), `${pattern}: ${errors.join('; ')}`);
  }
  assert.deepEqual(validateParamsFile(base(), 'core'), []);
});

test('core: 点区切りの名前を入れ子の値にする', () => {
  const file = base();
  file.entries['a.c'] = { value: { t: [1, 2] }, from: 'x', class: '統計', provisional: false };
  file.entries.z = { value: 'q', from: 'x', class: 'ゲーム設定', provisional: false };
  assert.deepEqual(unwrap(file), { a: { b: 1, c: { t: [1, 2] } }, z: 'q' });
});

test('core: 調整値のハッシュは値の違いで変わり、並びや由来の書き方では変わらない', () => {
  const files = loadParamFiles();
  const h0 = loadParamSet(files).hash;
  const reordered = structuredClone(files);
  reordered.core.entries = Object.fromEntries(Object.entries(files.core.entries).reverse());
  assert.equal(loadParamSet(reordered).hash, h0);
  const noted = structuredClone(files);
  noted.core.entries['run.periodMonths'].note = '説明を足しただけ';
  assert.equal(loadParamSet(noted).hash, h0);
  const changed = structuredClone(files);
  changed.core.entries['run.periodMonths'].value = 179;
  assert.notEqual(loadParamSet(changed).hash, h0);
});

test('core: 計算用の調整値の組は過不足を拒む', () => {
  const files = loadParamFiles();
  const missing = { ...files };
  delete missing.life;
  assert.throws(() => loadParamSet(missing), /missing params file: life/);
  assert.throws(() => loadParamSet({ ...files, ui: readJson('params/ui.json') }), /unexpected params file: ui/);
});
