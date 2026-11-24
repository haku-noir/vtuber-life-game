// 企画の共通の記録 ProjectRecord と状態の移り方（DREAM D8、D10）。期間ごとの処理: 期間の進行の番号15で、
// その期間に入る日の節目（告知・開催・公開・選考・延期・中止・記録の動画）を日付の順に処理し、時間の求めを書く。
// 結果の反映の番号31で活動が回した時間を企画に配り、月末の番号30でゲームの販売を記入する。

import { addMonths, monthIndex, ym as ymOf } from '../core/calendar.js';
import { exp } from '../core/detmath.js';
import { nextDreamId, sliceOf } from './common.js';
import { liveStep } from './live.js';
import { animeStep, gameStep, songStep, voiceStep } from './media.js';

export const PROJECT_KINDS = Object.freeze(['live', 'song', 'anime', 'voice', 'game']);
export const PROJECT_STATUSES = Object.freeze(['proposed', 'declined', 'approved', 'in_progress', 'scheduled', 'postponed', 'completed', 'cancelled']);
// 準備・制作・予定の中の状態（時間を求め、日の節目を処理する）。
export const OPEN_STATUSES = Object.freeze(['approved', 'in_progress', 'scheduled', 'postponed']);

export function projectById(d, id) {
  return d.projects.find((p) => p.id === id) ?? null;
}

// 状態を移し、前の状態と履歴を残す（D8）。
export function moveProject(p, day, to, reason) {
  p.history.push({ day, from: p.status, to, reason });
  p.prevStatus = p.status;
  p.status = to;
}

// 新しい企画（提案の状態）。terms は提案の時に固定した条件。
export function newProject(ctx, d, kind, { day, terms, guest = false }) {
  if (d.projects.length >= ctx.params.limits.projects) return null;
  const cur = d.currentId === null ? null : d.dreams.find((m) => m.id === d.currentId);
  const p = {
    id: nextDreamId(d, 'project'),
    kind,
    guest,
    status: 'proposed',
    prevStatus: null,
    history: [{ day, from: null, to: 'proposed', reason: guest ? 'guest' : 'offer' }],
    offeredDay: day,
    decisionId: null,
    option: null,
    dreamId: cur && cur.status === 'ACTIVE' ? cur.id : null,
    personaId: ctx.persona.current().id,
    terms,
    reserveKey: null,
    budgetYen: 0,
    spentYen: 0,
    receivedYen: 0,
    weeklyHours: 0,
    weights: {},
    hoursNeeded: 0,
    hoursDone: 0,
    startDay: null,
    checkDay: null,
    announceDay: null,
    dueDay: null,
    videoDay: null,
    postponed: 0,
    risk: { postpone: false, cancel: false, delayMonths: 0, used: false },
    eventIds: [],
    resultIds: [],
  };
  d.projects.push(p);
  return p;
}

export function readiness(p) {
  return p.hoursNeeded > 0 ? Math.min(1, p.hoursDone / p.hoursNeeded) : 1;
}

// 今の名義と、その名義の開いているチャンネル（なければ null）。
export function personaNow(ctx) {
  const persona = ctx.persona.current();
  let channel = null;
  if (persona.channelId !== null && persona.channelId !== undefined) {
    const ch = ctx.channel.get(persona.channelId);
    if (ch.closedDate === null) channel = ch;
  }
  return { persona, channel, active: persona.status === 'active' && channel !== null };
}

// 承認した企画の準備・制作の時間の計画（週の時間 × 週の数）。
export function planHours(p, weeklyHours, weights, startDay, endDay) {
  p.weeklyHours = weeklyHours;
  p.weights = { ...weights };
  p.hoursNeeded = Math.round(weeklyHours * Math.max(0, endDay - startDay) / 7 * 100) / 100;
}

// 自分が費用を負う企画の確保（承認のとき。D10）。確保できなければ false。
export function reserveFor(ctx, p, amountYen) {
  if (amountYen <= 0) return true;
  const key = p.id;
  if (!ctx.ledger.reserve({ key, amountYen })) return false;
  p.reserveKey = key;
  p.budgetYen = amountYen;
  return true;
}

// 開催・公開の日に確保から払う。
export function payReserved(ctx, p, category, day) {
  if (p.reserveKey === null) return;
  const amountYen = p.budgetYen;
  ctx.ledger.payFromReserve({ key: p.reserveKey, txId: ctx.ledger.txId(category, p.id), kind: 'activityCost', category, amountYen, date: day });
  p.spentYen += amountYen;
  p.reserveKey = null;
}

// 中止のとき: それまでに使った分（cancelSpendShare × 予算。予算が上限）だけを払い、残りの確保をやめる（D10、AT68）。
export function settleCancel(ctx, p, category, day) {
  if (p.reserveKey === null) return;
  const spend = Math.min(p.budgetYen, Math.floor(p.budgetYen * ctx.params.live.cancelSpendShare));
  if (spend > 0) {
    ctx.ledger.payFromReserve({ key: p.reserveKey, txId: ctx.ledger.txId(category, p.id), kind: 'activityCost', category, amountYen: spend, date: day });
    p.spentYen += spend;
  } else ctx.ledger.release(p.reserveKey);
  p.reserveKey = null;
}

// 本人受取（出演料・謝礼・許諾料・分配）。
export function receive(ctx, p, category, amountYen, day, ...keys) {
  if (amountYen <= 0) return;
  ctx.ledger.receive({ txId: ctx.ledger.txId(category, p.id, ...keys), kind: 'receipt', category, amountYen, date: day });
  p.receivedYen += amountYen;
}

// 企画の出来事（既定は VTuberとしての公開の出来事）。企画の出来事の id を覚え、回想に使う（D7）。
export function projectEvent(ctx, p, textKey, args, { day, visibility = 'public', track = 'v', category = 'daily', targetIds = [] } = {}) {
  const id = ctx.events.record({ category, track, visibility, textKey, args: { kind: p.kind, ...args }, targetIds: [p.id, ...targetIds], date: day });
  if (visibility === 'public') p.eventIds.push(id);
  return id;
}

// 延期（一度だけ）か中止（二度目）。日は postponeMonths の範囲で決める（キー project|<id>|postpone|<回数>）。
export function postponeOrCancel(ctx, p, day, reason, cancelFn) {
  if (p.postponed >= 1) {
    cancelFn(reason);
    return;
  }
  const [lo, hi] = ctx.params.live.risk.postponeMonths;
  const months = lo + Math.floor(ctx.rng.uniform('project', p.id, 'postpone', p.postponed) * (hi - lo + 1));
  p.postponed += 1;
  p.dueDay = addMonths(p.dueDay, months);
  if (p.announceDay !== null && p.announceDay > day) p.announceDay = null;
  moveProject(p, day, 'postponed', reason);
}

// 期間の進行（番号15）: 重大選択に出せなかった提案を取り消し、日の節目を処理し、時間の求めを書く。
export function runProjects(ctx) {
  const d = sliceOf(ctx.state);
  const from = ctx.from;
  const to = ctx.to;
  dropUnpresented(ctx, d);
  // 全部の企画の節目を日の順に（同じ日は企画の id の順）。1回の呼出しで1つ進め、進まなくなった企画は外す。
  const STEPS = { live: liveStep, song: songStep, anime: animeStep, voice: voiceStep, game: gameStep };
  const idle = new Set();
  for (let guard = 0; guard < 10 * d.projects.length + 10; guard += 1) {
    let best = null;
    let bestDay = Infinity;
    for (const p of d.projects) {
      if (idle.has(p.id)) continue;
      const day = nextStepDay(p, from, to);
      if (day !== null && day < bestDay) {
        best = p;
        bestDay = day;
      }
    }
    if (!best) break;
    if (!STEPS[best.kind](ctx, d, best, from, to)) idle.add(best.id);
  }
  writeDemand(ctx, d, from, to);
}

// 企画の次の節目の日（期間 [from, to) に入るものの最小。なければ null）。オリジナル曲の告知の判断は期間の始め。
function nextStepDay(p, from, to) {
  if (!OPEN_STATUSES.includes(p.status) && !(p.status === 'completed' && p.videoDay !== null)) return null;
  const days = [p.checkDay, p.announceDay, p.dueDay, p.videoDay].filter((x) => x !== null && x >= from && x < to);
  if (p.kind === 'song' && p.status === 'in_progress' && p.announceDay === null) days.push(from);
  return days.length > 0 ? Math.min(...days) : null;
}

// 予定にした重大選択が、出る前に取り消された（月の上限・条件の不成立・観察の終わり）企画は not_presented（D8）。
function dropUnpresented(ctx, d) {
  const state = ctx.state;
  for (const p of d.projects) {
    if (p.status !== 'proposed' || p.guest) continue;
    const scheduled = state.schedule.some((item) => item.payload && item.payload.projectId === p.id);
    const pending = state.pending && state.pending.payload && state.pending.payload.projectId === p.id;
    if (!scheduled && !pending) moveProject(p, ctx.from, 'cancelled', 'not_presented');
  }
}

// 時間の求め（D10）: 名義が活動中のときだけ、準備・制作中で時間の残る企画が週の時間 × 日数 ÷ 7 を求める。
function writeDemand(ctx, d, from, to) {
  if (!personaNow(ctx).active) return;
  const items = [];
  let hours = 0;
  for (const p of d.projects) {
    if (!OPEN_STATUSES.includes(p.status) || p.weeklyHours <= 0 || p.hoursDone >= p.hoursNeeded) continue;
    const h = Math.min(p.hoursNeeded - p.hoursDone, (p.weeklyHours * (to - from)) / 7);
    if (h <= 0) continue;
    items.push({ projectId: p.id, hours: h, weights: { ...p.weights } });
    hours += h;
  }
  if (items.length > 0) ctx.period.projectDemand = { hours, items };
}

// 結果の反映（番号31）: 活動が回した時間を、求めた比で企画に配る。
export function takeHours(ctx) {
  const demand = ctx.period.projectDemand;
  const slot = ctx.period.activityHours;
  if (!demand || !slot || !(slot.project > 0)) return;
  const d = sliceOf(ctx.state);
  for (const item of demand.items) {
    const p = projectById(d, item.projectId);
    if (!p) continue;
    p.hoursDone = Math.round((p.hoursDone + (slot.project * item.hours) / demand.hours) * 1e6) / 1e6;
  }
}

// 月末（番号30）: 公開したゲームの販売本数と分配の受取を、公開の月から game.royaltyMonths か月記入する（D12）。
export function settleGames(ctx) {
  const d = sliceOf(ctx.state);
  const G = ctx.params.game;
  const day = ctx.date;
  const month = ymOf(day);
  for (const g of d.games) {
    // 企画が作ったゲームの記録だけが販売を持つ（試験で直接作った記録は持たない）。
    if (!Array.isArray(g.sales) || g.day > day || g.sales.length >= G.royaltyMonths || g.sales.some((s) => s.ym === month)) continue;
    const m = monthIndex(g.day, day) - 1;
    const units = Math.floor(G.salesPerSubscriber * g.subscribersAtRelease * exp(-m / G.salesDecayMonths) * g.variation);
    const yen = Math.floor(units * G.priceYen * G.royaltyShare);
    g.sales.push({ ym: month, units, yen });
    const p = projectById(d, g.projectId);
    if (p && yen > 0) receive(ctx, p, 'gameRoyalty', yen, day, month);
  }
}
