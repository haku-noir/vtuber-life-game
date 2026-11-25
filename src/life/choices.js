// 生活の重大選択（LIFE D7）: 就職、専業化、暮らしの見直し、交際、将来。上京は move.js、休養と休止明けは rest.js。
// build は選択肢に示す事実を固定し（乱数のキー life|build|<decisionId>|…）、apply は固定した値と回答の後の抽選
// （キー life|apply|<decisionId>|<optionId>|…）だけを使う（ARCHITECTURE D6、LIFE D7）。

import { addHistory } from './state.js';
import {
  acquaintanceOf, addModifier, addNewPerson, allowedAgain, atLeastMonthsAfter, drawInt, friendsCount, isActive, isEnded,
  isMonthStart, lifeOf, debutAtLeast, occurrence, partnerOf, setPersonState,
} from './common.js';
import { addMonths } from '../core/calendar.js';

const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });

// おまかせ（OMAKASE D1、D3、D4）: 選択肢ごとに調整値 omakase.<name> の規則を核の score に渡す。base が0の選択肢
// （活動を終える・卒業を考える）は score を呼ばずに重み0にする（おまかせでは選ばない）。lead(ctx, option) は理由の先頭に
// 足す生活の理由の名前の並び（life.omakase.<名前>）。使うのは選択待ちの選択肢、見えている暮らしの値、核が渡す気質と距離感だけ。
export function omakasePick(name, lead = () => []) {
  return (ctx, inst) => {
    const rules = ctx.params.omakase[name];
    return {
      options: inst.options.map((o) => {
        const rule = rules && rules[o.id];
        if (!rule) throw new RangeError(`life params omakase.${name} has no rule ${o.id}`);
        if (rule.base === 0) return { id: o.id, weight: 0, because: [] };
        const { weight, because } = ctx.omakase.score(rule);
        return { id: o.id, weight, because: [...lead(ctx, o).map((n) => ({ textKey: `life.omakase.${n}`, args: {} })), ...because] };
      }),
    };
  };
}

export function buildStream(ctx, purpose) {
  return ctx.rng.stream('build', ctx.decision.decisionId, purpose);
}

export function applyStream(ctx, purpose) {
  return ctx.rng.stream('apply', ctx.decision.decisionId, ctx.decision.optionId, purpose);
}

// 費用を払いきれないときの行（LIFE D4）。
export function costFacts(ctx, costYen) {
  const cash = ctx.ledger.available();
  const lines = [fact('oneTimeCost', { yen: costYen })];
  if (cash < costYen) lines.push(fact('cannotPayAll', { shortYen: costYen - cash }));
  return lines;
}

// 閉じた月の直近 n か月（古い順）。
export function lastClosedMonths(state, n) {
  return Object.values(state.ledger.months).filter((m) => m.closed).sort((a, b) => (a.ym < b.ym ? -1 : 1)).slice(-n);
}

function receiptsAverage(state, n) {
  const months = lastClosedMonths(state, n);
  if (months.length < n) return null;
  let sum = 0;
  for (const m of months) for (const e of m.entries) if (e.kind === 'receipt') sum += e.amountYen;
  return Math.floor(sum / n);
}

function childcareMonthly(ctx) {
  const n = lifeOf(ctx).household.children.filter((c) => c.birthDay <= ctx.date).length;
  return n * ctx.params.money.childcareMonthlyYen;
}

function setJob(ctx, { profile, incomeYen, hoursPerWeek }, cause) {
  const life = lifeOf(ctx);
  life.job = { ...life.job, profile, incomeYen, hoursPerWeek, sinceDay: ctx.date, studentEndDay: null };
  addHistory(life, ctx.date, 'job', { profile, incomeYen, hoursPerWeek, cause });
}

function drawJob(stream, params, profile) {
  const p = params.job.profiles[profile];
  return { profile, incomeYen: drawInt(stream, p.income, params.job.incomeStepYen), hoursPerWeek: drawInt(stream, p.hours) };
}

// 就職（学生の学業の終わり。EV21）。
const jobFirst = {
  id: 'life.job.first',
  version: 1,
  track: 'life',
  textKey: 'life.c.jobFirst.done',
  eligible: (ctx) => !isEnded(ctx) && lifeOf(ctx).job.profile === 'student',
  omakase: { pick: omakasePick('jobFirst') },
  build: (ctx) => {
    const options = ['salary', 'shift', 'parttime'].map((profile) => {
      const job = drawJob(buildStream(ctx, profile), ctx.params, profile);
      return { id: profile, textKey: `life.c.jobFirst.${profile}`, args: job, facts: [fact('income', { yen: job.incomeYen }), fact('workHours', { hours: job.hoursPerWeek })] };
    });
    return { textKey: 'life.c.jobFirst', args: {}, situation: { textKey: 'life.c.jobFirst.situation', args: {} }, facts: [fact('nowJob', { profile: 'student', yen: lifeOf(ctx).job.incomeYen })], options };
  },
  apply: (ctx, inst, optionId) => {
    const job = inst.options.find((o) => o.id === optionId).args;
    setJob(ctx, job, 'first_job');
    return { args: { profile: job.profile, incomeYen: job.incomeYen, hoursPerWeek: job.hoursPerWeek } };
  },
};

// 専業化（EV22）。直近3か月の本人受取の平均が本業の月収の一定以上。
function fulltimeOpen(ctx) {
  const life = lifeOf(ctx);
  const c = ctx.params.choices.jobFulltime;
  if (!isActive(ctx) || !['salary', 'shift', 'creative', 'parttime'].includes(life.job.profile) || life.job.hoursPerWeek <= 0) return false;
  if (!debutAtLeast(ctx, c.afterMonths) || !allowedAgain(ctx, 'life.job.fulltime', c)) return false;
  const avg = receiptsAverage(ctx.state, 3);
  return avg !== null && avg >= life.job.incomeYen * c.receiptShare;
}

const jobFulltime = {
  id: 'life.job.fulltime',
  version: 1,
  track: 'life',
  textKey: 'life.c.jobFulltime.done',
  eligible: fulltimeOpen,
  build: (ctx) => {
    const life = lifeOf(ctx);
    const job = life.job;
    const f = ctx.params.job.reduceFactor;
    const reduced = { incomeYen: Math.floor(job.incomeYen * f), hoursPerWeek: Math.round(job.hoursPerWeek * f) };
    const facts = [fact('nowJob', { profile: job.profile, yen: job.incomeYen }), fact('receiptsAverage', { yen: receiptsAverage(ctx.state, 3) }), fact('cash', { yen: ctx.ledger.cash() })];
    if (partnerOf(life) && life.household.cohabiting && life.household.incomeBand) facts.push(fact('partnerIncome', { band: life.household.incomeBand }));
    const childcare = childcareMonthly(ctx);
    if (childcare > 0) facts.push(fact('childcare', { yen: childcare }));
    return {
      textKey: 'life.c.jobFulltime',
      args: {},
      situation: { textKey: 'life.c.jobFulltime.situation', args: {} },
      facts,
      options: [
        { id: 'keep', textKey: 'life.c.jobFulltime.keep', args: {}, facts: [fact('noChange')] },
        { id: 'reduce', textKey: 'life.c.jobFulltime.reduce', args: reduced, facts: [fact('income', { yen: reduced.incomeYen }), fact('workHours', { hours: reduced.hoursPerWeek })] },
        { id: 'quit', textKey: 'life.c.jobFulltime.quit', args: {}, facts: [fact('income', { yen: 0 }), fact('workHours', { hours: 0 })] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const job = lifeOf(ctx).job;
    if (optionId === 'reduce') {
      const r = inst.options.find((o) => o.id === 'reduce').args;
      setJob(ctx, { profile: job.profile, incomeYen: r.incomeYen, hoursPerWeek: r.hoursPerWeek }, 'reduce');
    } else if (optionId === 'quit') {
      setJob(ctx, { profile: 'none', incomeYen: 0, hoursPerWeek: 0 }, 'quit');
    }
    return { args: { optionId } };
  },
};

// 暮らしの見直し（9.3）。直近3か月のうち2か月以上に生活上の不足がある。緊急。
function shortfallMonths(state, n) {
  return lastClosedMonths(state, n).filter((m) => m.shortfalls.some((s) => s.area === 'life'));
}

function shortfallOpen(ctx) {
  const c = ctx.params.choices.moneyShortfall;
  if (isEnded(ctx) || !allowedAgain(ctx, 'life.money.shortfall', c)) return false;
  return shortfallMonths(ctx.state, c.ofMonths).length >= c.monthsWithShortfall && lifeOf(ctx).job.extra === null;
}

const moneyShortfall = {
  id: 'life.money.shortfall',
  version: 1,
  track: 'life',
  textKey: 'life.c.moneyShortfall.done',
  urgent: true,
  eligible: shortfallOpen,
  // 選択が出るのは生活費の不足が続いたときなので、どの選択肢にもその理由を先に置く。
  omakase: { pick: omakasePick('moneyShortfall', () => ['shortfall']) },
  build: (ctx) => {
    const c = ctx.params.choices.moneyShortfall;
    const extra = { incomeYen: drawInt(buildStream(ctx, 'extra'), ctx.params.job.extraWork.income, ctx.params.job.incomeStepYen), hoursPerWeek: drawInt(buildStream(ctx, 'extraHours'), ctx.params.job.extraWork.hours) };
    let short = 0;
    for (const m of shortfallMonths(ctx.state, c.ofMonths)) for (const s of m.shortfalls) if (s.area === 'life') short += s.amountYen;
    return {
      textKey: 'life.c.moneyShortfall',
      args: {},
      situation: { textKey: 'life.c.moneyShortfall.situation', args: { months: c.ofMonths } },
      facts: [fact('shortfallTotal', { yen: short, months: c.ofMonths }), fact('cash', { yen: ctx.ledger.cash() })],
      options: [
        { id: 'extra_work', textKey: 'life.c.moneyShortfall.extra_work', args: extra, facts: [fact('extraIncome', { yen: extra.incomeYen }), fact('workHoursAdd', { hours: extra.hoursPerWeek })] },
        { id: 'less_activity', textKey: 'life.c.moneyShortfall.less_activity', args: { months: c.paceMonths }, facts: [fact('activityTimeLess', { months: c.paceMonths })] },
        { id: 'continue', textKey: 'life.c.moneyShortfall.continue', args: {}, facts: [fact('noChange')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const c = ctx.params.choices.moneyShortfall;
    if (optionId === 'extra_work') {
      const e = inst.options.find((o) => o.id === 'extra_work').args;
      life.job.extra = { incomeYen: e.incomeYen, hoursPerWeek: e.hoursPerWeek };
      addHistory(life, ctx.date, 'job', { extraWork: true, incomeYen: e.incomeYen, hoursPerWeek: e.hoursPerWeek });
    } else if (optionId === 'less_activity') {
      addModifier(ctx, { kind: 'pace', factor: c.paceFactor, untilDay: addMonths(ctx.date, c.paceMonths) });
    }
    return { args: { optionId } };
  },
};

// 交際を始める（EV24）。知り合いができて一定の月数の後、相手の気持ちを含む出来事として出る。
function confessOpen(ctx) {
  const life = lifeOf(ctx);
  const x = acquaintanceOf(life);
  return !isEnded(ctx) && x !== null && life.household.status === 'single' && !partnerOf(life)
    && atLeastMonthsAfter(ctx.date, x.sinceDay, ctx.params.choices.loveConfess.afterMonths);
}

const loveConfess = {
  id: 'life.love.confess',
  version: 1,
  track: 'life',
  textKey: 'life.c.loveConfess.done',
  eligible: confessOpen,
  build: (ctx) => {
    const x = acquaintanceOf(lifeOf(ctx));
    return {
      textKey: 'life.c.loveConfess',
      args: { personId: x.id },
      situation: { textKey: 'life.c.loveConfess.situation', args: {} },
      facts: [fact('privateMatter')],
      options: [
        { id: 'start', textKey: 'life.c.loveConfess.start', args: {}, facts: [fact('relationStart')] },
        { id: 'friends', textKey: 'life.c.loveConfess.friends', args: {}, facts: [fact('relationFriends')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    const x = life.people.find((p) => p.id === inst.args.personId);
    if (optionId === 'start') {
      x.kind = 'partner';
      x.relationSinceDay = ctx.date;
      x.good = drawInt(applyStream(ctx, 'good'), ctx.params.relation.goodInitial);
      x.lastMetDay = ctx.date;
      life.household.status = 'dating';
      life.household.partnerId = x.id;
      life.household.cohabiting = false;
      addHistory(life, ctx.date, 'household', { status: 'dating', personId: x.id });
    } else if (friendsCount(life) < ctx.params.friends.max) {
      x.kind = 'friend';
      x.origin = 'met';
      x.lastMetDay = ctx.date;
    } else {
      setPersonState(x, 'ended', ctx.date);
    }
    return { args: { optionId }, targetIds: [x.id] };
  },
};

// 将来について決める（EV24。結婚・同居・今のまま）。開始時に既婚・同居の人には出ない（AT144）。
function futureOpen(ctx) {
  const life = lifeOf(ctx);
  const x = partnerOf(life);
  const c = ctx.params.choices.loveFuture;
  return !isEnded(ctx) && x !== null && life.household.status === 'dating' && !life.household.cohabiting
    && atLeastMonthsAfter(ctx.date, x.relationSinceDay, c.afterMonths) && allowedAgain(ctx, 'life.love.future', c);
}

const loveFuture = {
  id: 'life.love.future',
  version: 1,
  track: 'life',
  textKey: 'life.c.loveFuture.done',
  eligible: futureOpen,
  build: (ctx) => {
    const life = lifeOf(ctx);
    const m = ctx.params.money;
    const living = Math.floor(ctx.state.setup.person.life.livingCostYen * m.unionLivingCostFactor);
    const together = [...costFacts(ctx, m.unionCostYen), fact('livingCostAfter', { yen: living })];
    return {
      textKey: 'life.c.loveFuture',
      args: { personId: life.household.partnerId },
      situation: { textKey: 'life.c.loveFuture.situation', args: {} },
      facts: [fact('privateMatter')],
      options: [
        { id: 'marry', textKey: 'life.c.loveFuture.marry', args: {}, facts: together },
        { id: 'live_together', textKey: 'life.c.loveFuture.live_together', args: {}, facts: together },
        { id: 'as_is', textKey: 'life.c.loveFuture.as_is', args: {}, facts: [fact('noChange')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    const life = lifeOf(ctx);
    if (optionId === 'as_is') return { args: { optionId }, targetIds: [inst.args.personId] };
    const m = ctx.params.money;
    const hh = life.household;
    const s = applyStream(ctx, 'household');
    hh.status = optionId === 'marry' ? 'married' : 'partnered';
    hh.cohabiting = true;
    hh.livingCostFactor = m.unionLivingCostFactor;
    hh.incomeBand = s.pick(['low', 'mid', 'high']);
    hh.careShare = drawInt(s, ctx.params.relation.careSharePercent) / 100;
    if (hh.birthRole === 'not_applicable') hh.birthRole = s.chance(0.5) ? 'self' : 'partner';
    ctx.ledger.pay({ txId: ctx.ledger.txId('union', ctx.decision.decisionId), kind: 'livingCost', category: 'union', amountYen: m.unionCostYen });
    addHistory(life, ctx.date, 'household', { status: hh.status, personId: inst.args.personId });
    return { args: { optionId }, targetIds: [inst.args.personId] };
  },
};

export const CHOICES = [jobFirst, jobFulltime, moneyShortfall, loveConfess, loveFuture];

// 重大選択を起こす定義（月ごとの確率か、条件の境界）。
export const CHOICE_EVENT_DEFS = [
  {
    id: 'life.job.fulltime', version: 1, category: 'major', track: 'life', trigger: 'boundary', visibility: 'private', textKey: 'life.c.jobFulltime',
    choice: 'life.job.fulltime', priority: 3,
    eligible: (ctx) => isMonthStart(ctx.date) && fulltimeOpen(ctx),
  },
  {
    id: 'life.money.shortfall', version: 1, category: 'major', track: 'life', trigger: 'boundary', visibility: 'private', textKey: 'life.c.moneyShortfall',
    choice: 'life.money.shortfall', priority: 3,
    eligible: (ctx) => isMonthStart(ctx.date) && shortfallOpen(ctx),
  },
  {
    id: 'life.love.confess', version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.loveConfess',
    choice: 'life.love.confess', priority: 3, weight: (ctx) => ctx.params.choices.loveConfess.monthly,
    eligible: confessOpen,
  },
  {
    id: 'life.love.future', version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.c.loveFuture',
    choice: 'life.love.future', priority: 3, weight: (ctx) => ctx.params.choices.loveFuture.monthly,
    eligible: futureOpen,
  },
];

export { occurrence };
