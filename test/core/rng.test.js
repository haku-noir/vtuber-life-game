import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindRng, keyOf, keyedUniform, pickWeighted, seedsFromMaster, stream } from '../../src/core/rng.js';

test('core: 元の値から3つのシードが決まる（固定値）', () => {
  assert.deepEqual(seedsFromMaster(1), { person: 3073330852, v: 2761121645, world: 3503488011 });
  assert.deepEqual(seedsFromMaster(4294967295), { person: 1491886724, v: 1719909190, world: 2602017497 });
  assert.throws(() => seedsFromMaster(-1), TypeError);
  assert.throws(() => seedsFromMaster(4294967296), TypeError);
  assert.throws(() => seedsFromMaster(1.5), TypeError);
});

test('core: 同じシードとキーは同じ値、キーの部分の形を検査する', () => {
  assert.equal(keyedUniform(123, 'activity', 'discovery', 'rl0001', 17000), 0.7005644752644002);
  assert.notEqual(keyedUniform(123, 'activity', 'discovery', 'rl0001', 17001), keyedUniform(123, 'activity', 'discovery', 'rl0001', 17000));
  assert.notEqual(keyedUniform(124, 'activity', 'discovery', 'rl0001', 17000), keyedUniform(123, 'activity', 'discovery', 'rl0001', 17000));
  assert.equal(keyOf(['a', 1, 'b']), 'a|1|b');
  for (const bad of [['a|b'], [''], [1.5], [NaN], [null], []]) assert.throws(() => keyOf(bad), TypeError);
  const s = stream(5, 'person', 'age');
  assert.deepEqual([s.next(), s.next(), s.int(100)], [0.4695399357005954, 0.9172936489339918, 65]);
  const again = stream(5, 'person', 'age');
  assert.equal(again.next(), 0.4695399357005954);
});

test('core: ある領域の抽選を増やしても、別の領域の値は変わらない（D8）', () => {
  const seed = 99;
  const before = [1, 2, 3].map((d) => bindRng('life', seed).uniform('monthly', 'EV15', d));
  const activity = bindRng('activity', seed);
  for (let i = 0; i < 1000; i += 1) activity.uniform('discovery', 'rl0001', i);
  const life = bindRng('life', seed);
  assert.deepEqual([1, 2, 3].map((d) => life.uniform('monthly', 'EV15', d)), before);
  assert.notEqual(activity.uniform('monthly', 'EV15', 1), before[0], 'the area name is part of the key');
});

test('core: 一様な値と重み付きの選択の分布', () => {
  const s = stream(7, 'test', 'distribution');
  const buckets = new Array(10).fill(0);
  const n = 100000;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const u = s.next();
    assert.ok(u >= 0 && u < 1);
    sum += u;
    buckets[Math.floor(u * 10)] += 1;
  }
  assert.ok(Math.abs(sum / n - 0.5) < 0.005);
  for (const b of buckets) assert.ok(Math.abs(b - n / 10) < n / 100, `bucket ${b}`);
  const counts = [0, 0, 0];
  for (let i = 0; i < 30000; i += 1) counts[s.weighted([1, 0, 3])] += 1;
  assert.equal(counts[1], 0);
  assert.ok(Math.abs(counts[2] / counts[0] - 3) < 0.25);
  assert.equal(pickWeighted(0, [0, 2]), 1);
  assert.equal(pickWeighted(0.999999, [1, 1, 0]), 1);
  assert.throws(() => pickWeighted(0.5, [0, 0]), RangeError);
  assert.throws(() => pickWeighted(0.5, [-1, 2]), RangeError);
  assert.throws(() => pickWeighted(1, [1]), RangeError);
});

test('core: 領域に結び付いた乱数の補助', () => {
  const rng = bindRng('activity', 11);
  assert.equal(rng.area, 'activity');
  assert.equal(rng.chance(0, 'x', 1), false);
  assert.equal(rng.chance(1, 'x', 1), true);
  assert.equal(rng.stream('p', 1).next(), stream(11, 'activity', 'p', 1).next());
  const r = rng.stream('range', 1);
  for (let i = 0; i < 1000; i += 1) {
    const v = r.range(3, 5);
    assert.ok(v >= 3 && v <= 5 && Number.isInteger(v));
  }
  assert.throws(() => bindRng('a|b', 1), TypeError);
});
