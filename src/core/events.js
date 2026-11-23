// 出来事の記録・予定・抽選（ARCHITECTURE D6。12.1〜12.3、7.3）。中身は各領域が定義で登録する。

import { monthIndex, nextMonthStart, weekIndex, ym } from './calendar.js';
import { bindRng } from './rng.js';
import { assertDay, assertJson, assertToken, nextId } from './state.js';
import { currentPersona, pickDate } from './entities.js';

const RECORD_CATEGORIES = ['daily', 'milestone'];
const TRACKS = ['v', 'life'];
const VISIBILITY = ['public', 'private'];

// 出来事の記録を1件足して id を返す。
// line が true の記録には発言の番号（run.lineCount を1増やした値）と、書いた時点の今の名義 lineBy を付ける（CHARACTER D3）。
export function addRecord(state, limits, record) {
  if (state.events.length >= limits.events) throw new RangeError('too many events');
  const id = nextId(state, 'event');
  let lineNo = null;
  let lineBy = null;
  if (record.line === true) {
    state.run.lineCount += 1;
    lineNo = state.run.lineCount;
    lineBy = currentPersona(state).id;
  }
  const full = Object.freeze({
    id,
    defId: record.defId ?? null,
    defVersion: record.defVersion ?? null,
    area: record.area,
    date: record.date,
    weekIndex: weekIndex(state.run.startDate, Math.min(record.date, state.run.endDate - 1)),
    ym: ym(record.date),
    category: record.category,
    track: record.track,
    targetIds: Object.freeze([...(record.targetIds ?? [])]),
    textKey: record.textKey,
    args: Object.freeze(JSON.parse(JSON.stringify(record.args ?? {}))),
    choice: record.choice ? Object.freeze({ ...record.choice }) : null,
    effects: Object.freeze(JSON.parse(JSON.stringify(record.effects ?? []))),
    visibility: record.visibility,
    priority: record.priority ?? 0,
    lineNo,
    lineBy,
  });
  state.events.push(full);
  return id;
}

export function checkRecordSpec(area, spec, { allowMajor = false } = {}) {
  const categories = allowMajor ? [...RECORD_CATEGORIES, 'major'] : RECORD_CATEGORIES;
  if (!categories.includes(spec.category)) throw new TypeError(`event category must be ${categories.join('/')}`);
  if (!TRACKS.includes(spec.track)) throw new TypeError(`event track must be ${TRACKS.join('/')}`);
  if (!VISIBILITY.includes(spec.visibility)) throw new TypeError(`event visibility must be ${VISIBILITY.join('/')}`);
  if (typeof spec.textKey !== 'string' || !spec.textKey.startsWith(`${area}.`)) throw new TypeError(`textKey must start with ${area}.`);
  for (const id of spec.targetIds ?? []) assertToken(id, 'target id');
  assertJson(spec.args ?? {}, 'event args');
  assertJson(spec.effects ?? [], 'event effects');
  if (spec.priority !== undefined && !Number.isFinite(spec.priority)) throw new TypeError('priority must be a number');
  if (spec.line !== undefined && typeof spec.line !== 'boolean') throw new TypeError('line must be true or false');
}

// ctx.events: 定義の抽選を通さない記録（記録の id を返す）。
export function eventsApi(state, win, limits) {
  return Object.freeze({
    record(spec) {
      checkRecordSpec(win.area, spec);
      const date = pickDate(win, spec.date);
      return addRecord(state, limits, { ...spec, area: win.area, date, defId: null, defVersion: null });
    },
    list: () => state.events,
  });
}

// 予定。日付は窓の最小の日以上で、観察の終わりより前。終わり以降は予定しない（null を返す）。
export function scheduleItem(state, win, item) {
  assertDay(item.date, 'scheduled date');
  if (item.date < win.minSchedule) throw new RangeError(`cannot schedule before ${win.minSchedule} in ${win.phase}`);
  if (item.date >= state.run.endDate) return null;
  assertJson(item.payload ?? null, 'schedule payload');
  const entry = {
    id: nextId(state, 'schedule'),
    kind: item.kind,
    defId: item.defId,
    area: item.area,
    date: item.date,
    priority: item.priority ?? 0,
    payload: item.payload === undefined ? null : JSON.parse(JSON.stringify(item.payload)),
    sourceEventId: item.sourceEventId ?? null,
  };
  state.schedule.push(entry);
  state.schedule.sort(compareItems);
  return entry.id;
}

export function compareItems(a, b) {
  if (a.date !== b.date) return a.date - b.date;
  if (a.priority !== b.priority) return b.priority - a.priority;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function scheduleApi(state, win, tables) {
  return Object.freeze({
    event(defId, date, payload) {
      const def = tables.eventDefs.get(defId);
      if (!def || def.area !== win.area) throw new RangeError(`no event definition ${defId} of ${win.area}`);
      if (def.category === 'major') {
        return scheduleItem(state, win, { kind: 'choice', defId: def.choice, area: win.area, date, payload, priority: def.priority, sourceEventId: def.id });
      }
      return scheduleItem(state, win, { kind: 'event', defId, area: win.area, date, payload, priority: def.priority });
    },
    choice(choiceId, date, payload) {
      const def = tables.choices.get(choiceId);
      if (!def || def.area !== win.area) throw new RangeError(`no choice ${choiceId} of ${win.area}`);
      return scheduleItem(state, win, { kind: 'choice', defId: choiceId, area: win.area, date, payload, priority: def.priority });
    },
  });
}

// 同じ定義の予定がまだ残っているか（延びた選択を重ねて予定しないため）。
function alreadyScheduled(state, def) {
  return state.schedule.some((item) => item.sourceEventId === def.id || (item.kind === 'event' && item.defId === def.id));
}

// 一度限り・再発間隔の検査（12.3）。
export function allowedByHistory(state, def, day) {
  const meta = state.eventMeta[def.id];
  if (!meta) return true;
  if (def.once && meta.count > 0) return false;
  if (def.cooldownMonths && meta.lastDay !== null) {
    if (monthIndex(meta.lastDay, day) - 1 < def.cooldownMonths) return false;
  }
  return true;
}

export function noteOccurrence(state, defId, day) {
  const meta = state.eventMeta[defId] ?? { count: 0, lastDay: null };
  state.eventMeta[defId] = { count: meta.count + 1, lastDay: day };
}

function weightOf(def, ctx) {
  const w = def.weight === undefined ? 1 : def.weight;
  let value;
  if (typeof w === 'function') value = w(ctx);
  else if (typeof w === 'string') {
    value = w.split('.').reduce((node, part) => (node && typeof node === 'object' ? node[part] : undefined), ctx.params);
  } else value = w;
  if (!(Number.isFinite(value) && value >= 0 && value <= 1)) throw new RangeError(`weight of ${def.id} must be a probability 0..1: ${value}`);
  return value;
}

// 同じ競合グループからは優先度の高いもの（同じなら登録の早いもの）だけを残す。
function resolveGroups(fired) {
  const best = new Map();
  for (const item of fired) {
    const g = item.def.group;
    if (!g) continue;
    const cur = best.get(g);
    if (!cur || (item.def.priority ?? 0) > (cur.def.priority ?? 0)) best.set(g, item);
  }
  return fired.filter((item) => !item.def.group || best.get(item.def.group) === item);
}

// 月初の抽選（trigger: 'monthly'）。月ごとの確率で起こし、その月の観察日から日を選んで予定にする。
// ctxFor(area) は抽選の日（月初の処理の日）の ctx を返す。
export function monthlyDraw(state, tables, ctxFor, day) {
  const monthEnd = Math.min(nextMonthStart(day), state.run.endDate);
  const days = monthEnd - day;
  // 鍵はデビューの月を0とする月の番号（ERA D11）。別年代の人生でも k 番目の月は同じ一様乱数になる。
  const name = `m${monthIndex(state.run.startDate, day) - 1}`;
  const fired = [];
  for (const def of tables.eventDefs.values()) {
    if (def.trigger !== 'monthly' || !allowedByHistory(state, def, day) || alreadyScheduled(state, def)) continue;
    const ctx = ctxFor(def.area);
    if (!def.eligible(ctx)) continue;
    const rng = bindRng(def.area, state.run.seeds.world);
    if (rng.uniform('monthly', def.id, name) < weightOf(def, ctx)) fired.push({ def, ctx });
  }
  for (const { def, ctx } of resolveGroups(fired)) {
    const rng = bindRng(def.area, state.run.seeds.world);
    const date = day + Math.floor(rng.uniform('monthlyDay', def.id, name) * days);
    ctx.schedule.event(def.id, date);
  }
}

// 境界の出来事（trigger: 'boundary'）。条件だけで起こす（抽選しない）。境界の数は予定の日で増えるので、
// 境界ごとに確率で引くと結果が境界の数に依存する（D8）。確率で起こすものは trigger: 'monthly' にする（D6）。
// 日常・節目は apply して記録し、重大選択はその日の予定にする。開始の日（startDate）には判定しない。
export function boundaryCheck(state, tables, ctxFor, day, applyEvent) {
  const fired = [];
  for (const def of tables.eventDefs.values()) {
    if (def.trigger !== 'boundary' || !allowedByHistory(state, def, day) || alreadyScheduled(state, def)) continue;
    const ctx = ctxFor(def.area);
    if (def.eligible(ctx)) fired.push({ def, ctx });
  }
  for (const { def, ctx } of resolveGroups(fired)) {
    if (def.category === 'major') ctx.schedule.event(def.id, day);
    else applyEvent(def, ctx, { defId: def.id, date: day, payload: null });
  }
}
