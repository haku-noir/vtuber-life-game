// 活動の計算の小さな部品の試験（ACTIVITY D1、D4、D5、D7）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { geomSum, largestRemainder } from '../../src/activity/common.js';
import { kindWeights, sharesFor } from '../../src/activity/formats.js';
import { expectedChat } from '../../src/activity/streams.js';
import { render, TEXT_KEYS } from '../../src/activity/text.js';
import { toDay } from '../../src/core/calendar.js';
import { exp } from '../../src/core/detmath.js';
import { loadParams } from '../helpers/params.js';

const P = loadParams().values.activity;

test('activity: 最大剰余法の和は総数にちょうど一致し、同点は前の添字に配る', () => {
  for (const [ws, total] of [[[1, 1, 1], 10], [[0.2, 0.3, 0.5], 7], [[5, 0, 0, 0], 3], [[1e-9, 2e-9], 5], [Array.from({ length: 40 }, (_, i) => i + 1), 1000]]) {
    const out = largestRemainder(ws, total);
    assert.equal(out.reduce((x, y) => x + y, 0), total);
    assert.ok(out.every((v) => Number.isSafeInteger(v) && v >= 0));
  }
  assert.deepEqual(largestRemainder([1, 1, 1], 2), [1, 1, 0]);
  assert.deepEqual(largestRemainder([0, 0], 3), [3, 0]);
});

test('activity: 日ごとの減衰の和は閉じた式と日ごとの足し算で一致し、分け方に依存しない', () => {
  let daily = 0;
  for (let i = 0; i < 40; i += 1) daily += exp(-(3 + i) / 28);
  assert.ok(Math.abs(geomSum(3, 40, 28) - daily) < 1e-9);
  const split = geomSum(3, 7, 28) + geomSum(10, 13, 28) + geomSum(23, 20, 28);
  assert.ok(Math.abs(geomSum(3, 40, 28) - split) < 1e-9);
});

test('activity: 形式ごとの時間の配分は合計1で、定期配信なら配信の割合を取る（D1）', () => {
  for (const format of ['video', 'shorts', 'music', 'stream', 'mixed']) {
    for (const mode of ['off', 'regular']) {
      if (format === 'stream' && mode === 'off') continue;
      const s = sharesFor(P, format, mode);
      assert.ok(Math.abs(s.production + s.stream + s.practice - 1) < 1e-12, `${format}/${mode}`);
      assert.equal(s.stream > 0, mode === 'regular');
    }
  }
  assert.equal(sharesFor(P, 'video', 'one_off').stream, 0);
});

test('activity: Shortsは2021年より前に作らない（D1、P-18b）', () => {
  const before = kindWeights(P, 'mixed', toDay(2020, 12, 31));
  const after = kindWeights(P, 'mixed', toDay(2021, 1, 1));
  assert.equal(before[1], 0);
  assert.ok(after[1] > 0);
});

test('AT30（一部）: 同じ配信の分数と参加率なら、同接が多いほど配信コメントの期待量が多く、同接0なら0', () => {
  let prev = -1;
  for (const c of [0, 0.5, 1, 3, 10, 50, 400]) {
    const e = expectedChat(P, c, 120);
    assert.ok(e > prev, `${c}`);
    prev = e;
  }
  assert.equal(expectedChat(P, 0, 120), 0);
});

test('activity: 出来事と選択の文章は日本語で、全ての textKey に文がある', () => {
  for (const key of TEXT_KEYS) {
    const text = render(key, { kind: 'video', themeLabel: 'ゲーム実況', no: 3, count: 1000, views: 10000, axis: 'singing', level: 40, costYen: 1000, date: '2022-05-01', prepCostYen: 5000, affordable: true, subscribers: 10, format: 'video', to: 'music' });
    assert.ok(typeof text === 'string' && text.length > 0 && text !== key, key);
    assert.ok(/[ぁ-んァ-ヶ一-龠]/.test(text), key);
  }
  assert.equal(render('activity.milestone.subscribers', { count: 1234567 }), '登録者が1,234,567人を超えた');
});
