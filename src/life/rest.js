// 休養・休止（EV25）と休止明け（EV26）（LIFE D8）。休養の選択は重い出来事の作法で書く（場面を描写せず、支援の案内を添える）。

import { addMonths } from '../core/calendar.js';
import { addModifier, allowedAgain, isActive, isOnHiatus, lifeOf, debutAtLeast } from './common.js';
import { endHiatus, extendHiatus, finalEnd, startHiatus } from './ending.js';
import { omakasePick } from './choices.js';

const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });
const CONSIDER = 'life.rest.consider';
const RETURN = 'life.rest.return';
// 休止明けの選択の id（重い出来事 EV87 の休止もこの選択につなぐ。LIFE D15）。
export const REST_RETURN = RETURN;

function recentActivityHours(life, weeks) {
  const list = life.recentWeeks.slice(-weeks);
  if (list.length === 0) return 0;
  return list.reduce((a, w) => a + w.activityHours, 0) / list.length;
}

export function restOpen(ctx) {
  const life = lifeOf(ctx);
  const c = ctx.params.choices.restConsider;
  return isActive(ctx) && life.family.plan === null && debutAtLeast(ctx, c.afterMonths) && allowedAgain(ctx, CONSIDER, c);
}

// 直近の週の活動が長い（出る確率を上げる条件。おまかせの理由にも使う）。
function restBusy(ctx) {
  const c = ctx.params.choices.restConsider;
  return recentActivityHours(lifeOf(ctx), c.busyWeeks) >= c.busyHours;
}

export function restWeight(ctx) {
  const c = ctx.params.choices.restConsider;
  return Math.min(1, c.monthly * (restBusy(ctx) ? c.busyMultiplier : 1));
}

export const restConsider = {
  id: CONSIDER,
  version: 1,
  track: 'life',
  textKey: 'life.c.restConsider.done',
  eligible: restOpen,
  omakase: { pick: omakasePick('restConsider', (ctx, o) => (o.id === 'rest' && restBusy(ctx) ? ['busy'] : [])) },
  build: (ctx) => {
    const r = ctx.params.rest;
    return {
      textKey: 'life.c.restConsider',
      args: { supportCard: true },
      situation: { textKey: 'life.c.restConsider.situation', args: {} },
      facts: [fact('worksStayPublished')],
      supportCard: true,
      options: [
        { id: 'rest', textKey: 'life.c.restConsider.rest', args: { months: r.healthLeaveMonths }, facts: [fact('hiatusMonths', { months: r.healthLeaveMonths }), fact('hiatusAnnounced')] },
        { id: 'reduce', textKey: 'life.c.restConsider.reduce', args: { months: r.reduceMonths }, facts: [fact('activityTimeLess', { months: r.reduceMonths })] },
        { id: 'continue', textKey: 'life.c.restConsider.continue', args: {}, facts: [fact('noChange')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const r = ctx.params.rest;
    if (optionId === 'rest') {
      startHiatus(ctx, { kind: 'rest', returnDay: addMonths(ctx.date, r.healthLeaveMonths), returnChoice: RETURN });
    } else if (optionId === 'reduce') {
      addModifier(ctx, { kind: 'pace', factor: r.paceFactor, untilDay: addMonths(ctx.date, r.reduceMonths) });
    }
    return { args: { optionId, supportCard: true } };
  },
};

export const restReturn = {
  id: RETURN,
  version: 1,
  track: 'life',
  textKey: 'life.c.restReturn.done',
  // 活動を終える end は重み0（OMAKASE D1）。
  omakase: { pick: omakasePick('restReturn') },
  eligible: (ctx) => {
    const h = lifeOf(ctx).hiatus;
    return isOnHiatus(ctx) && h !== null && ['rest', 'consider'].includes(h.kind) && ctx.date >= h.returnDay;
  },
  build: (ctx) => {
    const r = ctx.params.rest;
    const h = lifeOf(ctx).hiatus;
    return {
      textKey: 'life.c.restReturn',
      args: { kind: h.kind },
      situation: { textKey: 'life.c.restReturn.situation', args: { months: monthsBetween(h.sinceDay, ctx.date) } },
      facts: [fact('worksStayPublished')],
      options: [
        { id: 'back', textKey: 'life.c.restReturn.back', args: {}, facts: [fact('backNormal')] },
        { id: 'back_slow', textKey: 'life.c.restReturn.back_slow', args: { months: r.returnPaceMonths }, facts: [fact('activityTimeLess', { months: r.returnPaceMonths })] },
        { id: 'extend', textKey: 'life.c.restReturn.extend', args: { months: r.extendMonths }, facts: [fact('hiatusMonths', { months: r.extendMonths })] },
        { id: 'end', textKey: 'life.c.restReturn.end', args: {}, facts: [fact('endActivity')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const r = ctx.params.rest;
    if (optionId === 'back' || optionId === 'back_slow') {
      endHiatus(ctx);
      if (optionId === 'back_slow') addModifier(ctx, { kind: 'pace', factor: r.paceFactor, untilDay: addMonths(ctx.date, r.returnPaceMonths) });
    } else if (optionId === 'extend') {
      extendHiatus(ctx, addMonths(ctx.date, r.extendMonths), RETURN);
    } else {
      finalEnd(ctx, 'rest');
    }
    return { args: { optionId } };
  },
};

function monthsBetween(from, to) {
  let n = 0;
  while (addMonths(from, n + 1) <= to) n += 1;
  return n;
}

export const restEventDef = {
  id: CONSIDER, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.restConsider',
  choice: CONSIDER, priority: 3, weight: restWeight,
  eligible: restOpen,
};
