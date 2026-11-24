// 人物の領域の表示名と文（PERSON D10）。画面は、ここで作った日本語を表示するだけにする。
// 能力の点数の評価、才能の上限、希少度、成功確率、予想の登録者は書かない（3.2、33.4）。
// 中の人の性別は推定しない（夫・妻・母・父 などの語を使わない。37.1）。

import { fromDay } from '../core/calendar.js';

export const REGION_LABELS = Object.freeze({
  regional_family_home: '地方の実家',
  regional_city: '地方都市',
  metropolitan_area: '首都圏',
});

export const MOTIVATION_LABELS = Object.freeze({
  hobby: '好きなことを気楽に形にしたい',
  expression: 'もう一度、表現することに挑戦したい',
  professional_interest: 'いつか仕事にできたら',
});

// ダイジェストの「始めるきっかけ」の一文。
export const MOTIVATION_LINES = Object.freeze({
  hobby: '好きなことを、気楽に形にしてみたくなった。',
  expression: 'もう一度、何かを表現してみたくなった。',
  professional_interest: 'いつか表現を仕事にできたら、と考え始めた。',
});

const FORMAT_LABELS = Object.freeze({ video: '編集動画', shorts: 'ショート動画', music: '歌・音楽の作品', stream: '配信' });
const LIVE_LABELS = Object.freeze({ off: '生配信はしない', one_off: '単発で配信する', regular: '定期的に配信する' });
const DEBUT_LINES = Object.freeze({
  video: '最初は編集した動画を届ける。',
  shorts: '最初は短い動画を届ける。',
  music: '最初は歌の作品を届ける。',
  stream: '最初は配信で話しかける。',
});
const DISTANCE_LABELS = Object.freeze({ hobby: '趣味として', balanced: '本業と両立', career: '将来は専業志向' });
const HAIR_LABELS = Object.freeze({ short: 'ショート', bob: 'ボブ', long: 'ロング' });
const OUTFIT_LABELS = Object.freeze({ jacket: 'ジャケット', robe: 'ローブ', overalls: 'オーバーオール' });
const STYLE_LABELS = Object.freeze({ natural: '自然体' });
const TOPIC_LABELS = Object.freeze({ broad: '幅広く' });

// 今の仕事の型（work.profile）の一文。
const PROFILE_LINES = Object.freeze({
  salary: '平日は会社で働いている',
  shift: 'シフト制で働いている',
  student: '学業とアルバイトを両立している',
  creative: '家で創作の仕事をしている',
  care: '家族の世話が暮らしの中心',
  homemaker: '家事が暮らしの中心',
});
const JOB_NAMES = Object.freeze({
  salary: '会社勤め', shift: 'シフト制の仕事', student: '学業とアルバイト', creative: '創作の仕事', care: '家族の世話', homemaker: '家事', part_time: 'アルバイト',
});

// 経歴（BG）ごとのダイジェストの言い方。名前は params の表示名、ここは文の部品だけ。
const BACKGROUND_PHRASES = Object.freeze({
  BG01: '営業の仕事', BG02: 'ゲーム会社での仕事', BG03: 'フリーのイラストレーターの仕事', BG04: '店を任される会社員の仕事',
  BG05: 'ゲーム実況', BG12: '声優養成所', BG14: '漫画を描く仕事', BG15: '制作とプロデュースの仕事', BG16: 'アイドル・歌の活動',
  BG17: 'イラストや衣装デザインの仕事', BG18: '事務の仕事', BG19: '接客・販売の仕事', BG20: '医療・介護・保育の仕事',
  BG21: '大学・専門学校', BG22: '子育てと家事', BG23: 'エンジニアの仕事', BG24: '歌の投稿', BG25: '教える仕事',
  BG26: '施工管理の仕事', BG27: '動物に関わる仕事', BG28: 'ゲームのテストの仕事', BG29: '金融・IT事業の仕事',
  BG30: 'モデルや素材の自作', BG31: '家事', BG32: '作詞・作曲の仕事', BG33: '執筆の仕事',
});

// 基本気質の中立的な説明（30.2の両端の例）。[低い側, 高い側]。
const DISPOSITION_LINES = Object.freeze({
  sociability: ['一人や少人数で過ごすのを好む', '人との接点を求める'],
  caution: ['まず試してから考える', '確かめてから動く'],
  planning: ['その場の即興を楽しむ', '段取りを大事にする'],
  expressiveness: ['気持ちを表に出しすぎない', '気持ちが表情や言葉に出やすい'],
  competitiveness: ['自分の楽しみを大事にする', '勝負になると熱くなる'],
  curiosity: ['慣れたテーマを深める', '新しい題材を試したくなる'],
  careOrientation: ['ほどよい距離を大切にする', 'つい世話を焼く'],
  feedbackSensitivity: ['自分の基準を保つ', '周りの反応が気になる'],
});

// 由来の項目の表示名（PERSON D9 の項目のキー）。
export const ITEM_LABELS = Object.freeze({
  'person.startYear': '開始年',
  'person.startDate': '開始の月日',
  'person.ageAtStart': '年齢',
  'person.birthDay': '誕生日',
  'person.background': '経歴・職業',
  'person.work': '今の仕事',
  'person.career': '経歴の記録',
  'person.aptitude': '適性',
  'person.skillsInitial': 'はじめの能力',
  'person.life.region': '住まい',
  'person.life.motivation': '活動への思い',
  'person.life.livingCostYen': '生活費',
  'person.life.openingBalanceYen': '初期資金',
  'person.household': '婚姻・家族',
  'person.coreDisposition': '基本気質',
  'person.naturalSpeech': '普段の言い回し',
  'v.persona.label': 'Vの名前',
  'v.mainActivity': '主活動',
  'v.appearance': '見た目',
  'v.personaStyle.primary': '見せたいキャラ',
  'v.personaStyle.secondary': '見せたいキャラ（副）',
  'v.policy': '活動の方針',
  'v.topics': '題材',
  'v.characterProfile.firstPerson': '一人称',
  'v.characterProfile.call': '呼びかけ',
  'v.characterProfile.fanName': 'ファンネーム',
  'v.characterProfile.species': '種族・存在',
  'v.characterProfile.catchphrase': '口癖',
  'v.characterProfile.greeting': '挨拶',
  'v.characterProfile.profile': '設定の誕生日・年齢・身長',
  'v.characterProfile.motif': 'モチーフ・色',
  'v.characterProfile.tags': 'タグ',
  'v.characterProfile.mark': '推しマーク',
  'v.characterProfile.speech': '口調',
  'v.characterProfile.world': '世界観',
  'v.characterProfile.family': '設定の家族・出自',
  'v.characterProfile.occupation': 'Vの職業',
  'v.characterProfile.status': 'Vの地位',
  'v.characterProfile.formerTitle': '前の肩書き',
  'v.dream': '夢',
  'v.omakase': '重大選択のおまかせ',
});

export function yearMonth(day) {
  const { y, m } = fromDay(day);
  return `${y}年${m}月`;
}

export function fullDate(day) {
  const { y, m, d } = fromDay(day);
  return `${y}年${m}月${d}日`;
}

// 末尾の「（…）」を除いた短い表示名。
export function shortLabel(label) {
  return label.replace(/（[^（）]*）$/, '');
}

export function axisLabel(params, axis) {
  return params.skills.labels[axis] ?? axis;
}

export function formatLine(persona) {
  return `${FORMAT_LABELS[persona.format] ?? persona.format}（${LIVE_LABELS[persona.liveMode] ?? persona.liveMode}）`;
}

export function debutLine(persona) {
  return DEBUT_LINES[persona.format] ?? '';
}

export function profileLine(profile) {
  return PROFILE_LINES[profile] ?? profile;
}

export function jobName(profile) {
  return JOB_NAMES[profile] ?? profile;
}

export function backgroundPhrase(background) {
  return BACKGROUND_PHRASES[background.id] ?? background.label;
}

export function dispositionLine(axis, value) {
  const pair = DISPOSITION_LINES[axis];
  return pair ? pair[value >= 0.5 ? 1 : 0] : axis;
}

export function distanceLabel(distance) {
  return DISTANCE_LABELS[distance] ?? distance;
}

export function appearanceLine(a) {
  return `${HAIR_LABELS[a.hair] ?? a.hair}の髪、${OUTFIT_LABELS[a.outfit] ?? a.outfit}、色 ${a.color}`;
}

// 見せたいキャラの表示名（「クール＋PON」）。rows は候補の写し（params.v.personaStyles）。
export function styleLabel(style, rows = []) {
  const name = (id) => STYLE_LABELS[id] ?? (rows.find((r) => r.id === id) ?? {}).label ?? id;
  return style.secondary ? `${name(style.primary)}＋${name(style.secondary)}` : name(style.primary);
}

export function topicLabel(topics) {
  return TOPIC_LABELS[topics.main] ?? topics.main;
}

// 子供の年齢の並び（「3歳、7歳」）。
export function childAges(children) {
  return children.map((c) => `${Math.floor(c.ageMonthsAtStart / 12)}歳`).join('、');
}

// 家族の短い説明。婚姻状態と子供だけを書き、続柄の性別を推定しない。
export function householdLine(hh) {
  const kids = hh.children.length > 0 ? `子供${hh.children.length}人（${childAges(hh.children)}）` : '';
  if (hh.status === 'married') return kids ? `配偶者と${kids}` : '配偶者がいる';
  if (hh.status === 'partnered') return kids ? `パートナーと${kids}` : 'パートナーと暮らしている';
  const dating = hh.status === 'dating' ? '交際中の相手がいる' : '';
  if (kids) return dating ? `${kids}と暮らしている。${dating}` : `${kids}と暮らしている`;
  return dating || '独身';
}

// 差込口 text の render（textKey は person. で始まる）。知らないキーは null（核が textKey をそのまま出す）。
const TEXTS = Object.freeze({
  'person.region': (a) => REGION_LABELS[a.value] ?? null,
  'person.motivation': (a) => MOTIVATION_LABELS[a.value] ?? null,
  'person.distance': (a) => DISTANCE_LABELS[a.value] ?? null,
  'person.household': (a) => (a && a.household ? householdLine(a.household) : null),
  'person.disposition': (a) => dispositionLine(a.axis, a.value),
  // 結果の節「Vとしての設定」（CHARACTER D1）。
  'person.summary.title': () => 'Vとしての設定',
  'person.summary.persona': (a) => (a.title ? `${a.name}（${a.title}）` : String(a.name)),
  'person.summary.firstPerson': () => '一人称',
  'person.summary.call': () => '呼びかけ',
  'person.summary.catchphrase': () => '口癖',
  'person.summary.fanName': () => 'ファンネーム',
  'person.summary.mark': () => '推しマーク',
  'person.summary.greeting': () => '始まりの挨拶',
});

export function render(textKey, args) {
  const fn = TEXTS[textKey];
  return fn ? fn(args ?? {}) : null;
}
