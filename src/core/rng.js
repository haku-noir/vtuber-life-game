// 乱数（ARCHITECTURE D8）。値はシードと「領域・用途・キー」の組のハッシュから決まり、引いた順番に依存しない。
// 同じキーで続けて引くときは、そのキーから作る順番の生成器（sfc32）を使う。

import { hash32 } from './hash.js';

const TWO32 = 4294967296;

function assertSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed >= TWO32) throw new TypeError(`seed must be a 32-bit unsigned integer: ${seed}`);
}

// キーの部分は '|' を含まない文字列か、安全な整数だけ（小数の書式の違いでキーが揺れないように）。
export function keyOf(parts) {
  if (parts.length === 0) throw new TypeError('a random key needs at least one part');
  return parts.map((part) => {
    if (typeof part === 'string') {
      if (part.length === 0 || part.includes('|')) throw new TypeError(`bad key part: ${JSON.stringify(part)}`);
      return part;
    }
    if (Number.isSafeInteger(part)) return String(part);
    throw new TypeError(`key part must be a string or a safe integer: ${part}`);
  }).join('|');
}

// 元の値から人物・Vの設定・世界の3つのシード（33.5、18.6）。
export function seedsFromMaster(master) {
  assertSeed(master);
  return {
    person: hash32('seed|person', master),
    v: hash32('seed|v', master),
    world: hash32('seed|world', master),
  };
}

// 引き直しの回数で作り直したシード（CHARACTER D5）。roll が0ならそのまま、1以上ならシードと回数のハッシュ。
// 人物のVの設定と、年代のモデルの方式の引き直しが同じ関数を使う。
export function rolledSeed(seed, roll) {
  assertSeed(seed);
  if (!Number.isSafeInteger(roll) || roll < 0) throw new TypeError(`roll must be a non-negative integer: ${roll}`);
  return roll === 0 ? seed : hash32(`seed|roll|${roll}`, seed);
}

// [0, 1) の一様な値。
export function keyedUniform(seed, ...parts) {
  assertSeed(seed);
  return hash32(keyOf(parts), seed) / TWO32;
}

// 一様な値 u で、重みに比例して添字を選ぶ。重みは0以上の有限の数で、合計は正。
export function pickWeighted(u, weights) {
  if (!(u >= 0 && u < 1)) throw new RangeError(`u must be in [0, 1): ${u}`);
  let total = 0;
  for (const w of weights) {
    if (!(Number.isFinite(w) && w >= 0)) throw new RangeError(`bad weight: ${w}`);
    total += w;
  }
  if (!(total > 0)) throw new RangeError('weights must have a positive total');
  let target = u * total;
  let last = -1;
  for (let i = 0; i < weights.length; i += 1) {
    if (weights[i] <= 0) continue;
    last = i;
    if (target < weights[i]) return i;
    target -= weights[i];
  }
  return last;
}

function sfc32(a, b, c, d) {
  return function next() {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    const r = (t + d) | 0;
    c = (c + r) | 0;
    return (r >>> 0) / TWO32;
  };
}

function helpers(next) {
  return {
    next,
    int(n) {
      if (!Number.isSafeInteger(n) || n <= 0) throw new RangeError(`int needs a positive integer: ${n}`);
      return Math.floor(next() * n);
    },
    range(lo, hi) {
      if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) || hi < lo) throw new RangeError(`bad range: ${lo}..${hi}`);
      return lo + Math.floor(next() * (hi - lo + 1));
    },
    chance(p) {
      if (!(p >= 0 && p <= 1)) throw new RangeError(`probability out of range: ${p}`);
      return next() < p;
    },
    pick(items) {
      if (items.length === 0) throw new RangeError('pick from an empty list');
      return items[Math.floor(next() * items.length)];
    },
    weighted(weights) {
      return pickWeighted(next(), weights);
    },
  };
}

// 同じキーで続けて引く生成器。
export function stream(seed, ...parts) {
  assertSeed(seed);
  const key = keyOf(parts);
  const next = sfc32(hash32(`${key}#0`, seed), hash32(`${key}#1`, seed), hash32(`${key}#2`, seed), hash32(`${key}#3`, seed));
  for (let i = 0; i < 12; i += 1) next();
  return helpers(next);
}

// 領域に結び付いた乱数（ctx.rng）。キーの先頭に領域の名前を自動で付ける。
export function bindRng(area, seed) {
  keyOf([area]);
  assertSeed(seed);
  return Object.freeze({
    area,
    uniform(purpose, ...keys) {
      return keyedUniform(seed, area, purpose, ...keys);
    },
    chance(p, purpose, ...keys) {
      if (!(p >= 0 && p <= 1)) throw new RangeError(`probability out of range: ${p}`);
      return keyedUniform(seed, area, purpose, ...keys) < p;
    },
    weighted(weights, purpose, ...keys) {
      return pickWeighted(keyedUniform(seed, area, purpose, ...keys), weights);
    },
    stream(purpose, ...keys) {
      return stream(seed, area, purpose, ...keys);
    },
  });
}
