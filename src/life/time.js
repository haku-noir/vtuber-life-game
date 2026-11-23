// 時間（LIFE D3、D9）: 期間ごとの活動に使える時間 timeBudget と、週ごとの積算・緊張度・親しさの更新。

import { ageOn, daysInMonthOf, fromDay, weekStart } from '../core/calendar.js';
import { lifeOf, mainPersona } from './state.js';
import { syncPersona } from './persona.js';

const SLOT_NAMES = Object.freeze(['weekdayDaytime', 'evening', 'night', 'earlyMorning']);

const round2 = (x) => Math.round(x * 100) / 100;

function active(m, day) {
  return m.fromDay <= day && day < m.untilDay;
}

// 育児の時間（週、本人の分）。年齢の高い子から1人目と数え、2人目以降は倍率を掛ける。18歳以上と生まれる前の子は数えない。
export function careHoursPerWeek(life, day, params) {
  const table = params.time.careHoursPerWeekByAge;
  const ages = life.household.children
    .filter((c) => c.birthDay <= day)
    .map((c) => ageOn(c.birthDay, day))
    .filter((age) => age >= 0 && age <= 17)
    .sort((a, b) => b - a);
  let total = 0;
  ages.forEach((age, i) => {
    const row = table.find(([lo, hi]) => age >= lo && age <= hi);
    const hours = row ? row[2] : 0;
    total += i === 0 ? hours : hours * params.time.careSecondChildFactor;
  });
  return total * (1 - partnerCareShare(life));
}

// パートナーの側の家事・育児の割合（LIFE D3）。単身で移っている間は同居の家族が受け持つ。
export function partnerCareShare(life) {
  if (life.home.apart) return 1;
  return life.household.careShare ?? 0;
}

function hasYoungChild(life, day) {
  return life.household.children.some((c) => c.birthDay <= day && ageOn(c.birthDay, day) <= 17);
}

// 活動しやすい時間帯の重み（LIFE D3、AT147）。
export function slotWeights(life, day, params) {
  const slots = Object.fromEntries(SLOT_NAMES.map((n) => [n, 1]));
  const byProfile = params.time.slots.weekdayDaytimeByProfile;
  if (Object.hasOwn(byProfile, life.job.profile)) slots.weekdayDaytime *= byProfile[life.job.profile];
  if (hasYoungChild(life, day)) {
    const mult = params.time.slots.childMultipliers;
    for (const n of SLOT_NAMES) slots[n] *= mult[n];
  }
  // EV93(iii)「続けながら子育てする」の後は、夜・早朝にさらに寄せる（LIFE D9）。
  for (const m of life.modifiers) {
    if (m.kind === 'slots' && active(m, day)) {
      slots.night *= m.factor;
      slots.earlyMorning *= m.factor;
    }
  }
  for (const n of SLOT_NAMES) slots[n] = round2(slots[n]);
  return slots;
}

// 期間 [from, to) の活動に使える時間（LIFE D3）。personaStatus が活動中でなければ0。
export function computeTimeBudget({ life, personaStatus, from, to, params }) {
  const d = to - from;
  const t = params.time;
  const mods = life.modifiers.filter((m) => active(m, from));
  const busy = mods.some((m) => m.kind === 'busy') ? t.busy.factor : 1;
  const extraHours = life.job.extra ? life.job.extra.hoursPerWeek : 0;
  const work = (life.job.hoursPerWeek * busy + extraHours) / 7;
  const care = careHoursPerWeek(life, from, params) / 7;
  const perDayFree = Math.max(0, 24 - t.restHoursPerDay - t.lifeHoursPerDay - work - care);
  const freeHours = perDayFree * d;
  const privateReserve = t.privateReserveHoursPerWeek / 7;
  const commute = life.home.commute ? t.commuteHoursPerMonth * d / daysInMonthOf(from) : 0;
  let together = 0;
  for (const m of mods) if (m.kind === 'together') together += m.hours * d / 7;
  let paceFactor = 1;
  for (const m of mods) if (m.kind === 'pace') paceFactor = Math.min(paceFactor, m.factor);
  let moveFactor = 1;
  for (const m of mods) if (m.kind === 'move') moveFactor = Math.min(moveFactor, m.factor);
  const onHiatus = personaStatus === 'hiatus';
  const usable = personaStatus === 'active';
  const base = Math.max(0, freeHours - privateReserve * d - commute - together);
  const availableHours = usable ? round2(base * paceFactor * moveFactor) : 0;
  return {
    availableHours,
    freeHours: round2(freeHours),
    perDay: {
      work: round2(work),
      care: round2(care),
      rest: t.restHoursPerDay,
      life: t.lifeHoursPerDay,
      privateReserve: round2(privateReserve),
    },
    paceFactor,
    onHiatus,
    slots: slotWeights(life, from, params),
    metro: life.home.region === 'metropolitan_area' || life.home.apart,
  };
}

// period 10: 名義の交代を合わせてから（LIFE D13）、timeBudget を書く。準備中の名義は活動中でないので、使える時間は0。
export function writeTimeBudget(ctx) {
  syncPersona(ctx);
  const life = lifeOf(ctx);
  ctx.period.timeBudget = computeTimeBudget({ life, personaStatus: mainPersona(ctx.state).status, from: ctx.from, to: ctx.to, params: ctx.params });
}

function usedHours(ctx) {
  const slot = ctx.period.activityHours;
  if (slot === null || slot === undefined) return 0;
  const total = slot.total;
  if (!(Number.isFinite(total) && total >= 0)) throw new RangeError(`activityHours.total must be a non-negative number: ${total}`);
  return total;
}

// period 30: 活動に使った時間を週と月の積算に足す。
export function takeActivityHours(ctx) {
  const life = lifeOf(ctx);
  const budget = ctx.period.timeBudget;
  const used = usedHours(ctx);
  const d = ctx.to - ctx.from;
  const privateHours = Math.max(0, budget.freeHours - used);
  if (!life.week || life.week.index !== ctx.weekIndex) {
    life.week = { index: ctx.weekIndex, days: 0, freeHours: 0, availableHours: 0, activityHours: 0, privateHours: 0, hiatusDays: 0 };
  }
  const w = life.week;
  w.days += d;
  w.freeHours = round2(w.freeHours + budget.freeHours);
  w.availableHours = round2(w.availableHours + budget.availableHours);
  w.activityHours = round2(w.activityHours + used);
  w.privateHours = round2(w.privateHours + privateHours);
  if (budget.onHiatus) w.hiatusDays += d;
  if (!life.monthAcc || life.monthAcc.ym !== ctx.ym) life.monthAcc = { ym: ctx.ym, days: 0, privateHours: 0 };
  life.monthAcc.days += d;
  life.monthAcc.privateHours = round2(life.monthAcc.privateHours + privateHours);
}

// 緊張度の週の変化（LIFE D9、P-21）。
export function tensionDelta({ activityHours, privateHours, streak, neglectWeeks, together, canceled, hiatusDays }, params) {
  const c = params.tension;
  let delta = 0;
  if (activityHours > c.over45Hours) delta += c.over45Add;
  if (streak >= c.streakWeeks) delta += c.streakAdd;
  if (privateHours < c.lowPrivateHours) delta += c.lowPrivateAdd;
  if (neglectWeeks >= c.neglectWeeks) delta += c.neglectAdd;
  if (canceled) delta += c.cancelAdd;
  if (together) delta -= c.togetherSub;
  if (hiatusDays >= c.restDays) delta -= c.restSub;
  return delta;
}

// 緊張度を持つ相手（交際・婚姻・同居のパートナーと、親しい友人）。
export function tensionTargets(life, params) {
  return life.people.filter((x) => x.state === 'normal'
    && ((x.kind === 'partner' && x.id === life.household.partnerId) || (x.kind === 'friend' && x.good >= params.tension.closeFriendGood)));
}

function metThisWeek(x, startDate, index) {
  if (x.lastMetDay === null) return false;
  const from = weekStart(startDate, index);
  return x.lastMetDay >= from && x.lastMetDay < from + 7;
}

// 週を閉じる（afterPeriod 20）。直近の週の記録、45時間超の連続、相手ごとの緊張度を更新する。
export function closeWeek(ctx) {
  const life = lifeOf(ctx);
  const w = life.week;
  if (!w || w.index !== ctx.weekIndex) return;
  const p = ctx.params;
  const startDate = ctx.state.run.startDate;
  life.recentWeeks.push({ index: w.index, freeHours: w.freeHours, availableHours: w.availableHours, activityHours: w.activityHours, privateHours: w.privateHours, hiatusDays: w.hiatusDays });
  while (life.recentWeeks.length > p.limits.recentWeeks) life.recentWeeks.shift();
  life.over45Streak = w.activityHours > p.tension.over45Hours ? life.over45Streak + 1 : 0;
  const firstWeekOfMonth = fromDay(weekStart(startDate, w.index)).d <= 7;
  for (const x of tensionTargets(life, p)) {
    const isPartner = x.kind === 'partner';
    const enoughTime = isPartner && life.home.apart ? firstWeekOfMonth : w.privateHours >= p.tension.togetherHours;
    const together = enoughTime || metThisWeek(x, startDate, w.index);
    x.neglectWeeks = together ? 0 : x.neglectWeeks + 1;
    const canceled = w.privateHours < p.tension.lowPrivateHours && ctx.rng.chance(p.tension.cancelChance, 'week', w.index, 'cancel', x.id);
    const delta = tensionDelta({
      activityHours: w.activityHours,
      privateHours: w.privateHours,
      streak: life.over45Streak,
      neglectWeeks: x.neglectWeeks,
      together,
      canceled,
      hiatusDays: w.hiatusDays,
    }, p);
    x.tension = Math.min(100, Math.max(0, x.tension + delta));
    // EV94（予兆）: 緊張度が閾値以上の相手ごとに確率で予兆を出す（境界の出来事 life.rel.hint が記録する。LIFE D9）。
    if (x.tension >= p.tension.hintThreshold && !life.pendingHints.includes(x.id)
      && ctx.rng.chance(p.tension.hintChance, 'week', w.index, 'hint', x.id)) life.pendingHints.push(x.id);
  }
  life.week = null;
}

// afterPeriod 20: 期間の終わりが週の終わり（次の週の始まりか観察の終わり）なら週を閉じる。
export function maybeCloseWeek(ctx) {
  const startDate = ctx.state.run.startDate;
  if (ctx.to === weekStart(startDate, ctx.weekIndex + 1) || ctx.to === ctx.state.run.endDate) closeWeek(ctx);
}

// monthClose 20: 会わず私生活の時間が少なかった月は、友人の親しさを少し下げる（LIFE D6）。
export function monthCloseFriends(ctx) {
  const life = lifeOf(ctx);
  const acc = life.monthAcc;
  if (!acc || acc.ym !== ctx.ym || acc.days === 0) return;
  const p = ctx.params.friends;
  const weeklyPrivate = acc.privateHours / acc.days * 7;
  if (weeklyPrivate >= p.lowPrivateHoursPerWeek) return;
  const month = ctx.ledger.month();
  for (const x of life.people) {
    if (x.kind !== 'friend' || x.state !== 'normal') continue;
    const met = x.lastMetDay !== null && x.lastMetDay >= month.from && x.lastMetDay < month.to;
    if (!met) x.good = Math.max(0, x.good - p.monthlyDrift);
  }
}
