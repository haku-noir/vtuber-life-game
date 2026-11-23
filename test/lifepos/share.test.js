// 人生の位置の割合の計算と表示の文（CHARACTER D9、仕様36.4、36.5）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { lifePosition as L } from '../../src/api.js';

// 試験用の架空の区間（仕様36.5、調査データ集11.2）。製品には同梱しない。
const FICTIONAL_BINS = [
  { lo: 0, hi: 1000, share: 0.6 },
  { lo: 1000, hi: 10000, share: 0.25 },
  { lo: 10000, hi: 100000, share: 0.12 },
  { lo: 100000, hi: null, share: 0.03 },
];

test('AT118: 35／6,000超から「≈上位0.6%未満」「約170人に1人より少ない」と推定になる', () => {
  const share = L.thresholdShare({ count: 35, denominator: 6000, denominatorIsLowerBound: true });
  assert.equal(share.bound, 'upper');
  const shown = L.describeShare(share, { evidenceClass: 'estimate' });
  assert.equal(shown.topText, '≈上位0.6%未満');
  assert.equal(shown.oneInNText, '約170人に1人より少ない');
  assert.equal(shown.oneInN, 170);
  assert.equal(L.combineClass([{ class: 'estimate' }, { class: 'statistic' }]), 'estimate');
});

test('AT119: 架空の区間で 12,300 は上位約14%・約7人に1人、5,000 は上位約23%・約4人に1人', () => {
  const a = L.describeShare(L.intervalShare(FICTIONAL_BINS, 12300), { evidenceClass: 'placeholder' });
  assert.equal(a.topText, '上位約14%');
  assert.equal(a.oneInNText, '約7人に1人');
  assert.ok(Math.abs(a.topShare - 0.139) < 0.001);
  const b = L.describeShare(L.intervalShare(FICTIONAL_BINS, 5000), { evidenceClass: 'placeholder' });
  assert.equal(b.topText, '上位約23%');
  assert.equal(b.oneInNText, '約4人に1人');
  assert.ok(Math.abs(b.topShare - 0.225) < 0.001);
});

test('AT120: 最下位の区間か、割合が50%を超えるときは「最も多い範囲」', () => {
  const low = L.describeShare(L.intervalShare(FICTIONAL_BINS, 800), { evidenceClass: 'placeholder', rangeLabel: '0〜999人' });
  assert.equal(low.kind, 'most_common');
  assert.equal(low.text, '最も多い範囲（0〜999人）');
  const bins = [{ lo: 0, hi: 10, share: 0.2 }, { lo: 10, hi: 100, share: 0.5 }, { lo: 100, hi: null, share: 0.3 }];
  const over = L.describeShare(L.intervalShare(bins, 20), { evidenceClass: 'placeholder' });
  assert.equal(over.kind, 'most_common');
  assert.ok(!/下位|負け|失敗/.test(low.text + over.text));
});

test('AT122: 結果の区分は最も弱い区分を引き継ぎ、出典か時点の違う統計の組合せは推定になる', () => {
  assert.equal(L.combineClass([{ class: 'statistic' }, { class: 'placeholder' }]), 'placeholder');
  assert.equal(L.combineClass([{ class: 'statistic', sourceIds: ['M16'], period: '2026-Q2' }, { class: 'statistic', sourceIds: ['M16'], period: '2026-Q2' }]), 'statistic');
  assert.equal(L.combineClass([{ class: 'statistic', sourceIds: ['M16'], period: '2026-Q2' }, { class: 'statistic', sourceIds: ['M18'], period: '2026-Q2' }]), 'estimate');
  assert.equal(L.combineClass([{ class: 'statistic', sourceIds: ['M16'], period: '2026-Q1' }, { class: 'statistic', sourceIds: ['M16'], period: '2026-Q2' }]), 'estimate');
  assert.equal(L.CLASS_LABELS.estimate, '推定');
});

test('lifepos: 約N人に1人は10以上を有効数字2桁、10未満を整数（最低1）に丸める', () => {
  assert.equal(L.oneInN(1 / 7.19), 7);
  assert.equal(L.oneInN(1 / 171.4), 170);
  assert.equal(L.oneInN(1 / 1234), 1200);
  assert.equal(L.oneInN(1), 1);
  assert.equal(L.oneInN(0.6), 2);
  assert.throws(() => L.oneInN(0), RangeError);
});

test('lifepos: 上限として示す割合は切り上げ、とても小さい割合は「0.1%未満」にする', () => {
  const upper = L.describeShare({ p: 0.0052, bound: 'upper' }, { evidenceClass: 'estimate' });
  assert.equal(upper.topText, '≈上位0.6%未満');
  const tiny = L.describeShare({ p: 0.0003, bound: null }, { evidenceClass: 'placeholder' });
  assert.equal(tiny.topText, '上位0.1%未満');
  assert.equal(tiny.bound, 'upper');
  const top = L.describeShare(L.intervalShare(FICTIONAL_BINS, 150000), { evidenceClass: 'placeholder' });
  assert.equal(top.bound, 'upper');
  assert.equal(top.topText, '上位3.0%未満');
});

test('lifepos: 壊れた区間・知らない区分は拒む', () => {
  assert.throws(() => L.intervalShare([{ lo: 1, hi: null, share: 1 }], 5), RangeError);
  assert.throws(() => L.intervalShare([{ lo: 0, hi: 10, share: 0.5 }, { lo: 10, hi: null, share: 0.4 }], 5), RangeError);
  assert.throws(() => L.describeShare({ p: 0.1, bound: null }, { evidenceClass: 'observed' }), RangeError);
  assert.throws(() => L.thresholdShare({ count: 10, denominator: 5 }), RangeError);
});
