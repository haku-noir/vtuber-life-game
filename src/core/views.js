// 画面用の読取り（ARCHITECTURE D9）。確定済みの状態だけから作り、写しを凍結して返す。
// 形は画面の設計（UI.md「核と他の領域に求めること」）に合わせる。

import { ageOn, monthIndex, toIso, ym } from './calendar.js';
import { canonicalJson, checkJson, deepFreeze, hash32 } from './hash.js';
import { bindRng } from './rng.js';
import { SKILL_AXES } from './state.js';
import { currentWeekView } from './weeks.js';
import { currentPersona, findRelease } from './entities.js';
import { OMAKASE_TEXTS } from './omakase.js';

// 核が自分で持つ文（核の節と、核の値の名前）。
const STATUS_NAMES = Object.freeze({ preparing: '準備中', active: '活動中', hiatus: '休止中', ended: '活動終了' });
const END_NAMES = Object.freeze({ final_end: '活動を終えた', period_limit: '観察の上限（まだ活動中）', observer_end: '観察を終えた（まだ活動中）', succeeded: '名義を替えた' });
const ORIGIN_NAMES = Object.freeze({ initial: '最初の名義', reincarnation: '転生', audition: 'オーディションの合格', independence: '独立', dissolution: '所属先の解散' });
const CORE_TEXTS = Object.freeze({
  'core.summary.persona': () => '名義の区間',
  'core.persona.label': () => '名義',
  'core.persona.debut': () => 'デビューの日',
  'core.persona.end': (args) => (args.reason ? `区切り（${END_NAMES[args.reason] ?? args.reason}）` : '区切り'),
  'core.persona.period': (args) => `${args.from}〜${args.to} ${STATUS_NAMES[args.status] ?? args.status}`,
  ...OMAKASE_TEXTS,
});

// 文章: textKey の接頭辞が合う領域の text で作る。無いか失敗したら textKey をそのまま返す（表示を止めない）。
export function makeRenderer(tables) {
  const texts = [...tables.texts].sort((a, b) => b.prefix.length - a.prefix.length);
  return function render(textKey, args = {}) {
    if (typeof textKey !== 'string') return '';
    if (Object.hasOwn(CORE_TEXTS, textKey)) return CORE_TEXTS[textKey](args ?? {});
    const entry = texts.find((t) => textKey.startsWith(t.prefix));
    if (!entry) return textKey;
    try {
      const out = entry.render(textKey, args ?? {});
      return typeof out === 'string' ? out : textKey;
    } catch {
      return textKey;
    }
  };
}

// 発言の文（CHARACTER D3）: textKey の接頭辞が合う領域の text の line。なければ null。
function lineEntryFor(tables) {
  const texts = [...tables.texts].sort((a, b) => b.prefix.length - a.prefix.length);
  return (textKey) => (typeof textKey === 'string' ? texts.find((t) => textKey.startsWith(t.prefix)) ?? null : null);
}

// 記録の発言: lineNo があり、文の領域が line を持ち、記録を書いた時点の今の名義（lineBy）に声があるときだけ作る。
// 語尾は、lineNo を lines.catchphraseEvery で割った余りが1で声に口癖があれば口癖の kind、それ以外は声の style。
function lineOf(state, e, { lineEntry, voiceOf, every }) {
  if (!Number.isSafeInteger(e.lineNo)) return null;
  const entry = lineEntry(e.textKey);
  if (!entry || !entry.line || !voiceOf || typeof e.lineBy !== 'string') return null;
  const voice = voiceOf(e.lineBy);
  if (!voice) return null;
  const catchphrase = voice.catchphrase && typeof voice.catchphrase === 'object' ? voice.catchphrase : null;
  const ending = e.lineNo % every === 1 % every && catchphrase && catchphrase.kind ? catchphrase.kind : (voice.style ?? null);
  const out = entry.line(e.textKey, e.args ?? {}, { voice, ending });
  if (!(out === null || typeof out === 'string')) throw new TypeError(`line of ${e.textKey} must return a string or null`);
  return out;
}

// 表示用の乱数（計算からは使えない。D8）。
export function displayRngFor(state) {
  return bindRng('display', hash32('display', state.run.seeds.world));
}

// 写しを凍結して返す。JSONでない値（NaN、Infinity、undefined、関数）は黙って変えずに例外にする。
function copy(value) {
  const v = value ?? null;
  checkJson(v);
  return deepFreeze(JSON.parse(JSON.stringify(v)));
}

// 読取りの引数の検査。違えば RangeError（D9）。
function argInt(args, name) {
  const v = args[name];
  if (v === undefined) return undefined;
  if (!Number.isSafeInteger(v)) throw new RangeError(`${name} must be an integer`);
  return v;
}

function argOneOf(args, name, values) {
  const v = args[name];
  if (v === undefined) return undefined;
  if (!values.includes(v)) throw new RangeError(`${name} must be one of ${values.join('/')}`);
  return v;
}

function argId(args, name) {
  const v = args[name];
  if (v === undefined) return undefined;
  if (typeof v !== 'string' || v.length === 0) throw new RangeError(`${name} must be an id`);
  return v;
}

// ---------------- 結果の振り返りの節の形（D2、UI D9） ----------------
// { titleKey, args, blocks: [ {type:'text', textKey, args} | {type:'pairs', items:[{labelKey, args, value}]}
//   | {type:'rows', rows:[{date|ym, textKey, args}]} | {type:'releases', ids:[...]} ] }

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function checkSummarySection(area, id, data) {
  const fail = (m) => { throw new TypeError(`summary ${area}.${id}: ${m}`); };
  const key = (k, name) => { if (typeof k !== 'string' || !k.startsWith(`${area}.`)) fail(`${name} must start with ${area}.`); };
  if (!isObj(data)) fail('must be an object');
  key(data.titleKey, 'titleKey');
  if (data.args !== undefined && !isObj(data.args)) fail('args must be an object');
  if (!Array.isArray(data.blocks)) fail('blocks must be a list');
  for (const b of data.blocks) {
    if (!isObj(b)) fail('a block must be an object');
    if (b.type === 'text') key(b.textKey, 'text textKey');
    else if (b.type === 'pairs') {
      if (!Array.isArray(b.items)) fail('pairs need items');
      for (const it of b.items) {
        key(it.labelKey, 'labelKey');
        if (!(it.value === null || typeof it.value === 'string' || Number.isFinite(it.value))) fail('a pair value is a string, a number or null');
      }
    } else if (b.type === 'rows') {
      if (!Array.isArray(b.rows)) fail('rows need rows');
      for (const r of b.rows) {
        key(r.textKey, 'row textKey');
        if (!(Number.isSafeInteger(r.date) || /^\d{4}-\d{2}$/.test(r.ym ?? ''))) fail('a row needs a day number date or a ym');
      }
    } else if (b.type === 'releases') {
      if (!Array.isArray(b.ids) || !b.ids.every((x) => typeof x === 'string')) fail('releases need ids');
    } else fail(`unknown block type ${b.type}`);
  }
  canonicalJson(data);
}

function renderSection(render, section) {
  const d = section.data;
  return {
    id: section.id,
    area: section.area,
    title: render(d.titleKey, d.args ?? {}),
    blocks: d.blocks.map((b) => {
      if (b.type === 'text') return { type: 'text', text: render(b.textKey, b.args ?? {}) };
      if (b.type === 'pairs') return { type: 'pairs', items: b.items.map((it) => ({ label: render(it.labelKey, it.args ?? {}), value: it.value })) };
      if (b.type === 'rows') {
        return { type: 'rows', rows: b.rows.map((r) => ({ date: Number.isSafeInteger(r.date) ? toIso(r.date) : null, ym: r.ym ?? (Number.isSafeInteger(r.date) ? ym(r.date) : null), text: render(r.textKey, r.args ?? {}) })) };
      }
      return { type: 'releases', ids: b.ids };
    }),
  };
}

// ---------------- 週の行 ----------------

function weekRow(w) {
  return {
    weekIndex: w.weekIndex,
    startDate: toIso(w.startDate),
    endDate: toIso(w.endDate - 1), // 表示用: 週の最後の日（含む）
    partial: w.partial,
    subscribers: w.subscribersEnd, // S
    subscribersStart: w.subscribersStart,
    newSubscribers: w.newSubscribers, // G
    unsubscribers: w.unsubscribers, // U
    averageConcurrent: w.averageConcurrent, // C（配信なしは null）
    specialPeakConcurrent: w.specialPeakConcurrent,
    videoViews: w.videoViews,
    liveChatCount: w.liveChatCount,
    workCommentCount: w.workCommentCount,
    eventIds: w.eventIds ?? [],
  };
}

// 対象のうち、器にある公開物の最初の id。
function releaseOf(state, e) {
  for (const id of e.targetIds) {
    try {
      return findRelease(state, id).id;
    } catch {
      // 公開物でない対象は飛ばす
    }
  }
  return null;
}

function lines(render, list) {
  if (!Array.isArray(list)) return [];
  return list.filter((x) => isObj(x) && typeof x.textKey === 'string').map((x) => render(x.textKey, x.args ?? {}));
}

export const CORE_VIEWS = Object.freeze({
  header(state) {
    const persona = currentPersona(state);
    const channel = persona.channelId === null ? null : state.channels.find((c) => c.id === persona.channelId);
    const day = state.run.date;
    const shown = Math.min(day, state.run.endDate - 1);
    return {
      date: toIso(day),
      day,
      ym: ym(shown),
      weekIndex: state.week ? state.week.index : (state.weeks.length ? state.weeks[state.weeks.length - 1].weekIndex : 1),
      monthIndex: monthIndex(state.run.startDate, shown),
      daysElapsed: day - state.run.startDate,
      startDate: toIso(state.run.startDate),
      endDate: toIso(state.run.endDate),
      age: ageOn(state.setup.person.birthDay, day),
      status: state.run.status,
      persona: {
        id: persona.id,
        label: persona.label,
        status: persona.status,
        liveMode: persona.liveMode,
        format: persona.format,
        origin: persona.origin,
        debutDate: toIso(persona.debutDay),
        channelId: persona.channelId,
      },
      personaCount: state.personas.length,
      subscribers: channel ? channel.subscribers : null,
    };
  },
  // { channelId, label, openedDate, closedDate, rows }。fromIndex・toIndex は週の番号（両端を含む）。
  weeks(state, args = {}) {
    const channelId = args.channelId ?? defaultChannelId(state);
    const channel = state.channels.find((c) => c.id === channelId);
    if (!channel) throw new RangeError(`no such channel: ${channelId}`);
    const persona = state.personas.find((p) => p.id === channel.personaId);
    const from = argInt(args, 'fromIndex') ?? 1;
    const to = argInt(args, 'toIndex') ?? Infinity;
    return {
      channelId,
      label: persona ? persona.label : null,
      openedDate: toIso(channel.openedDate),
      closedDate: channel.closedDate === null ? null : toIso(channel.closedDate),
      rows: state.weeks.filter((w) => w.channelId === channelId && w.weekIndex >= from && w.weekIndex <= to).map(weekRow),
    };
  },
  currentWeek(state, args = {}) {
    const w = currentWeekView(state, args.channelId ?? defaultChannelId(state));
    return w ? weekRow({ ...w, eventIds: [] }) : null;
  },
  // 新しい順。beforeId より前・afterId より後に絞り、limit 件まで。
  events(state, args = {}, { render, lineEntry, voiceOf, every }) {
    const track = argOneOf(args, 'track', ['v', 'life']);
    const visibility = argOneOf(args, 'visibility', ['public', 'private']);
    const beforeId = argId(args, 'beforeId');
    const afterId = argId(args, 'afterId');
    const limit = argInt(args, 'limit');
    if (limit !== undefined && limit < 1) throw new RangeError('limit must be a positive integer');
    let list = state.events;
    if (track) list = list.filter((e) => e.track === track);
    if (visibility) list = list.filter((e) => e.visibility === visibility);
    if (beforeId) list = list.filter((e) => e.id < beforeId);
    if (afterId) list = list.filter((e) => e.id > afterId);
    const newestFirst = list.slice().reverse();
    const picked = limit ? newestFirst.slice(0, limit) : newestFirst;
    return picked.map((e) => ({
      id: e.id,
      date: toIso(e.date),
      day: e.date,
      weekIndex: e.weekIndex,
      category: e.category,
      track: e.track,
      visibility: e.visibility,
      area: e.area,
      defId: e.defId,
      text: render(e.textKey, e.args),
      releaseId: releaseOf(state, e),
      targetIds: e.targetIds,
      optionId: e.choice ? e.choice.optionId : null,
      optionText: e.choice && e.choice.textKey ? render(e.choice.textKey, e.choice.args) : null,
      // 決めた人と、おまかせの理由の文（OMAKASE D6）。選択の記録でなければ null と空。
      decidedBy: e.choice ? e.choice.by : null,
      because: e.choice && Array.isArray(e.choice.because) ? e.choice.because.map((b) => render(b.textKey, b.args)) : [],
      supportCard: e.args && e.args.supportCard === true,
      lineNo: Number.isSafeInteger(e.lineNo) ? e.lineNo : null,
      line: lineOf(state, e, { lineEntry, voiceOf, every }),
    }));
  },
  // 全部の名義（ERA D8）。作った順。
  personas(state, args, { render }) {
    return state.personas.map((p) => {
      const ended = p.history.find((h) => h.field === 'status' && h.to === 'ended');
      return {
        id: p.id,
        label: p.label,
        status: p.status,
        statusName: STATUS_NAMES[p.status] ?? p.status,
        channelId: p.channelId,
        origin: p.origin,
        originName: ORIGIN_NAMES[p.origin] ?? p.origin,
        predecessorId: p.predecessorId,
        createdDate: toIso(p.createdDay),
        debutDate: p.channelId === null ? null : toIso(p.debutDay),
        plannedDebutDate: toIso(p.debutDay),
        endedDate: ended ? toIso(ended.date) : null,
        format: p.format,
        liveMode: p.liveMode,
      };
    });
  },
  skills(state) {
    return { axes: SKILL_AXES, current: state.skills.current, debut: state.skills.atDebut };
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
  // 選択待ち: 題、状況、分かっていること（文の列）、選択肢（id、ラベル、分かっていること）、支援の案内の印。
  pending(state, args, { render, hasOmakase }) {
    const p = state.pending;
    if (!p) return null;
    const inst = p.instance;
    // おまかせが入っているのに止まった理由（OMAKASE D6）: 対象外、決めきれない、入れる前に来た選択。
    let note = null;
    if (state.omakase.on) note = !hasOmakase(p.choiceId) ? 'core.omakase.note.outside' : p.undecided === true ? 'core.omakase.note.undecided' : 'core.omakase.note.before';
    return {
      decisionId: p.decisionId,
      choiceId: p.choiceId,
      area: p.area,
      date: toIso(p.date),
      title: render(inst.textKey ?? `${p.area}.${p.choiceId}`, inst.args ?? {}),
      situation: inst.situation && typeof inst.situation.textKey === 'string' ? render(inst.situation.textKey, inst.situation.args ?? {}) : null,
      facts: lines(render, inst.facts),
      options: inst.options.map((o) => ({ id: o.id, label: render(o.textKey ?? `${p.area}.${p.choiceId}.${o.id}`, o.args ?? {}), facts: lines(render, o.facts) })),
      supportCard: inst.supportCard === true || (inst.args ?? {}).supportCard === true,
      omakaseNote: note ? render(note, {}) : null,
    };
  },
  // おまかせの状態（OMAKASE D6）: 入っているか、入れた日、おまかせで決めた数。
  omakase(state) {
    return {
      on: state.omakase.on,
      since: state.omakase.since === null ? null : toIso(state.omakase.since),
      decided: state.decisions.filter((d) => d.status === 'answered' && d.by === 'omakase').length,
    };
  },
  epilogue(state, args, { render }) {
    const e = state.epilogue;
    if (!e) return null;
    return {
      kind: e.kind,
      reason: e.reason,
      date: toIso(e.date),
      cards: (e.cards ?? []).map((c) => ({ id: c.id ?? null, when: c.when ?? null, text: c.textKey ? render(c.textKey, c.args ?? {}) : '' })),
    };
  },
  summary(state, args, { render }) {
    if (!state.summary) return null;
    return { sections: state.summary.sections.map((s) => renderSection(render, s)) };
  },
  meta(state) {
    return { runId: state.run.runId, versions: state.run.versions, end: state.run.end, stepCount: state.run.stepCount, link: state.setup.link ?? null, startYear: state.setup.person.startYear ?? null };
  },
});

// 既定のチャンネル: 今の名義のチャンネル。準備中でまだなければ、最後に開いたチャンネル。
function defaultChannelId(state) {
  const persona = currentPersona(state);
  if (persona.channelId !== null) return persona.channelId;
  return state.channels[state.channels.length - 1].id;
}

export function buildView(state, tables, paramSet, name, args, { voiceOf = null } = {}) {
  const render = makeRenderer(tables);
  const hasOmakase = (choiceId) => { const def = tables.choices.get(choiceId); return !!(def && def.omakase); };
  const helpers = { render, lineEntry: lineEntryFor(tables), voiceOf, every: paramSet.values.core.lines.catchphraseEvery, hasOmakase };
  if (Object.hasOwn(CORE_VIEWS, name)) return copy(CORE_VIEWS[name](state, args ?? {}, helpers));
  const view = tables.views.get(name);
  if (!view) throw new RangeError(`no such view: ${name}`);
  const out = view.build({
    state,
    params: paramSet.values[view.area] ?? {},
    args: args ?? {},
    displayRng: displayRngFor(state),
    text: render,
    voiceOf: (personaId) => (voiceOf ? voiceOf(personaId) : null),
  });
  return out === undefined ? null : copy(out);
}

export function viewNames(tables) {
  return [...Object.keys(CORE_VIEWS), ...tables.views.keys()];
}
