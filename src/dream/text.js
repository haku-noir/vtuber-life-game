// 夢の領域の文章（DREAM D1、D7、D15、D16）。保存には引数だけを入れ、文は表示のときに作る。
// 非公開の夢を視聴者・ファンが知っている文にしない（AT58）。夢に届いた文は、決めた時期を書き、以前から願っていたことにしない（AT56）。

import { fromDay, toIso } from '../core/calendar.js';

export const ROLE_INTENT_LABELS = Object.freeze({
  solo: '自分のソロ公演',
  unit: '所属ユニットの主役の公演',
  appear: '出演すること自体',
});

export const ROLE_LABELS = Object.freeze({
  solo_headliner: 'ソロ公演の主役',
  unit_lead: 'ユニットの主役',
  guest: 'ゲスト',
});

export const VENUE_LABELS = Object.freeze({
  livehouse: '小さなライブハウス',
  hall: 'ホール',
  arena: 'アリーナ',
  symbolic: '象徴の会場',
  dome: 'ドーム',
});

export const STATUS_LABELS = Object.freeze({
  ACTIVE: '目指している',
  ON_HOLD: '保留中',
  ACHIEVED: '届いた',
  RETIRED: '区切った',
});

export const REASON_LABELS = Object.freeze({
  initial: '活動を始めるときに決めた',
  set: '決めた',
  changed: 'ほかの夢に変えた',
  hold: 'いったん保留にした',
  resume: 'また目指すことにした',
  cleared: 'いったん区切った',
  declared: '言葉にして伝えた',
  follow: '新しいチャンネルで目指すと決めた',
  retargeted: '新しいチャンネルで目指すことにした',
  target_ended: 'チャンネルが終わったので保留になった',
  reached: '届いた',
  already_reached: '選んだ時にはもう届いていた',
});

// 人数・回数の書き方（1万以上でちょうど万の単位なら「10万」、ほかは3桁ごとの区切り）。
export function formatCount(n) {
  if (!Number.isFinite(n)) return '';
  if (n >= 10000 && n % 10000 === 0) return `${n / 10000}万`;
  const s = String(Math.trunc(n));
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function ymLabel(day) {
  const { y, m } = fromDay(day);
  return `${y}年${m}月`;
}

export function dateLabel(day) {
  const { y, m, d } = fromDay(day);
  return `${y}年${m}月${d}日`;
}

export function isoOf(day) {
  return toIso(day);
}

// 到達の記録の文。
export function achievementText(a) {
  switch (a.conditionId) {
    case 'subscribers': return `チャンネルの登録者が${formatCount(a.threshold)}人に届いた`;
    case 'original_views': return `オリジナル曲の再生が${formatCount(a.threshold)}回に届いた`;
    case 'performance': return `${VENUE_LABELS[a.venueClass] ?? a.venueClass}で、${ROLE_LABELS[a.role] ?? a.role}として公演を開いた`;
    case 'anime_op': return 'アニメのOPを歌い、放送された';
    case 'official_game': return '自分を中心にした正式なゲームが完成して公開された';
    default: return '';
  }
}

const EVENTS = {
  'dream.event.initial': (a) => `夢を決めて活動を始めた: 「${a.title}」`,
  'dream.event.set': (a) => `夢を決めた: 「${a.title}」`,
  'dream.event.changed': (a) => `夢を「${a.from}」から「${a.title}」に変えた`,
  'dream.event.hold': (a) => `夢「${a.title}」を、いったん保留にした`,
  'dream.event.resume': (a) => `保留していた夢「${a.title}」を、また目指すことにした`,
  'dream.event.clear': (a) => `夢「${a.title}」をいったん区切り、今の活動を楽しむことにした`,
  'dream.event.declare': (a) => `これからの目標を言葉にして伝えた: 「${a.title}」`,
  'dream.event.follow': (a) => `名義が替わっても、夢「${a.title}」を新しいチャンネルで目指すと決めた`,
  'dream.event.already': (a) => `選んだ夢「${a.title}」には、${ymLabel(a.reachedDay)}にもう届いていた`,
  'dream.event.reached': (a) => `${ymLabel(a.setDay)}に決めた夢「${a.title}」に届いた`,
  'dream.event.reachedPublic': (a) => `伝えていた目標「${a.title}」に届いた。応援してくれた人たちから祝福が届いた`,
  'dream.event.quiet': (a) => `以前願っていた「${a.title}」に、今になって届いていた`,
  'dream.event.targetEnded': (a) => `チャンネルが終わったので、夢「${a.title}」は保留になった`,
  'dream.event.retargeted': (a) => `夢「${a.title}」を、新しいチャンネルで目指すことにした`,
};

const OTHER = {
  'dream.summary.dreams': () => '夢と到達',
  'dream.summary.none': () => '数字の節目より、作品と暮らしを重ねた人生だった。',
  'dream.summary.noDream': () => '夢を決めずに、今の活動を楽しんだ。',
  'dream.summary.initial': (a) => `最初の夢: 「${a.title}」（決めて始めた）`,
  'dream.summary.startedWithout': () => '最初は夢を決めずに始めた',
  'dream.summary.dreamRow': (a) => `夢「${a.title}」を${REASON_LABELS[a.reason] ?? a.reason}`,
  'dream.summary.endFinal': (a) => `夢「${a.title}」には、活動の区切りの時点では届かなかった`,
  'dream.summary.endOngoing': (a) => `夢「${a.title}」を、引き続き目指している`,
  'dream.summary.achievement': (a) => a.text,
  'dream.summary.achievementsTitle': () => '届いた節目',
};

export function render(textKey, args = {}) {
  const f = EVENTS[textKey] ?? OTHER[textKey];
  return f ? f(args ?? {}) : textKey;
}
