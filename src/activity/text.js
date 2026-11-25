// 活動の出来事・選択・結果の振り返りの文章（ARCHITECTURE D1、ACTIVITY D11、D13、D14）。保存には引数だけを入れ、表示のときにここで作る。

const KIND = Object.freeze({
  video: '動画', shorts: 'ショート動画', music: '歌ってみた', stream_video: '配信の企画動画', short_video: '短い動画',
  asmr: 'ASMR', voice_product: '有料の音声作品', voice_trial: '音声作品の試聴', music_original: 'オリジナル曲',
});
const FORMAT = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '音楽', stream: '配信', mixed: '複合型', audio: 'ASMR・音声作品' });
const LIVE = Object.freeze({ off: '配信なし', one_off: '一度だけ配信する予定', regular: '定期配信あり' });
const DISTANCE = Object.freeze({ hobby: '趣味', balanced: '本業と両立', career: '将来は専業志向' });
const PACE = Object.freeze({ normal: 'ふだんどおり', calm: '控えめ' });
const AXIS = Object.freeze({
  singing: '歌唱', drawing: '画力', dance: 'ダンス・身体表現', gaming: 'ゲーム',
  talk: 'トーク・実況', collaboration: 'コラボ・掛け合い', planning: '企画・構成', editing: '編集・制作',
});
// 8.1の表「主に反映する経験」。
const AXIS_NOTE = Object.freeze({
  singing: '歌、ボイトレ、収録・歌枠の経験',
  drawing: '描画、デザイン、イラスト制作',
  dance: 'ダンス、演技の身体動作、ステージ経験',
  gaming: '得意ジャンルの操作・戦術',
  talk: '一人で話す、伝える、状況に反応する力',
  collaboration: '相手を引き立てる、場を読む、掛け合い',
  planning: '動画・配信・楽曲などの企画の組み立て',
  editing: '映像・音声などの制作の実務',
});
const SOURCE = Object.freeze({
  initial: '公開直後の再生', tail: '過去の作品の継続した再生', subscribers: '登録者の視聴', buzz: '話題になった作品',
  rediscovery: '見つけ直された作品', spill: '話題の作品からの流入', stream: '配信を見に来た人',
});
const STREAM_KIND = Object.freeze({ regular: '配信', trial: '試しの配信', debut: '初配信', milestone: '記念配信' });

export function formatNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export const kindLabel = (kind) => KIND[kind] ?? kind;
export const formatLabel = (format) => FORMAT[format] ?? format;
export const liveModeLabel = (mode) => LIVE[mode] ?? mode;
export const distanceLabel = (d) => DISTANCE[d] ?? d;
export const paceLabel = (p) => PACE[p] ?? p;
export const axisLabel = (axis) => AXIS[axis] ?? axis;
export const axisNote = (axis) => AXIS_NOTE[axis] ?? '';
export const sourceLabel = (s) => SOURCE[s] ?? s;
export const streamKindLabel = (k) => STREAM_KIND[k] ?? k;

// 作品の題。取り込んだ公開物（制作の番号がない）は、作った領域の題があればそれを添える（DREAM D13）。
export function workTitle(args) {
  if (args.no === null || args.no === undefined) return args.title ? `${kindLabel(args.kind)}「${args.title}」` : kindLabel(args.kind);
  const label = args.themeLabel ? `「${args.themeLabel}」` : '';
  return `${kindLabel(args.kind)}${label}（${args.no}作目）`;
}

function percent(x) {
  return `${Math.round(x * 100)}%`;
}

// 仲間の出会い方と、結果の節の数え方（CONTENT D5）。
const PEER_ORIGIN = Object.freeze({ dohki: '同期', relay: 'リレー企画で知り合った', contest: '大会で知り合った', clip: '切り抜きの投稿者' });
const PEER_COUNTS = Object.freeze([['collab', 'コラボ', '回'], ['relay', 'リレー', '回'], ['contest', '大会', '回'], ['motifProject', '企画', '回'], ['clip', '切り抜き', '本']]);
const ymText = (ym) => {
  const [y, m] = String(ym).split('-').map(Number);
  return `${y}年${m}月`;
};

function peerRow(a) {
  const counts = a.counts ?? {};
  const parts = PEER_COUNTS.filter(([k]) => counts[k] > 0).map(([k, label, unit]) => `${label}${counts[k]}${unit}`);
  let state = a.kind === 'clipper' ? 'いまも切り抜きを作っている' : 'いまも一緒に活動している';
  if (a.state === 'distant') state = 'しばらく会っていない';
  if (a.state === 'graduated') state = a.graduatedYm ? `${ymText(a.graduatedYm)}に卒業を見送った` : '卒業を見送った';
  return `${a.peer}（${PEER_ORIGIN[a.origin] ?? '仲間'}）。${parts.length ? `${parts.join('、')}。` : ''}${state}。`;
}

const RENDER = {
  'activity.debut': (a) => (a.kind === 'stream' ? '初配信でデビューした' : `${workTitle(a)}でデビューした`),
  'activity.release': (a) => (a.kind === 'voice_product' ? `${workTitle(a)}を販売し、試聴も公開した` : `${workTitle(a)}を公開した`),
  'activity.asmr.retake': (a) => `録音のあとで部屋の雑音に気づき、録り直した（${a.hours}時間）`,
  'activity.sales.first': (a) => `${workTitle(a)}が、はじめて売れた`,
  'activity.buzz': (a) => `${workTitle(a)}が話題になり、再生が大きく伸びた`,
  'activity.rediscovery': (a) => (a.old ? `公開から時間がたった${workTitle(a)}が見つけ直され、再生が伸びた` : `${workTitle(a)}が遅れて伸び始めた`),
  'activity.milestone.subscribers': (a) => `登録者が${formatNumber(a.count)}人を超えた`,
  'activity.milestone.views': (a) => `${workTitle(a)}の再生が${formatNumber(a.views)}回を超えた`,
  'activity.stream.trial': (a) => (a.done ? '試しに一度だけ配信した' : '試しの配信は時間が取れず見送った'),
  'activity.stream.special': () => '登録者の節目を記念して配信した',
  // 仲間（CONTENT D3）。記録は仲間1人ごと（args.peerId・peer・peerKind）。
  'activity.peer.dohki': (a) => `${a.agency ?? '事務所'}から同じ時期にデビューした${a.peer}と、同期として活動を始めた`,
  'activity.peer.relay': (a) => {
    if (!a.peer) return 'リレー企画に参加した';
    return a.newPeer ? `リレー企画に参加し、${a.peer}と知り合った` : `${a.peer}と一緒にリレー企画に参加した`;
  },
  'activity.peer.collab': (a) => {
    const what = a.mode === 'stream' ? 'コラボ配信をした' : 'コラボ作品を作った';
    if (a.first) return `${a.peer}とはじめて${what}`;
    return a.reunion ? `久しぶりに${a.peer}と${what}` : `${a.peer}と${what}`;
  },
  'activity.peer.contest': (a) => {
    const how = a.mode === 'stream' ? '配信で' : '動画で';
    if (!a.peer) return `${how}ゲームの大会企画に参加した`;
    return a.newPeer ? `${how}ゲームの大会企画に参加し、${a.peer}と知り合った` : `${a.peer}と一緒に、${how}ゲームの大会企画に参加した`;
  },
  'activity.peer.clip': (a) => `${a.peer}が、${a.source === 'stream' ? '配信' : workTitle(a)}の切り抜きを作った`,
  'activity.peer.graduate': (a) => `${a.peer}が卒業を告知し、その最後の配信を見送った`,
  // 活動の機会（CONTENT D4）。
  'activity.costume': (a) => (a.live ? '新しい衣装をお披露目する配信をした' : '新しい衣装をお披露目した'),
  'activity.birthday': (a) => `設定上の誕生日（${a.month}月${a.day}日）を記念して、${a.live ? '配信' : '投稿'}をした`,
  'activity.anniversary': (a) => `活動${a.years}年。これまでに作品を${formatNumber(a.works)}本公開し、登録者は${formatNumber(a.subscribers)}人になった`,
  'activity.selfIntro': () => '自己紹介の企画に参加した',
  'activity.motifProject': (a) => (a.peer ? `設定にちなんだ企画を、${a.peer}とのリレーで行った` : '設定にちなんだ企画をした'),
  'activity.fanArt': (a) => (a.introduced ? 'ファンアートが届き、紹介した' : 'ファンアートが届いた'),
  'activity.endurance': () => '長い時間の配信をした。そのぶん疲れが残った',
  'activity.advice': () => 'お悩み相談の企画をした（相談の中身は残さない）',
  'activity.skill': (a) => `${axisLabel(a.axis)}の技術が${a.level}に届いた`,
  'activity.fatigue': () => '疲れがたまり、活動のペースが落ちた',
  'activity.lesson.skipped': (a) => (a.reason === 'money' ? '資金に余裕がなく、今月のボイトレは見送った' : '時間が取れず、今月のボイトレは見送った'),
  'activity.production.waiting': (a) => `制作費（${formatNumber(a.costYen)}円）を用意できず、次の${kindLabel(a.kind)}の制作を待っている`,

  // 配信を始めるか（付録A.1）。
  'activity.video_to_live': (a) => {
    if (a.optionId === 'trial') return '配信を一度だけ試すことにした';
    if (a.optionId === 'regular') return '定期配信も始めることにした';
    if (a.optionId === 'keep') return '配信はせず、投稿を続けることにした';
    return '配信を始めてみるか';
  },
  'activity.video_to_live.situation': (a) => `これまで${formatLabel(a.format)}を中心に、${formatNumber(a.works)}本の作品を公開してきた。生配信もしてみないかと考えている。`,
  'activity.video_to_live.trial': (a) => `一度だけ配信してみる（${a.date}）`,
  'activity.video_to_live.regular': () => '定期配信も始める',
  'activity.video_to_live.keep': () => '投稿を続ける',

  // 公開形式を見直すか（EV33）。
  'activity.format_review': (a) => {
    if (a.optionId === 'keep') return '今の活動の形を続けることにした';
    if (a.optionId === 'pace_calm') return '投稿と配信のペースを落とすことにした';
    if (a.optionId === 'pace_normal') return '投稿と配信のペースを元に戻すことにした';
    if (a.optionId === 'stop_live') return '配信をやめて投稿に戻ることにした';
    if (a.optionId) return `活動の中心を${formatLabel(a.to)}に移すことにした`;
    return '活動の形を見直すか';
  },
  'activity.format_review.situation': (a) => (a.tired ? '疲れがたまっている。活動の形を見直す時期かもしれない。' : `今の活動の形になってから${a.months}か月がたった。続けるか、形を変えるかを考えている。`),
  'activity.format_review.keep': () => '今の形で続ける',
  'activity.format_review.to': (a) => `${formatLabel(a.to)}を中心にする`,
  'activity.format_review.stop_live': () => '配信をやめて投稿に戻る',
  'activity.format_review.to_stream': () => '配信を中心にする',
  'activity.format_review.pace_calm': () => '投稿と配信のペースを落とす',
  'activity.format_review.pace_normal': () => 'ペースを元に戻す',

  // おまかせの理由の行（OMAKASE D4。核の理由の行の前に置く）。
  'activity.omakase.prepCost': () => '準備の費用が今の資金を超える',
  'activity.omakase.tired': () => '疲れがたまっている',
  'activity.omakase.rested': () => '疲れが抜けている',

  // 選択の「分かっていること」。
  'activity.fact.subscribers': (a) => `今の登録者は${formatNumber(a.subscribers)}人`,
  'activity.fact.format': (a) => `今の活動の形: ${formatLabel(a.format)}（${liveModeLabel(a.liveMode)}）`,
  'activity.fact.fatigue': (a) => `疲れの度合い: ${a.fatigue}／100`,
  'activity.fact.trialDate': (a) => `配信する日: ${a.date}`,
  'activity.fact.trialOnce': () => 'この1回の後は配信しない状態に戻る。定期配信にはならない',
  'activity.fact.prepCost': (a) => (a.affordable ? `準備の費用: ${formatNumber(a.prepCostYen)}円` : `準備の費用（${formatNumber(a.prepCostYen)}円）は今の資金では払えないので、手持ちの機材で始める`),
  'activity.fact.regularTime': (a) => `活動に使う時間のおよそ${percent(a.share)}を配信に使い、そのぶん作品づくりは減る`,
  'activity.fact.noPenalty': () => '選んでも登録者が減るなどの罰はない',
  'activity.fact.formatChange': (a) => `活動の中心が${formatLabel(a.from)}から${formatLabel(a.to)}に変わる`,
  'activity.fact.liveModeChange': (a) => (a.to === 'off' ? '配信はしなくなる' : '定期配信を続ける'),
  'activity.fact.currentWork': () => '作りかけの作品は、そのまま仕上げて公開する',
  'activity.fact.paceCalm': (a) => `活動に使う時間がおよそ${percent(a.share)}になり、疲れが抜けやすくなる`,
  'activity.fact.paceNormal': () => '活動に使う時間が元に戻る',

  // 方針の履歴（activity.policy）。
  'activity.history.liveMode': (a) => `配信: ${liveModeLabel(a.from)} → ${liveModeLabel(a.to)}`,
  'activity.history.format': (a) => `活動の形: ${formatLabel(a.from)} → ${formatLabel(a.to)}`,
  'activity.history.pace': (a) => `ペース: ${paceLabel(a.from)} → ${paceLabel(a.to)}`,

  // 結果の振り返り（ACTIVITY D13）。
  'activity.summary': () => 'VTuberとしての活動',
  'activity.summary.format': () => '活動の形',
  'activity.summary.works': () => '公開した作品',
  'activity.summary.streams': () => '配信の回数',
  'activity.summary.peakSubscribers': () => 'いちばん多かった登録者（人）',
  'activity.summary.personaPeak': (a) => `${a.label}のチャンネルのいちばん多かった登録者（人）`,
  'activity.model3d.skipped': (a) => `3Dモデルの維持の費用（${a.costYen}円）を払えず、今月は更新を見送った。`,
  'activity.summary.subscribers': () => '最後の登録者（人）',
  'activity.summary.views': () => '作品の再生の合計（回）',
  'activity.summary.voiceSold': () => '有料の音声作品の販売（本）',
  'activity.summary.sales': () => '活動の売上の合計（円）',
  'activity.summary.receipts': () => '本人の受取の合計（円）',
  'activity.summary.costs': () => '活動費の合計（円）',
  'activity.summary.profit': () => '活動の利益（受取 − 活動費、円）',
  'activity.summary.noStream': () => '生配信はせず、作品を公開して活動した。',
  'activity.summary.skillGrowth': (a) => `いちばん伸びた技術は${axisLabel(a.axis)}（デビュー時${a.from} → ${a.to}）。`,
  'activity.summary.peers': () => '仲間との関係',
  'activity.summary.noPeers': () => 'この人生では、繰り返し一緒に活動する仲間はいなかった。',
  'activity.summary.peersOf': (a) => `${a.label}の仲間`,
  'activity.summary.peerRow': peerRow,
};

export function render(textKey, args = {}) {
  const fn = RENDER[textKey];
  return fn ? fn(args) : textKey;
}

export const TEXT_KEYS = Object.freeze(Object.keys(RENDER));
