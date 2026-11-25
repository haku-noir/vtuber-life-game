// 所属の出来事と重大選択（ERA D3、D4、D7、D8）。声、オーディション、独立・移籍、解散、成長・縮小、
// 3Dの用意と更新、Shorts の解禁。名義の交代は核の ctx.persona.successor で行う。

import { addMonths, toIso } from '../core/calendar.js';
import {
  agencyOf, auditionOpen, defaultCareer, fits, monthsSince, sizeAt, spreadAt, supportOf, unlockDay,
} from './common.js';
import { addHistory, eraOf, scheduleDissolution } from './state.js';

const fact = (kind, args = {}) => ({ textKey: `era.fact.${kind}`, args });

function current(ctx) {
  return ctx.persona.current();
}

function careerNow(ctx) {
  const p = current(ctx);
  const s = eraOf(ctx);
  if (!s.careers[p.id]) s.careers[p.id] = defaultCareer(ctx.params, ctx.state.setup, p);
  return s.careers[p.id];
}

function readCareer(ctx) {
  const p = current(ctx);
  return eraOf(ctx).careers[p.id] ?? defaultCareer(ctx.params, ctx.state.setup, p);
}

// 一周の上限と再発の間隔（核の出来事の記録 eventMeta の回数と最後の日）。
function allowedAgain(ctx, defId, c) {
  const meta = ctx.state.eventMeta[defId];
  if (!meta) return true;
  if (meta.count >= c.maxPerRun) return false;
  return meta.lastDay === null || monthsSince(meta.lastDay, ctx.date) >= c.cooldownMonths;
}

const seeking = (ctx) => eraOf(ctx).seekingUntil !== null && ctx.date < eraOf(ctx).seekingUntil;
const seekFactor = (ctx) => (seeking(ctx) ? ctx.params.choices.seek.factor : 1);
const agenciesOf = (ctx) => ctx.state.setup.world.agencies;

function publishedOn(ctx, channelId) {
  let n = 0;
  for (const r of ctx.state.releases) if (r.channelId === channelId && r.status === 'published') n += 1;
  return n;
}

function pickAgency(ctx, list, purpose) {
  const format = current(ctx).format;
  const ws = list.map((a) => (fits(ctx.params, a, format) ? ctx.params.initial.fitWeight : 1));
  return list[ctx.rng.weighted(ws, 'build', ctx.decision.decisionId, purpose)];
}

function rangeInt(ctx, range, ...key) {
  return range[0] + Math.floor(ctx.rng.uniform(...key) * (range[1] - range[0] + 1));
}

// ---------------- 小さな事務所からの声（EV16） ----------------

const smallAgencies = (ctx) => agenciesOf(ctx).filter((a) => sizeAt(a, ctx.date) === 'small');

function offerOpen(ctx) {
  const c = ctx.params.choices.offer;
  const p = current(ctx);
  if (p.status !== 'active' || p.channelId === null) return false;
  if (readCareer(ctx).agencyId !== null || eraOf(ctx).audition !== null) return false;
  if (monthsSince(p.debutDay, ctx.date) < c.minMonthsSinceDebut || publishedOn(ctx, p.channelId) < c.minReleases) return false;
  return smallAgencies(ctx).length > 0;
}

const offerDef = {
  id: 'era.agency.offer', version: 1, category: 'major', track: 'v', trigger: 'monthly', visibility: 'private', textKey: 'era.c.offer',
  choice: 'era.agency.offer', priority: 2,
  eligible: (ctx) => offerOpen(ctx) && allowedAgain(ctx, 'era.agency.offer', ctx.params.choices.offer),
  weight: (ctx) => {
    const c = ctx.params.choices.offer;
    const fit = smallAgencies(ctx).some((a) => fits(ctx.params, a, current(ctx).format));
    return Math.min(1, c.monthly * spreadAt(ctx.params, ctx.date).agencyChance * (fit ? c.fitFactor : 1) * seekFactor(ctx));
  },
};

// おまかせ（OMAKASE D1、D3、D4）: 選択肢ごとに調整値 omakase.agencyOffer の規則を核の score に渡す。年代の理由の行は足さない。
// 使うのは選択待ちの選択肢と、核が ctx.omakase に置く気質・距離感だけ。
function offerPick(ctx, inst) {
  const rules = ctx.params.omakase.agencyOffer;
  return {
    options: inst.options.map((o) => {
      if (!rules[o.id]) throw new RangeError(`era params omakase.agencyOffer has no rule ${o.id}`);
      const { weight, because } = ctx.omakase.score(rules[o.id]);
      return { id: o.id, weight, because };
    }),
  };
}

const offerChoice = {
  id: 'era.agency.offer', version: 1, track: 'v', textKey: 'era.c.offer', visibility: 'private', priority: 2,
  eligible: offerOpen,
  omakase: { pick: offerPick },
  build: (ctx) => {
    const agency = pickAgency(ctx, smallAgencies(ctx), 'agency');
    const s = ctx.params.contract.sizes.small;
    return {
      textKey: 'era.c.offer',
      args: { agencyId: agency.id, agency: agency.label },
      situation: { textKey: 'era.c.offer.situation', args: { agency: agency.label, strength: agency.strength } },
      facts: [fact('agency', { agency: agency.label, size: 'small', strength: agency.strength }), fact('samePersona')],
      options: [
        { id: 'join', textKey: 'era.c.offer.join', args: {}, facts: [fact('costShare', { share: s.costShare }), fact('receiptShare', { share: s.receiptShare }), fact('noLiveForced')] },
        { id: 'keep', textKey: 'era.c.offer.keep', args: {}, facts: [fact('noChange')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    // どの答えでも記録の文は事務所の名前を使う（「<事務所>から所属の声がかかった」）。年代の選択の記録はどれも agency を持つ。
    if (optionId !== 'join') return { args: { optionId, agency: inst.args.agency } };
    const agency = agencyOf(ctx.state.setup.world, inst.args.agencyId);
    const p = current(ctx);
    const career = careerNow(ctx);
    career.agencyId = agency.id;
    career.contract = 'support';
    career.joinedDay = ctx.date;
    career.lastStage = sizeAt(agency, ctx.date);
    eraOf(ctx).seekingUntil = null;
    addHistory(ctx, 'join', p.id, agency.id, { contract: 'support' });
    scheduleDissolution(ctx, p.id, agency.id);
    return { args: { optionId, agency: agency.label }, visibility: 'public', targetIds: [p.id] };
  },
};

// ---------------- オーディション（EV17） ----------------

const openAuditions = (ctx) => agenciesOf(ctx).filter((a) => auditionOpen(ctx.params, a, ctx.date));

function auditionAvailable(ctx) {
  const c = ctx.params.choices.audition;
  const p = current(ctx);
  if (p.status !== 'active') return false;
  if (readCareer(ctx).contract === 'talent' || eraOf(ctx).audition !== null) return false;
  if (monthsSince(p.debutDay, ctx.date) < c.minMonthsSinceDebut) return false;
  return openAuditions(ctx).length > 0;
}

const auditionDef = {
  id: 'era.audition', version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'era.c.audition',
  choice: 'era.audition', priority: 2,
  eligible: (ctx) => auditionAvailable(ctx) && allowedAgain(ctx, 'era.audition', ctx.params.choices.audition),
  weight: (ctx) => {
    const c = ctx.params.choices.audition;
    const fit = openAuditions(ctx).some((a) => fits(ctx.params, a, current(ctx).format));
    return Math.min(1, c.monthly * spreadAt(ctx.params, ctx.date).agencyChance * (fit ? c.fitFactor : 1) * seekFactor(ctx));
  },
};

const auditionChoice = {
  id: 'era.audition', version: 1, track: 'life', textKey: 'era.c.audition', visibility: 'private', priority: 2,
  eligible: auditionAvailable,
  build: (ctx) => {
    const c = ctx.params.choices.audition;
    const agency = pickAgency(ctx, openAuditions(ctx), 'agency');
    const weeks = rangeInt(ctx, c.selectionWeeks, 'build', ctx.decision.decisionId, 'weeks');
    const prepMonths = rangeInt(ctx, c.prepMonths, 'build', ctx.decision.decisionId, 'prep');
    return {
      textKey: 'era.c.audition',
      args: { agencyId: agency.id, agency: agency.label, weeks, prepMonths },
      situation: { textKey: 'era.c.audition.situation', args: { agency: agency.label, size: sizeAt(agency, ctx.date), strength: agency.strength } },
      facts: [fact('selection', { weeks }), fact('ifPassed', { months: prepMonths }), fact('ifFailed')],
      options: [
        { id: 'apply', textKey: 'era.c.audition.apply', args: {}, facts: [fact('ifPassed', { months: prepMonths })] },
        { id: 'keep', textKey: 'era.c.audition.keep', args: {}, facts: [fact('noChange')] },
      ],
    };
  },
  apply: (ctx, inst, optionId) => {
    if (optionId !== 'apply') return { args: { optionId, agency: inst.args.agency } };
    const { agencyId, weeks, prepMonths } = inst.args;
    const resultDay = ctx.date + weeks * 7;
    eraOf(ctx).audition = { agencyId, decisionId: ctx.decision.decisionId, appliedDay: ctx.date, resultDay, prepMonths };
    addHistory(ctx, 'audition_apply', current(ctx).id, agencyId, {});
    ctx.schedule.event('era.audition.result', resultDay);
    return { args: { optionId, agency: inst.args.agency } };
  },
};

function passChance(ctx, agency) {
  const c = ctx.params.choices.audition.pass;
  const values = Object.values(ctx.skills.get()).sort((a, b) => b - a).slice(0, 3);
  const top = values.reduce((x, y) => x + y, 0) / values.length;
  const p = current(ctx);
  const tenure = Math.min(1, monthsSince(p.debutDay, ctx.date) / c.tenureMonths);
  const raw = c.base + c.skill * (top / 100) + c.fit * (fits(ctx.params, agency, p.format) ? 1 : 0) + c.tenure * tenure;
  return Math.min(c.max, Math.max(c.min, raw));
}

// 予定の日にだけ起こる（月ごとの抽選では重み0で起こらない）。
const auditionResultDef = {
  id: 'era.audition.result', version: 1, category: 'milestone', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'era.audition.result',
  eligible: (ctx) => {
    const a = eraOf(ctx).audition;
    return a !== null && a.resultDay === ctx.date;
  },
  apply: (ctx) => {
    const s = eraOf(ctx);
    const a = s.audition;
    s.audition = null;
    const agency = agencyOf(ctx.state.setup.world, a.agencyId);
    const size = sizeAt(agency, ctx.date);
    const p = current(ctx);
    const open = size === 'mid' || size === 'large';
    const passed = open && ctx.rng.uniform('audition', a.decisionId) < passChance(ctx, agency);
    if (!passed) {
      addHistory(ctx, 'audition_failed', p.id, agency.id, {});
      return { args: { passed: false, agency: agency.label }, targetIds: [p.id] };
    }
    const newId = ctx.persona.successor({ origin: 'audition', reason: 'audition', debutDay: addMonths(ctx.date, a.prepMonths) });
    const successor = ctx.persona.get(newId);
    const base = defaultCareer(ctx.params, ctx.state.setup, successor);
    s.careers[newId] = {
      agencyId: agency.id,
      contract: ctx.params.contract.sizes[size].type,
      joinedDay: ctx.date,
      model: { ...base.model, environment: base.model.mode === '3d' ? 'agency' : base.model.environment, origin: 'agency' },
      lastStage: size,
    };
    addHistory(ctx, 'audition_passed', p.id, agency.id, { successor: newId, debutDay: successor.debutDay });
    scheduleDissolution(ctx, newId, agency.id);
    return { args: { passed: true, agency: agency.label, debut: toIso(successor.debutDay) }, targetIds: [p.id, newId] };
  },
};

// ---------------- 独立・移籍（EV19） ----------------

function independenceOpen(ctx) {
  const c = ctx.params.choices.independence;
  const p = current(ctx);
  if (p.status !== 'active') return false;
  const career = readCareer(ctx);
  const agency = agencyOf(ctx.state.setup.world, career.agencyId);
  return Boolean(agency && sizeAt(agency, ctx.date) && monthsSince(career.joinedDay, ctx.date) >= c.minMonthsInAgency);
}

const SIZE_RANK = { small: 1, mid: 2, large: 3 };

function shrinking(ctx, agency) {
  const c = ctx.params.choices.independence;
  const now = sizeAt(agency, ctx.date);
  const before = sizeAt(agency, addMonths(ctx.date, -c.shrinkWindowMonths));
  return Boolean(now && before && SIZE_RANK[now] < SIZE_RANK[before]);
}

const independenceDef = {
  id: 'era.independence', version: 1, category: 'major', track: 'v', trigger: 'monthly', visibility: 'private', textKey: 'era.c.independence',
  choice: 'era.independence', priority: 2,
  eligible: (ctx) => independenceOpen(ctx) && allowedAgain(ctx, 'era.independence', ctx.params.choices.independence),
  weight: (ctx) => {
    const c = ctx.params.choices.independence;
    const agency = agencyOf(ctx.state.setup.world, readCareer(ctx).agencyId);
    return Math.min(1, c.monthly * spreadAt(ctx.params, ctx.date).independenceChance * (shrinking(ctx, agency) ? c.shrinkFactor : 1));
  },
};

const independenceChoice = {
  id: 'era.independence', version: 1, track: 'v', textKey: 'era.c.independence', visibility: 'private', priority: 2,
  eligible: independenceOpen,
  build: (ctx) => {
    const career = readCareer(ctx);
    const agency = agencyOf(ctx.state.setup.world, career.agencyId);
    const c = ctx.params.choices.independence;
    const support = career.contract === 'support';
    const options = [
      { id: 'stay', textKey: 'era.c.independence.stay', args: {}, facts: [fact('noChange')] },
      { id: 'leave', textKey: support ? 'era.c.independence.leave' : 'era.c.independence.reborn', args: { months: c.prepMonths }, facts: [support ? fact('samePersona') : fact('newPersona', { months: c.prepMonths })] },
    ];
    if (support) options.push({ id: 'leave_seek', textKey: 'era.c.independence.seek', args: { months: ctx.params.choices.seek.months }, facts: [fact('samePersona'), fact('seek', { months: ctx.params.choices.seek.months })] });
    return {
      textKey: 'era.c.independence',
      args: { agency: agency.label, contract: career.contract },
      situation: { textKey: 'era.c.independence.situation', args: { agency: agency.label, months: monthsSince(career.joinedDay, ctx.date) } },
      facts: [fact(support ? 'rightsSelf' : 'rightsAgency')],
      options,
    };
  },
  apply: (ctx, inst, optionId) => {
    if (optionId === 'stay') return { args: { optionId, agency: inst.args.agency } };
    const p = current(ctx);
    const career = careerNow(ctx);
    const agencyId = career.agencyId;
    const c = ctx.params.choices.independence;
    if (career.contract === 'support') {
      career.agencyId = null;
      career.contract = null;
      career.joinedDay = null;
      career.lastStage = null;
      if (optionId === 'leave_seek') eraOf(ctx).seekingUntil = addMonths(ctx.date, ctx.params.choices.seek.months);
      addHistory(ctx, 'leave', p.id, agencyId, { seek: optionId === 'leave_seek' });
      return { args: { optionId, agency: inst.args.agency }, visibility: 'public', targetIds: [p.id] };
    }
    const newId = ctx.persona.successor({ origin: 'independence', reason: 'independence', debutDay: addMonths(ctx.date, c.prepMonths) });
    addHistory(ctx, 'leave_reborn', p.id, agencyId, { successor: newId });
    return { args: { optionId, agency: inst.args.agency }, visibility: 'public', targetIds: [p.id] };
  },
};

// ---------------- 解散（EV20） ----------------

const dissolveChoice = {
  id: 'era.agency.dissolve', version: 1, track: 'v', textKey: 'era.c.dissolve', visibility: 'public', priority: 5, urgent: true,
  eligible: (ctx, payload) => {
    const p = current(ctx);
    if (!payload || p.id !== payload.personaId || p.status === 'ended') return false;
    return readCareer(ctx).agencyId === payload.agencyId;
  },
  build: (ctx, payload) => {
    const career = readCareer(ctx);
    const agency = agencyOf(ctx.state.setup.world, payload.agencyId);
    const d = ctx.params.choices.dissolution;
    const keeps = career.contract === 'support' || agency.rights === 'return';
    const options = keeps
      ? [
        { id: 'continue', textKey: 'era.c.dissolve.continue', args: {}, facts: [fact('samePersona')] },
        { id: 'continue_seek', textKey: 'era.c.dissolve.seek', args: { months: ctx.params.choices.seek.months }, facts: [fact('samePersona'), fact('seek', { months: ctx.params.choices.seek.months })] },
        { id: 'reborn', textKey: 'era.c.dissolve.reborn', args: { months: d.quickPrepMonths }, facts: [fact('newPersona', { months: d.quickPrepMonths })] },
      ]
      : [
        { id: 'prep_quick', textKey: 'era.c.dissolve.quick', args: { months: d.quickPrepMonths }, facts: [fact('newPersona', { months: d.quickPrepMonths })] },
        { id: 'prep_slow', textKey: 'era.c.dissolve.slow', args: { months: d.slowPrepMonths }, facts: [fact('newPersona', { months: d.slowPrepMonths })] },
      ];
    return {
      textKey: 'era.c.dissolve',
      args: { agency: agency.label, keeps },
      situation: { textKey: 'era.c.dissolve.situation', args: { agency: agency.label } },
      facts: [fact(keeps ? 'rightsReturn' : 'rightsRetained')],
      options,
    };
  },
  apply: (ctx, inst, optionId) => {
    const p = current(ctx);
    const career = careerNow(ctx);
    const agencyId = career.agencyId;
    career.agencyId = null;
    career.contract = null;
    career.joinedDay = null;
    career.lastStage = null;
    addHistory(ctx, 'dissolved', p.id, agencyId, { optionId });
    if (optionId === 'continue_seek') eraOf(ctx).seekingUntil = addMonths(ctx.date, ctx.params.choices.seek.months);
    const option = inst.options.find((o) => o.id === optionId);
    if (['reborn', 'prep_quick', 'prep_slow'].includes(optionId)) {
      ctx.persona.successor({ origin: 'dissolution', reason: 'dissolution', debutDay: addMonths(ctx.date, option.args.months) });
    }
    return { args: { optionId, agency: inst.args.agency }, targetIds: [p.id] };
  },
};

// ---------------- 成長・縮小（EV18）、3D（EV10）、解禁（D3） ----------------

const stageDef = {
  id: 'era.agency.stage', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'era.agency.stage',
  eligible: (ctx) => {
    const p = current(ctx);
    if (p.status === 'ended') return false;
    const career = readCareer(ctx);
    const agency = agencyOf(ctx.state.setup.world, career.agencyId);
    const size = agency ? sizeAt(agency, ctx.date) : null;
    return Boolean(size && career.lastStage && size !== career.lastStage);
  },
  apply: (ctx) => {
    const career = careerNow(ctx);
    const agency = agencyOf(ctx.state.setup.world, career.agencyId);
    const from = career.lastStage;
    const to = sizeAt(agency, ctx.date);
    career.lastStage = to;
    addHistory(ctx, 'stage', current(ctx).id, agency.id, { from, to });
    return { args: { agency: agency.label, from, to, grew: SIZE_RANK[to] > SIZE_RANK[from] } };
  },
};

const providedDef = {
  id: 'era.model.provided', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'era.model.provided',
  eligible: (ctx) => {
    const p = current(ctx);
    if (p.status !== 'active') return false;
    const career = readCareer(ctx);
    if (career.contract !== 'talent' || career.model.mode === '3d') return false;
    const agency = agencyOf(ctx.state.setup.world, career.agencyId);
    const size = agency ? sizeAt(agency, ctx.date) : null;
    const after = size ? ctx.params.contract.sizes[size].provide3dAfterMonths : null;
    return after !== null && monthsSince(career.joinedDay, ctx.date) >= after;
  },
  apply: (ctx) => {
    const career = careerNow(ctx);
    career.model = { mode: '3d', environment: 'agency', since: ctx.date, origin: 'agency' };
    addHistory(ctx, 'model_provided', current(ctx).id, career.agencyId, {});
    return { args: { agency: agencyOf(ctx.state.setup.world, career.agencyId).label }, targetIds: [current(ctx).id] };
  },
};

const updateDef = {
  id: 'era.model.update', version: 1, category: 'milestone', track: 'v', trigger: 'monthly', visibility: 'public', textKey: 'era.model.update',
  weight: 'model3d.updateMonthly',
  eligible: (ctx) => {
    const p = current(ctx);
    if (p.status !== 'active' || readCareer(ctx).model.mode !== '3d') return false;
    const last = eraOf(ctx).notes.lastModelUpdate;
    return last === null || monthsSince(last, ctx.date) >= ctx.params.model3d.updateCooldownMonths;
  },
  apply: (ctx) => {
    const career = careerNow(ctx);
    const agency = agencyOf(ctx.state.setup.world, career.agencyId);
    const size = agency ? sizeAt(agency, ctx.date) : null;
    const share = supportOf(ctx.params, size ? agency : null, size, career.contract).costShare;
    const cost = Math.floor(ctx.params.model3d.updateCostYen * (1 - share));
    if (cost > 0 && !ctx.ledger.spendOptional({ txId: ctx.ledger.txId('model3d', toIso(ctx.date)), kind: 'activityCost', category: 'model3d', amountYen: cost })) return false;
    const kinds = ctx.params.model3d.updateKinds;
    const kind = kinds[Math.floor(ctx.rng.uniform('modelUpdate', toIso(ctx.date)) * kinds.length)];
    eraOf(ctx).notes.lastModelUpdate = ctx.date;
    addHistory(ctx, 'model_update', current(ctx).id, career.agencyId, { kind });
    return { args: { kind, costYen: cost }, targetIds: [current(ctx).id] };
  },
};

const unlockDef = {
  id: 'era.unlock.shorts', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'era.unlock.shorts', once: true,
  eligible: (ctx) => {
    const day = unlockDay(ctx.params, 'shorts');
    const p = current(ctx);
    return day !== null && ctx.state.run.startDate < day && ctx.date >= day && p.status === 'active' && ['shorts', 'mixed'].includes(p.format);
  },
  apply: () => ({ args: {} }),
};

// 期間の進行の番号5: 今の名義の所属がまだなければ作る（生活から頼まれた後継の名義は個人）。
export function syncCareer(ctx) {
  careerNow(ctx);
}

export const EVENT_DEFS = Object.freeze([offerDef, auditionDef, auditionResultDef, independenceDef, stageDef, providedDef, updateDef, unlockDef]);
export const CHOICES = Object.freeze([offerChoice, auditionChoice, independenceChoice, dissolveChoice]);
