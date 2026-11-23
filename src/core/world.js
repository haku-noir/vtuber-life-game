// 世界の読取り口 ctx.world（ARCHITECTURE D2、D3、ERA D1）。年代の領域が world({ at }) を登録していれば、
// その値を写して凍結して返す。登録がなければ核の中立の値（倍率はすべて1、Shorts は使える、所属なし、モデル 2d）。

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

// 年代の at に渡す読取り専用の見え方: 凍結した開始設定、run の日付、名義の写し、年代の領域の状態の写し。
function readView(state, provider, paramSet) {
  const copy = (v) => deepFreeze(JSON.parse(JSON.stringify(v ?? null)));
  return Object.freeze({
    setup: state.setup,
    run: Object.freeze({ startDate: state.run.startDate, endDate: state.run.endDate, date: state.run.date }),
    personas: copy(state.personas),
    slice: copy(state.areas[provider.area]),
    params: paramSet.values[provider.area] ?? {},
  });
}

// at(day, personaId): day を省けば処理の日、personaId を省けば今の名義。観察の範囲 [startDate, endDate] の日だけ。
export function worldApi({ state, tables, paramSet, date, current }) {
  return Object.freeze({
    at(day = date, personaId = undefined) {
      assertDay(day, 'world day');
      if (day < state.run.startDate || day > state.run.endDate) throw new RangeError(`world day ${day} is outside the run`);
      const pid = personaId === undefined ? current().id : findPersona(state, personaId).id;
      const provider = tables.world;
      const value = provider ? provider.at(readView(state, provider, paramSet), day, pid) : neutralWorld(day, pid);
      try {
        checkJson(value);
      } catch (error) {
        throw new TypeError(`the world value must be JSON data: ${error.message}`);
      }
      return deepFreeze(JSON.parse(JSON.stringify(value)));
    },
  });
}
