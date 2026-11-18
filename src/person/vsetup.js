// Vの設定（RunSetupTemplate。PERSON D7、D8）。Vシードと、作った人物から作る。
// キャラ設定（CharacterProfile）は整合表の倍率で抽選し、能力・人気・収支には使わない。

import { bindRng } from '../core/rng.js';
import { pickRow } from './draw.js';

// 種族と、職業・地位の候補 id の整合の倍率（P-14）。表にない組合せはギャップとして許容（1.0）。
export function speciesLevel(params, speciesId, id) {
  const levels = params.v.compat.levels;
  const row = params.v.compat.species[speciesId];
  if (!row) return levels.gap;
  if (row.never.includes(id)) return levels.never;
  if (row.natural.includes(id)) return levels.natural;
  return levels.gap;
}

export function statusOccupationLevel(params, statusId, occupationId) {
  const levels = params.v.compat.levels;
  const pair = params.v.compat.statusOccupation.find((p) => p.status === statusId && p.occupation === occupationId);
  return pair ? levels[pair.level] : levels.gap;
}

// 一人称の倍率: 職業・地位・種族のどれかの行で自然なら natural（PERSON D8）。
export function firstPersonLevel(params, candidateId, titles) {
  const levels = params.v.compat.levels;
  const natural = params.v.compat.firstPerson.some((row) => row.natural.includes(candidateId) && row.titles.some((t) => titles.includes(t)));
  return natural ? levels.natural : levels.gap;
}

// 種族・職業・地位・前の肩書き（試験で多数回まわせるように分けてある）。
export function drawTitles(params, rng) {
  const v = params.v;
  const species = pickRow(rng, v.species.map((s) => ({ ...s, weight: 1 })), 'vSpecies').id;
  const occupation = v.occupations[rng.weighted(v.occupations.map((o) => speciesLevel(params, species, o.id)), 'vOccupation')].id;
  const statusRow = v.statuses[rng.weighted(
    v.statuses.map((st) => speciesLevel(params, species, st.id) * statusOccupationLevel(params, st.id, occupation)),
    'vStatus',
  )];
  let formerTitle = null;
  if (statusRow.requiresFormerTitle) {
    const pool = [...v.occupations.map((o) => o.id), ...v.statuses.map((s) => s.id).filter((id) => id !== statusRow.id)];
    formerTitle = pool[rng.weighted(pool.map(() => 1), 'vFormerTitle')];
  }
  return { species, occupation, status: statusRow.id, formerTitle };
}

function pickId(rng, rows, purpose) {
  return pickRow(rng, rows, purpose).id;
}

export function generateV(params, vSeed, person) {
  const v = params.v;
  const rng = bindRng('person', vSeed);

  const name = v.nameLedger[rng.weighted(v.nameLedger.map(() => 1), 'vName')];
  const appearanceRow = pickRow(rng, v.appearance, 'vAppearance');
  const activities = v.mainActivity
    .filter((a) => person.startYear >= a.minYear && person.startYear <= a.maxYear)
    .map((a) => ({ ...a, weight: a.weight * (a.backgroundIds.includes(person.background.id) ? a.affinityMultiplier : 1) }));
  const activity = pickRow(rng, activities, 'vMainActivity');
  const policyRow = pickRow(rng, v.policy, 'vPolicy');

  const titles = drawTitles(params, rng);
  const titleIds = [titles.occupation, titles.status, titles.species];
  const firstPerson = v.firstPerson[rng.weighted(v.firstPerson.map((fp) => firstPersonLevel(params, fp.id, titleIds)), 'vFirstPerson')].id;

  const characterProfile = {
    firstPerson,
    call: pickId(rng, v.call, 'vCall'),
    fanName: pickId(rng, v.fanName, 'vFanName'),
    species: titles.species,
    catchphrase: v.catchphraseDefault.id,
    greeting: pickId(rng, v.greeting, 'vGreeting'),
    profile: pickId(rng, v.profile, 'vProfile'),
    motif: pickId(rng, v.motif, 'vMotif'),
    tags: pickId(rng, v.tags, 'vTags'),
    mark: pickId(rng, v.mark, 'vMark'),
    speech: pickId(rng, v.speech, 'vSpeech'),
    world: pickId(rng, v.world, 'vWorld'),
    family: pickId(rng, v.family, 'vFamily'),
    occupation: titles.occupation,
    status: titles.status,
    formerTitle: titles.formerTitle,
  };

  const look = appearanceRow.value;
  return {
    persona: { label: name.value, format: activity.value.format, liveMode: activity.value.liveMode },
    nameCandidateId: name.id,
    mainActivityId: activity.id,
    appearance: {
      id: appearanceRow.id,
      hair: look.hair,
      outfit: look.outfit,
      color: look.color,
      model: look.model,
      productionSupport: look.productionSupport ?? null,
    },
    personaStyle: { primary: v.personaStyleDefault.primary, secondary: v.personaStyleDefault.secondary },
    policy: { id: policyRow.id, distance: policyRow.value.distance, voiceTraining: policyRow.value.voiceTraining },
    topics: { main: v.topicsDefault.main, secondary: v.topicsDefault.secondary },
    characterProfile,
    dream: null,
    omakase: false,
  };
}
