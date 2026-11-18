import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalJson, deepFreeze, hash32, hash64hex, hashJson } from '../../src/core/hash.js';

test('core: 正規化JSONはキーを並べ替え、JSONでない値を拒む', () => {
  assert.equal(canonicalJson({ b: 1, a: { d: [3, { y: 1, x: 2 }], c: null } }), '{"a":{"c":null,"d":[3,{"x":2,"y":1}]},"b":1}');
  assert.equal(hashJson({ b: 1, a: 2 }), hashJson({ a: 2, b: 1 }));
  for (const bad of [NaN, Infinity, { a: undefined }, () => 1, new Map(), [1, NaN]]) {
    assert.throws(() => canonicalJson(bad), TypeError);
  }
});

test('core: ハッシュの値は版をまたいで変わらない（固定値）', () => {
  // 値が変わると、保存の checksum と調整値のハッシュ、乱数のすべてが変わる。変えるときは CORE_VERSION を上げる。
  assert.equal(hash32(''), 0);
  assert.equal(hash32('a'), 721651713);
  assert.equal(hash32('vtuber', 7), 1752660524);
  assert.equal(hash32('日本語', 1), 98973362);
  assert.equal(hash64hex('abc'), '41bace5049da0d1d');
  assert.equal(hashJson({ b: 1, a: [1, 'x'] }), '3d77e4bdb20da508');
});

test('core: deepFreeze は入れ子まで凍結する', () => {
  const value = deepFreeze({ a: { b: [1, { c: 2 }] } });
  assert.ok(Object.isFrozen(value.a.b[1]));
  assert.throws(() => { 'use strict'; value.a.b[1].c = 3; }, TypeError);
});
