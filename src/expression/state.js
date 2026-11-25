// 公開表現の領域の状態 state.areas.expression（EXPRESSION D2、D4、D8、D10）と、名義ごとの欄の作り方・検査。
//
// { acting: { exp, lastYm }, personas: { <名義id>: 名義の欄 }, suggestedSince, pending（次の月初に反映する見直しの並び）, topic, scan }
// 名義の欄: styles（見せ方の履歴。最後が今の見せ方）、s（安定）、strain（負担）、settled（越えた馴染みの段階）、
// strainDay（前の EV89 の日）、months（今の見せ方で公開の記録のあった月の数）、kinds（種類ごとの前の暦月の番号）、
// monthKey・monthCount（その暦月の公開の表現の数）、takeMonth（前の撮り直しの暦月の番号）、rediscoveryMonth（前に再発見を場面にした暦月の番号）、
// impression（D8）、announce（後継の名義の見せ方の記録を残すか）。

import { AREA, currentStyle, round6 } from './common.js';
import { emptyImpression } from './impression.js';
import { gapOf, isNatural, startStability, validStyle } from './styles.js';

export function newEntry({ style, day, origin, disposition, exp, params, announce = false }) {
  const s = isNatural(style) ? 1 : round6(startStability(gapOf(style, disposition, params), exp, params));
  return {
    styles: [{ day, primary: style.primary, secondary: style.secondary ?? null, blend: !!style.blend, origin, mode: null, decidedBy: null }],
    s,
    strain: 0,
    settled: [],
    strainDay: null,
    months: 0,
    kinds: {},
    monthKey: null,
    monthCount: 0,
    takeMonth: null,
    rediscoveryMonth: null,
    impression: emptyImpression(),
    announce,
  };
}

export function initSlice(ctx) {
  const setup = ctx.state.setup;
  const persona = ctx.persona.current();
  const style = setup.runSetup.personaStyle;
  return {
    acting: { exp: 0, lastYm: null },
    personas: {
      [persona.id]: newEntry({ style, day: ctx.date, origin: 'initial', disposition: setup.person.coreDisposition, exp: 0, params: ctx.params }),
    },
    suggestedSince: null,
    pending: [],
    topic: null,
    topicDay: null,
    lastTopicDay: null,
    scan: { lastId: null, weeks: 0, decisions: 0 },
  };
}

// 後継の名義の欄（D10）: 見直しがなければ、前の名義の今の見せ方を引き継ぐ。経験は人物ごとに続く。印象は空で始める（D8）。
export function ensureEntries(ctx, x) {
  for (const p of ctx.state.personas) {
    if (x.personas[p.id]) continue;
    const before = p.predecessorId ? x.personas[p.predecessorId] : null;
    const prev = before ? currentStyle(before) : ctx.state.setup.runSetup.personaStyle;
    x.personas[p.id] = newEntry({
      style: { primary: prev.primary, secondary: prev.secondary ?? null, blend: !!prev.blend },
      day: ctx.date,
      origin: 'successor',
      disposition: ctx.state.setup.person.coreDisposition,
      exp: x.acting.exp,
      params: ctx.params,
      announce: true,
    });
  }
}

const isNum01 = (v) => Number.isFinite(v) && v >= 0 && v <= 1;
const isIntOrNull = (v) => v === null || Number.isSafeInteger(v);

export function validateSlice(state, params) {
  const x = state.areas[AREA];
  const problems = [];
  if (!x || typeof x !== 'object') return ['expression slice is missing'];
  if (!x.acting || !isNum01(x.acting.exp)) problems.push('acting.exp must be in [0, 1]');
  if (!isIntOrNull(x.suggestedSince)) problems.push('suggestedSince must be a day or null');
  if (!isIntOrNull(x.lastTopicDay)) problems.push('lastTopicDay must be a day or null');
  if (!isIntOrNull(x.topicDay)) problems.push('topicDay must be a day or null');
  if (!x.scan || !['weeks', 'decisions'].every((k) => Number.isSafeInteger(x.scan[k]) && x.scan[k] >= 0) || !(x.scan.lastId === null || typeof x.scan.lastId === 'string')) problems.push('scan pointers are invalid');
  const ids = new Set(state.personas.map((p) => p.id));
  for (const [id, entry] of Object.entries(x.personas ?? {})) {
    if (!ids.has(id)) problems.push(`entry ${id} has no persona`);
    if (!Array.isArray(entry.styles) || entry.styles.length === 0) {
      problems.push(`entry ${id} has no style history`);
      continue;
    }
    for (const st of entry.styles) if (!validStyle(st, params) || (st.blend && st.primary === 'natural')) problems.push(`entry ${id} has an invalid style`);
    if (!isNum01(entry.s)) problems.push(`entry ${id} stability must be in [0, 1]`);
    if (!(Number.isFinite(entry.strain) && entry.strain >= 0)) problems.push(`entry ${id} strain must be non-negative`);
    if (!Number.isSafeInteger(entry.months) || entry.months < 0) problems.push(`entry ${id} months must be a count`);
    if (!entry.impression || typeof entry.impression.tags !== 'object' || !Array.isArray(entry.impression.nicknames)) problems.push(`entry ${id} impression is invalid`);
    if (entry.impression && entry.impression.nicknames.length > params.nickname.max) problems.push(`entry ${id} has too many nicknames`);
  }
  if (!Array.isArray(x.pending)) problems.push('pending reviews must be a list');
  else {
    for (const p of x.pending) {
      if (!p || typeof p.decisionId !== 'string' || !['keep', 'blend', 'natural', 'restyle'].includes(p.mode) || !['player', 'omakase'].includes(p.by)) problems.push('pending review is invalid');
    }
  }
  return problems;
}
