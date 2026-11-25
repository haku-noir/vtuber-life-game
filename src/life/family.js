// 家族と関係の重大イベント（LIFE D9、仕様37章、P-21）: EV93 子供が欲しいと言われる、EV94 すれ違いの予兆と自動の対応、
// EV95 関係の破局・疎遠（重い局面）、EV96 育児休業からの復帰、家族が増える。
// 妊娠・出産・別れの場面は描写しない。誰かを責めない。家族の出来事は公開しない（休止の告知は理由なし）。

import { addMonths, ageOn, nextMonthStart } from '../core/calendar.js';
import { addHistory } from './state.js';
import {
  addModifier, allowedAgain, clampScore, drawInt, isActive, isOnHiatus, lifeOf, partnerOf, setPersonState,
} from './common.js';
import { applyStream, omakasePick } from './choices.js';
import { endHiatus, extendHiatus, startHiatus } from './ending.js';

const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });
const WISH = 'life.family.child_wish';
const CRISIS = 'life.rel.crisis';
const RETURN = 'life.family.return';

const roleKey = (role) => (role === 'partner' ? 'partner' : 'own');
const kidsNow = (life, day) => life.household.children.filter((c) => c.birthDay <= day).length;

// ---- EV93 子供が欲しいと言われる ----

export function childWishOpen(ctx) {
  const life = lifeOf(ctx);
  const hh = life.household;
  const partner = partnerOf(life);
  const c = ctx.params.family.childWish;
  const age = ageOn(ctx.state.setup.person.birthDay, ctx.date);
  return isActive(ctx) && partner !== null && hh.cohabiting && ['married', 'partnered'].includes(hh.status)
    && partner.good >= c.minGood && age >= c.minAge && age <= c.maxAge && hh.children.length <= c.maxChildren
    && ['self', 'partner'].includes(hh.birthRole) && life.family.plan === null && life.hiatus === null
    && life.family.childWishCount < c.maxPerRun && (life.family.nextChildWishDay === null || ctx.date >= life.family.nextChildWishDay);
}

export function childWishWeight(ctx) {
  const c = ctx.params.family.childWish;
  return Math.min(1, c.monthly * (kidsNow(lifeOf(ctx), ctx.date) > 0 ? c.withChildFactor : 1));
}

// 良好度の変化（P-21の幅）。(ii) は −10〜+5 で、悪化しない結果を含む（AT140）。
export function goodDelta(stream, range) {
  return drawInt(stream, range);
}

export const childWish = {
  id: WISH,
  version: 1,
  track: 'life',
  textKey: 'life.c.childWish.done',
  eligible: childWishOpen,
  build: (ctx) => {
    const life = lifeOf(ctx);
    const c = ctx.params.family.childWish;
    const role = roleKey(life.household.birthRole);
    const careYen = ctx.params.money.childcareMonthlyYen;
    const leave = role === 'own' ? c.leaveOwnMonths : c.leavePartnerMonths;
    return {
      textKey: 'life.c.childWish',
      args: { role },
      situation: { textKey: 'life.c.childWish.situation', args: {} },
      facts: [fact('privateMatter'), fact('kidsNow', { count: kidsNow(life, ctx.date) }), fact('timingUnknown')],
      options: [
        { id: 'leave', textKey: `life.c.childWish.leave.${role}`, args: { role }, facts: [fact(`leave.${role}`, { from: leave[0], to: leave[1] }), fact('childcareAdd', { yen: careYen }), fact('hiatusAnnounced')] },
        { id: 'not_now', textKey: 'life.c.childWish.not_now', args: {}, facts: [fact('noChange'), fact('talkTogether')] },
        { id: 'keep_going', textKey: 'life.c.childWish.keep_going', args: { role }, facts: [fact('activityTimeRange', { from: c.keepGoingPace[0], to: c.keepGoingPace[1] }), fact('nightSlots'), fact('childcareAdd', { yen: careYen })] },
        { id: 'later', textKey: 'life.c.childWish.later', args: {}, facts: [fact('talkAgain', { from: c.retalkMonths[0] / 12, to: c.retalkMonths[1] / 12 })] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const c = ctx.params.family.childWish;
    const partner = partnerOf(life);
    life.family.childWishCount += 1;
    const s = applyStream(ctx, 'plan');
    let delta = 0;
    if (optionId === 'leave' || optionId === 'keep_going') {
      const own = roleKey(life.household.birthRole) === 'own';
      const arrivalDay = addMonths(ctx.date, drawInt(s, c.conceiveMonths) + c.arrivalAfterMonths);
      life.family.plan = { option: optionId, arrivalDay };
      if (optionId === 'leave') {
        const months = drawInt(s, own ? c.leaveOwnMonths : c.leavePartnerMonths);
        const from = own ? Math.max(ctx.date + 1, addMonths(arrivalDay, -c.ownLeadMonths)) : arrivalDay;
        if (months > 0) ctx.schedule.event('life.family.leave', from, { until: addMonths(from, months), autoReturn: false });
        ctx.schedule.event('life.family.arrival', arrivalDay, {});
        delta = goodDelta(s, c.goodLeave);
      } else {
        const months = own ? drawInt(s, c.shortBreakMonths) : 0;
        if (months > 0) ctx.schedule.event('life.family.leave', arrivalDay, { until: addMonths(arrivalDay, months), autoReturn: true });
        const pace = drawInt(s, [c.keepGoingPace[0] * 100, c.keepGoingPace[1] * 100]) / 100;
        ctx.schedule.event('life.family.arrival', arrivalDay, { pace, paceMonths: c.keepGoingMonths, slots: c.keepGoingSlots });
        delta = goodDelta(s, c.goodKeepGoing);
      }
    } else if (optionId === 'not_now') {
      delta = goodDelta(s, c.goodNotNow);
      life.family.nextChildWishDay = addMonths(ctx.date, c.afterNotNowMonths);
    } else {
      delta = goodDelta(s, c.goodLater);
      const day = addMonths(ctx.date, drawInt(s, c.retalkMonths));
      life.family.nextChildWishDay = day;
      ctx.schedule.choice(WISH, day, { retalk: true });
    }
    if (partner) partner.good = clampScore(partner.good + delta);
    return { args: { optionId, role: roleKey(life.household.birthRole) }, targetIds: partner ? [partner.id] : [] };
  },
};

export const childWishEventDef = {
  id: WISH, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.childWish',
  choice: WISH, priority: 3, weight: childWishWeight,
  // もう一度話し合う予定（(iv)）があるうちは、月の抽選では出さない。
  eligible: (ctx) => childWishOpen(ctx) && !ctx.state.schedule.some((i) => i.kind === 'choice' && i.defId === WISH),
};

// 休業に入る・戻る（予定の日）、家族が増える（予定の日）。
export const FAMILY_EVENT_DEFS = [
  {
    id: 'life.family.leave', version: 1, category: 'milestone', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'life.family.leave', priority: 2,
    eligible: (ctx) => isActive(ctx) || (isOnHiatus(ctx) && lifeOf(ctx).hiatus !== null),
    apply: (ctx, inst) => {
      const life = lifeOf(ctx);
      const { until, autoReturn } = inst.payload;
      const returnChoice = autoReturn ? null : RETURN;
      if (isOnHiatus(ctx)) {
        // 休養の休止中なら、家族を迎える休止に変え、終わりの日を遅い方にする（LIFE D9）。
        life.hiatus.kind = 'family';
        life.hiatus.returnDay = Math.max(life.hiatus.returnDay ?? until, until);
        life.hiatus.autoReturn = autoReturn;
        if (returnChoice) ctx.schedule.choice(returnChoice, life.hiatus.returnDay);
        else ctx.schedule.event('life.family.leave_end', life.hiatus.returnDay, {});
      } else {
        startHiatus(ctx, { kind: 'family', returnDay: until, returnChoice });
        life.hiatus.autoReturn = autoReturn;
        if (autoReturn) ctx.schedule.event('life.family.leave_end', until, {});
      }
      return { args: { role: roleKey(life.household.birthRole), short: autoReturn } };
    },
  },
  {
    id: 'life.family.leave_end', version: 1, category: 'milestone', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'life.family.leave_end', priority: 2,
    eligible: (ctx) => isOnHiatus(ctx) && lifeOf(ctx).hiatus !== null && lifeOf(ctx).hiatus.kind === 'family' && lifeOf(ctx).hiatus.autoReturn === true,
    apply: (ctx) => {
      endHiatus(ctx);
      return { args: {} };
    },
  },
  {
    id: 'life.family.arrival', version: 1, category: 'milestone', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'life.family.arrival', priority: 2,
    eligible: (ctx) => lifeOf(ctx).family.plan !== null,
    apply: (ctx, inst) => {
      const life = lifeOf(ctx);
      const id = `nc${life.nextIds.child}`;
      life.nextIds.child += 1;
      life.household.children.push({ id, birthDay: ctx.date });
      life.family.plan = null;
      const { pace, paceMonths, slots } = inst.payload ?? {};
      if (pace) addModifier(ctx, { kind: 'pace', factor: pace, untilDay: addMonths(ctx.date, paceMonths) });
      if (slots) addModifier(ctx, { kind: 'slots', factor: slots, untilDay: addMonths(ctx.date, paceMonths) });
      addHistory(life, ctx.date, 'household', { child: id });
      return { args: { count: life.household.children.length }, targetIds: [id] };
    },
  },
];

// ---- EV96 育児休業からの復帰 ----

export const familyReturn = {
  id: RETURN,
  version: 2,
  track: 'life',
  textKey: 'life.c.familyReturn.done',
  // 卒業を考える consider_end は重み0（OMAKASE D1）。
  omakase: { pick: omakasePick('familyReturn') },
  eligible: (ctx) => {
    const h = lifeOf(ctx).hiatus;
    return isOnHiatus(ctx) && h !== null && h.kind === 'family' && ctx.date >= h.returnDay;
  },
  build: (ctx) => {
    const c = ctx.params.family.familyReturn;
    const role = roleKey(lifeOf(ctx).household.birthRole);
    return {
      textKey: 'life.c.familyReturn',
      args: { role },
      situation: { textKey: `life.c.familyReturn.situation.${role}`, args: {} },
      facts: [fact('worksStayPublished'), fact('kidsNow', { count: kidsNow(lifeOf(ctx), ctx.date) })],
      options: [
        { id: 'back', textKey: 'life.c.familyReturn.back', args: {}, facts: [fact('backNormal')] },
        { id: 'back_changed', textKey: 'life.c.familyReturn.back_changed', args: {}, facts: [fact('activityTimeRange', { from: c.pace[0], to: c.pace[1] }), fact('nightSlots')] },
        { id: 'extend', textKey: 'life.c.familyReturn.extend', args: {}, facts: [fact('hiatusMonthsRange', { from: c.extendMonths[0], to: c.extendMonths[1] })] },
        { id: 'consider_end', textKey: 'life.c.familyReturn.consider_end', args: {}, facts: [fact('considerEndNextMonth')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const c = ctx.params.family.familyReturn;
    const s = applyStream(ctx, 'return');
    if (optionId === 'back' || optionId === 'back_changed') {
      endHiatus(ctx);
      if (optionId === 'back_changed') {
        const pace = drawInt(s, [c.pace[0] * 100, c.pace[1] * 100]) / 100;
        addModifier(ctx, { kind: 'pace', factor: pace, untilDay: addMonths(ctx.date, c.paceMonths) });
        addModifier(ctx, { kind: 'slots', factor: ctx.params.family.childWish.keepGoingSlots, untilDay: addMonths(ctx.date, c.paceMonths) });
      }
    } else if (optionId === 'extend') {
      extendHiatus(ctx, addMonths(ctx.date, drawInt(s, c.extendMonths)), RETURN);
    } else {
      // 卒業を考える（EV27へ）: 休止のまま、翌月の初日に活動の区切りの選択を出す（LIFE D9）。
      ctx.schedule.choice('life.end.consider', nextMonthStart(ctx.date), { fromFamily: true });
    }
    return { args: { optionId } };
  },
};

// ---- EV94 予兆と自動の対応 ----

export const hintEventDef = {
  id: 'life.rel.hint', version: 1, category: 'daily', track: 'life', trigger: 'boundary', visibility: 'private', textKey: 'life.rel.hint', priority: 1,
  eligible: (ctx) => lifeOf(ctx).pendingHints.length > 0,
  apply: (ctx) => {
    const life = lifeOf(ctx);
    const id = life.pendingHints.shift();
    const x = life.people.find((p) => p.id === id);
    if (!x || x.state !== 'normal') return false;
    x.hintCount += 1;
    if (!life.pendingResponses.includes(id)) life.pendingResponses.push(id);
    return { args: { kind: x.kind, who: x.origin }, targetIds: [id] };
  },
};

// 次の月初の計画（番号15）で、会う時間を作る（緊張度−15、週4時間を4週、私生活へ）。利用者には選ばせない（LIFE D9）。
export function respondToHints(ctx) {
  const life = lifeOf(ctx);
  const p = ctx.params;
  for (const id of life.pendingResponses) {
    const x = life.people.find((q) => q.id === id);
    if (!x || x.state !== 'normal') continue;
    x.tension = Math.max(0, x.tension - p.tension.talkSub);
    addModifier(ctx, { kind: 'together', hours: p.tension.togetherHoursPerWeek, untilDay: ctx.date + 7 * p.tension.togetherWeeks });
    ctx.events.record({ category: 'daily', track: 'life', visibility: 'private', textKey: 'life.rel.response', args: { kind: x.kind, who: x.origin }, targetIds: [id], priority: 1 });
  }
  life.pendingResponses = [];
}

// ---- EV95 関係の破局・疎遠（重い局面） ----

function crisisTarget(life, params) {
  const c = params.family.crisis;
  const list = life.people.filter((x) => x.state === 'normal' && x.hintCount >= c.minHints && x.tension >= c.minTension
    && ((x.kind === 'partner' && x.id === life.household.partnerId) || x.kind === 'friend'));
  list.sort((a, b) => b.tension - a.tension || (a.id < b.id ? -1 : 1));
  return list[0] ?? null;
}

export function crisisOpen(ctx) {
  const c = ctx.params.family.crisis;
  return mainStatusOk(ctx) && allowedAgain(ctx, CRISIS, { intervalMonths: c.intervalMonths ?? 0, maxPerRun: c.maxPerRun ?? Infinity })
    && crisisTarget(lifeOf(ctx), ctx.params) !== null;
}

function mainStatusOk(ctx) {
  return isActive(ctx) || isOnHiatus(ctx);
}

// 結果の確率（P-21。緊張度70〜100で線形）。友人には「別れる」がなく、その分を「疎遠」に足す。
export function crisisOutcomeWeights(optionId, tension, isPartner, params) {
  const table = params.family.crisis.outcomes[optionId];
  const t = Math.min(1, Math.max(0, (tension - 70) / 30));
  const at = (pair) => pair[0] + (pair[1] - pair[0]) * t;
  let cont = at(table.continue);
  let apart = at(table.distance);
  let end = at(table.end);
  if (optionId === 'accept') {
    cont = 0;
    apart = isPartner ? 0 : 1;
    end = isPartner ? 1 : 0;
  } else if (!isPartner) {
    apart += end;
    end = 0;
  }
  return { continue: cont, distance: apart, end };
}

export function pickOutcome(weights, u) {
  const keys = ['continue', 'distance', 'end'];
  const total = keys.reduce((a, k) => a + weights[k], 0);
  let x = u * total;
  for (const k of keys) {
    if (weights[k] <= 0) continue;
    if (x < weights[k]) return k;
    x -= weights[k];
  }
  return keys.filter((k) => weights[k] > 0).pop();
}

function recentAverage(life, key, weeks) {
  const list = life.recentWeeks.slice(-weeks);
  return list.length ? Math.round(list.reduce((a, w) => a + w[key], 0) / list.length) : 0;
}

export const crisis = {
  id: CRISIS,
  version: 1,
  track: 'life',
  textKey: 'life.c.crisis.done',
  eligible: crisisOpen,
  build: (ctx) => {
    const life = lifeOf(ctx);
    const x = crisisTarget(life, ctx.params);
    const isPartner = x.kind === 'partner';
    return {
      textKey: 'life.c.crisis',
      args: { personId: x.id, tension: x.tension, isPartner, who: x.origin, supportCard: true },
      situation: { textKey: `life.c.crisis.situation.${isPartner ? 'partner' : 'friend'}`, args: { who: x.origin } },
      facts: [fact('recentActivityHours', { hours: recentAverage(life, 'activityHours', 8) }), fact('recentPrivateHours', { hours: recentAverage(life, 'privateHours', 8) })],
      supportCard: true,
      options: [
        { id: 'talk', textKey: 'life.c.crisis.talk', args: {}, facts: [fact('activityTimeLess', { months: ctx.params.family.crisis.talkPaceMonths })] },
        { id: 'time_apart', textKey: 'life.c.crisis.time_apart', args: {}, facts: [fact('timeApart')] },
        { id: 'accept', textKey: `life.c.crisis.accept.${isPartner ? 'partner' : 'friend'}`, args: {}, facts: [fact(isPartner ? 'relationEndsPartner' : 'relationEndsFriend')] },
        { id: 'consult', textKey: 'life.c.crisis.consult', args: {}, facts: [fact('consultSomeone')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const p = ctx.params;
    const c = p.family.crisis;
    const x = life.people.find((q) => q.id === inst.args.personId);
    const isPartner = inst.args.isPartner;
    if (optionId === 'talk') {
      x.tension = Math.max(0, x.tension - p.tension.talkSub);
      addModifier(ctx, { kind: 'pace', factor: c.talkPace, untilDay: addMonths(ctx.date, c.talkPaceMonths) });
    }
    const outcome = pickOutcome(crisisOutcomeWeights(optionId, inst.args.tension, isPartner, p), applyStream(ctx, 'outcome').next());
    let wasMarried = false;
    if (outcome === 'continue') {
      x.tension = Math.max(0, x.tension - p.tension.talkSub);
      x.hintCount = 0;
    } else if (outcome === 'distance') {
      x.hintCount = 0;
      if (isPartner) {
        x.good = clampScore(x.good - c.distanceGoodDrop);
        x.tension = c.distanceTension;
      } else setPersonState(x, 'estranged', ctx.date);
    } else {
      const hh = life.household;
      wasMarried = ['married', 'partnered'].includes(hh.status);
      setPersonState(x, 'ended', ctx.date);
      hh.status = 'single';
      hh.partnerId = null;
      hh.cohabiting = false;
      hh.incomeBand = null;
      if (hh.children.length > 0) {
        // 子は本人と暮らし、育児の分担を本人側に寄せる（本人0.6〜1.0。P-21）。
        hh.careShare = drawInt(applyStream(ctx, 'careShare'), [0, Math.round((1 - c.ownCareShareMin) * 100)]) / 100;
      } else hh.careShare = null;
      addHistory(life, ctx.date, 'household', { status: 'single', personId: x.id, separated: wasMarried });
    }
    return { args: { optionId, outcome, isPartner, wasMarried, who: x.origin, supportCard: true }, targetIds: [x.id] };
  },
};

export const crisisEventDef = {
  id: CRISIS, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.crisis',
  choice: CRISIS, priority: 3, weight: (ctx) => ctx.params.family.crisis.monthly, eligible: crisisOpen,
};
