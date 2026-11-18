// 活動の出来事と選択の文章（ARCHITECTURE D1、ACTIVITY D11）。保存には引数だけを入れ、表示のときにここで作る。

const KIND = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '歌ってみた', stream_video: '配信の企画動画' });
const FORMAT = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '音楽', stream: '配信', mixed: '複合型' });
const AXIS = Object.freeze({
  singing: '歌唱', drawing: '画力', dance: 'ダンス・身体表現', gaming: 'ゲーム',
  talk: 'トーク・実況', collaboration: 'コラボ・掛け合い', planning: '企画・構成', editing: '編集・制作',
});

export function formatNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function kindLabel(kind) {
  return KIND[kind] ?? kind;
}

export function formatLabel(format) {
  return FORMAT[format] ?? format;
}

export function axisLabel(axis) {
  return AXIS[axis] ?? axis;
}

function work(args) {
  const label = args.themeLabel ? `「${args.themeLabel}」` : '';
  return `${kindLabel(args.kind)}${label}（${args.no}作目）`;
}

const RENDER = {
  'activity.debut': (a) => (a.kind === 'stream' ? '初配信でデビューした' : `${work(a)}でデビューした`),
  'activity.release': (a) => `${work(a)}を公開した`,
  'activity.buzz': (a) => `${work(a)}が話題になり、再生が大きく伸びた`,
  'activity.rediscovery': (a) => (a.old ? `公開から時間がたった${work(a)}が見つけ直され、再生が伸びた` : `${work(a)}が遅れて伸び始めた`),
  'activity.milestone.subscribers': (a) => `登録者が${formatNumber(a.count)}人を超えた`,
  'activity.milestone.views': (a) => `${work(a)}の再生が${formatNumber(a.views)}回を超えた`,
  'activity.stream.trial': (a) => (a.done ? '試しに一度だけ配信した' : '試しの配信は時間が取れず見送った'),
  'activity.stream.special': () => '登録者の節目を記念して配信した',
  'activity.skill': (a) => `${axisLabel(a.axis)}の技術が${a.level}に届いた`,
  'activity.fatigue': () => '疲れがたまり、活動のペースが落ちた',
  'activity.lesson.skipped': (a) => (a.reason === 'money' ? '資金に余裕がなく、今月のボイトレは見送った' : '時間が取れず、今月のボイトレは見送った'),
  'activity.production.waiting': (a) => `制作費（${formatNumber(a.costYen)}円）を用意できず、次の${kindLabel(a.kind)}の制作を待っている`,
  'activity.video_to_live': (a) => {
    if (a.optionId === 'trial') return '配信を一度だけ試すことにした';
    if (a.optionId === 'regular') return '定期配信も始めることにした';
    if (a.optionId === 'keep') return '配信はせず、投稿を続けることにした';
    return `配信を始めてみるか（登録者${formatNumber(a.subscribers ?? 0)}人）`;
  },
  'activity.video_to_live.trial': (a) => `一度だけ配信してみる（${a.date}）`,
  'activity.video_to_live.regular': (a) => (a.affordable ? `定期配信も始める（準備費${formatNumber(a.prepCostYen)}円）` : '定期配信も始める（手持ちの機材で始める）'),
  'activity.video_to_live.keep': () => '投稿を続ける',
  'activity.format_review': (a) => {
    if (a.optionId === 'keep') return '今の活動の形を続けることにした';
    if (a.optionId === 'pace_calm') return '投稿と配信のペースを落とすことにした';
    if (a.optionId === 'pace_normal') return '投稿と配信のペースを元に戻すことにした';
    if (a.optionId === 'stop_live') return '配信をやめて投稿に戻ることにした';
    if (a.optionId) return `活動の中心を${formatLabel(a.to)}に移すことにした`;
    return `活動の形を見直すか（今は${formatLabel(a.format)}）`;
  },
  'activity.format_review.keep': () => '今の形で続ける',
  'activity.format_review.to': (a) => `${formatLabel(a.to)}を中心にする`,
  'activity.format_review.stop_live': () => '配信をやめて投稿に戻る',
  'activity.format_review.to_stream': () => '配信を中心にする',
  'activity.format_review.pace_calm': () => '投稿と配信のペースを落とす',
  'activity.format_review.pace_normal': () => 'ペースを元に戻す',
};

export function render(textKey, args = {}) {
  const fn = RENDER[textKey];
  return fn ? fn(args) : textKey;
}

export const TEXT_KEYS = Object.freeze(Object.keys(RENDER));
