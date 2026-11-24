// 人生の位置の割合の計算と表示の文（CHARACTER D9、D10、仕様36.4、36.5）。乱数・時計・状態を使わない純粋な関数。
// (1) 閾値の人数からの割合、(2) 区間の分布からの割合（区間の中は対数一様）、(3)「約N人に1人」、(4) 表示の切替。

import { log } from '../core/detmath.js';

// 区分（36.4）。強い順。結果は入力のうち最も弱い区分を引き継ぐ。
export const CLASSES = Object.freeze(['statistic', 'estimate', 'placeholder']);

export const CLASS_LABELS = Object.freeze({ statistic: '統計', estimate: '推定', placeholder: '仮置き' });

function checkClass(c) {
  if (!CLASSES.includes(c)) throw new RangeError(`unknown evidence class: ${c}`);
}

// 入力 [{ class, sourceIds?, period? }] から結果の区分を決める。最も弱い区分を引き継ぎ、
// 出典か時点の違う統計どうしの組合せは「推定」にする（36.4、AT122）。
export function combineClass(inputs) {
  if (!Array.isArray(inputs) || inputs.length === 0) throw new TypeError('combineClass needs inputs');
  let weakest = 0;
  for (const input of inputs) {
    checkClass(input.class);
    weakest = Math.max(weakest, CLASSES.indexOf(input.class));
  }
  if (weakest === 0 && inputs.length > 1) {
    const keyOf = (input) => `${[...(input.sourceIds ?? [])].sort().join(',')}|${input.period ?? ''}`;
    const first = keyOf(inputs[0]);
    if (inputs.some((input) => keyOf(input) !== first)) weakest = 1;
  }
  return CLASSES[weakest];
}

function checkCount(n, name) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(`${name} must be a non-negative number`);
}

// (1) v以上の人数 count と母数から、上位の割合。母数が下限だけ（「6,000超」）なら、割合は上限（bound: 'upper'）。
export function thresholdShare({ count, denominator, denominatorIsLowerBound = false }) {
  checkCount(count, 'count');
  checkCount(denominator, 'denominator');
  if (denominator === 0) throw new RangeError('denominator must be positive');
  if (count > denominator) throw new RangeError('count must not exceed the denominator');
  return { p: count / denominator, bound: denominatorIsLowerBound ? 'upper' : null };
}

// 区間 [{ lo, hi, share }]（lo の小さい順、hi は次の区間の lo、最上位の hi は null）の検査。
function checkBins(bins) {
  if (!Array.isArray(bins) || bins.length === 0) throw new TypeError('bins must be a non-empty array');
  let total = 0;
  bins.forEach((b, i) => {
    checkCount(b.lo, 'bin lo');
    checkCount(b.share, 'bin share');
    if (b.hi !== null) {
      checkCount(b.hi, 'bin hi');
      if (!(b.hi > b.lo)) throw new RangeError('bin hi must be above lo');
    } else if (i !== bins.length - 1) {
      throw new RangeError('only the top bin may be open');
    }
    if (i > 0 && bins[i - 1].hi !== b.lo) throw new RangeError('bins must be contiguous');
    total += b.share;
  });
  if (bins[0].lo !== 0) throw new RangeError('the lowest bin must start at 0');
  if (Math.abs(total - 1) > 1e-9) throw new RangeError('bin shares must sum to 1');
}

// (2) 区間の分布から、値 v 以上の割合。区間の中は対数一様。下限0の区間と上限のない区間では補間しない。
// 返り値 { p, bound, binIndex, lowest }。最上位の開いた区間では p はその区間の割合で上限（bound: 'upper'）。
export function intervalShare(bins, v) {
  checkBins(bins);
  checkCount(v, 'value');
  const i = bins.findIndex((b) => v >= b.lo && (b.hi === null || v < b.hi));
  const bin = bins[i];
  let above = 0;
  for (let j = i + 1; j < bins.length; j += 1) above += bins[j].share;
  if (i === 0) return { p: above + bin.share, bound: null, binIndex: i, lowest: true };
  if (bin.hi === null) return { p: bin.share, bound: 'upper', binIndex: i, lowest: false };
  const within = (log(bin.hi) - log(v)) / (log(bin.hi) - log(bin.lo));
  return { p: above + bin.share * within, bound: null, binIndex: i, lowest: false };
}

// 有効数字2桁に丸めた整数（10以上の数）。
function twoSignificant(n) {
  let scale = 1;
  while (n / scale >= 100) scale *= 10;
  return Math.round(n / scale) * scale;
}

// (3) 約N人に1人。N = 1 ÷ p。10以上は有効数字2桁、10未満は整数（最低1）。p が上限なら N は下限。
export function oneInN(p) {
  if (!(p > 0) || p > 1) throw new RangeError('p must be in (0, 1]');
  const n = 1 / p;
  return n >= 10 ? twoSignificant(n) : Math.max(1, Math.round(n));
}

function formatInt(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 上位の割合の文字（10%以上は整数、10%未満は小数1桁、0.1%に届かなければ「0.1%」と上限の扱い）。
// 上限として示すとき（ceil）は切り上げ、「未満」が正しくなるようにする。
function percentText(p, ceil) {
  const pct = p * 100;
  const round = ceil ? Math.ceil : Math.round;
  if (pct >= 10) return { text: `${round(ceil ? pct - 1e-9 : pct)}%`, tiny: false };
  const tenths = round(pct * 10 - (ceil ? 1e-9 : 0));
  if (tenths === 0) return { text: '0.1%', tiny: true };
  return { text: `${Math.floor(tenths / 10)}.${tenths % 10}%`, tiny: false };
}

// (4) 表示の文。shareResult は thresholdShare か intervalShare の結果。
// 返り値 { kind: 'top', topShare, oneInN, bound, text } か { kind: 'most_common', text }。
// estimate の区分は数値の前に「≈」を付ける（36.4）。
export function describeShare(shareResult, { evidenceClass, rangeLabel = null } = {}) {
  checkClass(evidenceClass);
  const { p, bound } = shareResult;
  if (p > 0.5 || shareResult.lowest) {
    return { kind: 'most_common', text: rangeLabel ? `最も多い範囲（${rangeLabel}）` : '最も多い範囲' };
  }
  // 割合0（どの人もこの値に届いていない）は、呼ぶ側が数えた人数の分解能で上限にしてから渡す。
  if (!(p > 0)) throw new RangeError('share must be > 0; give an upper bound instead');
  const pct = percentText(p, bound === 'upper');
  const upper = bound === 'upper' || pct.tiny;
  const n = oneInN(p);
  const approx = evidenceClass === 'estimate' ? '≈' : '';
  const topText = upper ? `${approx}上位${pct.text}未満` : `${approx}上位約${pct.text}`;
  const nText = upper ? `約${formatInt(n)}人に1人より少ない` : `約${formatInt(n)}人に1人`;
  return { kind: 'top', topShare: p, oneInN: n, bound: upper ? 'upper' : null, topText, oneInNText: nText, text: `${topText}（${nText}）` };
}

export { formatInt };
