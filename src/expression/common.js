// 公開表現の領域の共通の補助（EXPRESSION D2）。読むのは核の器と記録だけで、ほかの領域の areas.<id> を読まない。

import { fromDay } from '../core/calendar.js';

export const AREA = 'expression';

export function sliceOf(state) {
  return state.areas[AREA];
}

export function round6(x) {
  return Math.round(x * 1e6) / 1e6;
}

export function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

// 暦月の通し番号（年×12＋月）。2つの日の暦月の差に使う。
export function monthNo(day) {
  const { y, m } = fromDay(day);
  return y * 12 + m;
}

export function monthsBetween(fromDay0, toDay0) {
  return monthNo(toDay0) - monthNo(fromDay0);
}

// 今の名義（核と同じ決め方: 終わっていない最後の名義。全部終わっていれば最後の名義）。
// 操作の check と読取りは凍結した写ししか持たないので、ここで求める。
export function currentPersonaOf(state) {
  for (let i = state.personas.length - 1; i >= 0; i -= 1) {
    if (state.personas[i].status !== 'ended') return state.personas[i];
  }
  return state.personas[state.personas.length - 1];
}

export function personaById(state, id) {
  return state.personas.find((p) => p.id === id) ?? null;
}

function channelById(state, id) {
  return state.channels.find((c) => c.id === id) ?? null;
}

// その日にチャンネルが開いていた名義（なければ null）。
export function personaAt(state, day) {
  for (let i = state.channels.length - 1; i >= 0; i -= 1) {
    const c = state.channels[i];
    if (c.openedDate <= day && (c.closedDate === null || c.closedDate > day)) return c.personaId;
  }
  return null;
}

export function personaOfChannel(state, channelId) {
  const c = channelById(state, channelId);
  return c ? c.personaId : null;
}

// 記録の場面の名義: 対象が公開物ならそのチャンネルの名義、チャンネルならその名義。なければ発言の名義、記録の日に開いていたチャンネルの名義。
export function personaOfRecord(state, e) {
  for (const id of e.targetIds ?? []) {
    const r = state.releases.find((x) => x.id === id);
    if (r) return personaOfChannel(state, r.channelId);
    const c = channelById(state, id);
    if (c) return c.personaId;
    if (personaById(state, id)) return id;
  }
  if (typeof e.lineBy === 'string') return e.lineBy;
  return personaAt(state, e.date);
}

// 名義のチャンネルの登録者（チャンネルがなければ0）。
export function subscribersOf(state, personaId) {
  const p = personaById(state, personaId);
  if (!p || !p.channelId) return 0;
  const c = channelById(state, p.channelId);
  return c ? c.subscribers : 0;
}

// 名義の今の見せ方（履歴の最後の行）。
export function currentStyle(entry) {
  return entry.styles[entry.styles.length - 1];
}

// 公開表現の記録（領域 expression）のうち、その名義の公開の記録。
export function publicRecordsOf(state, personaId) {
  return state.events.filter((e) => e.area === AREA && e.visibility === 'public' && e.args && e.args.personaId === personaId);
}
