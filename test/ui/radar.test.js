// 能力レーダーの形の計算の試験（UI D5。8.1、AT32）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRadarModel, RADAR_AXES } from '../../ui/app/radar-model.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { readJson } from '../helpers/params.js';

const ui = unwrapUiParams(readJson('params/ui.json'));
const ORDER = ['singing', 'drawing', 'dance', 'gaming', 'talk', 'collaboration', 'planning', 'editing'];
const NAMES = ['歌唱', '画力', 'ダンス・身体表現', 'ゲーム', 'トーク・実況', 'コラボ・掛け合い', '企画・構成', '編集・制作'];

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('AT32: レーダーの軸の順は仕様の8軸で固定され、値の並びに左右されない', () => {
  assert.deepEqual(RADAR_AXES.map(([id]) => id), ORDER);
  assert.deepEqual(RADAR_AXES.map(([, label]) => label), NAMES);
  const reversed = Object.fromEntries([...ORDER].reverse().map((id, k) => [id, k * 10]));
  const m = buildRadarModel({ current: reversed, debut: reversed, max: ui.radar.max, step: ui.radar.step });
  assert.deepEqual(m.axes.map((a) => a.id), ORDER);
  assert.ok(near(m.axes[0].x, 0) && near(m.axes[0].y, -1), '最初の軸（歌唱）は真上');
});

test('AT32: 尺度は0〜100で固定、目盛りは20刻みで、値によって変わらない', () => {
  assert.equal(ui.radar.max, 100);
  assert.equal(ui.radar.step, 20);
  const low = buildRadarModel({ current: Object.fromEntries(ORDER.map((id) => [id, 5])), debut: null, max: 100, step: 20 });
  const high = buildRadarModel({ current: Object.fromEntries(ORDER.map((id) => [id, 95])), debut: null, max: 100, step: 20 });
  assert.deepEqual(low.rings.map((r) => r.value), [20, 40, 60, 80, 100]);
  assert.deepEqual(high.rings.map((r) => r.value), [20, 40, 60, 80, 100]);
  const [x5, y5] = low.current[0];
  assert.ok(near(x5, 0) && near(y5, -0.05), '値5は外周の5%の位置（拡大しない）');
});

test('AT32: 範囲の外の値は0〜100に収め、表示の数は丸めた整数にする', () => {
  const m = buildRadarModel({ current: { singing: 130, drawing: -4, dance: 42.6 }, debut: { singing: 10 }, max: 100, step: 20 });
  assert.ok(near(m.current[0][1], -1));
  assert.ok(near(m.current[1][0], 0) && near(m.current[1][1], 0));
  assert.equal(m.axes[0].current, 100);
  assert.equal(m.axes[1].current, 0);
  assert.equal(m.axes[2].current, 43);
  assert.equal(m.axes[3].current, 0, '値のない軸は0');
  assert.equal(m.axes[0].debut, 10);
});

test('AT32: レーダーの形は読むだけで、値を振り分ける・強化する操作を持たない', () => {
  const m = buildRadarModel({ current: {}, debut: {}, max: 100, step: 20 });
  const keys = JSON.stringify(Object.keys(m)) + JSON.stringify(Object.keys(m.axes[0]));
  assert.doesNotMatch(keys, /set|allocate|boost|edit|point|強化|振り分け/i);
  assert.equal(Object.values(m).some((v) => typeof v === 'function'), false);
});
