// 活動の区切りを考える（EV27。LIFE D10）。続ける／休止して考える／別の名義で始め直す（EV28。ERA D9）／活動を終える。
// 区切りの選択だけで卒業できる（いつでも押せる操作は置かない。利用者の決定）。不調だけを理由にしない。

import { addMonths, ageOn } from '../core/calendar.js';
import { allowedAgain, debutAtLeast, isActive, isOnHiatus, lifeOf, mainPersona, personaDebutAtLeast } from './common.js';
import { endHiatus, finalEnd, startHiatus } from './ending.js';
import { syncPersona } from './persona.js';

const ID = 'life.end.consider';
const RETURN = 'life.rest.return';
const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });

function recentChange(life, day, months) {
  return life.history.some((h) => ['job', 'home', 'household'].includes(h.kind) && h.day >= addMonths(day, -months));
}

function quiet(life, c) {
  const list = life.recentWeeks.slice(-c.quietWeeks);
  if (list.length < c.quietWeeks) return false;
  return list.reduce((a, w) => a + w.activityHours, 0) / list.length < c.quietHours;
}

function hasYoungChild(life, day, age) {
  return life.household.children.some((ch) => ch.birthDay <= day && ageOn(ch.birthDay, day) < age);
}

// 理由（LIFE D10）。上から最初に当たるものを1つ。
export function endReason(ctx, payload) {
  const life = lifeOf(ctx);
  const c = ctx.params.choices.endConsider;
  if ((payload && payload.fromFamily) || hasYoungChild(life, ctx.date, c.youngChildAge)) return 'family';
  if (recentChange(life, ctx.date, c.lifeChangeMonths)) return 'life_first';
  if (quiet(life, c)) return 'quiet';
  if (debutAtLeast(ctx, c.longMonths)) return 'done';
  if (ctx.state.setup.person.life.motivation === 'professional_interest') return 'other_goal';
  return 'closure';
}

export function endWeight(ctx) {
  const life = lifeOf(ctx);
  const c = ctx.params.choices.endConsider;
  let w = c.monthly;
  if (recentChange(life, ctx.date, c.lifeChangeMonths)) w *= c.lifeChangeFactor;
  if (quiet(life, c)) w *= c.quietFactor;
  if (debutAtLeast(ctx, c.longMonths)) w *= c.longFactor;
  return Math.min(1, w);
}

function endOpen(ctx, payload) {
  const c = ctx.params.choices.endConsider;
  if (payload && payload.fromFamily) return isOnHiatus(ctx) || isActive(ctx);
  return isActive(ctx) && personaDebutAtLeast(ctx, c.afterMonths) && allowedAgain(ctx, ID, c);
}

// 転生の新しい名義のデビューの日。観察の終わりまでにデビューできないときは null（選択肢を出さない）。
function rebornDay(ctx) {
  const day = addMonths(ctx.date, ctx.params.choices.endConsider.rebornPrepMonths);
  return day < ctx.state.run.endDate ? day : null;
}

export const endConsider = {
  id: ID,
  version: 1,
  track: 'life',
  textKey: 'life.c.endConsider.done',
  eligible: endOpen,
  build: (ctx, payload) => {
    const reason = endReason(ctx, payload);
    const c = ctx.params.choices.endConsider;
    const onHiatus = isOnHiatus(ctx);
    const reborn = rebornDay(ctx);
    const rebornOption = reborn === null ? [] : [{
      id: 'reborn',
      textKey: 'life.c.endConsider.reborn',
      args: { months: c.rebornPrepMonths },
      facts: [fact('rebornEnd'), fact('rebornPrep', { months: c.rebornPrepMonths }), fact('rebornKeep'), fact('rebornChannel'), fact('rebornPrivate')],
    }];
    return {
      textKey: 'life.c.endConsider',
      args: { reason, onHiatus, rebornDay: reborn },
      situation: { textKey: `life.c.endConsider.situation.${reason}`, args: {} },
      facts: [fact('activityMonths', { months: monthsActive(ctx) }), fact('worksStayPublished')],
      options: [
        { id: 'continue', textKey: onHiatus ? 'life.c.endConsider.back' : 'life.c.endConsider.continue', args: {}, facts: [fact(onHiatus ? 'backNormal' : 'noChange')] },
        { id: 'think', textKey: 'life.c.endConsider.think', args: { months: c.considerMonths }, facts: [fact('hiatusMonths', { months: c.considerMonths }), fact('hiatusAnnounced')] },
        ...rebornOption,
        { id: 'end', textKey: 'life.c.endConsider.end', args: {}, facts: [fact('endActivity')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const c = ctx.params.choices.endConsider;
    const returnDay = addMonths(ctx.date, c.considerMonths);
    if (optionId === 'continue') {
      if (isOnHiatus(ctx)) endHiatus(ctx);
    } else if (optionId === 'think') {
      if (isOnHiatus(ctx)) {
        life.hiatus.kind = 'consider';
        life.hiatus.returnDay = returnDay;
        ctx.schedule.choice(RETURN, returnDay);
      } else startHiatus(ctx, { kind: 'consider', returnDay, returnChoice: RETURN });
    } else if (optionId === 'reborn') {
      // 公表は「活動を終えます」だけ（前の名義とのつながりは公表しない。ERA D9、利用者の決定）。告知は今の名義の記録にする。
      ctx.events.record({ category: 'milestone', track: 'life', visibility: 'public', textKey: 'life.end.reborn', args: {}, priority: 2 });
      ctx.persona.successor({ origin: 'reincarnation', reason: `life_reborn_${inst.args.reason}`, debutDay: inst.args.rebornDay });
      syncPersona(ctx);
    } else {
      finalEnd(ctx, inst.args.reason);
    }
    return { args: { optionId, reason: inst.args.reason } };
  },
};

// 今の名義で活動した月数（最初の名義は開始の日から）。
function monthsActive(ctx) {
  const from = mainPersona(ctx.state).debutDay;
  let n = 0;
  while (addMonths(from, n + 1) <= ctx.date) n += 1;
  return n;
}

export const endEventDef = {
  id: ID, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.endConsider',
  choice: ID, priority: 3, weight: endWeight, eligible: (ctx) => endOpen(ctx, null),
};
