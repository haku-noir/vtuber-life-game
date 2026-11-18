// 画面用の読取り（ARCHITECTURE D9）。確定済みの状態だけから作り、写しを凍結して返す。

import { ageOn, monthIndex, toIso, ym } from './calendar.js';
import { canonicalJson, deepFreeze, hash32 } from './hash.js';
import { bindRng } from './rng.js';
import { currentWeekView } from './weeks.js';

// 文章: textKey の接頭辞が合う領域の text で作る。無いか失敗したら textKey をそのまま返す（表示を止めない）。
export function makeRenderer(tables) {
  const texts = [...tables.texts].sort((a, b) => b.prefix.length - a.prefix.length);
  return function render(textKey, args = {}) {
    const entry = texts.find((t) => textKey.startsWith(t.prefix));
    if (!entry) return textKey;
    try {
      const out = entry.render(textKey, args);
      return typeof out === 'string' ? out : textKey;
    } catch {
      return textKey;
    }
  };
}

// 表示用の乱数（計算からは使えない。D8）。
export function displayRngFor(state) {
  return bindRng('display', hash32('display', state.run.seeds.world));
}

function copy(value) {
  return deepFreeze(JSON.parse(canonicalJson(value)));
}

function renderEvent(render, e) {
  return { ...e, text: render(e.textKey, e.args) };
}

export const CORE_VIEWS = Object.freeze({
  header(state) {
    const persona = state.personas[0];
    const day = state.run.date;
    return {
      date: toIso(day),
      ym: ym(Math.min(day, state.run.endDate - 1)),
      day,
      weekIndex: state.week ? state.week.index : (state.weeks.length ? state.weeks[state.weeks.length - 1].weekIndex : 1),
      monthIndex: monthIndex(state.run.startDate, Math.min(day, state.run.endDate - 1)),
      daysElapsed: day - state.run.startDate,
      startDate: toIso(state.run.startDate),
      endDate: toIso(state.run.endDate),
      age: ageOn(state.setup.person.birthDay, day),
      status: state.run.status,
      persona: { id: persona.id, label: persona.label, status: persona.status, liveMode: persona.liveMode, format: persona.format },
      subscribers: state.channels.find((c) => c.id === persona.channelId).subscribers,
    };
  },
  weeks(state, args = {}) {
    const channelId = args.channelId ?? state.personas[0].channelId;
    const from = args.fromWeek ?? 1;
    const to = args.toWeek ?? Infinity;
    return state.weeks.filter((w) => w.channelId === channelId && w.weekIndex >= from && w.weekIndex <= to);
  },
  currentWeek(state, args = {}) {
    return currentWeekView(state, args.channelId ?? state.personas[0].channelId);
  },
  events(state, args = {}, { render }) {
    let list = state.events;
    if (args.track) list = list.filter((e) => e.track === args.track);
    if (args.visibility) list = list.filter((e) => e.visibility === args.visibility);
    if (args.sinceId) list = list.filter((e) => e.id > args.sinceId);
    if (args.limit) list = list.slice(-args.limit);
    return list.map((e) => renderEvent(render, e));
  },
  skills(state) {
    return { current: state.skills.current, atDebut: state.skills.atDebut };
  },
  money(state) {
    let reserved = 0;
    for (const v of Object.values(state.ledger.reserves)) reserved += v;
    const months = Object.values(state.ledger.months).filter((m) => m.closed).slice(-12).map((m) => ({ ym: m.ym, totals: m.totals }));
    return { cash: state.ledger.cash, reserved, available: state.ledger.cash - reserved, recentMonths: months };
  },
  ledger(state, args = {}) {
    const month = state.ledger.months[args.ym ?? ym(Math.min(state.run.date, state.run.endDate - 1))];
    return month ?? null;
  },
  pending(state, args, { render }) {
    const p = state.pending;
    if (!p) return null;
    const inst = p.instance;
    return {
      decisionId: p.decisionId,
      choiceId: p.choiceId,
      date: toIso(p.date),
      title: render(inst.textKey ?? `${p.area}.${p.choiceId}`, inst.args ?? {}),
      facts: inst.facts ?? null,
      options: inst.options.map((o) => ({ id: o.id, text: render(o.textKey ?? `${p.area}.${p.choiceId}.${o.id}`, o.args ?? {}), args: o.args ?? {} })),
    };
  },
  epilogue(state, args, { render }) {
    const e = state.epilogue;
    if (!e) return null;
    return { ...e, cards: (e.cards ?? []).map((c) => ({ ...c, text: c.textKey ? render(c.textKey, c.args ?? {}) : '' })) };
  },
  summary(state) {
    return state.summary;
  },
  meta(state) {
    return { runId: state.run.runId, versions: state.run.versions, end: state.run.end, stepCount: state.run.stepCount };
  },
});

export function buildView(state, tables, paramSet, name, args) {
  const render = makeRenderer(tables);
  if (Object.hasOwn(CORE_VIEWS, name)) return copy(CORE_VIEWS[name](state, args ?? {}, { render }));
  const view = tables.views.get(name);
  if (!view) throw new RangeError(`no such view: ${name}`);
  const out = view.build({
    state,
    params: paramSet.values[view.area] ?? {},
    args: args ?? {},
    displayRng: displayRngFor(state),
    text: render,
  });
  return out === undefined ? null : copy(out);
}

export function viewNames(tables) {
  return [...Object.keys(CORE_VIEWS), ...tables.views.keys()];
}
