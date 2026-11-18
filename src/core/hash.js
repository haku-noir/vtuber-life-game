// ハッシュと正規化JSON（ARCHITECTURE D8、D10）。整数の演算（Math.imul と符号なしシフト）だけを使う。

const C1 = 0xcc9e2d51;
const C2 = 0x1b873593;

function rotl(x, r) {
  return (x << r) | (x >>> (32 - r));
}

function fmix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// 文字列の32ビットハッシュ。MurmurHash3 の混ぜ方を、UTF-16の符号単位ごとに使う。
export function hash32(text, seed = 0) {
  if (typeof text !== 'string') throw new TypeError('hash32 needs a string');
  if (!Number.isInteger(seed)) throw new TypeError('seed must be an integer');
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    let k = Math.imul(text.charCodeAt(i), C1);
    k = rotl(k, 15);
    k = Math.imul(k, C2);
    h ^= k;
    h = rotl(h, 13);
    h = (Math.imul(h, 5) + 0xe6546b64) | 0;
  }
  h ^= text.length;
  return fmix32(h);
}

function hex8(n) {
  return (n >>> 0).toString(16).padStart(8, '0');
}

// 64ビット相当の16桁の16進（2つの種で引いた hash32 をつなぐ）。保存のchecksumと調整値のハッシュに使う。
export function hash64hex(text) {
  return hex8(hash32(text, 0x9e3779b9)) + hex8(hash32(text, 0x85ebca6b));
}

// キーを並べ替えた正規化JSON。非有限の数、undefined、関数、JSONでない値は例外にする。
// 速い道（場所の文字列を作らない）で作り、誤りのときだけ場所付きでやり直して例外の文に場所を入れる。
export function canonicalJson(value) {
  try {
    return encodeFast(value);
  } catch (error) {
    if (error instanceof RangeError) throw error; // 深すぎる入れ子など
    return encode(value, '$');
  }
}

// JSONのデータか確かめるだけ（並べ替えも文字列も作らない）。誤りなら場所付きの TypeError。
export function checkJson(value) {
  if (!isJsonData(value)) encode(value, '$');
}

function isJsonData(value) {
  if (value === null) return true;
  switch (typeof value) {
    case 'boolean':
    case 'string':
      return true;
    case 'number':
      return Number.isFinite(value);
    case 'object': {
      if (Array.isArray(value)) {
        for (let i = 0; i < value.length; i += 1) if (!isJsonData(value[i])) return false;
        return true;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) return false;
      for (const key of Object.keys(value)) {
        const v = value[key];
        if (v === undefined || !isJsonData(v)) return false;
      }
      return true;
    }
    default:
      return false;
  }
}

function encodeFast(value) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('non-finite number');
      return JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        let out = '[';
        for (let i = 0; i < value.length; i += 1) out += (i ? ',' : '') + encodeFast(value[i]);
        return `${out}]`;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw new TypeError('not a plain object');
      const keys = Object.keys(value).sort();
      let out = '{';
      for (let i = 0; i < keys.length; i += 1) {
        const v = value[keys[i]];
        if (v === undefined) throw new TypeError('undefined');
        out += `${i ? ',' : ''}${JSON.stringify(keys[i])}:${encodeFast(v)}`;
      }
      return `${out}}`;
    }
    default:
      throw new TypeError('not JSON data');
  }
}

function encode(value, path) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError(`non-finite number at ${path}`);
      return JSON.stringify(value);
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((v, i) => encode(v, `${path}[${i}]`)).join(',')}]`;
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw new TypeError(`not a plain object at ${path}`);
      const keys = Object.keys(value).sort();
      const parts = [];
      for (const key of keys) {
        if (value[key] === undefined) throw new TypeError(`undefined at ${path}.${key}`);
        parts.push(`${JSON.stringify(key)}:${encode(value[key], `${path}.${key}`)}`);
      }
      return `{${parts.join(',')}}`;
    }
    default:
      throw new TypeError(`not JSON data at ${path}: ${typeof value}`);
  }
}

export function hashJson(value) {
  return hash64hex(canonicalJson(value));
}

// 入れ子の配列・オブジェクトを凍結する（JSONのデータなので循環はない）。
export function deepFreeze(value) {
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}
