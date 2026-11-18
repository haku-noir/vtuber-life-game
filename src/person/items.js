// 初期項目の一覧と由来の決め方（PERSON D9）。生成した値と由来の両方を、この一覧で検査する。
// fields は setup.person（layer person）か setup.runSetup（layer v）の中の欄のパス。
// from は値を決めた調整値の名前、basis は仕様の節。class は根拠区分（試験が params/person.json の区分と照合する）。

export const METHODS = Object.freeze([
  'uniform', 'weighted', 'truncated_normal', 'category_then_candidate', 'derived',
  'stat_informed_weighted', 'random_consistent', 'default', 'player',
]);

// 決め方の表示名（3.8: 一様抽選、重み付き抽選、経歴からの導出、プレイヤー入力 ほか）。
export const METHOD_LABELS = Object.freeze({
  uniform: '一様',
  weighted: '重み付き',
  truncated_normal: '打ち切り正規',
  category_then_candidate: '類型ごとの一様',
  derived: '経歴からの導出',
  stat_informed_weighted: '統計を参考にした重み',
  random_consistent: '整合表に沿った抽選',
  default: '既定値',
  player: 'プレイヤー入力',
});

// 由来を持たない固定の欄（他の値から決まらない定数）。
export const FIXED_FIELDS = Object.freeze({ person: Object.freeze(['id']), v: Object.freeze([]) });

const P = 'person';
const V = 'v';

function item(key, layer, fields, method, cls, from, basis, stats = []) {
  return Object.freeze({ key, layer, fields: Object.freeze(fields), method, class: cls, from: Object.freeze(from), basis, stats: Object.freeze(stats) });
}

function cs(name, method, from, cls = '仮置き') {
  return item(`v.characterProfile.${name}`, V, [`characterProfile.${name}`], method, cls, from, '33.3、34.2、P-18');
}

export const ITEMS = Object.freeze([
  item('person.startYear', P, ['startYear'], 'uniform', '仮置き', ['start.years', 'start.yearWeightMode'], '33.3、P-18'),
  item('person.startDate', P, ['startDate'], 'uniform', '仮置き', ['start.years'], '33.3、P-18'),
  item('person.ageAtStart', P, ['ageAtStart', 'ageMonthsAtStart'], 'truncated_normal', '仮置き', ['age.min', 'age.max', 'age.mean', 'age.sd'], '3.1、33.3、P-18a'),
  item('person.birthDay', P, ['birthDay'], 'uniform', '仮置き', ['age.min', 'age.max'], 'PERSON D2'),
  item('person.background', P, ['background'], 'category_then_candidate', '仮置き', ['background.categories', 'background.retiredIds'], '32.3、33.3、P-18a'),
  item('person.work', P, ['work'], 'derived', '仮置き', ['work.profiles', 'work.incomeStepYen'], '3.1、P-18a'),
  item('person.career', P, ['career'], 'derived', '仮置き',
    ['background.categories', 'background.adultAge', 'background.educationMaxMonths', 'background.experienceHoursPerYear', 'practice.earliestAge', 'practice.years', 'practice.hoursPerYear'],
    '3.4、3.7、32.4、P-18a'),
  item('person.aptitude', P, ['aptitude'], 'uniform', '仮置き', ['practice.aptitude', 'skills.axes'], '3.1、P-18a'),
  item('person.skillsInitial', P, ['skillsInitial'], 'derived', '仮置き',
    ['skill.base', 'skill.aptitudeScale', 'skill.gainPerHour', 'skill.max', 'background.experienceMaxMonths'], '3.1、32.4、P-18a、PERSON D4'),
  item('person.life.region', P, ['life.region'], 'uniform', '仮置き', ['life.regions'], '3.5、P-18a'),
  item('person.life.motivation', P, ['life.motivation'], 'uniform', '仮置き', ['life.motivations'], '3.1、P-18a'),
  item('person.life.livingCostYen', P, ['life.livingCostYen'], 'uniform', '仮置き', ['life.livingCostYen', 'life.moneyStepYen'], 'P-18a、PERSON D5'),
  item('person.life.openingBalanceYen', P, ['life.openingBalanceYen'], 'uniform', '仮置き', ['life.openingBalanceYen', 'life.moneyStepYen'], 'P-18a'),
  // 根拠区分はその人に使った年齢帯と職業の補正で変わる（quickStart が決める）。
  item('person.household', P, ['household'], 'stat_informed_weighted', '推定',
    ['household.marriedBase', 'household.starterAdjustment', 'household.occupation', 'household.childrenIfUnion', 'household.childCount'],
    '37.2、37.3、P-20'),
  item('person.coreDisposition', P, ['coreDisposition', 'coreDispositionHash'], 'uniform', '仮置き', ['disposition.axes'], '30.2、P-18a'),
  item('person.naturalSpeech', P, ['naturalSpeech'], 'uniform', '仮置き', ['naturalSpeech.firstPerson', 'naturalSpeech.acknowledgement'], '34.7、P-18a'),
  item('person.affiliation', P, ['affiliation'], 'weighted', '仮置き', ['affiliation.candidates'], '33.3、P-18a', ['M16', 'M25']),

  item('v.persona.label', V, ['persona.label', 'nameCandidateId'], 'uniform', 'ゲーム設定', ['v.nameLedger'], '33.3、PERSON D7'),
  item('v.mainActivity', V, ['persona.format', 'persona.liveMode', 'mainActivityId'], 'weighted', '仮置き', ['v.mainActivity'], '4.1、4.2、P-18b'),
  item('v.appearance', V, ['appearance'], 'uniform', '仮置き', ['v.appearance'], '33.3、P-18b'),
  item('v.personaStyle', V, ['personaStyle'], 'default', 'ゲーム設定', ['v.personaStyleDefault'], '30.4、33.3'),
  item('v.policy', V, ['policy'], 'uniform', '仮置き', ['v.policy', 'v.policyDistances'], '4.1、P-18b'),
  item('v.topics', V, ['topics'], 'default', 'ゲーム設定', ['v.topicsDefault'], '4.1'),
  cs('firstPerson', 'random_consistent', ['v.firstPerson', 'v.compat.firstPerson', 'v.compat.levels']),
  cs('call', 'uniform', ['v.call']),
  cs('fanName', 'default', ['v.fanName']),
  cs('species', 'uniform', ['v.species']),
  cs('catchphrase', 'default', ['v.catchphraseDefault'], 'ゲーム設定'),
  cs('greeting', 'uniform', ['v.greeting']),
  cs('profile', 'uniform', ['v.profile']),
  cs('motif', 'uniform', ['v.motif']),
  cs('tags', 'default', ['v.tags']),
  cs('mark', 'default', ['v.mark']),
  cs('speech', 'uniform', ['v.speech']),
  cs('world', 'uniform', ['v.world']),
  cs('family', 'uniform', ['v.family']),
  cs('occupation', 'random_consistent', ['v.occupations', 'v.compat.species', 'v.compat.levels']),
  cs('status', 'random_consistent', ['v.statuses', 'v.compat.species', 'v.compat.statusOccupation', 'v.compat.levels']),
  cs('formerTitle', 'uniform', ['v.occupations', 'v.statuses']),
  item('v.dream', V, ['dream'], 'default', 'ゲーム設定', [], '26.1、33.3'),
  item('v.omakase', V, ['omakase'], 'default', 'ゲーム設定', [], '33.3、33.7'),
]);

export const ITEM_KEYS = Object.freeze(ITEMS.map((i) => i.key));
