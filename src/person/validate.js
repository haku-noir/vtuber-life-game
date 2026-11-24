// 開始設定の検査（PERSON D11、仕様17.4）。slice.validate(state, params) から呼ばれ、問題の一覧を返す（空なら正しい）。
// 開始設定は凍結されているので、境界ごとの検査では気質のハッシュの一致（AT72）も確かめる。

import { ageOn, fromDay } from '../core/calendar.js';
import { hashJson } from '../core/hash.js';
import { HOUSEHOLD_STATUSES, PARTNER_ID } from './household.js';
import { ENTRIES, HOWS, sanitizeItem } from './choices.js';
import { CUSTOM, ITEMS, METHODS, STYLE_NATURAL, WORLD_PREFIX, setupItem } from './items.js';
import { monthsBetween, PERSON_ID } from './person.js';
import { characterFactsOf } from './vsetup.js';

const isInt = (v) => Number.isSafeInteger(v);
const inRange = (v, r) => isInt(v) && v >= r.min && v <= r.max;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function keysEqual(obj, keys) {
  if (!isObj(obj)) return false;
  const got = Object.keys(obj).sort();
  const want = [...keys].sort();
  return got.length === want.length && got.every((k, i) => k === want[i]);
}

function candidateOf(params, id) {
  for (const cat of params.background.categories) {
    const cand = cat.candidates.find((c) => c.id === id);
    if (cand) return { cat, cand };
  }
  return null;
}

function checkRecords(out, params, person) {
  const career = person.career;
  if (!isObj(career) || !keysEqual(career, ['employment', 'education', 'experience', 'qualifications'])) {
    out.push('career must have employment, education, experience and qualifications');
    return;
  }
  if (career.qualifications.length !== 0) out.push('qualifications must be empty (not inferred)');
  const ageMonths = person.ageMonthsAtStart;
  const earliest = params.practice.earliestAge * 12;
  const adult = params.background.adultAge * 12;
  const ids = new Set();
  const all = [...career.employment, ...career.education, ...career.experience];
  for (const r of all) {
    if (typeof r.id !== 'string' || ids.has(r.id)) out.push(`career record id is missing or duplicated: ${r.id}`);
    ids.add(r.id);
    const end = r.endAgeMonths ?? ageMonths;
    if (!isInt(r.startAgeMonths) || !isInt(end) || r.startAgeMonths < earliest || r.startAgeMonths > end || end > ageMonths) {
      out.push(`career record ${r.id} has an impossible period`);
    }
    if (!Array.isArray(r.axes) || r.axes.some((a) => !params.skills.axes.includes(a))) out.push(`career record ${r.id} has bad axes`);
    if (r.backgroundId !== null) {
      const found = candidateOf(params, r.backgroundId);
      if (!found) out.push(`career record ${r.id} has an unknown background`);
      else if (r.startAgeMonths < Math.max(adult, found.cand.minAge * 12)) out.push(`career record ${r.id} starts below the minimum age`);
    }
  }
  if (career.employment.some((r) => r.startAgeMonths < adult)) out.push('a job starts below the adult age');
  const ongoingJobs = career.employment.filter((r) => r.endAgeMonths === null).length;
  if (ongoingJobs > 1) out.push('only one ongoing job is allowed');
  const ongoingStudy = career.education.filter((r) => r.endAgeMonths === null).length;
  if (ongoingStudy > 0 && person.work.profile !== 'student') out.push('ongoing study needs the student profile');
}

function checkHousehold(out, params, person) {
  const hh = person.household;
  if (!isObj(hh)) { out.push('household is missing'); return; }
  const h = params.household;
  if (!HOUSEHOLD_STATUSES.includes(hh.status)) out.push(`household status is invalid: ${hh.status}`);
  const union = hh.status === 'married' || hh.status === 'partnered';
  if (hh.status === 'single') {
    if (hh.partner !== null) out.push('a single person has no partner');
  } else if (!isObj(hh.partner) || hh.partner.id !== PARTNER_ID) {
    out.push('partner is missing');
  } else {
    const p = hh.partner;
    if (p.cohabiting !== union) out.push('partner cohabiting must match the status');
    if (!inRange(p.goodness, h.goodness)) out.push('partner goodness out of range');
    if (union) {
      if (!h.partnerIncomeBands.some((b) => b.value === p.incomeBand)) out.push('partner income band is invalid');
      if (!(typeof p.careShare === 'number' && p.careShare * 100 >= h.careSharePercent.min - 1e-9 && p.careShare * 100 <= h.careSharePercent.max + 1e-9)) out.push('partner careShare out of range');
    } else if (p.incomeBand !== null || p.careShare !== null) {
      out.push('a partner living apart has no income band or care share');
    }
  }
  if (typeof hh.singleParent !== 'boolean' || (hh.singleParent && union)) out.push('singleParent is invalid');
  if (!Array.isArray(hh.children)) { out.push('children must be a list'); return; }
  if (hh.singleParent && hh.children.length === 0) out.push('a single parent has children');
  if (!union && !hh.singleParent && hh.children.length > 0) out.push('children need a union or a single parent');
  const maxChild = person.ageMonthsAtStart - params.background.adultAge * 12;
  hh.children.forEach((c, i) => {
    if (c.id !== `nc${i + 1}`) out.push(`child id must be nc${i + 1}`);
    if (!isInt(c.ageMonthsAtStart) || c.ageMonthsAtStart < 0 || c.ageMonthsAtStart > maxChild || c.ageMonthsAtStart > h.childAge.maxYears * 12 + 11) {
      out.push(`child ${c.id} has an impossible age`);
    }
    if (i > 0 && c.ageMonthsAtStart > hh.children[i - 1].ageMonthsAtStart) out.push('children must be ordered from the oldest');
  });
  const roles = h.birthRoles.map((r) => r.value);
  if (hh.status === 'single' ? hh.birthRole !== h.birthRoleNone : !roles.includes(hh.birthRole)) out.push('birthRole is invalid');
}

function checkPerson(out, params, person) {
  if (!isObj(person)) { out.push('setup.person is missing'); return; }
  if (person.id !== PERSON_ID) out.push(`person id must be ${PERSON_ID}`);
  if (!params.start.years.includes(person.startYear)) out.push('startYear is outside the years');
  if (!isInt(person.startDate) || fromDay(person.startDate).y !== person.startYear) out.push('startDate is not in startYear');
  if (!inRange(person.ageAtStart, { min: params.age.min, max: params.age.max })) out.push('ageAtStart out of range');
  if (!isInt(person.birthDay) || ageOn(person.birthDay, person.startDate) !== person.ageAtStart) out.push('birthDay does not match ageAtStart');
  else if (person.ageMonthsAtStart !== monthsBetween(person.birthDay, person.startDate)) out.push('ageMonthsAtStart does not match birthDay');

  const bg = person.background;
  const found = isObj(bg) ? candidateOf(params, bg.id) : null;
  if (!found || params.background.retiredIds.includes(bg.id)) out.push('background is not a candidate');
  else if (bg.kind !== found.cand.kind || bg.lifeProfile !== found.cand.lifeProfile || bg.category !== found.cat.key || bg.label !== found.cand.label) {
    out.push('background fields do not match the candidate');
  }

  const work = person.work;
  const prof = isObj(work) ? params.work.profiles[work.profile] : null;
  if (!prof) out.push('work profile is invalid');
  else {
    if (!inRange(work.monthlyIncomeYen, prof.monthlyIncomeYen)) out.push('work income out of range');
    if (!inRange(work.hoursPerWeek, prof.hoursPerWeek)) out.push('work hours out of range');
  }
  if (isObj(work) && isObj(bg)) checkRecords(out, params, person);

  for (const name of ['aptitude', 'skillsInitial']) {
    const obj = person[name];
    if (!keysEqual(obj, params.skills.axes)) { out.push(`${name} must be keyed by the skill axes`); continue; }
    for (const axis of params.skills.axes) {
      const v = obj[axis];
      if (name === 'skillsInitial' ? !inRange(v, { min: 0, max: params.skill.max }) : !(v >= params.practice.aptitude.min && v <= params.practice.aptitude.max)) {
        out.push(`${name}.${axis} out of range`);
      }
    }
  }

  const life = person.life;
  if (!isObj(life)) out.push('life is missing');
  else {
    if (!params.life.regions.some((r) => r.value === life.region)) out.push('life region is invalid');
    if (!params.life.motivations.some((r) => r.value === life.motivation)) out.push('life motivation is invalid');
    if (!inRange(life.livingCostYen, params.life.livingCostYen)) out.push('livingCostYen out of range');
    if (!inRange(life.openingBalanceYen, params.life.openingBalanceYen)) out.push('openingBalanceYen out of range');
  }
  checkHousehold(out, params, person);

  const cd = person.coreDisposition;
  if (!keysEqual(cd, params.disposition.axes) || params.disposition.axes.some((a) => !(cd[a] >= 0 && cd[a] <= 1))) out.push('coreDisposition is invalid');
  else if (person.coreDispositionHash !== hashJson(cd)) out.push('coreDisposition does not match its hash');

  const ns = person.naturalSpeech;
  if (!isObj(ns) || !params.naturalSpeech.firstPerson.some((r) => r.value === ns.firstPerson) || !params.naturalSpeech.acknowledgement.some((r) => r.value === ns.acknowledgement)) {
    out.push('naturalSpeech is invalid');
  }
}

// 候補の一覧の欄（自由入力は custom で、語は characterProfile.custom にある。CHARACTER D5）。
const PROFILE_LISTS = {
  firstPerson: 'firstPerson', fanName: 'fanName', greeting: 'greeting', profile: 'profile', motif: 'motif', catchphrase: 'catchphrase',
  tags: 'tags', mark: 'mark', speech: 'speech', world: 'world', family: 'family', species: 'species', occupation: 'occupations', status: 'statuses',
};

// 自由入力の値が整えた形のままか（AT108）。
function freeOk(params, key, value) {
  const item = setupItem(key);
  if (!item || !item.limit) return false;
  const r = sanitizeItem(params, item, value);
  return r.ok && JSON.stringify(r.value) === JSON.stringify(value);
}

const blankFormer = (prov) => Boolean(prov && isObj(prov.vChoices) && Array.isArray(prov.vChoices.fixed)
  && prov.vChoices.fixed.some((f) => isObj(f) && f.key === 'v.characterProfile.formerTitle' && f.how === 'blank'));

function checkRunSetup(out, params, rs, prov) {
  if (!isObj(rs)) { out.push('setup.runSetup is missing'); return; }
  const v = params.v;
  const persona = rs.persona;
  if (!isObj(persona)) out.push('persona label is invalid');
  else if (persona.nameId === null) {
    if (rs.nameCandidateId !== null || !freeOk(params, 'v.persona.label', persona.label)) out.push('persona label is invalid');
  } else {
    const name = v.nameLedger.find((n) => n.id === rs.nameCandidateId);
    if (!name || name.value !== persona.label || persona.nameId !== name.id || persona.label.length > v.limits.name) out.push('persona label is invalid');
  }
  const act = v.mainActivity.find((a) => a.id === rs.mainActivityId);
  if (!act || !isObj(rs.persona) || act.value.format !== rs.persona.format || act.value.liveMode !== rs.persona.liveMode) out.push('main activity is invalid');
  if (!isObj(rs.appearance) || !v.appearance.some((a) => a.id === rs.appearance.id && a.value.hair === rs.appearance.hair && a.value.outfit === rs.appearance.outfit && a.value.color === rs.appearance.color)) out.push('appearance is invalid');
  if (!isObj(rs.policy) || !v.policy.some((p) => p.id === rs.policy.id) || !v.policyDistances.includes(rs.policy.distance) || typeof rs.policy.voiceTraining !== 'boolean') {
    out.push('policy is invalid');
  }
  // 見せたいキャラ（EXPRESSION D3）: 主は自然体か候補、副は null か主と違う候補、主が自然体なら副は null。
  const styleIds = v.personaStyles.map((r) => r.id);
  const ps = rs.personaStyle;
  if (!keysEqual(ps, ['primary', 'secondary'])
    || !(ps.primary === STYLE_NATURAL || styleIds.includes(ps.primary))
    || !(ps.secondary === null || (styleIds.includes(ps.secondary) && ps.secondary !== ps.primary && ps.primary !== STYLE_NATURAL))) {
    out.push('personaStyle is invalid');
  }
  if (!isObj(rs.topics) || typeof rs.topics.main !== 'string') out.push('topics is invalid');
  const cp = rs.characterProfile;
  if (!isObj(cp)) { out.push('characterProfile is missing'); return; }
  if (cp.custom !== undefined && (!isObj(cp.custom) || Object.keys(cp.custom).length === 0)) out.push('characterProfile.custom is invalid');
  const custom = isObj(cp.custom) ? cp.custom : {};
  for (const k of Object.keys(custom)) if (cp[k] !== CUSTOM) out.push(`characterProfile.custom.${k} has no custom field`);
  const checkField = (field, rows) => {
    if (cp[field] === CUSTOM) {
      if (!freeOk(params, `v.characterProfile.${field}`, custom[field])) out.push(`characterProfile.${field} free input is invalid`);
    } else if (!rows.some((row) => row.id === cp[field])) out.push(`characterProfile.${field} is not a candidate`);
  };
  for (const [field, list] of Object.entries(PROFILE_LISTS)) checkField(field, v[list]);
  checkField('call', [...v.call, v.callFanName]);
  const status = v.statuses.find((s) => s.id === cp.status);
  const titleIds = [...v.occupations.map((o) => o.id), ...v.statuses.filter((s) => !s.requiresFormerTitle).map((s) => s.id)];
  if (status && status.requiresFormerTitle) {
    let ok;
    if (cp.formerTitle === CUSTOM) ok = freeOk(params, 'v.characterProfile.formerTitle', custom.formerTitle);
    else if (cp.formerTitle === null) ok = blankFormer(prov);
    else ok = titleIds.includes(cp.formerTitle);
    if (!ok) out.push('characterProfile.formerTitle is invalid');
  } else if (cp.formerTitle !== null) out.push('characterProfile.formerTitle is invalid');
  // キャラ設定から決まる値は、キャラ設定と同じ中身であること（PERSON D8）。
  if (JSON.stringify(rs.characterFacts) !== JSON.stringify(characterFactsOf(params, cp))) out.push('characterFacts do not match the characterProfile');
  checkDream(out, params, rs, prov);
  if (rs.omakase !== false) out.push('omakase must keep its default');
}

// 開始時の夢（DREAM D4、D5）: 未設定か、固定した v.dream の候補の規則の形と同じもの。形の中身の検査は夢の領域がする。
function checkDream(out, params, rs, prov) {
  const fixed = isObj(prov) && isObj(prov.vChoices) && Array.isArray(prov.vChoices.fixed) ? prov.vChoices.fixed : [];
  const f = fixed.find((x) => isObj(x) && x.key === 'v.dream');
  const row = f ? params.v.dreams.find((r) => r.id === f.id) : null;
  if (rs.dream === null) {
    if (f) out.push('dream is missing for the chosen dream');
    return;
  }
  if (!row || f.how !== 'pick' || JSON.stringify(rs.dream) !== JSON.stringify(row.dream)) out.push('dream does not match the chosen dream');
}

function checkChoices(out, prov) {
  const vc = prov.vChoices;
  if (!isObj(vc) || vc.entry !== prov.entry || !Number.isSafeInteger(vc.roll) || vc.roll < 0 || !Array.isArray(vc.fixed)
    || !vc.fixed.every((f) => isObj(f) && typeof f.key === 'string' && HOWS.includes(f.how))) {
    out.push('provenance vChoices is invalid');
    return false;
  }
  return true;
}

function checkProvenance(out, prov) {
  // 別年代の開始設定は relocated に元と今の開始年を持つ（ERA D10）。
  const relocated = prov && prov.relocated;
  if (!(relocated === undefined || (isObj(relocated) && Number.isSafeInteger(relocated.fromYear) && Number.isSafeInteger(relocated.toYear) && relocated.fromYear !== relocated.toYear))) {
    out.push('provenance relocated is invalid');
  }
  if (!isObj(prov) || !ENTRIES.includes(prov.entry) || prov.personFixedAtStart !== true || !Array.isArray(prov.playerOverrides)) {
    out.push('provenance header is invalid');
    return;
  }
  if (!checkChoices(out, prov)) return;
  if (!keysEqual(prov.items, ITEMS.map((i) => i.key))) { out.push('provenance items do not match the item list'); return; }
  const players = new Set(prov.vChoices.fixed.filter((f) => f.how !== 'kept' && !f.key.startsWith(WORLD_PREFIX)).map((f) => f.key));
  for (const it of ITEMS) {
    const p = prov.items[it.key];
    const player = players.has(it.key);
    if (p.layer !== it.layer || !METHODS.includes(p.method) || typeof p.class !== 'string' || p.override !== player || (player && it.layer !== 'v')) {
      out.push(`provenance of ${it.key} is invalid`);
    }
  }
  if (prov.playerOverrides.length !== players.size || prov.playerOverrides.some((k) => !players.has(k))) out.push('provenance playerOverrides do not match vChoices');
}

// 開始設定（setup.person、setup.runSetup、setup.provenance）の問題の一覧。
export function validateSetupData(setup, params) {
  const out = [];
  if (!isObj(setup)) return ['setup is missing'];
  checkPerson(out, params, setup.person);
  checkRunSetup(out, params, setup.runSetup, setup.provenance);
  checkProvenance(out, setup.provenance);
  return out;
}

// 差込口 slice.validate(state, params)。
export function validateState(state, params) {
  const out = validateSetupData(state.setup, params);
  if (!isObj(state.areas.person) || Object.keys(state.areas.person).length !== 0) out.push('areas.person must be an empty object');
  return out;
}
