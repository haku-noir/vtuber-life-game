// 生活の文章（LIFE D5）。人は役割の言葉で呼び、名前・学校・勤務先・住所・地名（首都圏・地方都市・実家のほか）を作らない。
// 文面に「正解」「減点」「評価」、性別を決め付ける続柄の語を使わない（試験で検査する）。

export const PROFILE_LABELS = Object.freeze({
  salary: '会社勤め',
  shift: 'シフト制の仕事',
  student: '学生（アルバイトあり）',
  creative: '創作の仕事',
  care: '家族のケアが中心',
  homemaker: '家事が中心',
  parttime: 'アルバイト',
  none: '活動に専念',
});

export const REGION_LABELS = Object.freeze({
  regional_family_home: '地方の実家',
  regional_city: '地方都市',
  metropolitan_area: '首都圏',
});

export const SLOT_LABELS = Object.freeze({
  weekdayDaytime: '平日の日中',
  evening: '夕方',
  night: '夜',
  earlyMorning: '早朝',
});

const ORIGIN_LABELS = Object.freeze({
  old: '昔からの友人',
  work: '職場で知り合った友人',
  hobby: '趣味で知り合った友人',
  met: '知り合った人',
  start: 'パートナー',
});

const HIATUS_LABELS = Object.freeze({
  rest: '休養のための休止',
  family: '家族を迎えるための休止',
  consider: 'これからを考えるための休止',
});

export function hiatusLabel(kind) {
  return HIATUS_LABELS[kind] ?? '休止';
}

export function personLabel(x) {
  if (x.kind === 'partner') return 'パートナー';
  if (x.kind === 'acquaintance') return '知り合った人';
  return ORIGIN_LABELS[x.origin] ?? '友人';
}

export function relationLabel(x) {
  if (x.state === 'estranged') return '疎遠になっている';
  if (x.state === 'ended') return '別々の道を選んだ';
  if (x.kind === 'acquaintance') return '知り合ったばかり';
  if (x.good >= 60) return '親しい';
  if (x.good >= 30) return 'ときどき会う';
  return '少し距離がある';
}

export function householdLabel(hh, childAges) {
  const base = {
    single: '独身',
    dating: '交際している人がいる',
    married: '結婚している',
    partnered: 'パートナーと暮らしている',
  }[hh.status];
  if (childAges.length === 0) return base;
  const kids = `子ども${childAges.length}人（${childAges.map((a) => `${a}歳`).join('、')}）`;
  return hh.status === 'single' ? `${kids}と暮らしている` : `${base}、${kids}`;
}

// 時間帯の重みの高い順のラベル（1以上のもの）。
export function slotsLabel(slots) {
  const names = Object.keys(SLOT_LABELS)
    .filter((n) => slots[n] >= 1)
    .sort((a, b) => slots[b] - slots[a] || Object.keys(SLOT_LABELS).indexOf(a) - Object.keys(SLOT_LABELS).indexOf(b));
  return names.map((n) => SLOT_LABELS[n]).join('・');
}

// textKey ごとの文（キーは life. で始まる）。ない textKey は undefined を返し、核がキーをそのまま出す。
const TEXTS = Object.freeze({
  'life.label.profile': (a) => PROFILE_LABELS[a.profile],
  'life.label.region': (a) => REGION_LABELS[a.region],
});

export function render(textKey, args = {}) {
  const fn = TEXTS[textKey];
  return fn ? fn(args) : undefined;
}
