// ゲーム内の周回の分布（LP11、仮置き。CHARACTER D9、仕様36.5の(0)）。
// 開始年ごと・デビューからの月の数 m（1〜180）ごとに、最多の登録者を対数の区間（1から10⁸まで1桁を4つ、
// 0の区間と10⁸以上の区間を足した34区間）の人数で持つ。分布のファイル data/lifepos-runs.json の形の検査と、
// 今のゲームとの版の照合、周回の選択の決め方も置く。

import { keyedUniform } from '../core/rng.js';
import { MAX_MONTHS } from './metric.js';

export const RUNS_SCHEMA = 'vtl-lifepos-runs/1';
export const YEARS = Object.freeze([2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);

// 区間の下限（整数。区間 i は [EDGES[i], EDGES[i+1])、最後は上限なし）。10^(k/4) を切り上げた整数。
export const EDGES = Object.freeze([
  0, 1, 2, 4, 6,
  10, 18, 32, 57,
  100, 178, 317, 563,
  1000, 1779, 3163, 5624,
  10000, 17783, 31623, 56235,
  100000, 177828, 316228, 562342,
  1000000, 1778280, 3162278, 5623414,
  10000000, 17782795, 31622777, 56234133,
  100000000,
]);

export const BIN_COUNT = EDGES.length;

export function binOf(value) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('value must be a non-negative number');
  let i = BIN_COUNT - 1;
  while (i > 0 && value < EDGES[i]) i -= 1;
  return i;
}

// 周回の重大選択の答え: 周回の元の値 seed と選択の id から決まる乱数で選ぶ（D9）。pending は読取り pending の形。
export function answerFor(seed, pending) {
  const options = pending.options;
  if (!Array.isArray(options) || options.length === 0) throw new TypeError('pending has no options');
  return options[Math.floor(keyedUniform(seed, 'lifepos', 'answer', pending.decisionId) * options.length)].id;
}

// 1つの月の人数の列を [最初の区間の番号, 人数…]（最後の0は省く）に詰める。
export function packCounts(counts) {
  let first = 0;
  while (first < counts.length && counts[first] === 0) first += 1;
  let last = counts.length - 1;
  while (last >= first && counts[last] === 0) last -= 1;
  if (first > last) return [0];
  return [first, ...counts.slice(first, last + 1)];
}

export function unpackCounts(packed) {
  const counts = new Array(BIN_COUNT).fill(0);
  const [first, ...rest] = packed;
  rest.forEach((n, i) => { counts[first + i] = n; });
  return counts;
}

function isObj(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

// 分布のファイルの形の検査。誤りの一覧（空なら正しい）。
export function checkRuns(runs) {
  const out = [];
  if (!isObj(runs)) return ['runs is not an object'];
  if (runs.schema !== RUNS_SCHEMA) out.push('schema');
  if (!isObj(runs.versions)) out.push('versions');
  if (!Number.isSafeInteger(runs.runsPerYear) || runs.runsPerYear < 1) out.push('runsPerYear');
  if (!Array.isArray(runs.edges) || runs.edges.length !== BIN_COUNT || runs.edges.some((e, i) => e !== EDGES[i])) out.push('edges');
  if (!isObj(runs.years)) return [...out, 'years'];
  for (const year of YEARS) {
    const y = runs.years[String(year)];
    if (!isObj(y) || !Array.isArray(y.months) || y.months.length !== MAX_MONTHS) { out.push(`years.${year}`); continue; }
    y.months.forEach((packed, i) => {
      if (!Array.isArray(packed) || packed.length < 1 || !packed.every((n) => Number.isSafeInteger(n) && n >= 0)) { out.push(`years.${year}.months.${i}`); return; }
      if (packed[0] + packed.length - 1 > BIN_COUNT) { out.push(`years.${year}.months.${i}`); return; }
      const total = packed.slice(1).reduce((a, b) => a + b, 0);
      if (total !== runs.runsPerYear) out.push(`years.${year}.months.${i}: total ${total}`);
    });
  }
  if (Object.keys(runs.years).some((k) => !YEARS.includes(Number(k)))) out.push('years: unknown year');
  return out;
}

function sameJson(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a).sort();
  const kb = Object.keys(b).sort();
  if (ka.length !== kb.length || ka.some((k, i) => k !== kb[i])) return false;
  return ka.every((k) => sameJson(a[k], b[k]));
}

// 分布のファイルの状態: 'ok'（今のゲームと同じ版）、'missing'（ない）、'invalid'（形が違う）、'other_version'（版が違う）。
// versions は今のゲームの読取り meta の versions。
export function runsStatus(runs, versions) {
  if (runs === null || runs === undefined) return 'missing';
  if (checkRuns(runs).length > 0) return 'invalid';
  return sameJson(runs.versions, versions) ? 'ok' : 'other_version';
}

// 開始年 year・月の数 m の区間の人数（m は1〜180）。
export function countsFor(runs, year, m) {
  const y = runs.years[String(year)];
  if (!y) throw new RangeError(`no runs for ${year}`);
  if (!Number.isSafeInteger(m) || m < 1 || m > MAX_MONTHS) throw new RangeError('m must be 1..180');
  return unpackCounts(y.months[m - 1]);
}

// 区間の人数を、36.5の(2)の区間の割合 [{ lo, hi, share }] に直す。
export function binsFromCounts(counts) {
  const total = counts.reduce((a, b) => a + b, 0);
  if (!(total > 0)) throw new RangeError('no runs');
  return counts.map((n, i) => ({ lo: EDGES[i], hi: i + 1 < BIN_COUNT ? EDGES[i + 1] : null, share: n / total }));
}

// 1桁ごとの棒（0、1〜9、10〜99、…、10⁷〜、10⁸以上の10本）と、値の入る棒の番号。
export function histogram(counts, value) {
  const bars = new Array(10).fill(0);
  counts.forEach((n, i) => {
    const bar = i === 0 ? 0 : Math.min(9, Math.floor((i - 1) / 4) + 1);
    bars[bar] += n;
  });
  const bin = binOf(value);
  const marker = bin === 0 ? 0 : Math.min(9, Math.floor((bin - 1) / 4) + 1);
  return { bars, marker };
}

export const HISTOGRAM_LABELS = Object.freeze(['0人', '1〜9人', '10〜99人', '100〜999人', '1,000〜9,999人', '1万〜9.9万人', '10万〜99万人', '100万〜999万人', '1,000万〜9,999万人', '1億人以上']);
