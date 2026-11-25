// たねコード（CHARACTER D7、仕様33.5）。「VTL5-」に続く4文字の組（1組19ビット）と検査文字1つ。
// 中身（書式2。見せたいキャラの2項目を足した版）: 書式の版（4ビット）、生成器の印（19ビット。核が作って渡す）、人物・V・世界のシード（各32ビット）、
// 引き直しの回数（ガンマ符号）、固定した項目の数（ガンマ符号）と、各項目の番号（5ビット）・決め方（2ビット）・候補の番号。
// 自由入力の項目は番号と決め方だけを入れ、語は入れない（読込み側で自動の候補に戻る）。

import { bindRng, rolledSeed } from '../core/rng.js';
import { choicesOfSetup, itemLabel, seedCandidates } from './choices.js';
import { SETUP_ITEMS } from './items.js';
import { drawName } from './vsetup.js';

export const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const PREFIX = 'VTL5';
export const FORMAT = 2;
const GROUP_BITS = 19;
const GROUP_CHARS = 4;
const HOW_CODES = Object.freeze(['pick', 'kept', 'blank', 'free']);
// 名前の台帳で、ゲームのデータに残してはいけない状態（24.4）。たねの名前がこの状態なら置き換える（AT100）。
export const REPLACE_NAME_STATES = Object.freeze(['REJECTED_COLLISION', 'RECHECK_REQUIRED']);

// 2の累乗の表（** と Math.pow は決まりで使わない）。
const POW2 = [];
for (let i = 0, p = 1; i <= 52; i += 1, p *= 2) POW2.push(p);

const bitsFor = (n) => {
  let b = 1;
  while (POW2[b] < n) b += 1;
  return b;
};

class Writer {
  constructor() { this.bits = []; }
  put(value, width) {
    for (let i = width - 1; i >= 0; i -= 1) this.bits.push(Math.floor(value / POW2[i]) % 2);
  }
  gamma(n) { // n >= 1
    let width = 1;
    while (POW2[width] <= n) width += 1;
    for (let i = 1; i < width; i += 1) this.bits.push(0);
    this.put(n, width);
  }
}

class Reader {
  constructor(bits) { this.bits = bits; this.pos = 0; }
  take(width) {
    if (this.pos + width > this.bits.length) throw new RangeError('short');
    let v = 0;
    for (let i = 0; i < width; i += 1) v = v * 2 + this.bits[this.pos + i];
    this.pos += width;
    return v;
  }
  gamma() {
    let zeros = 0;
    while (this.take(1) === 0) {
      zeros += 1;
      if (zeros > 40) throw new RangeError('gamma');
    }
    return zeros === 0 ? 1 : POW2[zeros] + this.take(zeros);
  }
}

// 検査文字: 位置ごとに1〜30の重みを掛けた和を31で割った余り（1文字の誤りと隣どうしの入れ替えを見つける）。
export function checkChar(chars) {
  let sum = 0;
  for (let i = 0; i < chars.length; i += 1) sum += ((i % 30) + 1) * ALPHABET.indexOf(chars[i]);
  return ALPHABET[sum % 31];
}

function toChars(bits) {
  const padded = [...bits];
  while (padded.length % GROUP_BITS !== 0) padded.push(0);
  let chars = '';
  for (let g = 0; g < padded.length; g += GROUP_BITS) {
    let v = 0;
    for (let i = 0; i < GROUP_BITS; i += 1) v = v * 2 + padded[g + i];
    let group = '';
    for (let i = 0; i < GROUP_CHARS; i += 1) {
      group = ALPHABET[v % 31] + group;
      v = Math.floor(v / 31);
    }
    chars += group;
  }
  return chars;
}

function fromChars(chars) {
  const bits = [];
  for (let g = 0; g < chars.length; g += GROUP_CHARS) {
    let v = 0;
    for (let i = 0; i < GROUP_CHARS; i += 1) v = v * 31 + ALPHABET.indexOf(chars[g + i]);
    if (v >= POW2[GROUP_BITS]) throw new RangeError('group');
    for (let i = GROUP_BITS - 1; i >= 0; i -= 1) bits.push(Math.floor(v / POW2[i]) % 2);
  }
  return bits;
}

function format(chars) {
  const groups = [];
  for (let i = 0; i < chars.length - 1; i += GROUP_CHARS) groups.push(chars.slice(i, i + GROUP_CHARS));
  return `${PREFIX}-${groups.join('-')}-${chars[chars.length - 1]}`;
}

// 差込口 setup.encodeSeed: 開始設定からたねコード { code, notice } を作る。mark は核が作った生成器の印。
export function encodeSetupSeed({ params, setup, mark }) {
  const c = choicesOfSetup(setup);
  const fixed = [...c.fixed, ...c.worldFixed];
  const w = new Writer();
  w.put(FORMAT, 4);
  w.put(mark, GROUP_BITS);
  for (const key of ['person', 'v', 'world']) w.put(setup.seeds[key], 32);
  w.gamma(c.roll + 1);
  w.gamma(fixed.length + 1);
  const free = [];
  for (const f of fixed) {
    const index = SETUP_ITEMS.findIndex((i) => i.key === f.key);
    const item = SETUP_ITEMS[index];
    const how = f.text !== undefined ? 'free' : f.how;
    w.put(index, 5);
    w.put(HOW_CODES.indexOf(how), 2);
    if (how === 'free') free.push(itemLabel(item.key));
    if (how === 'pick' || how === 'kept') {
      const list = seedCandidates(params, item);
      w.put(list.indexOf(f.id), bitsFor(list.length));
    }
  }
  const chars = toChars(w.bits);
  return {
    code: format(chars + checkChar(chars)),
    notice: free.length > 0 ? `自由入力の項目は共有されません（${free.join('、')}）` : null,
  };
}

const unreadable = { ok: false, reason: 'unreadable', text: '読み込めないたねです' };
const otherVersion = { ok: false, reason: 'other_version', text: '別の版のたねです' };

// 大文字・小文字と空白・区切りの違いだけを許す。
function normalize(code) {
  if (typeof code !== 'string') return null;
  const s = code.toUpperCase().replace(/[\s\-‐－ー―]/g, '');
  if (!s.startsWith(PREFIX)) return null;
  return s.slice(PREFIX.length);
}

// 差込口 setup.decodeSeed: たねコードから { ok, seeds, choices, notices } か { ok: false, reason, text } を返す（例外は投げない）。
// nameStatus は画面が名前の台帳から作る id → 状態の表（省けば名前の状態を確かめない）。
export function decodeSetupSeed({ params, code, nameStatus = null, mark }) {
  const chars = normalize(code);
  if (chars === null || chars.length < GROUP_CHARS + 1 || (chars.length - 1) % GROUP_CHARS !== 0) return unreadable;
  if ([...chars].some((ch) => !ALPHABET.includes(ch))) return unreadable;
  const body = chars.slice(0, -1);
  if (checkChar(body) !== chars[chars.length - 1]) return unreadable;
  let parsed;
  try {
    const r = new Reader(fromChars(body));
    const version = r.take(4);
    const gotMark = r.take(GROUP_BITS);
    if (version !== FORMAT || gotMark !== mark) return otherVersion;
    const seeds = { person: r.take(32), v: r.take(32), world: r.take(32) };
    const roll = r.gamma() - 1;
    const count = r.gamma() - 1;
    if (count > SETUP_ITEMS.length) return unreadable;
    const fixed = [];
    const free = [];
    for (let k = 0; k < count; k += 1) {
      const index = r.take(5);
      const how = HOW_CODES[r.take(2)];
      const item = SETUP_ITEMS[index];
      if (!item || fixed.some((f) => f.key === item.key) || free.includes(item.key)) return unreadable;
      if (how === 'free') {
        free.push(item.key);
        continue;
      }
      if (how === 'blank') {
        if (item.key !== 'v.characterProfile.formerTitle') return unreadable;
        fixed.push({ key: item.key, how });
        continue;
      }
      const list = seedCandidates(params, item);
      const at = r.take(bitsFor(list.length));
      if (at >= list.length) return unreadable;
      fixed.push({ key: item.key, how, id: list[at] });
    }
    const rest = r.bits.slice(r.pos);
    if (rest.length >= GROUP_BITS || rest.some((b) => b !== 0)) return unreadable;
    parsed = { seeds, roll, fixed, free };
  } catch {
    return unreadable;
  }
  const notices = [];
  if (parsed.free.length > 0) notices.push(`自由入力の項目は共有されません（${parsed.free.map(itemLabel).join('、')}）。自動の候補に戻しました`);
  const fixed = replaceName(params, parsed, nameStatus, notices);
  return {
    ok: true,
    seeds: parsed.seeds,
    choices: { entry: 'SEED', roll: parsed.roll, fixed, worldFixed: fixed.filter((f) => f.key.startsWith('world.')) },
    notices,
  };
}

// たねの名前の候補が、名前の台帳で置き換える状態なら、ほかの候補から同じ鍵で引き直す（33.5、AT100）。
function replaceName(params, parsed, nameStatus, notices) {
  if (!nameStatus || typeof nameStatus !== 'object') return parsed.fixed;
  const bad = new Set(params.v.nameLedger.filter((n) => REPLACE_NAME_STATES.includes(nameStatus[n.id])).map((n) => n.id));
  if (bad.size === 0) return parsed.fixed;
  const rng = bindRng('person', rolledSeed(parsed.seeds.v, parsed.roll));
  const given = parsed.fixed.find((f) => f.key === 'v.persona.label');
  const id = given ? given.id : parsed.free.includes('v.persona.label') ? null : drawName(params, rng).id;
  if (id === null || !bad.has(id)) return parsed.fixed;
  if (bad.size >= params.v.nameLedger.length) return parsed.fixed;
  const replacement = drawName(params, rng, bad);
  notices.push('名前の候補を置き換えました（名前の確認の状態による）');
  const others = parsed.fixed.filter((f) => f.key !== 'v.persona.label');
  const index = (key) => SETUP_ITEMS.findIndex((i) => i.key === key);
  return [...others, { key: 'v.persona.label', how: 'kept', id: replacement.id }].sort((a, b) => index(a.key) - index(b.key));
}
