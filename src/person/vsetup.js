// Vの設定（RunSetupTemplate。PERSON D7、D8、CHARACTER D5）。Vシードと、作った人物と、固定した項目から作る。
// キャラ設定（CharacterProfile）は整合表の倍率で抽選し、能力・人気・収支には使わない。
// 固定した項目（fixed: key → { how, id?, text? }）はその値を使い、それ以外の項目は鍵の付いた乱数で引く。
// 引く項目の倍率には、すでに決まった項目と、後に来る項目でも固定してある項目との整合の倍率を掛ける。

import { bindRng } from '../core/rng.js';
import { CUSTOM, STYLE_NATURAL, STYLE_NONE, STYLE_PRIMARY, STYLE_SECONDARY } from './items.js';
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

const known = (id) => typeof id === 'string' && id !== CUSTOM;

// 「おまかせでは選ばない」組合せ（倍率0）か。自由入力（custom）と、まだ決まっていない相手（null）は組合せを作らない。
export function neverPair(params, { species, occupation, status }) {
  const never = params.v.compat.levels.never;
  if (known(species) && known(occupation) && speciesLevel(params, species, occupation) === never) return true;
  if (known(species) && known(status) && speciesLevel(params, species, status) === never) return true;
  if (known(status) && known(occupation) && statusOccupationLevel(params, status, occupation) === never) return true;
  return false;
}

// 倍率がすべて0なら（固定した相手どうしで候補がなくなったとき）、同じ鍵で一様に引く（開始は止めない。34.13）。
function weightedIndex(rng, weights, purpose) {
  const total = weights.reduce((a, b) => a + b, 0);
  return rng.weighted(total > 0 ? weights : weights.map(() => 1), purpose);
}

// 固定した値の候補ID（自由入力なら custom）。
export function fixedId(f) {
  if (f === undefined) return undefined;
  return f.text !== undefined ? CUSTOM : f.id;
}

// 種族・職業・地位・前の肩書き（試験で多数回まわせるように分けてある）。fixed は key → 固定した値。
export function drawTitles(params, rng, fixed = new Map()) {
  const v = params.v;
  const fx = (name) => fixed.get(`v.characterProfile.${name}`);
  const fOccupation = fixedId(fx('occupation'));
  const fStatus = fixedId(fx('status'));
  const species = fixedId(fx('species')) ?? v.species[weightedIndex(rng, v.species.map((s) => (known(fOccupation) ? speciesLevel(params, s.id, fOccupation) : 1)
    * (known(fStatus) ? speciesLevel(params, s.id, fStatus) : 1)), 'vSpecies')].id;
  const occupation = fOccupation ?? v.occupations[weightedIndex(rng, v.occupations.map((o) => speciesLevel(params, species, o.id)
    * (known(fStatus) ? statusOccupationLevel(params, fStatus, o.id) : 1)), 'vOccupation')].id;
  const status = fStatus ?? v.statuses[weightedIndex(rng,
    v.statuses.map((st) => speciesLevel(params, species, st.id) * statusOccupationLevel(params, st.id, occupation)),
    'vStatus',
  )].id;
  const statusRow = v.statuses.find((s) => s.id === status) ?? null;
  let formerTitle = null;
  if (statusRow && statusRow.requiresFormerTitle) {
    const f = fx('formerTitle');
    if (f && f.how === 'blank') formerTitle = null;
    else if (f) formerTitle = fixedId(f);
    else {
      // 今の職業と同じ語の候補は除く（「元料理人の料理人」にしない）。自由入力の職業は、その文と同じ語を除く。
      const occupationWord = occupation === CUSTOM ? fx('occupation').text : (v.occupations.find((o) => o.id === occupation) ?? {}).word;
      const rows = [...v.occupations, ...v.statuses.filter((s) => s.id !== statusRow.id)];
      const pool = rows.filter((r) => typeof occupationWord !== 'string' || r.word !== occupationWord).map((r) => r.id);
      formerTitle = pool[rng.weighted(pool.map(() => 1), 'vFormerTitle')];
    }
  }
  return { species, occupation, status, formerTitle };
}

function pickId(rng, rows, purpose) {
  return pickRow(rng, rows, purpose).id;
}

function rowById(rows, id, key) {
  const row = rows.find((r) => r.id === id);
  if (!row) throw new RangeError(`${key}: ${id} is not a candidate`);
  return row;
}

// 開始時の夢（DREAM D4、D5）: 固定した v.dream の候補の規則の形（{ definitionId, role, target }）。固定がなければ未設定。
// 乱数を使わないので、夢を選んでもほかのVの項目は変わらない。
export function dreamOf(params, fixed) {
  const f = fixed.get('v.dream');
  if (!f) return null;
  return JSON.parse(JSON.stringify(rowById(params.v.dreams, f.id, 'v.dream').dream));
}

// 開始年と経歴で選べる主活動の候補（重みつき。開始年に成り立たない形式は出さない）。
export function activityCandidates(params, person) {
  return params.v.mainActivity
    .filter((a) => person.startYear >= a.minYear && person.startYear <= a.maxYear)
    .map((a) => ({ ...a, weight: a.weight * (a.backgroundIds.includes(person.background.id) ? a.affinityMultiplier : 1) * ((a.yearWeights ?? {})[String(person.startYear)] ?? 1) }));
}

// 名前の候補を、使えない候補（名前の台帳で置き換える状態のもの）を除いて引く。除く候補がなければ今までと同じ鍵の引き方。
export function drawName(params, rng, exclude = null) {
  const ledger = params.v.nameLedger;
  const weights = ledger.map((n) => (exclude && exclude.has(n.id) ? 0 : 1));
  return ledger[weightedIndex(rng, weights, 'vName')];
}

// Vの設定を作る。vSeed は引き直しの回数で作り直したVシード（rolledSeed）。固定した値の検査は choices.js が行う。
// キャラ設定から決まる、他の領域が計算に使う値（PERSON D8、CONTENT D4）。他の領域はキャラ設定の候補IDも人物の調整値も
// 読まないので、人物がここで解いて渡す。birthday は設定上の誕生日の月日 'MM-DD'（自由入力の設定は年齢だけなので null）、
// fanArtTag はファンアートのタグの語（タグがなければ null）。
export function characterFactsOf(params, cp) {
  const v = params.v;
  const profile = cp.profile === CUSTOM ? null : v.profile.find((r) => r.id === cp.profile) ?? null;
  let tags = null;
  if (cp.tags === CUSTOM) tags = cp.custom && cp.custom.tags ? cp.custom.tags : null;
  else {
    const row = v.tags.find((r) => r.id === cp.tags);
    tags = row ? row.value : null;
  }
  const birthday = profile && typeof profile.value.birthday === 'string' ? profile.value.birthday : null;
  const fanArtTag = tags && typeof tags.fanArt === 'string' && tags.fanArt.length > 0 ? tags.fanArt : null;
  return { birthday, fanArtTag };
}

// 見せたいキャラ（EXPRESSION D3）。draw が false（QS1、引き直し0回）なら既定の自然体。true（ランダム変更）なら、主を
// v.personaStyleDraw.naturalShare の割合で自然体、ほかは候補から一様に、副を secondaryShare の割合で主と違う候補から一様に引く。
// 固定した値はそのまま使い、固定した副は主の候補から除く（固定した副があれば主を自然体にしない）。組の誤りは choices.js が確かめる。
export function personaStyleOf(params, rng, fixed = new Map(), draw = false) {
  const v = params.v;
  const ids = v.personaStyles.map((r) => r.id);
  const fp = fixed.get(STYLE_PRIMARY);
  const fs = fixed.get(STYLE_SECONDARY);
  const fixedSecondary = fs ? fs.id : undefined;
  let primary;
  if (fp) primary = fp.id;
  else if (!draw) primary = v.personaStyleDefault.primary;
  else {
    const mustStyle = fixedSecondary !== undefined && fixedSecondary !== STYLE_NONE;
    const pool = ids.filter((id) => id !== fixedSecondary);
    primary = !mustStyle && rng.uniform('vStyle') < v.personaStyleDraw.naturalShare
      ? STYLE_NATURAL
      : pool[rng.weighted(pool.map(() => 1), 'vStylePrimary')];
  }
  let secondary;
  if (fs) secondary = fs.id === STYLE_NONE ? null : fs.id;
  else if (!draw || primary === STYLE_NATURAL) secondary = v.personaStyleDefault.secondary;
  else {
    const pool = ids.filter((id) => id !== primary);
    secondary = rng.uniform('vStyleSecondary') < v.personaStyleDraw.secondaryShare ? pool[rng.weighted(pool.map(() => 1), 'vStyleSecondaryId')] : null;
  }
  return { primary, secondary };
}

// options.drawStyle: 見せたいキャラを引くか（ランダム変更。QS1 と後継の名義は引かない）。
export function generateV(params, vSeed, person, fixed = new Map(), options = {}) {
  const v = params.v;
  const rng = bindRng('person', vSeed);
  const custom = {};
  // 固定した値か、引いた値。自由入力は欄を custom にして語を custom に置く。
  const cpValue = (name, draw) => {
    const f = fixed.get(`v.characterProfile.${name}`);
    if (f === undefined) return draw();
    const id = fixedId(f);
    if (id === CUSTOM) custom[name] = f.text;
    return id;
  };

  const fName = fixed.get('v.persona.label');
  let name;
  if (fName && fixedId(fName) === CUSTOM) name = { label: fName.text, id: null };
  else {
    const row = fName ? rowById(v.nameLedger, fName.id, 'v.persona.label') : drawName(params, rng);
    name = { label: row.value, id: row.id };
  }
  const fLook = fixed.get('v.appearance');
  const appearanceRow = fLook ? rowById(v.appearance, fLook.id, 'v.appearance') : pickRow(rng, v.appearance, 'vAppearance');
  const fActivity = fixed.get('v.mainActivity');
  const activity = fActivity ? rowById(v.mainActivity, fActivity.id, 'v.mainActivity') : pickRow(rng, activityCandidates(params, person), 'vMainActivity');
  const fPolicy = fixed.get('v.policy');
  const policyRow = fPolicy ? rowById(v.policy, fPolicy.id, 'v.policy') : pickRow(rng, v.policy, 'vPolicy');

  const titles = drawTitles(params, rng, fixed);
  for (const name of ['species', 'occupation', 'status', 'formerTitle']) {
    if (titles[name] === CUSTOM) custom[name] = fixed.get(`v.characterProfile.${name}`).text;
  }
  const titleIds = [titles.occupation, titles.status, titles.species];
  const firstPerson = cpValue('firstPerson', () => v.firstPerson[rng.weighted(v.firstPerson.map((fp) => firstPersonLevel(params, fp.id, titleIds)), 'vFirstPerson')].id);

  const characterProfile = {
    firstPerson,
    call: cpValue('call', () => pickId(rng, v.call, 'vCall')),
    fanName: cpValue('fanName', () => pickId(rng, v.fanName, 'vFanName')),
    species: titles.species,
    catchphrase: cpValue('catchphrase', () => v.catchphraseDefault.id),
    greeting: cpValue('greeting', () => pickId(rng, v.greeting, 'vGreeting')),
    profile: cpValue('profile', () => pickId(rng, v.profile, 'vProfile')),
    motif: cpValue('motif', () => pickId(rng, v.motif, 'vMotif')),
    tags: cpValue('tags', () => pickId(rng, v.tags, 'vTags')),
    mark: cpValue('mark', () => pickId(rng, v.mark, 'vMark')),
    speech: cpValue('speech', () => pickId(rng, v.speech, 'vSpeech')),
    world: cpValue('world', () => pickId(rng, v.world, 'vWorld')),
    family: cpValue('family', () => pickId(rng, v.family, 'vFamily')),
    occupation: titles.occupation,
    status: titles.status,
    formerTitle: titles.formerTitle,
  };
  if (Object.keys(custom).length > 0) characterProfile.custom = custom;

  const look = appearanceRow.value;
  return {
    persona: { label: name.label, nameId: name.id, format: activity.value.format, liveMode: activity.value.liveMode },
    nameCandidateId: name.id,
    mainActivityId: activity.id,
    appearance: {
      id: appearanceRow.id,
      hair: look.hair,
      outfit: look.outfit,
      color: look.color,
    },
    personaStyle: personaStyleOf(params, rng, fixed, options.drawStyle === true),
    policy: { id: policyRow.id, distance: policyRow.value.distance, voiceTraining: policyRow.value.voiceTraining },
    topics: { main: v.topicsDefault.main, secondary: v.topicsDefault.secondary },
    characterProfile,
    characterFacts: characterFactsOf(params, characterProfile),
    dream: dreamOf(params, fixed),
    omakase: false,
  };
}
