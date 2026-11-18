// 人物の調整値の試験（PERSON D12、ARCHITECTURE D11）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateParamsFile } from '../../src/core/params.js';
import { readJson } from '../helpers/params.js';
import { listFiles, readText } from '../helpers/source.js';
import { ITEMS } from '../../src/person/items.js';

const file = readJson('params/person.json');

test('person: params/person.json は調整値の形で、値ごとに由来と区分を持つ', () => {
  assert.deepEqual(validateParamsFile(file, 'person'), []);
});

test('person: 由来の項目が名指す調整値はあり、項目の根拠区分はその調整値の区分のどれか', () => {
  for (const it of ITEMS) {
    const classes = it.from.map((name) => {
      assert.ok(name in file.entries, `${it.key}: ${name}`);
      return file.entries[name].class;
    });
    if (it.from.length > 0) assert.ok(classes.includes(it.class), `${it.key}: ${it.class} not in ${classes}`);
  }
});

// 仕様の写しのパラメータ集から「公開例」の値を集める（試験だけが仕様の写しを読む）。
function realNames() {
  const spec = readJson('docs/spec/params.json');
  const names = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (k === '公開例' && typeof v === 'string') for (const part of v.split(/[、・,／/（）()\s]+/)) if (part.length >= 2 && part !== '—') names.add(part);
        walk(v);
      }
    }
  };
  walk(spec);
  return [...names];
}

test('AT89: 研究側の実在名・学校・勤務先が、ゲーム用の人物生成データとコードに含まれない', () => {
  const names = realNames();
  assert.ok(names.length >= 5, 'the spec lists public examples');
  const texts = [['params/person.json', readText('params/person.json')], ...listFiles('src/person', ['.js']).map((f) => [f, readText(f)])];
  for (const [path, text] of texts) {
    for (const name of names) assert.ok(!text.includes(name), `${path} contains ${name}`);
    for (const column of ['公開例', '確認できた範囲']) assert.ok(!text.includes(column), `${path} contains ${column}`);
  }
});
