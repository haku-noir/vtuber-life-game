// 中の人の人物（PersonTemplate。PERSON D1〜D6）。人物シードだけから、仕様P-18の順に1度だけ作る。
// 項目ごとに鍵の付いた乱数で引くので、ある項目の候補を変えても他の項目の値はずれない。

import { addMonths, ageOn, fromDay, isLeapYear, toDay } from '../core/calendar.js';
import { exp } from '../core/detmath.js';
import { hashJson } from '../core/hash.js';
import { bindRng } from '../core/rng.js';
import { clamp, pickRow, roundTo, steppedInt } from './draw.js';
import { generateHousehold } from './household.js';

export const PERSON_ID = 'ps1';

// 誕生日から開始日までの満の月数。
export function monthsBetween(birthDay, day) {
  const b = fromDay(birthDay);
  const t = fromDay(day);
  return (t.y - b.y) * 12 + (t.m - b.m) - (t.d < b.d ? 1 : 0);
}

// startDate の時点で満 age 歳になる誕生日の範囲 [lo, hi]。
export function birthDayRange(startDate, age) {
  let hi = addMonths(startDate, -12 * age);
  while (ageOn(hi, startDate) < age) hi -= 1;
  while (ageOn(hi + 1, startDate) === age && hi + 1 < startDate) hi += 1;
  let lo = addMonths(startDate, -12 * (age + 1));
  while (ageOn(lo, startDate) > age) lo += 1;
  while (ageOn(lo - 1, startDate) === age) lo -= 1;
  return { lo, hi };
}

// 年齢の重み exp(-0.5*((a-mean)/sd)^2)（P-18a。指数は核の detmath）。
export function ageWeights(age) {
  const weights = [];
  for (let a = age.min; a <= age.max; a += 1) {
    const z = (a - age.mean) / age.sd;
    weights.push(exp(-0.5 * z * z));
  }
  return weights;
}

// 開始年と年齢で成り立つ経歴の候補（PERSON D3）。
export function eligibleCategories(params, startYear, age) {
  const out = [];
  for (const cat of params.background.categories) {
    const candidates = cat.candidates.filter((c) => age >= c.minAge && age <= c.maxAge && startYear >= c.minYear && startYear <= c.maxYear);
    if (candidates.length > 0) out.push({ ...cat, candidates });
  }
  return out;
}

function findCandidate(params, id) {
  for (const cat of params.background.categories) {
    const found = cat.candidates.find((c) => c.id === id);
    if (found) return { cat, cand: found };
  }
  throw new RangeError(`unknown background: ${id}`);
}

// 経歴の記録（PERSON D3）。月はすべて人物の月齢。
function careerRecords(params, rng, cand, ageMonths) {
  if (ageMonths < cand.minAge * 12) throw new RangeError(`background ${cand.id} needs age ${cand.minAge} or more`);
  const s = rng.stream('career');
  const adult = params.background.adultAge * 12;
  const hoursPerYear = steppedInt(s, params.background.experienceHoursPerYear, 1);
  const bgHours = cand.axes.length > 0 ? hoursPerYear : null;
  const employment = [];
  const education = [];
  const experience = [];
  let profile = cand.lifeProfile;
  if (cand.kind === 'employment') {
    const start = s.range(cand.minAge * 12, ageMonths);
    employment.push({ id: 'pe1', backgroundId: cand.id, profile, startAgeMonths: start, endAgeMonths: null, axes: [...cand.axes], hoursPerYear: bgHours });
  } else if (cand.kind === 'education') {
    const start = s.range(Math.max(adult, ageMonths - params.background.educationMaxMonths), ageMonths);
    education.push({ id: 'pd1', backgroundId: cand.id, startAgeMonths: start, endAgeMonths: null, axes: [...cand.axes], hoursPerYear: bgHours });
    profile = 'student';
    const job = s.range(adult, ageMonths);
    employment.push({ id: 'pe1', backgroundId: null, profile: 'part_time', startAgeMonths: job, endAgeMonths: null, axes: [], hoursPerYear: null });
  } else if (cand.kind === 'experience') {
    const start = s.range(adult, ageMonths);
    const end = s.range(start, ageMonths);
    experience.push({ id: 'px1', source: 'background', backgroundId: cand.id, startAgeMonths: start, endAgeMonths: end, axes: [...cand.axes], hoursPerYear: bgHours });
    const job = s.range(adult, ageMonths);
    employment.push({ id: 'pe1', backgroundId: null, profile, startAgeMonths: job, endAgeMonths: null, axes: [], hoursPerYear: null });
  } else {
    throw new RangeError(`unknown background kind: ${cand.kind}`);
  }
  return { employment, education, experience, profile };
}

// 記録の期間のうち、経験として数える月数（続いている記録は開始時まで、最大 maxMonths）。
export function experienceMonths(record, ageMonths, maxMonths) {
  const end = record.endAgeMonths ?? ageMonths;
  return Math.min(Math.max(0, end - record.startAgeMonths), maxMonths);
}

// 経歴の記録（axes と hoursPerYear を持つもの）が各軸に足す時間（PERSON D4）。
export function backgroundHours(params, records, ageMonths) {
  const hours = Object.fromEntries(params.skills.axes.map((a) => [a, 0]));
  for (const r of records) {
    if (!r.axes || r.axes.length === 0 || r.hoursPerYear === null) continue;
    const months = experienceMonths(r, ageMonths, params.background.experienceMaxMonths);
    for (const axis of r.axes) hours[axis] += Math.floor((months * r.hoursPerYear) / 12);
  }
  return hours;
}

// 初期の技術 5 + 適性×20 + 時間×0.08 を四捨五入して0〜100（P-18a、PERSON D4）。
export function skillFromHours(params, aptitude, hours) {
  const k = params.skill;
  return clamp(Math.round(k.base + aptitude * k.aptitudeScale + hours * k.gainPerHour), 0, k.max);
}

// 人物を作る。pin は試験のためだけに開始年・年齢・経歴を固定する（PERSON D11。src/api.js からは渡せない）。
export function generatePerson(params, personSeed, { pin = {} } = {}) {
  const rng = bindRng('person', personSeed);

  // 開始年月日と年齢（D2）
  const years = params.start.years;
  const startYear = pin.startYear ?? years[rng.weighted(years.map(() => 1), 'startYear')];
  const yearDays = isLeapYear(startYear) ? 366 : 365;
  const startDate = toDay(startYear, 1, 1) + rng.stream('startDate').int(yearDays);
  const ageAtStart = pin.ageAtStart ?? params.age.min + rng.weighted(ageWeights(params.age), 'age');
  const { lo, hi } = birthDayRange(startDate, ageAtStart);
  const birthDay = lo + rng.stream('birthDay').int(hi - lo + 1);
  const ageMonthsAtStart = monthsBetween(birthDay, startDate);

  // 経歴（D3）
  let cat;
  let cand;
  if (pin.backgroundId) {
    ({ cat, cand } = findCandidate(params, pin.backgroundId));
  } else {
    const cats = eligibleCategories(params, startYear, ageAtStart);
    cat = pickRow(rng, cats, 'bgCategory');
    cand = pickRow(rng, cat.candidates, 'background');
  }
  const records = careerRecords(params, rng, cand, ageMonthsAtStart);

  // 趣味の練習と適性（D3、D4）。軸ごとに別の乱数。
  const aptitude = {};
  const hobbyHours = {};
  const practice = [];
  for (const axis of params.skills.axes) {
    const s = rng.stream('practice', axis);
    const yearsOf = s.range(params.practice.years.min, params.practice.years.max);
    const hoursPerYear = s.range(params.practice.hoursPerYear.min, params.practice.hoursPerYear.max);
    const apt = params.practice.aptitude;
    aptitude[axis] = roundTo(apt.min + s.next() * (apt.max - apt.min), 3);
    const start = s.range(params.practice.earliestAge * 12, ageMonthsAtStart - yearsOf * 12);
    hobbyHours[axis] = yearsOf * hoursPerYear;
    if (yearsOf > 0) {
      practice.push({ source: 'hobby', backgroundId: null, startAgeMonths: start, endAgeMonths: start + yearsOf * 12, axes: [axis], hoursPerYear });
    }
  }
  const experience = [...records.experience];
  practice.forEach((r, i) => experience.push({ id: `px${records.experience.length + i + 1}`, ...r }));

  const bgHours = backgroundHours(params, [...records.employment, ...records.education, ...records.experience], ageMonthsAtStart);
  const skillsInitial = {};
  for (const axis of params.skills.axes) skillsInitial[axis] = skillFromHours(params, aptitude[axis], hobbyHours[axis] + bgHours[axis]);

  // 今の仕事（D3）
  const prof = params.work.profiles[records.profile];
  const ws = rng.stream('work');
  const work = {
    profile: records.profile,
    backgroundId: cand.kind === 'employment' ? cand.id : null,
    monthlyIncomeYen: steppedInt(ws, prof.monthlyIncomeYen, params.work.incomeStepYen),
    hoursPerWeek: ws.range(prof.hoursPerWeek.min, prof.hoursPerWeek.max),
  };

  // 生活条件（D5）
  const life = {
    region: pickRow(rng, params.life.regions, 'region').value,
    motivation: pickRow(rng, params.life.motivations, 'motivation').value,
    livingCostYen: steppedInt(rng.stream('livingCost'), params.life.livingCostYen, params.life.moneyStepYen),
    openingBalanceYen: steppedInt(rng.stream('openingBalance'), params.life.openingBalanceYen, params.life.moneyStepYen),
  };

  // 婚姻・家族（D5）
  const hh = generateHousehold(params, rng, { ageAtStart, ageMonthsAtStart, backgroundId: cand.id, adultAge: params.background.adultAge });

  // 基本気質と普段の言い回し（D6）
  const coreDisposition = {};
  for (const axis of params.disposition.axes) coreDisposition[axis] = roundTo(rng.uniform('disposition', axis), params.disposition.decimals);
  const naturalSpeech = {
    firstPerson: pickRow(rng, params.naturalSpeech.firstPerson, 'speechFirstPerson').value,
    acknowledgement: pickRow(rng, params.naturalSpeech.acknowledgement, 'speechAck').value,
  };

  // 初期所属（D6）: 最長の練習・経験の年数と開始年の条件。
  const maxPracticeYears = Math.max(
    0,
    ...experience.map((r) => Math.floor(experienceMonths(r, ageMonthsAtStart, Number.MAX_SAFE_INTEGER) / 12)),
    ...[...records.employment, ...records.education].filter((r) => r.axes.length > 0)
      .map((r) => Math.floor(experienceMonths(r, ageMonthsAtStart, Number.MAX_SAFE_INTEGER) / 12)),
  );
  const affiliations = params.affiliation.candidates.filter((a) => startYear >= a.minYear && maxPracticeYears >= a.minPracticeYears);
  const affiliation = pickRow(rng, affiliations, 'affiliation').value;

  const person = {
    id: PERSON_ID,
    startYear,
    startDate,
    ageAtStart,
    ageMonthsAtStart,
    birthDay,
    background: { id: cand.id, category: cat.key, kind: cand.kind, lifeProfile: cand.lifeProfile, label: cand.label },
    work,
    career: { employment: records.employment, education: records.education, experience, qualifications: [] },
    aptitude,
    skillsInitial,
    life,
    household: hh.household,
    coreDisposition,
    coreDispositionHash: hashJson(coreDisposition),
    naturalSpeech,
    affiliation,
  };
  return { person, householdProvenance: hh.provenance };
}
