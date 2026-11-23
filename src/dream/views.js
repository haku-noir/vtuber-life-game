// 画面用の読取り（DREAM D15）。確定済みの状態だけを読み、文は日本語で返す。割合・確率は出さない（5.5）。

import { weekIndex } from '../core/calendar.js';
import { sliceOf } from './common.js';
import { ROLE_INTENTS, SETUP_TARGET_RULES, defOf, isEligibleOriginal } from './defs.js';
import { currentDream, currentPersonaOf, existingAchievement } from './dreams.js';
import {
  REASON_LABELS, ROLE_INTENT_LABELS, STATUS_LABELS, achievementText, dateLabel, formatCount, isoOf, ymLabel,
} from './text.js';

const KIND_LABELS = Object.freeze({
  'performance': '公演', credit: 'アニメの主題歌', subscribers: '登録者', song: 'オリジナル曲の再生', game: 'ゲーム化',
});

function openChannel(state) {
  const p = currentPersonaOf(state);
  if (!p || p.channelId === null || p.channelId === undefined) return null;
  const ch = state.channels.find((c) => c.id === p.channelId);
  return ch && ch.closedDate === null ? ch : null;
}

function eligibleSongs(state, d) {
  return d.songIds
    .map((id) => state.releases.find((r) => r.id === id))
    .filter((r) => r && isEligibleOriginal(state, r));
}

// 終わった後の今の夢の文（D3。ENDED_UNFULFILLED は保存せず、終わり方から決める）。
function statusTextOf(state, m) {
  const end = state.run.end;
  if (m.status === 'ACTIVE' && end) return end.reason === 'final_end' ? '活動の区切りの時点では届かなかった' : '引き続き目指している';
  return STATUS_LABELS[m.status];
}

function valueOf(state, d, def, m) {
  if (def.kind === 'subscribers') {
    const ch = state.channels.find((c) => c.id === m.target.channelId);
    return { label: 'チャンネルの登録者', current: ch ? ch.subscribers : null, target: def.threshold, unit: '人', note: null };
  }
  if (def.kind === 'song') {
    const songs = eligibleSongs(state, d).filter((r) => m.target.releaseId === null || r.id === m.target.releaseId);
    if (songs.length === 0) return { label: 'オリジナル曲の再生', current: null, target: def.threshold, unit: '回', note: 'まだ公開したオリジナル曲はない' };
    const best = songs.reduce((a, b) => (b.totals.views > a.totals.views ? b : a));
    const note = m.target.releaseId === null ? 'いちばん再生されたオリジナル曲' : `${isoOf(best.publishDate)}に公開した曲`;
    return { label: 'オリジナル曲の再生', current: best.totals.views, target: def.threshold, unit: '回', note };
  }
  return null;
}

function phaseTextOf(def) {
  if (def.kind === 'performance' || def.kind === 'credit' || def.kind === 'game') return '機会を待っている';
  return null;
}

export function cardView({ state, params }) {
  const d = sliceOf(state);
  if (!d) return null;
  const cur = currentDream(d);
  if (cur) {
    const def = defOf(params, cur.definitionId);
    return {
      state: cur.status === 'ACTIVE' ? 'active' : 'on_hold',
      dreamId: cur.id,
      title: def.label,
      role: def.kind === 'performance' ? ROLE_INTENT_LABELS[cur.role] : null,
      statusText: statusTextOf(state, cur),
      value: valueOf(state, d, def, cur),
      phaseText: phaseTextOf(def),
      declared: cur.visibility === 'public',
      setText: `${ymLabel(cur.setDay)}に決めた`,
      showNext: false,
    };
  }
  const day = state.run.date;
  const since = day - params.card.reachedShowWeeks * 7;
  let recent = null;
  for (const m of d.dreams) {
    if (m.status !== 'ACHIEVED') continue;
    const when = m.history[m.history.length - 1].day;
    if (when >= since && (!recent || when >= recent.when)) recent = { m, when };
  }
  if (recent) {
    const def = defOf(params, recent.m.definitionId);
    return {
      state: 'reached',
      dreamId: recent.m.id,
      title: def.label,
      role: def.kind === 'performance' ? ROLE_INTENT_LABELS[recent.m.role] : null,
      statusText: recent.m.alreadyReached ? `${ymLabel(recent.m.reachedDay)}にもう届いていた` : `${dateLabel(recent.m.reachedDay)}に届いた`,
      value: null,
      phaseText: null,
      declared: recent.m.visibility === 'public',
      setText: `${ymLabel(recent.m.setDay)}に決めた`,
      showNext: state.run.end === null,
    };
  }
  return {
    state: 'unset', dreamId: null, title: null, role: null, statusText: '今の活動を楽しんでいる',
    value: null, phaseText: null, declared: false, setText: null, showNext: false,
  };
}

// 仮の夢（候補の一覧で「もう届いているか」を見るため）。
function probe(def, { role, releaseId, channelId }) {
  const target = def.kind === 'subscribers' ? { kind: 'channel', channelId }
    : def.kind === 'song' ? { kind: 'song', releaseId } : { kind: def.kind };
  return { role: def.kind === 'performance' ? role : null, target };
}

function reachedOf(params, d, def, spec) {
  if (def.kind === 'subscribers' && spec.channelId === null) return null;
  const a = existingAchievement(params, d, def, probe(def, spec));
  return a ? { date: isoOf(a.date), ym: ymLabel(a.date) } : null;
}

export function catalogView({ state, params }) {
  const d = sliceOf(state);
  if (!d) return null;
  const ch = openChannel(state);
  const channelId = ch ? ch.id : null;
  const cur = currentDream(d);
  const songs = eligibleSongs(state, d);
  return {
    items: params.dreams.map((def) => {
      const roles = def.kind === 'performance'
        ? ROLE_INTENTS.map((r) => ({ id: r, label: ROLE_INTENT_LABELS[r], reached: reachedOf(params, d, def, { role: r }) }))
        : null;
      const targets = def.kind === 'song'
        ? [{ id: null, label: 'どのオリジナル曲でも', reached: reachedOf(params, d, def, { releaseId: null }) },
          ...songs.map((r) => ({ id: r.id, label: `${isoOf(r.publishDate)}に公開したオリジナル曲`, reached: reachedOf(params, d, def, { releaseId: r.id }) }))]
        : null;
      return {
        id: def.id,
        title: def.label,
        kind: def.kind,
        kindLabel: KIND_LABELS[def.kind],
        available: def.kind !== 'subscribers' || channelId !== null,
        roles,
        targets,
        reached: reachedOf(params, d, def, { role: 'solo', releaseId: null, channelId }),
        current: !!cur && cur.definitionId === def.id,
      };
    }),
  };
}

function historyRows(m) {
  return m.history.map((h) => ({ date: isoOf(h.day), text: REASON_LABELS[h.reason] ?? h.reason }));
}

function presentationItem(state, params, d, p, text) {
  const m = d.dreams.find((x) => x.id === p.dreamId);
  const def = defOf(params, m.definitionId);
  const ach = (ids) => ids.map((id) => d.achievements.find((a) => a.id === id)).filter(Boolean).map(achievementText);
  return {
    id: p.id,
    title: def.label,
    setText: `${ymLabel(m.setDay)}に決めた`,
    reachedDate: isoOf(p.date),
    reachedText: `${dateLabel(p.date)}に届いた`,
    achieved: ach(p.achievementIds),
    also: ach(p.alsoIds),
    recall: p.recallEventIds
      .map((id) => state.events.find((e) => e.id === id))
      .filter(Boolean)
      .map((e) => ({ date: isoOf(e.date), text: text(e.textKey, e.args) })),
  };
}

export function overviewView({ state, params, text }) {
  const d = sliceOf(state);
  if (!d) return null;
  const dreams = [...d.dreams].reverse().map((m) => {
    const def = defOf(params, m.definitionId);
    return {
      id: m.id,
      title: def.label,
      kindLabel: KIND_LABELS[def.kind],
      role: def.kind === 'performance' ? ROLE_INTENT_LABELS[m.role] : null,
      status: m.status,
      statusText: statusTextOf(state, m),
      current: m.id === d.currentId,
      setDate: isoOf(m.setDay),
      declared: m.visibility === 'public',
      laterReached: m.laterReachedDay === null ? null : isoOf(m.laterReachedDay),
      history: historyRows(m),
    };
  });
  return {
    card: cardView({ state, params }),
    dreams,
    achievements: [...d.achievements].reverse().map((a) => ({
      id: a.id,
      date: isoOf(a.date),
      text: achievementText(a),
      value: a.observedValue,
      valueText: a.observedValue === null ? null : formatCount(a.observedValue),
    })),
    presentations: [...d.presentations].reverse().map((p) => presentationItem(state, params, d, p, text)),
  };
}

export function presentationsView({ state, params, args, text }) {
  const d = sliceOf(state);
  if (!d) return null;
  const after = args.afterId;
  if (!(after === undefined || after === null || typeof after === 'string')) throw new RangeError('afterId must be a string');
  let list = d.presentations;
  if (typeof after === 'string') {
    const i = list.findIndex((p) => p.id === after);
    list = i < 0 ? list.filter((p) => p.id > after) : list.slice(i + 1);
  }
  return { items: list.map((p) => presentationItem(state, params, d, p, text)) };
}

export function reviewView({ state, params }) {
  const d = sliceOf(state);
  if (!d) return null;
  const pending = state.run.status === 'CHOICE' ? state.pending : null;
  const offered = !!pending && params.review.choiceIds.includes(pending.choiceId);
  const cur = currentDream(d);
  const options = [];
  if (offered) {
    options.push({ id: 'keep', label: '変えない', op: null });
    if (cur && cur.status === 'ACTIVE') options.push({ id: 'hold', label: 'いったん保留にする', op: 'dream.hold' });
    if (cur && cur.status === 'ON_HOLD') options.push({ id: 'resume', label: 'また目指す', op: 'dream.resume' });
    if (cur) options.push({ id: 'clear', label: '夢を決めずに、今の活動を楽しむ', op: 'dream.clear' });
    options.push({ id: 'set', label: cur ? 'ほかの夢を決める' : '夢を決める', op: 'dream.set' });
    if (cur && cur.target.kind === 'channel' && !cur.followNext && params.review.followChoiceIds.includes(pending.choiceId)) {
      options.push({ id: 'follow', label: '名義が替わったら、新しいチャンネルで目指す', op: 'dream.follow' });
    }
  }
  return {
    offered,
    choiceId: offered ? pending.choiceId : null,
    currentTitle: cur ? defOf(params, cur.definitionId).label : null,
    currentStatus: cur ? STATUS_LABELS[cur.status] : null,
    options,
  };
}

export function marksView({ state, params, args }) {
  const d = sliceOf(state);
  if (!d) return null;
  for (const k of ['fromIndex', 'toIndex']) {
    if (!(args[k] === undefined || Number.isSafeInteger(args[k]))) throw new RangeError(`${k} must be an integer`);
  }
  const from = args.fromIndex ?? 1;
  const to = args.toIndex ?? Number.MAX_SAFE_INTEGER;
  const start = state.run.startDate;
  const marks = [];
  const add = (day, kind, m) => {
    const w = weekIndex(start, Math.min(day, state.run.endDate - 1));
    if (w >= from && w <= to) marks.push({ weekIndex: w, date: isoOf(day), kind, title: defOf(params, m.definitionId).label });
  };
  for (const m of d.dreams) {
    add(m.setDay, 'set', m);
    if (m.declaredDay !== null) add(m.declaredDay, 'declared', m);
    if (m.reachedDay !== null && !m.alreadyReached) add(m.reachedDay, 'reached', m);
  }
  marks.sort((a, b) => a.weekIndex - b.weekIndex || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { marks };
}

// 開始の前の候補（setupView。ゲームを作る前に調整値だけから作る）。
export function candidatesSetupView({ params }) {
  return {
    items: params.dreams.map((def) => ({
      id: def.id,
      title: def.label,
      kind: def.kind,
      kindLabel: KIND_LABELS[def.kind],
      roles: def.kind === 'performance' ? ROLE_INTENTS.map((r) => ({ id: r, label: ROLE_INTENT_LABELS[r] })) : null,
      defaultRole: def.kind === 'performance' ? 'solo' : null,
      target: SETUP_TARGET_RULES[def.kind],
    })),
  };
}

