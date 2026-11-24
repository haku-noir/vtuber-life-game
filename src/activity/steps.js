// 月初の計画・結果の反映・週末・月末の処理（ACTIVITY D13）と派生の出来事（ACTIVITY D11）。

import { monthIndex } from '../core/calendar.js';
import { SKILL_AXES, SUB_SOURCES, VIEW_SOURCES, emptySales, slice } from './common.js';
import { themeLabel } from './formats.js';
import { ensureCurrent } from './production.js';
import { planLesson, planModel, pushTotals, settleMonth } from './money.js';
import { fatigueFactor } from './period.js';
import { syncPersona } from './persona.js';

function channelOpen(ctx, a) {
  return a.channelId !== null && ctx.channel.get(a.channelId).closedDate === null;
}

// 段階1、番号30: 月の集計を開き、制作中か次の1件の制作費を確保する。
export function openMonth(ctx) {
  const a = slice(ctx);
  if (a.month.ym !== ctx.ym) {
    a.month = { ym: ctx.ym, sales: emptySales(), lesson: null, hoursUsed: 0, prevHoursUsed: a.month.ym === null ? null : a.month.hoursUsed };
  }
  syncPersona(ctx, a);
  if (!channelOpen(ctx, a)) return;
  if (ctx.persona.get(a.personaId).status === 'active') ensureCurrent(ctx, a, ctx.date);
}

// 段階1、番号32: 3Dを持つ費用（ERA D4）。
export function openModel(ctx) {
  const a = slice(ctx);
  if (!channelOpen(ctx, a)) return;
  planModel(ctx, a);
}

// 段階1、番号31: ボイトレ。
export function openLesson(ctx) {
  const a = slice(ctx);
  if (!channelOpen(ctx, a)) return;
  planLesson(ctx, a);
}

// 段階4、番号10: 登録者と再生の節目、能力の刻み、疲労の出来事（ACTIVITY D11）。
export function runResults(ctx) {
  const a = slice(ctx);
  if (!channelOpen(ctx, a)) return;
  const P = ctx.params;
  const day = ctx.to - 1;
  const persona = ctx.persona.get(a.personaId);
  const subs = P.milestones.subscribers;
  while (a.audience.nextSubMilestone < subs.length && a.audience.subscribers >= subs[a.audience.nextSubMilestone]) {
    const count = subs[a.audience.nextSubMilestone];
    ctx.events.record({ category: 'milestone', track: 'v', textKey: 'activity.milestone.subscribers', visibility: 'public', args: { count }, targetIds: [a.channelId], date: day, line: true });
    a.audience.nextSubMilestone += 1;
    if (persona.liveMode === 'regular') a.streams.specialNext = true;
  }
  const rv = P.milestones.releaseViews;
  for (const w of a.works) {
    if (w.ch !== a.channelId) continue;
    while (w.vm < rv.length && Math.floor(w.vx) >= rv[w.vm]) {
      // 発言は、そのチャンネルで最初にこの再生数に届いた作品だけに付ける（目立つ節目。CHARACTER D3）。
      const first = !a.works.some((x) => x !== w && x.ch === w.ch && x.vm > w.vm);
      ctx.events.record({
        category: 'milestone', track: 'v', textKey: 'activity.milestone.views', visibility: 'public',
        args: { kind: w.kind, theme: w.theme, themeLabel: themeLabel(P, w.kind, w.theme), no: w.no, views: rv[w.vm] }, targetIds: [w.id], date: day,
        ...(first ? { line: true } : {}),
      });
      w.vm += 1;
    }
  }
  const step = P.skills.milestoneStep;
  const skills = ctx.skills.get();
  SKILL_AXES.forEach((axis, i) => {
    const level = Math.floor(skills[axis] / step);
    if (level > a.notes.skillLevels[i]) {
      a.notes.skillLevels[i] = level;
      ctx.events.record({ category: 'daily', track: 'v', textKey: 'activity.skill', visibility: 'private', args: { axis, level: level * step }, date: day });
    }
  });
  const quiet = P.events.fatigueQuietMonths;
  if (fatigueFactor(P, a.fatigue) < P.events.fatigueFactorLow && (a.notes.fatigueDay === null || monthIndex(a.notes.fatigueDay, day) - 1 >= quiet)) {
    a.notes.fatigueDay = day;
    ctx.events.record({ category: 'daily', track: 'v', textKey: 'activity.fatigue', visibility: 'private', args: { fatigue: Math.round(a.fatigue) }, date: day });
  }
}

function sortKey(order, e) {
  return [order.indexOf(e.source), e.releaseId ?? '', e.eventId ?? ''];
}

// 量の多い順に limit 件と、残りの和。
export function topEntries(list, limit, order) {
  const sorted = list.slice().sort((x, y) => {
    if (y.amount !== x.amount) return y.amount - x.amount;
    const kx = sortKey(order, x);
    const ky = sortKey(order, y);
    for (let i = 0; i < kx.length; i += 1) {
      if (kx[i] !== ky[i]) return kx[i] < ky[i] ? -1 : 1;
    }
    return 0;
  });
  const kept = sorted.slice(0, limit).map((e) => ({ source: e.source, releaseId: e.releaseId, eventId: e.eventId, effect: e.effect, amount: e.amount }));
  let other = 0;
  for (const e of sorted.slice(limit)) other += e.amount;
  return { kept, other };
}

// 段階5、番号10: 週の寄与を渡し、公開物の今週の再生を先週へ送る（ACTIVITY D5）。
export function closeWeek(ctx) {
  const a = slice(ctx);
  const limit = ctx.params.limits.attributionEntries;
  const week = ctx.state.week;
  if (week && week.channels[a.channelId]) {
    const subs = topEntries(a.week.subs, limit, SUB_SOURCES);
    const views = topEntries(a.week.views, limit, VIEW_SOURCES);
    ctx.metrics.setAttribution(a.channelId, { subscribers: subs.kept, otherSubscribers: subs.other, views: views.kept, otherViews: views.other });
  }
  a.week = { subs: [], views: [] };
  for (const w of a.works) {
    w.lw = w.wk;
    w.wk = 0;
  }
}

// 段階6、番号10: 売上と受取の記入（ACTIVITY D9）と、公開物の器の累計（月末ごと）。
export function closeMonthStep(ctx) {
  const a = slice(ctx);
  settleMonth(ctx, a);
  pushTotals(ctx, a);
}
