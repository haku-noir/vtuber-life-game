// 生活の状態 areas.life（LIFE D2）。開始時に人物の開始設定から作り、検査する。
// 人には名前を付けず、種類ごとの連番のid（fr、np、nc）と役割の言葉で表す。

import { addMonths, fromDay, toDay } from '../core/calendar.js';

export const PROFILES = Object.freeze(['salary', 'shift', 'student', 'creative', 'care', 'homemaker', 'parttime', 'none']);
export const REGIONS = Object.freeze(['regional_family_home', 'regional_city', 'metropolitan_area']);
export const HOUSEHOLD_STATUSES = Object.freeze(['single', 'dating', 'married', 'partnered']);
export const INCOME_BANDS = Object.freeze(['low', 'mid', 'high']);
export const PERSON_KINDS = Object.freeze(['friend', 'partner', 'acquaintance']);
export const PERSON_STATES = Object.freeze(['normal', 'estranged', 'ended']);
export const PERSON_ORIGINS = Object.freeze(['start', 'old', 'work', 'hobby', 'met']);
export const MODIFIER_KINDS = Object.freeze(['pace', 'busy', 'move', 'together', 'slots']);
export const HIATUS_KINDS = Object.freeze(['rest', 'family', 'consider']);

export function lifeOf(ctx) {
  return ctx.state.areas.life;
}

// 今の名義（核の ctx.persona.current() と同じ決まり: 終了でない最後の名義。全部が終了なら最後の名義）。ERA D8。
export function mainPersona(state) {
  for (let i = state.personas.length - 1; i >= 0; i -= 1) {
    if (state.personas[i].status !== 'ended') return state.personas[i];
  }
  return state.personas[state.personas.length - 1];
}

function idNumber(id) {
  const n = Number(String(id).replace(/^[a-z]+/, ''));
  return Number.isSafeInteger(n) ? n : 0;
}

// 学業の終わりの日（LIFE D7）: 22歳になった後の最初の4月1日。開始時に22歳以上なら開始から1年以上後の最初の4月1日。
export function studentEndDay(person, startDate) {
  const from = person.ageAtStart >= 22 ? addMonths(startDate, 12) : addMonths(person.birthDay, 22 * 12);
  const { y } = fromDay(from);
  const april = toDay(y, 4, 1);
  return april >= from ? april : toDay(y + 1, 4, 1);
}

// 繰り返し登場する人（LIFE D2）。relationSinceDay は交際・婚姻の始まり、stateSinceDay は今の関係の状態になった日。
export function newPerson(fields) {
  return {
    id: fields.id,
    kind: fields.kind,
    origin: fields.origin,
    sinceDay: fields.sinceDay,
    relationSinceDay: fields.kind === 'partner' ? fields.sinceDay : null,
    good: fields.good,
    tension: 0,
    state: 'normal',
    stateSinceDay: fields.sinceDay,
    hintCount: 0,
    neglectWeeks: 0,
    lastMetDay: null,
    knowsActivity: fields.knowsActivity,
    eventIds: [],
  };
}

// 開始時の生活（slice.init）。人物の値を写し、友人を作る。
export function initLife(ctx) {
  const { person } = ctx.state.setup;
  const p = ctx.params;
  const start = ctx.state.run.startDate;
  const hh = person.household;
  const partner = hh.partner;
  const people = [];
  if (partner) {
    people.push(newPerson({ id: partner.id, kind: 'partner', origin: 'start', sinceDay: start, good: partner.goodness, knowsActivity: true }));
  }
  const sociability = person.coreDisposition.sociability;
  // 社交性0〜1を等しい幅に分けて、基本の人数に0〜initialPerSociability人を足す（1〜3人）。
  const extra = Math.min(p.friends.initialPerSociability, Math.floor(sociability * (p.friends.initialPerSociability + 1)));
  const friendCount = Math.min(p.friends.max, p.friends.initialBase + extra);
  const [goodLo, goodHi] = p.friends.goodInitial;
  for (let n = 1; n <= friendCount; n += 1) {
    const s = ctx.rng.stream('init', 'friend', n);
    people.push(newPerson({
      id: `fr${n}`,
      kind: 'friend',
      origin: 'old',
      sinceDay: start,
      good: s.range(goodLo, goodHi),
      knowsActivity: s.chance(p.friends.knowsActivityChance),
    }));
  }
  const children = hh.children.map((c) => ({ id: c.id, birthDay: addMonths(start, -c.ageMonthsAtStart) }));
  const work = person.work;
  const schoolEnd = work.profile === 'student' ? studentEndDay(person, start) : null;
  // 学生は学業の終わりの日に就職の選択を予定する（LIFE D7。観察の終わりより後なら予定しない）。
  if (schoolEnd !== null) ctx.schedule.choice('life.job.first', schoolEnd);
  return {
    job: {
      profile: work.profile,
      incomeYen: work.monthlyIncomeYen,
      hoursPerWeek: work.hoursPerWeek,
      sinceDay: start,
      studentEndDay: schoolEnd,
      extra: null,
    },
    home: { region: person.life.region, startRegion: person.life.region, sinceDay: start, commute: false, apart: false, moveOffers: 0 },
    household: {
      status: hh.status,
      singleParent: hh.singleParent === true,
      partnerId: partner ? partner.id : null,
      cohabiting: partner ? partner.cohabiting === true : false,
      careShare: partner && partner.careShare !== null && partner.careShare !== undefined ? partner.careShare : null,
      incomeBand: partner && partner.incomeBand ? partner.incomeBand : null,
      birthRole: hh.birthRole,
      livingCostFactor: 1,
      children,
    },
    people,
    week: null,
    recentWeeks: [],
    over45Streak: 0,
    monthAcc: null,
    modifiers: [],
    personaId: mainPersona(ctx.state).id,
    hiatus: null,
    family: { childWishCount: 0, nextChildWishDay: null, plan: null },
    offers: [],
    pendingHints: [],
    pendingResponses: [],
    history: [],
    ending: null,
    nextIds: {
      friend: friendCount + 1,
      partner: Math.max(0, ...people.filter((x) => x.kind === 'partner').map((x) => idNumber(x.id))) + 1,
      child: Math.max(0, ...children.map((c) => idNumber(c.id))) + 1,
      history: 1,
      modifier: 1,
    },
  };
}

// 検査（17.4、LIFE D2）。問題の一覧を返す（空なら正しい）。
export function validateLife(state, params) {
  const out = [];
  const life = state.areas.life;
  if (!life || typeof life !== 'object') return ['life state is missing'];
  const { startDate, endDate } = state.run;
  const isInt = (v) => Number.isSafeInteger(v);
  const isYen = (v) => isInt(v) && v >= 0;
  const isHours = (v) => Number.isFinite(v) && v >= 0;
  const inRun = (d) => isInt(d) && d >= startDate && d <= endDate;
  const score = (v) => Number.isFinite(v) && v >= 0 && v <= 100;

  const job = life.job;
  if (!job || !PROFILES.includes(job.profile)) out.push(`job.profile is invalid: ${job && job.profile}`);
  else {
    if (!isYen(job.incomeYen)) out.push('job.incomeYen must be a non-negative integer');
    if (!isHours(job.hoursPerWeek)) out.push('job.hoursPerWeek must be a non-negative number');
    if (!inRun(job.sinceDay)) out.push('job.sinceDay is outside the run');
    if (job.studentEndDay !== null && !isInt(job.studentEndDay)) out.push('job.studentEndDay must be a day or null');
    if (job.extra !== null && !(job.extra && isYen(job.extra.incomeYen) && isHours(job.extra.hoursPerWeek))) out.push('job.extra is invalid');
  }

  const home = life.home;
  if (!home || !REGIONS.includes(home.region) || !REGIONS.includes(home.startRegion)) out.push('home.region is invalid');
  else {
    if (!inRun(home.sinceDay)) out.push('home.sinceDay is outside the run');
    if (typeof home.commute !== 'boolean' || typeof home.apart !== 'boolean') out.push('home.commute and home.apart must be booleans');
    if (!isInt(home.moveOffers) || home.moveOffers < 0) out.push('home.moveOffers must be a non-negative integer');
  }

  const ids = new Set();
  for (const x of life.people) {
    if (ids.has(x.id)) out.push(`duplicate person id ${x.id}`);
    ids.add(x.id);
    if (!/^(fr|np)[0-9]+$/.test(x.id)) out.push(`person id ${x.id} has an unknown prefix`);
    if (!PERSON_KINDS.includes(x.kind) || !PERSON_STATES.includes(x.state) || !PERSON_ORIGINS.includes(x.origin)) out.push(`person ${x.id} has an invalid kind, state or origin`);
    if (!score(x.good) || !score(x.tension)) out.push(`person ${x.id} good/tension out of range`);
    if (!inRun(x.sinceDay) || !inRun(x.stateSinceDay)) out.push(`person ${x.id} sinceDay is outside the run`);
    if (x.relationSinceDay !== null && !inRun(x.relationSinceDay)) out.push(`person ${x.id} relationSinceDay is outside the run`);
    if (!isInt(x.hintCount) || x.hintCount < 0 || !isInt(x.neglectWeeks) || x.neglectWeeks < 0) out.push(`person ${x.id} counters are invalid`);
    if (x.lastMetDay !== null && !inRun(x.lastMetDay)) out.push(`person ${x.id} lastMetDay is outside the run`);
    if (typeof x.knowsActivity !== 'boolean' || !Array.isArray(x.eventIds)) out.push(`person ${x.id} fields are invalid`);
  }
  if (life.people.length > params.limits.people) out.push('too many people');

  const hh = life.household;
  if (!hh || !HOUSEHOLD_STATUSES.includes(hh.status)) out.push('household.status is invalid');
  else {
    if (!params.household.birthRoles.includes(hh.birthRole)) out.push(`household.birthRole is invalid: ${hh.birthRole}`);
    if (hh.partnerId !== null) {
      const partner = life.people.find((x) => x.id === hh.partnerId);
      if (!partner || partner.kind !== 'partner') out.push(`household.partnerId ${hh.partnerId} does not name a partner`);
    }
    if (hh.careShare !== null && !(Number.isFinite(hh.careShare) && hh.careShare >= 0 && hh.careShare <= 1)) out.push('household.careShare must be 0..1 or null');
    if (hh.incomeBand !== null && !INCOME_BANDS.includes(hh.incomeBand)) out.push('household.incomeBand is invalid');
    if (!(Number.isFinite(hh.livingCostFactor) && hh.livingCostFactor > 0)) out.push('household.livingCostFactor must be positive');
    const childIds = new Set();
    for (const c of hh.children) {
      if (!/^nc[0-9]+$/.test(c.id) || childIds.has(c.id)) out.push(`child id ${c.id} is invalid or duplicated`);
      childIds.add(c.id);
      if (!isInt(c.birthDay) || c.birthDay > endDate) out.push(`child ${c.id} birthDay is invalid`);
    }
  }

  if (!Array.isArray(life.recentWeeks) || life.recentWeeks.length > params.limits.recentWeeks) out.push('recentWeeks is invalid');
  else {
    for (const w of life.recentWeeks) {
      if (!isInt(w.index) || ![w.freeHours, w.availableHours, w.activityHours, w.privateHours, w.hiatusDays].every(isHours)) out.push(`recent week ${w.index} is invalid`);
    }
  }
  if (!isInt(life.over45Streak) || life.over45Streak < 0) out.push('over45Streak is invalid');
  for (const m of life.modifiers) {
    if (!MODIFIER_KINDS.includes(m.kind) || !isInt(m.fromDay) || !isInt(m.untilDay) || m.untilDay <= m.fromDay) out.push(`modifier ${m.id} is invalid`);
    if (!(Number.isFinite(m.factor) && m.factor > 0) || !isHours(m.hours)) out.push(`modifier ${m.id} values are invalid`);
  }

  // 休止は生活が最後に合わせた名義のもの。名義が替わった直後（次の期間の始めに合わせる前）は休止の印を比べない（LIFE D13）。
  const persona = state.personas.find((p) => p.id === life.personaId);
  if (!persona) out.push(`personaId names no persona: ${life.personaId}`);
  else if (persona.id === mainPersona(state).id) {
    if (life.hiatus !== null) {
      if (!HIATUS_KINDS.includes(life.hiatus.kind)) out.push('hiatus.kind is invalid');
      if (persona.status !== 'hiatus') out.push('life has a hiatus but the persona is not on hiatus');
    } else if (persona.status === 'hiatus') out.push('the persona is on hiatus but life has no hiatus');
  } else if (life.hiatus !== null && !HIATUS_KINDS.includes(life.hiatus.kind)) out.push('hiatus.kind is invalid');

  for (const id of [...life.pendingHints, ...life.pendingResponses]) {
    if (!life.people.some((x) => x.id === id)) out.push(`pending hint ${id} names no person`);
  }
  if (life.history.length > params.limits.history) out.push('history is too long');
  for (const h of life.history) {
    if (!inRun(h.day)) out.push(`history ${h.id} day is outside the run`);
  }
  if (life.ending !== null && !(inRun(life.ending.day) && typeof life.ending.reason === 'string')) out.push('ending is invalid');
  return out;
}

// 年表の行を足す（LIFE D2。仕事・住まい・世帯・人・休止・終わり・名義の交代の変化だけ）。
export function addHistory(life, day, kind, data = {}) {
  const id = `lh${String(life.nextIds.history).padStart(4, '0')}`;
  life.nextIds.history += 1;
  life.history.push({ id, day, kind, eventId: null, data });
  return id;
}

export const HISTORY_KINDS = Object.freeze(['job', 'home', 'household', 'person', 'hiatus', 'end', 'persona']);
