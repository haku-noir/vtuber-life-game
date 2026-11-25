// 画面用の読取り（ACTIVITY D14。UI.md D3、D5〜D7）。確定済みの状態だけを読み、写しにできる値だけを返す。
// 表示用の乱数は activity.comments だけが使う（ARCHITECTURE D8）。

import { toIso } from '../core/calendar.js';
import { SKILL_AXES, SALES_SOURCES, SUB_SOURCES, VIEW_SOURCES, emptySales } from './common.js';
import { themeLabel } from './formats.js';
import { fatigueFactor } from './period.js';
import { topEntries } from './steps.js';
import { releaseComments, releaseSituation, streamComments } from './comments.js';
import {
  axisLabel, axisNote, distanceLabel, formatLabel, kindLabel, liveModeLabel, paceLabel, render, sourceLabel, streamKindLabel, workTitle,
} from './text.js';

function act(state) {
  return state.areas.activity;
}

function intArg(args, name, { min, max, fallback }) {
  const v = args[name];
  if (v === undefined) return fallback;
  if (!Number.isSafeInteger(v) || v < min || v > max) throw new RangeError(`activity view: ${name} must be an integer ${min}..${max}`);
  return v;
}

// 作品ごとの話題化の時期（バズ・再発見の出来事から）。
function topicsIndex(state) {
  const map = new Map();
  for (const e of state.events) {
    if (e.area !== 'activity' || (e.textKey !== 'activity.buzz' && e.textKey !== 'activity.rediscovery')) continue;
    const id = e.targetIds[0];
    const type = e.textKey === 'activity.buzz' ? 'buzz' : e.args.old ? 'rediscovery' : 'late';
    const list = map.get(id) ?? [];
    list.push({ type, date: toIso(e.date), eventId: e.id });
    map.set(id, list);
  }
  return map;
}

function workCard(params, state, w, topics) {
  const label = themeLabel(params, w.kind, w.theme);
  const situation = releaseSituation(params, w, state.run.date);
  // 販売本数は再生と別の値（有料の音声作品だけ。ほかは null。DREAM D13、AT63）。source は取り込んだ公開物を作った領域。
  return {
    id: w.id,
    channelId: w.ch,
    kind: w.kind,
    kindLabel: kindLabel(w.kind),
    theme: w.theme,
    themeLabel: label,
    no: w.no,
    title: workTitle({ kind: w.kind, themeLabel: label, no: w.no, title: w.title }),
    status: 'published',
    progress: null,
    publishDate: toIso(w.pub),
    sold: w.sale ? w.sale.sold : null,
    source: w.src,
    viewsThisWeek: w.wk,
    viewsLastWeek: w.lw,
    views: Math.floor(w.vx),
    comments: Math.floor(w.vx * params.audience.commentRate),
    subscribersGained: w.subs,
    topics: topics.get(w.id) ?? [],
    trending: situation === 'buzz' || situation === 'rediscovery',
    // コラボ作品の相手の名前（CONTENT D3）。コラボでなければ null。
    withPeer: w.with ? (state.areas.activity.peers.find((p) => p.id === w.with) ?? { label: null }).label : null,
  };
}

function productionCard(params, a) {
  const cur = a.production.current;
  const label = themeLabel(params, cur.kind, cur.theme);
  return {
    id: cur.releaseId,
    channelId: a.channelId,
    kind: cur.kind,
    kindLabel: kindLabel(cur.kind),
    theme: cur.theme,
    themeLabel: label,
    no: cur.no,
    title: workTitle({ kind: cur.kind, themeLabel: label, no: cur.no }),
    status: 'in_production',
    progress: Math.min(1, cur.hoursDone / cur.hoursNeeded),
    publishDate: null,
    sold: cur.kind === 'voice_product' ? 0 : null,
    source: null,
    viewsThisWeek: 0,
    viewsLastWeek: 0,
    views: 0,
    comments: 0,
    subscribersGained: 0,
    topics: [],
    trending: false,
  };
}

// activity.works: 作品カード（名義のチャンネルごと。既定は今のチャンネル。ERA D8）。
// recent は制作中の1件を先頭に新しい順、top は再生の多い順（公開済みだけ）。
function works({ state, params, args }) {
  const a = act(state);
  const sort = args.sort ?? 'recent';
  if (!['recent', 'top'].includes(sort)) throw new RangeError('activity.works: sort must be recent or top');
  const limit = intArg(args, 'limit', { min: 1, max: 50, fallback: 12 });
  const offset = intArg(args, 'offset', { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 });
  const channelId = args.channelId ?? a.channelId;
  if (args.channelId !== undefined && !state.channels.some((c) => c.id === args.channelId)) throw new RangeError(`activity.works: no such channel ${args.channelId}`);
  const topics = topicsIndex(state);
  const own = a.works.filter((w) => w.ch === channelId);
  let list;
  if (sort === 'recent') {
    list = own.reverse();
  } else {
    list = own.sort((x, y) => (y.vx - x.vx) || (x.id < y.id ? -1 : 1));
  }
  const lead = sort === 'recent' && a.production.current && channelId === a.channelId ? 1 : 0;
  const total = list.length + lead;
  const items = [];
  for (let i = offset; i < Math.min(total, offset + limit); i += 1) {
    items.push(i < lead ? productionCard(params, a) : workCard(params, state, list[i - lead], topics));
  }
  return { sort, channelId, total, offset, limit, items };
}

// activity.work: 1件の詳細。
function work({ state, params, args }) {
  const a = act(state);
  const id = args.id;
  const cur = a.production.current;
  if (cur && cur.releaseId === id) return { ...productionCard(params, a), costYen: cur.costYen };
  const w = a.works.find((x) => x.id === id);
  if (!w) throw new RangeError(`activity.work: no such work ${id}`);
  const release = state.releases.find((r) => r.id === id);
  return { ...workCard(params, state, w, topicsIndex(state)), costYen: release ? release.costYen : 0, publishEventId: w.eventId };
}

function streamItem(s, index) {
  return {
    index,
    date: toIso(s.day),
    kind: s.kind,
    kindLabel: streamKindLabel(s.kind),
    minutes: s.minutes,
    average: Math.round(s.average * 10) / 10,
    peak: s.peak,
    chat: s.chat,
  };
}

// activity.streams: 直近の配信（新しい順。index 0 が最新）。
function streams({ state }) {
  const st = act(state).streams;
  const recent = st.recent;
  const items = [];
  for (let i = recent.length - 1; i >= 0; i -= 1) items.push(streamItem(recent[i], recent.length - 1 - i));
  return { count: st.count, totalMinutes: st.minutes, items, note: st.count === 0 ? '配信なし' : null };
}

// activity.comments: 代表コメント（配信コメントと作品コメントを分ける）。
// 公開物の名義: 作品はチャンネルの名義、配信はその日までにデビューした最後の名義（CHARACTER D4）。
function personaOfChannel(state, channelId) {
  const ch = state.channels.find((c) => c.id === channelId);
  return ch ? ch.personaId : null;
}

function personaOn(state, day) {
  const debuted = state.personas.filter((p) => Number.isSafeInteger(p.debutDay) && p.debutDay <= day);
  return (debuted[debuted.length - 1] ?? state.personas[0]).id;
}

// 名義にその日より前に定着した呼び名（公開表現の記録 expression.nickname の語。EXPRESSION D9、AT82）。
function nicknamesBefore(state, personaId, day) {
  if (!personaId) return [];
  const out = [];
  for (const e of state.events) {
    if (e.date < day && e.area === 'expression' && e.textKey === 'expression.nickname' && e.visibility === 'public' && e.args && e.args.personaId === personaId && typeof e.args.word === 'string' && !out.includes(e.args.word)) out.push(e.args.word);
  }
  return out;
}

function comments({ state, params, args, displayRng, voiceOf }) {
  const a = act(state);
  if (args.target === 'stream') {
    const recent = a.streams.recent;
    const index = intArg(args, 'index', { min: 0, max: Number.MAX_SAFE_INTEGER, fallback: 0 });
    if (recent.length === 0) return { label: '配信コメント', total: 0, shown: [], more: 0 };
    if (index >= recent.length) throw new RangeError(`activity.comments: no stream at index ${index}`);
    const session = recent[recent.length - 1 - index];
    const pid = personaOn(state, session.day);
    return streamComments({ params, displayRng }, session, a.streams.count - index, voiceOf ? voiceOf(pid) : null, nicknamesBefore(state, pid, session.day));
  }
  if (args.target === 'release') {
    const cur = a.production.current;
    if (cur && cur.releaseId === args.id) return { label: '作品コメント', total: 0, shown: [], more: 0 };
    const w = a.works.find((x) => x.id === args.id);
    if (!w) throw new RangeError(`activity.comments: no such work ${args.id}`);
    const pid = personaOfChannel(state, w.ch);
    return releaseComments({ params, displayRng }, w, themeLabel(params, w.kind, w.theme), state.run.date, voiceOf && pid ? voiceOf(pid) : null, nicknamesBefore(state, pid, state.run.date));
  }
  throw new RangeError('activity.comments: target must be stream or release');
}

// activity.load: 疲労と段階の名前、ペース（技術のレーダーとは別。8.1、9.4）。
function load({ state, params }) {
  const a = act(state);
  const c = params.choices.formatReview;
  const fatigue = Math.round(a.fatigue);
  const stage = a.fatigue < c.calmRecoverFatigue ? '余裕あり' : a.fatigue < c.fatigueHigh ? '疲れ気味' : '限界に近い';
  return { fatigue, max: params.time.fatigueLimit, stage, pace: a.policy.pace, paceLabel: paceLabel(a.policy.pace), factor: Math.round(fatigueFactor(params, a.fatigue) * 100) / 100 };
}

// activity.money: 月ごとの売上（収入源別）・本人受取・活動費・活動利益（9.2）。
function money({ state, args }) {
  const months = [];
  for (const name of Object.keys(state.ledger.months).sort()) {
    if (args.ym !== undefined && name !== args.ym) continue;
    const row = { ym: name, sales: emptySales(), receipts: emptySales(), costs: { production: 0, lesson: 0, equipment: 0 }, profit: 0 };
    let any = false;
    for (const e of state.ledger.months[name].entries) {
      if (e.area !== 'activity') continue;
      any = true;
      if (e.kind === 'sales' && SALES_SOURCES.includes(e.category)) row.sales[e.category] += e.amountYen;
      if (e.kind === 'receipt' && SALES_SOURCES.includes(e.category)) row.receipts[e.category] += e.amountYen;
      if (e.kind === 'activityCost') row.costs[e.category] = (row.costs[e.category] ?? 0) + (e.paidYen ?? e.amountYen);
    }
    const receipts = SALES_SOURCES.reduce((x, src) => x + row.receipts[src], 0);
    const costs = Object.values(row.costs).reduce((x, y) => x + y, 0);
    row.profit = receipts - costs;
    if (any || args.ym !== undefined) months.push(row);
  }
  const sum = (f) => months.reduce((x, m) => x + f(m), 0);
  const totals = {
    sales: sum((m) => SALES_SOURCES.reduce((x, src) => x + m.sales[src], 0)),
    receipts: sum((m) => SALES_SOURCES.reduce((x, src) => x + m.receipts[src], 0)),
    costs: sum((m) => Object.values(m.costs).reduce((x, y) => x + y, 0)),
  };
  totals.profit = totals.receipts - totals.costs;
  return { months, totals };
}

function attributionRows(state, params, list) {
  const byId = new Map(act(state).works.map((w) => [w.id, w]));
  return list.map((e) => {
    const w = e.releaseId ? byId.get(e.releaseId) : null;
    return {
      source: e.source,
      sourceLabel: sourceLabel(e.source),
      releaseId: e.releaseId,
      workTitle: w ? workTitle({ kind: w.kind, themeLabel: themeLabel(params, w.kind, w.theme), no: w.no, title: w.title }) : null,
      eventId: e.eventId,
      effect: e.effect,
      amount: e.amount,
    };
  });
}

// activity.attribution: 週の推定寄与（6.5）。進行中の週は確定した期間の分。
function attribution({ state, params, args }) {
  const a = act(state);
  const k = args.weekIndex;
  if (!Number.isSafeInteger(k) || k < 1) throw new RangeError('activity.attribution: weekIndex must be a positive integer');
  let data = null;
  let partial = false;
  const week = state.weeks.find((w) => w.weekIndex === k && w.channelId === a.channelId);
  if (week) data = week.attribution;
  else if (state.week && state.week.index === k) {
    const limit = params.limits.attributionEntries;
    const subs = topEntries(a.week.subs, limit, SUB_SOURCES);
    const views = topEntries(a.week.views, limit, VIEW_SOURCES);
    data = { subscribers: subs.kept, otherSubscribers: subs.other, views: views.kept, otherViews: views.other };
    partial = true;
  } else throw new RangeError(`activity.attribution: no week ${k}`);
  if (!data) return { weekIndex: k, partial, note: 'ゲーム内の推定寄与', subscribers: [], otherSubscribers: 0, views: [], otherViews: 0 };
  return {
    weekIndex: k,
    partial,
    note: 'ゲーム内の推定寄与',
    subscribers: attributionRows(state, params, data.subscribers),
    otherSubscribers: data.otherSubscribers,
    views: attributionRows(state, params, data.views),
    otherViews: data.otherViews,
  };
}

// activity.policy: 活動の形、配信、距離感、ボイトレ、ペースと、変更の履歴。
function policy({ state }) {
  const a = act(state);
  const persona = state.personas.find((p) => p.id === a.personaId);
  const history = [];
  for (const h of persona.history) {
    if (h.field !== 'format' && h.field !== 'liveMode') continue;
    history.push({ day: h.date, text: render(`activity.history.${h.field}`, { from: h.from, to: h.to }) });
  }
  for (const h of a.history) {
    if (h.kind === 'pace') history.push({ day: h.day, text: render('activity.history.pace', { from: h.from, to: h.to }) });
  }
  history.sort((x, y) => x.day - y.day);
  return {
    format: persona.format,
    formatLabel: formatLabel(persona.format),
    liveMode: persona.liveMode,
    liveModeLabel: liveModeLabel(persona.liveMode),
    distance: a.policy.distance,
    distanceLabel: distanceLabel(a.policy.distance),
    voiceTraining: a.policy.voiceTraining,
    pace: a.policy.pace,
    paceLabel: paceLabel(a.policy.pace),
    history: history.map((h) => ({ date: toIso(h.day), text: h.text })),
  };
}

// activity.skillNotes: レーダーの8軸の名前、主に反映する経験、この人生で積んだ経験の時間（値は核の skills）。
function skillNotes({ state }) {
  const hours = act(state).totals.axisHours;
  return { axes: SKILL_AXES.map((axis) => ({ axis, label: axisLabel(axis), note: axisNote(axis), hours: Math.round(hours[axis]) })) };
}

export const VIEWS = Object.freeze({
  'activity.works': works,
  'activity.work': work,
  'activity.streams': streams,
  'activity.comments': comments,
  'activity.load': load,
  'activity.money': money,
  'activity.attribution': attribution,
  'activity.policy': policy,
  'activity.skillNotes': skillNotes,
});
