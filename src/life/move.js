// 上京（LIFE D10、10.5、37.8、AT34、AT144）。東京圏の外の人に一周2回まで出す。仕事の扱いと費用は選ぶ前に固定して示す。
// 上京は登録者・再生を変えない（timeBudget.metro が真になるだけ）。事実は公開しない。

import { addHistory } from './state.js';
import { addModifier, allowedAgain, drawInt, floorTo, friendsNormal, isActive, lifeOf, debutAtLeast, partnerOf } from './common.js';
import { buildStream, costFacts } from './choices.js';
import { rentDelta } from './money.js';

const ID = 'life.home.move';
const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });

function hasFamily(life, day) {
  return (life.household.cohabiting && partnerOf(life) !== null) || life.household.children.some((c) => c.birthDay <= day);
}

export function moveOpen(ctx) {
  const life = lifeOf(ctx);
  const c = ctx.params.choices.homeMove;
  return isActive(ctx) && life.home.region !== 'metropolitan_area' && !life.home.apart && !life.home.commute
    && life.job.profile !== 'student' && debutAtLeast(ctx, c.afterMonths) && allowedAgain(ctx, ID, c);
}

// きっかけ（10.5）: 転勤の打診（会社勤め）、収録・共演の機会、所属先からの相談、友人の誘い。
function triggers(ctx) {
  const life = lifeOf(ctx);
  const out = [];
  if (life.job.profile === 'salary') out.push('transfer');
  if (debutAtLeast(ctx, 12) && ctx.state.releases.some((r) => r.status === 'published')) out.push('opportunity');
  if (ctx.state.setup.person.affiliation && ctx.state.setup.person.affiliation !== 'independent') out.push('agency');
  if (friendsNormal(life).length > 0) out.push('friend');
  if (out.length === 0) out.push('opportunity');
  return out;
}

// 上京した後の仕事（10.5「引越し承諾だけを根拠に無断退職しない」。仕事の扱いを選択肢に固定して示す）。
function jobAfterMove(ctx, trigger) {
  const life = lifeOf(ctx);
  const job = life.job;
  if (trigger === 'transfer' || !['salary', 'shift'].includes(job.profile)) {
    return { kind: trigger === 'transfer' ? 'transfer' : 'same', profile: job.profile, incomeYen: job.incomeYen, hoursPerWeek: job.hoursPerWeek };
  }
  const p = ctx.params.job.profiles[job.profile];
  const s = buildStream(ctx, 'job');
  const incomeYen = floorTo(Math.floor(drawInt(s, p.income, ctx.params.job.incomeStepYen) * ctx.params.money.metroWageFactor), ctx.params.job.incomeStepYen);
  return { kind: 'new_job', profile: job.profile, incomeYen, hoursPerWeek: drawInt(s, p.hours) };
}

function jobFact(job) {
  return fact(`moveJob.${job.kind}`, { profile: job.profile, yen: job.incomeYen, hours: job.hoursPerWeek });
}

export const moveChoice = {
  id: ID,
  version: 1,
  track: 'life',
  textKey: 'life.c.homeMove.done',
  eligible: moveOpen,
  build: (ctx) => {
    const life = lifeOf(ctx);
    const p = ctx.params;
    const list = triggers(ctx);
    const trigger = list[buildStream(ctx, 'trigger').int(list.length)];
    const job = jobAfterMove(ctx, trigger);
    const family = hasFamily(life, ctx.date);
    const moveRent = rentDelta({ ...life, home: { ...life.home, region: 'metropolitan_area' } }, p) - rentDelta(life, p);
    const apartRent = p.money.rentByRegion.metropolitan_area;
    const moving = [jobFact(job), ...costFacts(ctx, p.money.moveCostYen), fact('rentChange', { yen: moveRent }), fact('moveWeeks', { weeks: p.time.move.weeks })];
    const options = [];
    if (family) {
      options.push({ id: 'move_family', textKey: 'life.c.homeMove.move_family', args: { job }, facts: [...moving, fact('familyMoves')] });
      options.push({ id: 'move_alone', textKey: 'life.c.homeMove.move_alone', args: { job }, facts: [jobFact(job), ...costFacts(ctx, p.money.moveCostYen), fact('rentAdd', { yen: apartRent }), fact('tripCost', { yen: p.money.commuteTripYen }), fact('livingApart')] });
    } else {
      options.push({ id: 'move', textKey: 'life.c.homeMove.move', args: { job }, facts: [...moving, fact('friendsFar')] });
    }
    options.push({ id: 'commute', textKey: 'life.c.homeMove.commute', args: {}, facts: [fact('tripCost', { yen: p.money.commuteTripYen }), fact('tripHours', { hours: p.time.commuteHoursPerMonth }), fact('friendsKept')] });
    options.push({ id: 'stay', textKey: 'life.c.homeMove.stay', args: {}, facts: [fact('noChange')] });
    return {
      textKey: 'life.c.homeMove',
      args: { trigger, family },
      situation: { textKey: `life.c.homeMove.situation.${trigger}`, args: { region: life.home.region } },
      facts: [fact('nowHome', { region: life.home.region }), fact('cash', { yen: ctx.ledger.cash() })],
      options,
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const p = ctx.params;
    life.home.moveOffers += 1;
    if (optionId === 'stay') return { args: { optionId } };
    if (optionId === 'commute') {
      life.home.commute = true;
      addHistory(life, ctx.date, 'home', { commute: true });
      return { args: { optionId } };
    }
    const job = inst.options.find((o) => o.id === optionId).args.job;
    if (optionId === 'move_alone') life.home.apart = true;
    else life.home.region = 'metropolitan_area';
    life.home.sinceDay = ctx.date;
    ctx.ledger.pay({ txId: ctx.ledger.txId('move', ctx.decision.decisionId), kind: 'livingCost', category: 'move', amountYen: p.money.moveCostYen });
    addModifier(ctx, { kind: 'move', factor: p.time.move.factor, untilDay: ctx.date + 7 * p.time.move.weeks });
    if (job.kind === 'new_job') {
      life.job = { ...life.job, profile: job.profile, incomeYen: job.incomeYen, hoursPerWeek: job.hoursPerWeek, sinceDay: ctx.date };
      addHistory(life, ctx.date, 'job', { profile: job.profile, incomeYen: job.incomeYen, hoursPerWeek: job.hoursPerWeek, cause: 'move' });
    }
    const drop = optionId === 'move_alone' ? p.choices.homeMove.friendsDropAlone : p.choices.homeMove.friendsDrop;
    for (const x of friendsNormal(life)) x.good = Math.max(0, x.good - drop);
    addHistory(life, ctx.date, 'home', { region: 'metropolitan_area', apart: optionId === 'move_alone', family: optionId === 'move_family' });
    return { args: { optionId, jobKind: job.kind } };
  },
};

export const moveEventDef = {
  id: ID, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.homeMove',
  choice: ID, priority: 3, weight: (ctx) => ctx.params.choices.homeMove.monthly,
  eligible: moveOpen,
};
