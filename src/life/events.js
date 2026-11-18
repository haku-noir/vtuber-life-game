// 自動で進む生活の出来事（LIFE D6）。登録者・再生・技術を変えず、関係（親しさ）と時間（期限付きの調整）にだけつなぐ。
// 確率は月ごと（params の events.*）。記録はすべて非公開（LIFE D5）。

import { ageOn, fromDay } from '../core/calendar.js';
import {
  acquaintanceOf, addModifier, addNewPerson, allowedAgain, atLeastMonthsAfter, clampScore, drawInt, floorTo, friendsCount,
  friendsNormal, isActive, isMonthStart, isOnHiatus, lifeOf, partnerOf, pickPerson, setPersonState,
} from './common.js';

const WORKING = ['salary', 'shift', 'creative', 'parttime'];

function def(spec) {
  return {
    version: 1,
    track: 'life',
    visibility: 'private',
    trigger: 'monthly',
    priority: spec.category === 'milestone' ? 2 : 1,
    textKey: spec.id,
    ...spec,
  };
}

function met(x, ctx, delta) {
  x.good = clampScore(x.good + delta);
  x.lastMetDay = ctx.date;
}

const prob = (name) => (ctx) => ctx.params.events[name].monthly;

export const EVENT_DEFS = [
  def({
    id: 'life.job.busy',
    category: 'daily',
    group: 'life.job',
    weight: prob('jobBusy'),
    eligible: (ctx) => {
      const life = lifeOf(ctx);
      return WORKING.includes(life.job.profile) && life.job.hoursPerWeek > 0 && !life.modifiers.some((m) => m.kind === 'busy' && m.untilDay > ctx.date);
    },
    apply: (ctx) => {
      const s = ctx.rng.stream('event', 'life.job.busy', ctx.date, 'weeks');
      const weeks = drawInt(s, ctx.params.time.busy.weeks);
      addModifier(ctx, { kind: 'busy', factor: ctx.params.time.busy.factor, untilDay: ctx.date + 7 * weeks });
      return { args: { weeks, profile: lifeOf(ctx).job.profile } };
    },
  }),
  def({
    id: 'life.job.colleague',
    category: 'daily',
    group: 'life.job',
    weight: prob('jobColleague'),
    eligible: (ctx) => ['salary', 'shift'].includes(lifeOf(ctx).job.profile),
    apply: (ctx) => ({ args: { variant: Math.floor(ctx.rng.uniform('event', 'life.job.colleague', ctx.date, 'variant') * 3) } }),
  }),
  def({
    id: 'life.job.role',
    category: 'daily',
    group: 'life.job',
    weight: prob('jobRole'),
    eligible: (ctx) => ['salary', 'shift', 'creative'].includes(lifeOf(ctx).job.profile),
    apply: (ctx) => {
      const job = lifeOf(ctx).job;
      const range = ctx.params.job.profiles[job.profile].hours;
      const step = ctx.params.job.roleHoursStep;
      const up = ctx.rng.chance(0.5, 'event', 'life.job.role', ctx.date, 'up');
      const next = Math.min(range[1], Math.max(range[0], job.hoursPerWeek + (up ? step : -step)));
      if (next === job.hoursPerWeek) return false;
      job.hoursPerWeek = next;
      return { args: { up, hoursPerWeek: next } };
    },
  }),
  def({
    id: 'life.job.raise',
    category: 'milestone',
    weight: prob('jobRaise'),
    eligible: (ctx) => {
      const job = lifeOf(ctx).job;
      return job.profile === 'salary' && atLeastMonthsAfter(ctx.date, job.sinceDay, 12)
        && allowedAgain(ctx, 'life.job.raise', { intervalMonths: ctx.params.events.jobRaise.intervalMonths });
    },
    apply: (ctx) => {
      const job = lifeOf(ctx).job;
      const [lo, hi] = ctx.params.job.raise;
      const r = lo + (hi - lo) * ctx.rng.uniform('event', 'life.job.raise', ctx.date, 'rate');
      job.incomeYen = floorTo(Math.floor(job.incomeYen * (1 + r)), ctx.params.job.incomeStepYen);
      return { args: { incomeYen: job.incomeYen } };
    },
  }),
  def({
    id: 'life.friend.hangout',
    category: 'daily',
    group: 'life.friend',
    weight: (ctx) => {
      const e = ctx.params.events.friendHangout;
      return Math.min(1, e.monthly * (e.sociabilityBase + ctx.state.setup.person.coreDisposition.sociability));
    },
    eligible: (ctx) => friendsNormal(lifeOf(ctx)).length > 0,
    apply: (ctx) => {
      const x = pickPerson(ctx, friendsNormal(lifeOf(ctx)), 'life.friend.hangout');
      met(x, ctx, ctx.params.events.friendHangout.good);
      return { args: { who: x.origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.friend.advice',
    category: 'daily',
    group: 'life.friend',
    weight: prob('friendAdvice'),
    eligible: (ctx) => friendsNormal(lifeOf(ctx)).length > 0,
    apply: (ctx) => {
      const x = pickPerson(ctx, friendsNormal(lifeOf(ctx)), 'life.friend.advice');
      met(x, ctx, ctx.params.events.friendAdvice.good);
      return { args: { who: x.origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.friend.cheer',
    category: 'daily',
    group: 'life.friend',
    weight: prob('friendCheer'),
    eligible: (ctx) => isActive(ctx) && friendsNormal(lifeOf(ctx)).some((x) => x.knowsActivity),
    apply: (ctx) => {
      const x = pickPerson(ctx, friendsNormal(lifeOf(ctx)).filter((f) => f.knowsActivity), 'life.friend.cheer');
      met(x, ctx, ctx.params.events.friendCheer.good);
      return { args: { who: x.origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.friend.new',
    category: 'milestone',
    weight: prob('friendNew'),
    eligible: (ctx) => friendsCount(lifeOf(ctx)) < ctx.params.friends.max && lifeOf(ctx).people.length < ctx.params.limits.people,
    apply: (ctx) => {
      const life = lifeOf(ctx);
      const e = ctx.params.events.friendNew;
      const s = ctx.rng.stream('event', 'life.friend.new', ctx.date, 'person');
      const origin = WORKING.includes(life.job.profile) ? 'work' : 'hobby';
      const x = addNewPerson(ctx, { prefix: 'fr', kind: 'friend', origin, good: drawInt(s, e.good), knowsActivity: s.chance(ctx.params.friends.knowsActivityChance) });
      x.lastMetDay = ctx.date;
      return { args: { who: origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.friend.drift',
    category: 'milestone',
    trigger: 'boundary',
    eligible: (ctx) => isMonthStart(ctx.date) && friendsNormal(lifeOf(ctx)).some((x) => x.good < ctx.params.events.friendDrift.good),
    apply: (ctx) => {
      const low = friendsNormal(lifeOf(ctx)).filter((x) => x.good < ctx.params.events.friendDrift.good);
      const x = low[0];
      setPersonState(x, 'estranged', ctx.date);
      return { args: { who: x.origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.friend.reunion',
    category: 'milestone',
    weight: prob('friendReunion'),
    eligible: (ctx) => lifeOf(ctx).people.some((x) => x.kind === 'friend' && x.state === 'estranged'
      && atLeastMonthsAfter(ctx.date, x.stateSinceDay, ctx.params.events.friendReunion.afterMonths)),
    apply: (ctx) => {
      const e = ctx.params.events.friendReunion;
      const list = lifeOf(ctx).people.filter((x) => x.kind === 'friend' && x.state === 'estranged' && atLeastMonthsAfter(ctx.date, x.stateSinceDay, e.afterMonths));
      const x = pickPerson(ctx, list, 'life.friend.reunion', () => 1);
      if (!x) return false;
      setPersonState(x, 'normal', ctx.date);
      x.good = e.good;
      x.lastMetDay = ctx.date;
      return { args: { who: x.origin }, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.love.meet',
    category: 'daily',
    group: 'life.love',
    weight: prob('loveMeet'),
    eligible: (ctx) => {
      const life = lifeOf(ctx);
      return life.household.status === 'single' && !partnerOf(life) && !acquaintanceOf(life) && life.people.length < ctx.params.limits.people;
    },
    apply: (ctx) => {
      const x = addNewPerson(ctx, { prefix: 'np', kind: 'acquaintance', origin: 'met', good: ctx.params.events.loveMeet.good, knowsActivity: false });
      x.lastMetDay = ctx.date;
      return { args: {}, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.love.date',
    category: 'daily',
    group: 'life.love',
    weight: prob('loveDate'),
    eligible: (ctx) => lifeOf(ctx).household.status === 'dating' && partnerOf(lifeOf(ctx)) !== null,
    apply: (ctx) => {
      const x = partnerOf(lifeOf(ctx));
      met(x, ctx, ctx.params.events.loveDate.good);
      return { args: {}, targetIds: [x.id] };
    },
  }),
  def({
    id: 'life.family.daily',
    category: 'daily',
    group: 'life.family',
    weight: prob('familyDaily'),
    eligible: (ctx) => {
      const life = lifeOf(ctx);
      const partner = partnerOf(life);
      return (partner !== null && life.household.cohabiting) || life.household.children.some((c) => c.birthDay <= ctx.date);
    },
    apply: (ctx) => {
      const life = lifeOf(ctx);
      const partner = life.household.cohabiting ? partnerOf(life) : null;
      if (partner) met(partner, ctx, ctx.params.events.familyDaily.good);
      const kids = life.household.children.filter((c) => c.birthDay <= ctx.date).length;
      return { args: { withPartner: partner !== null, kids }, targetIds: partner ? [partner.id] : [] };
    },
  }),
  def({
    id: 'life.family.support',
    category: 'daily',
    group: 'life.family',
    weight: (ctx) => {
      const e = ctx.params.events.familySupport;
      return Math.min(1, e.monthly * (isOnHiatus(ctx) ? e.hiatusMultiplier : 1));
    },
    eligible: (ctx) => lifeOf(ctx).household.cohabiting && partnerOf(lifeOf(ctx)) !== null,
    apply: (ctx) => {
      const partner = partnerOf(lifeOf(ctx));
      met(partner, ctx, ctx.params.events.familySupport.good);
      return { args: { onHiatus: isOnHiatus(ctx) }, targetIds: [partner.id] };
    },
  }),
  def({
    id: 'life.family.child_grows',
    category: 'milestone',
    weight: 1,
    eligible: (ctx) => fromDay(ctx.date).m === ctx.params.events.childGrows.month
      && lifeOf(ctx).household.children.some((c) => c.birthDay <= ctx.date && ageOn(c.birthDay, ctx.date) >= 6 && ageOn(c.birthDay, ctx.date) <= 17)
      && allowedAgain(ctx, 'life.family.child_grows', { intervalMonths: 11 }),
    apply: (ctx) => {
      const n = lifeOf(ctx).household.children.filter((c) => c.birthDay <= ctx.date && ageOn(c.birthDay, ctx.date) >= 6 && ageOn(c.birthDay, ctx.date) <= 17).length;
      return { args: { count: n } };
    },
  }),
  def({
    id: 'life.home.daily',
    category: 'daily',
    weight: prob('homeDaily'),
    eligible: () => true,
    apply: (ctx) => ({ args: { variant: Math.floor(ctx.rng.uniform('event', 'life.home.daily', ctx.date, 'variant') * 3), region: lifeOf(ctx).home.region } }),
  }),
];
