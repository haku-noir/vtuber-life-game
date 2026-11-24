// 世界の読取り口 ctx.world（ARCHITECTURE D2、D3、ERA D1）。年代の領域が world({ at }) を登録していれば、
// その値を写して凍結して返す。登録がなければ核の中立の値（倍率はすべて1、Shorts は使える、所属なし、モデル 2d）。
// 世界の値は（見え方、日、名義）だけで決まる（年代の at は乱数を引かず、処理の日を見ない）。ゲームごとの覚え書き memo に
// 見え方の写しを作り、日と名義ごとの値を覚えて同じ凍結した値を返す。名義の器が変わったとき（数と履歴の長さ。名義の欄は
// 核の関数だけが変え、変えるたびに履歴に1行を足す）と、年代の状態が変わったとき（年代の ctx が作られた後の最初の読取りで
// 状態の JSON の文を比べる。年代の状態を書けるのは年代の ctx だけ）に作り直す。

import { fromDay } from './calendar.js';
import { checkJson, deepFreeze } from './hash.js';
import { assertDay } from './state.js';
import { findPersona } from './entities.js';

export function neutralWorld(day, personaId) {
  return {
    day,
    year: fromDay(day).y,
    period: null,
    future: false,
    unlocked: { shorts: true },
    spread: {
      reach: { video: 1, shorts: 1, music: 1, stream_video: 1, short_video: 1 },
      model3dVideo: 1,
      rediscovery: 1,
      spill: 1,
      walkIn: 1,
      liveStart: 1,
    },
    persona: {
      id: personaId,
      model: { mode: '2d', environment: null },
      agency: null,
      support: { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null },
    },
  };
}

const NOT_JSON = Symbol('not JSON data');

// JSON のデータを1回の走査で写して凍結する（JSON.parse(JSON.stringify(v)) を凍結したものと同じ値）。JSON でなければ NOT_JSON を投げる。
function frozenCopy(value) {
  if (value === null) return null;
  switch (typeof value) {
    case 'boolean':
    case 'string':
      return value;
    case 'number':
      if (!Number.isFinite(value)) throw NOT_JSON;
      return value === 0 ? 0 : value;
    case 'object': {
      if (Array.isArray(value)) {
        const out = new Array(value.length);
        for (let i = 0; i < value.length; i += 1) out[i] = frozenCopy(value[i]);
        return Object.freeze(out);
      }
      const proto = Object.getPrototypeOf(value);
      if (proto !== Object.prototype && proto !== null) throw NOT_JSON;
      const out = {};
      for (const key of Object.keys(value)) {
        const v = value[key];
        if (v === undefined) throw NOT_JSON;
        Object.defineProperty(out, key, { value: frozenCopy(v), enumerable: true, writable: true, configurable: true });
      }
      return Object.freeze(out);
    }
    default:
      throw NOT_JSON;
  }
}

// 名義の器の印（数と、名義ごとの履歴の長さ）。
function personaStamp(state) {
  let out = `${state.personas.length}`;
  for (const p of state.personas) out += `|${p.history.length}`;
  return out;
}

// 覚え書き（ゲームごとに1つ。核が年代の ctx を作るたびに epoch を1つ進める）。
export function worldMemo() {
  return { epoch: 0, seenEpoch: -1, personaStamp: null, personas: null, sliceText: null, slice: null, view: null, values: new Map() };
}

// 名義の器と年代の状態が変わっていれば、見え方と覚えた値を捨てる。
function refresh(memo, state, provider) {
  let changed = false;
  const ps = personaStamp(state);
  if (memo.personaStamp !== ps) {
    memo.personaStamp = ps;
    memo.personas = null;
    changed = true;
  }
  if (provider && memo.seenEpoch !== memo.epoch) {
    memo.seenEpoch = memo.epoch;
    const text = JSON.stringify(state.areas[provider.area] ?? null);
    if (text !== memo.sliceText) {
      memo.sliceText = text;
      memo.slice = null;
      changed = true;
    }
  }
  if (changed) {
    memo.view = null;
    memo.values = new Map();
  }
}

// 年代の at に渡す読取り専用の見え方: 凍結した開始設定、観察の範囲の日、名義の写し、年代の領域の状態の写し。
function viewOf(memo, state, provider, paramSet) {
  if (!memo.view) {
    if (memo.personas === null) memo.personas = frozenCopy(state.personas);
    if (memo.slice === null) memo.slice = deepFreeze(JSON.parse(memo.sliceText));
    memo.view = Object.freeze({
      setup: state.setup,
      run: Object.freeze({ startDate: state.run.startDate, endDate: state.run.endDate }),
      personas: memo.personas,
      slice: memo.slice,
      params: paramSet.values[provider.area] ?? {},
    });
  }
  return memo.view;
}

// at(day, personaId): day を省けば処理の日、personaId を省けば今の名義。観察の範囲 [startDate, endDate] の日だけ。
export function worldApi({ state, tables, paramSet, date, current, memo = worldMemo() }) {
  const provider = tables.world;
  return Object.freeze({
    at(day = date, personaId = undefined) {
      assertDay(day, 'world day');
      if (day < state.run.startDate || day > state.run.endDate) throw new RangeError(`world day ${day} is outside the run`);
      const pid = personaId === undefined ? current().id : findPersona(state, personaId).id;
      refresh(memo, state, provider);
      const key = `${day}|${pid}`;
      const known = memo.values.get(key);
      if (known) return known;
      const value = provider ? provider.at(viewOf(memo, state, provider, paramSet), day, pid) : neutralWorld(day, pid);
      let frozen;
      try {
        frozen = frozenCopy(value);
      } catch (error) {
        if (error !== NOT_JSON) throw error;
        try {
          checkJson(value);
        } catch (detail) {
          throw new TypeError(`the world value must be JSON data: ${detail.message}`);
        }
        throw new TypeError('the world value must be JSON data');
      }
      memo.values.set(key, frozen);
      return frozen;
    },
  });
}
