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
// ほかの項目の値から決まる欄（由来は元の項目にある）。characterFacts はキャラ設定の設定の誕生日とタグから決まる（PERSON D8）。
export const DERIVED_FIELDS = Object.freeze({ person: Object.freeze([]), v: Object.freeze(['characterFacts']) });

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

  item('v.persona.label', V, ['persona.label', 'persona.nameId', 'nameCandidateId'], 'uniform', 'ゲーム設定', ['v.nameLedger'], '33.3、PERSON D7'),
  item('v.mainActivity', V, ['persona.format', 'persona.liveMode', 'mainActivityId'], 'weighted', '仮置き', ['v.mainActivity'], '4.1、4.2、P-18b'),
  item('v.appearance', V, ['appearance'], 'uniform', '仮置き', ['v.appearance'], '33.3、P-18b'),
  // 見せたいキャラ（EXPRESSION D3）。QS1（引き直し0回）は既定の自然体、ランダム変更では引く（決め方は quickStart が直す）。
  item('v.personaStyle.primary', V, ['personaStyle.primary'], 'default', 'ゲーム設定', ['v.personaStyleDefault', 'v.personaStyleDraw', 'v.personaStyles'], '30.4、30.5、33.3、EXPRESSION D3'),
  item('v.personaStyle.secondary', V, ['personaStyle.secondary'], 'default', 'ゲーム設定', ['v.personaStyleDefault', 'v.personaStyleDraw', 'v.personaStyles'], '30.5、33.3、EXPRESSION D3'),
  item('v.policy', V, ['policy'], 'uniform', '仮置き', ['v.policy', 'v.policyDistances'], '4.1、P-18b'),
  item('v.topics', V, ['topics'], 'default', 'ゲーム設定', ['v.topicsDefault'], '4.1'),
  cs('firstPerson', 'random_consistent', ['v.firstPerson', 'v.compat.firstPerson', 'v.compat.levels']),
  cs('call', 'uniform', ['v.call', 'v.callFanName']),
  cs('fanName', 'default', ['v.fanName']),
  cs('species', 'uniform', ['v.species']),
  cs('catchphrase', 'default', ['v.catchphraseDefault', 'v.catchphrase'], 'ゲーム設定'),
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
  item('v.dream', V, ['dream'], 'default', 'ゲーム設定', ['v.dreams'], '26.1、26.2、33.3、DREAM D4'),
  item('v.omakase', V, ['omakase'], 'default', 'ゲーム設定', [], '33.3、33.7'),
]);

export const ITEM_KEYS = Object.freeze(ITEMS.map((i) => i.key));

// 開始前に変えられるVの項目（CHARACTER D5、D7）。並びはたねコードの項目の番号で、変えると生成器の印が変わる。
// list は候補の調整値（world. の項目は年代の候補を v.seedWorldItems の順で持つ）、field は characterProfile の欄、
// limit は自由入力の上限（v.limits の名前。null なら自由入力はない）、parts は欄を分けて書く自由入力。
// ロックの組は params の v.groups が決める（試験が、組の項目とこの一覧が同じことを確かめる）。
function si(key, list, field, limit, parts = null) {
  return Object.freeze({ key, list, field, limit, parts: parts ? Object.freeze(parts) : null });
}

export const SETUP_ITEMS = Object.freeze([
  si('v.appearance', 'v.appearance', null, null),
  si('v.characterProfile.motif', 'v.motif', 'motif', null),
  si('world.avatar.mode', null, null, null),
  si('v.persona.label', 'v.nameLedger', null, 'name'),
  si('v.characterProfile.firstPerson', 'v.firstPerson', 'firstPerson', 'firstPerson'),
  si('v.characterProfile.call', 'v.call', 'call', 'call'),
  si('v.characterProfile.fanName', 'v.fanName', 'fanName', 'fanName'),
  si('v.characterProfile.species', 'v.species', 'species', 'species'),
  si('v.characterProfile.catchphrase', 'v.catchphrase', 'catchphrase', 'catchphrase'),
  si('v.characterProfile.greeting', 'v.greeting', 'greeting', 'greeting', ['opening', 'closing']),
  si('v.characterProfile.profile', 'v.profile', 'profile', 'profile', ['age']),
  si('v.characterProfile.tags', 'v.tags', 'tags', 'tags', ['activity', 'fanArt']),
  si('v.characterProfile.mark', 'v.mark', 'mark', 'mark'),
  si('v.characterProfile.speech', 'v.speech', 'speech', null),
  si('v.characterProfile.world', 'v.world', 'world', 'world'),
  si('v.characterProfile.family', 'v.family', 'family', 'family'),
  si('v.characterProfile.occupation', 'v.occupations', 'occupation', 'occupation'),
  si('v.characterProfile.status', 'v.statuses', 'status', 'status'),
  si('v.characterProfile.formerTitle', null, 'formerTitle', 'formerTitle'),
  // 見せたいキャラ（EXPRESSION D3）。主は「自然体」か候補、副は「なし」か主と違う候補。自由入力はない。
  si('v.personaStyle.primary', 'v.personaStyles', null, null),
  si('v.personaStyle.secondary', 'v.personaStyles', null, null),
  si('v.mainActivity', 'v.mainActivity', null, null),
  si('v.policy', 'v.policy', null, null),
  si('v.dream', 'v.dreams', null, null),
]);

export const SETUP_KEYS = Object.freeze(SETUP_ITEMS.map((i) => i.key));
// ロックの組に入らない項目（DREAM D5）。夢は自動の値が「未設定」なので、ランダム変更では変えず、選んだ夢をそのまま残す。
// 候補は夢と公演の役割の組（v.dreams。並びはたねコードの番号）で、「未設定」に戻すのは空欄（blank）の指定。
export const UNGROUPED_KEYS = Object.freeze(['v.dream']);
export const WORLD_PREFIX = 'world.';
// 見せたいキャラの候補の印（EXPRESSION D3）。主の「自然体」と、副の「なし」（開始設定では null）。
export const STYLE_NATURAL = 'natural';
export const STYLE_NONE = 'none';
export const STYLE_PRIMARY = 'v.personaStyle.primary';
export const STYLE_SECONDARY = 'v.personaStyle.secondary';
// 自由入力の値を置く候補IDの印（characterProfile の欄の値。語は characterProfile.custom にある）。
export const CUSTOM = 'custom';

export function setupItem(key) {
  return SETUP_ITEMS.find((i) => i.key === key) ?? null;
}
