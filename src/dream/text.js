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

// 企画の言葉（DREAM D8〜D12）。名前はテスト用のIDだけで、作品名・役名・スタッフ名を作らない（28.4）。
export const PROJECT_KIND_LABELS = Object.freeze({ live: '公演', song: 'オリジナル曲', anime: 'アニメの主題歌', voice: '声の仕事', game: 'ゲーム化' });
export const PROJECT_STATUS_LABELS = Object.freeze({
  proposed: '相談中', declined: '断った', approved: '引き受けた', in_progress: '準備中', scheduled: '予定が決まった',
  postponed: '延期になった', completed: '実現した', cancelled: '取りやめになった',
});
export const PROJECT_REASON_LABELS = Object.freeze({
  external: '外の事情', hiatus: '活動を休んでいたため', not_ready: '準備が間に合わなかったため', not_selected: '選考で選ばれなかった',
  not_recorded: '収録が間に合わなかった', not_presented: '話がまとまらなかった', not_affordable: '費用を用意できなかった', no_channel: '公開するチャンネルがなかった',
  declined: '断った',
});
export const HOST_LABELS = Object.freeze({ 'self': '自主の主催', shared: '共同の主催', organizer: '主催者の公演' });
export const SLOT_LABELS = Object.freeze({ op: 'OP', ed: 'ED', insert: '挿入歌' });
export const ROUTE_LABELS = Object.freeze({ audition: '公募', intro: '紹介', request: '依頼' });
export const VOICE_KIND_LABELS = Object.freeze({ anime: 'アニメ', drama: 'ドラマCD', game: 'ゲーム' });
export const ROLE_SIZE_LABELS = Object.freeze({ lead: '主要な役', support: '脇役' });

// 名前の表示: 引数に入れた名前の文字（調整値 names の値。名前の台帳で確かめた語）を使い、なければ id から作る（NA_VN03 → VN-03）。
export function nameLabel(id) {
  if (typeof id !== 'string') return '';
  const m = /^NA_([A-Z]+)(\d+)$/.exec(id);
  return m ? `${m[1]}-${m[2]}` : id;
}

function venueText(a) {
  return `${(a.venueName ?? nameLabel(a.venueNameId))}（${VENUE_LABELS[a.venue] ?? a.venue}）`;
}

function roleText(a) {
  if (a.role === 'guest') return `${(a.organizerName ?? nameLabel(a.organizerNameId))}の公演にゲストで出演`;
  const role = a.role === 'unit_lead' ? 'ユニットの主役の公演' : 'ソロ公演';
  return a.host === 'organizer' ? `${(a.organizerName ?? nameLabel(a.organizerNameId))}の主催の${role}` : `${HOST_LABELS[a.host] ?? ''}の${role}`;
}

const yen = (n) => `${formatCount(n)}円`;

// 企画の一行の題（関連カードと結果の節）。
export function projectTitle(p) {
  const t = p.terms;
  switch (p.kind) {
    case 'live': {
      const v = p.option === 'smaller' && t.smaller ? t.smaller : t.main;
      return `${p.guest ? 'ゲスト出演' : '公演'}: ${venueText(v)}・${roleText({ ...t, ...v })}`;
    }
    case 'song': return p.option === 'cheaper' ? 'オリジナル曲（歌の音源）' : 'オリジナル曲';
    case 'anime': return `アニメの主題歌: ${t.workName ?? nameLabel(t.workNameId)} の${SLOT_LABELS[t.slot] ?? ''}`;
    case 'voice': return `声の仕事: ${VOICE_KIND_LABELS[t.workKind] ?? ''} ${t.workName ?? nameLabel(t.workNameId)} の${ROLE_SIZE_LABELS[t.roleSize] ?? ''}`;
    case 'game': return `ゲーム化: ${t.name ?? nameLabel(t.nameId)}`;
    default: return p.kind;
  }
}

// 企画の状態の文（理由を添える）。観察の終わりに準備・開発中のものは、終わり方で書き分ける（D12、15.6、AT67）。
export function projectStatusText(p, endReason = null) {
  const last = p.history[p.history.length - 1];
  if (['approved', 'in_progress', 'scheduled', 'postponed'].includes(p.status) && endReason) {
    const doing = p.kind === 'game' ? '開発中' : '準備中';
    return endReason === 'final_end' ? `${doing}のまま活動を終えた` : `${doing}のまま観察を終えた`;
  }
  if (p.status === 'cancelled' && last.reason === 'not_selected') return '選考で選ばれなかった';
  if (p.status === 'cancelled' || p.status === 'declined') {
    const why = PROJECT_REASON_LABELS[last.reason];
    return why && last.reason !== 'declined' ? `${PROJECT_STATUS_LABELS[p.status]}（${why}）` : PROJECT_STATUS_LABELS[p.status];
  }
  return PROJECT_STATUS_LABELS[p.status] ?? p.status;
}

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
    // ゲスト出演は主催者の公演に出たので「開いた」と書かない。
    case 'performance': return a.role === 'guest'
      ? `${VENUE_LABELS[a.venueClass] ?? a.venueClass}の公演に、ゲストとして出演した`
      : `${VENUE_LABELS[a.venueClass] ?? a.venueClass}で、${ROLE_LABELS[a.role] ?? a.role}として公演を開いた`;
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

  // 企画の出来事（D8〜D12）。告知・延期は達成ではない（AT44）。
  'dream.live.announced': (a) => `${venueText(a)}での${roleText(a)}を、${ymLabel(a.dueDay)}に開くと発表した`,
  'dream.live.performed': (a) => (a.guest
    ? `${venueText(a)}で、${roleText(a)}した（来場 ${formatCount(a.attendance)}人）`
    : `${venueText(a)}で${roleText(a)}を開いた（来場 ${formatCount(a.attendance)}人${a.externalViewers !== null && a.externalViewers !== undefined ? `、主催者の配信の視聴 ${formatCount(a.externalViewers)}人` : ''}）`),
  'dream.live.postponed': (a) => `${venueText(a)}での公演を、${PROJECT_REASON_LABELS[a.reason] ?? a.reason}延期した（${ymLabel(a.dueDay)}に変更）`,
  'dream.live.cancelled': (a) => `${venueText(a)}での公演は、${PROJECT_REASON_LABELS[a.reason] ?? a.reason}中止になった`,
  'dream.song.announced': (a) => `オリジナル曲を${dateLabel(a.dueDay)}に公開すると告知した`,
  'dream.song.released': (a) => (a.cheaper ? 'オリジナル曲を、歌の音源で公開した' : 'オリジナル曲を公開した'),
  'dream.song.cancelled': () => 'オリジナル曲は、公開するチャンネルがなく取りやめた',
  'dream.anime.notSelected': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の${SLOT_LABELS[a.slot] ?? ''}の選考に参加したが、選ばれなかった`,
  'dream.anime.announced': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の${SLOT_LABELS[a.slot] ?? ''}を歌うことが発表された（${ymLabel(a.dueDay)}放送）`,
  'dream.anime.aired': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の放送が始まり、${SLOT_LABELS[a.slot] ?? ''}の歌唱でクレジットされた`,
  'dream.anime.missed': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の${SLOT_LABELS[a.slot] ?? ''}は、収録が間に合わず参加を見送った`,
  'dream.voice.released': (a) => `${VOICE_KIND_LABELS[a.workKind] ?? ''} ${(a.workName ?? nameLabel(a.workNameId))} に${ROLE_SIZE_LABELS[a.roleSize] ?? ''}で声の出演をした`,
  'dream.voice.missed': (a) => `${VOICE_KIND_LABELS[a.workKind] ?? ''} ${(a.workName ?? nameLabel(a.workNameId))} の収録が間に合わず、出演を見送った`,
  'dream.game.announced': (a) => `自分が主役のゲーム ${(a.name ?? nameLabel(a.nameId))} の制作が発表された`,
  'dream.game.delayed': (a) => `ゲーム ${(a.name ?? nameLabel(a.nameId))} の開発が遅れ、公開が${ymLabel(a.dueDay)}に延びた`,
  'dream.game.cancelled': (a) => `ゲーム ${(a.name ?? nameLabel(a.nameId))} の開発は中止になった`,
  'dream.game.released': (a) => `自分が主役のゲーム ${(a.name ?? nameLabel(a.nameId))} が公開された`,
  'dream.fangame': () => 'ファンが小さな非公式のゲームを作ってくれた',
};

// 企画の重大選択（D8）: 題・状況・選択肢と、答えた後の文（optionId）。
function offerText(kind, a) {
  const done = {
    accept: { live: '公演の話を引き受けた', song: 'オリジナル曲を作ることにした', anime: '主題歌の話に応じた', voice: '声の仕事を引き受けた', game: 'ゲーム化の話を引き受けた' }[kind],
    smaller: '規模を小さくして公演を引き受けた',
    cheaper: '歌の音源でオリジナル曲を作ることにした',
    decline: { live: '公演の話を断った', song: 'オリジナル曲は今は作らないことにした', anime: '主題歌の話を断った', voice: '声の仕事を断った', game: 'ゲーム化の話を断った' }[kind],
  };
  if (a.optionId) return done[a.optionId] ?? a.optionId;
  return {
    live: '公演の話が来た', song: 'オリジナル曲を作るか', anime: 'アニメの主題歌の話が来た', voice: '声の仕事の話が来た', game: 'ゲーム化の話が来た',
  }[kind];
}

const CHOICES = {};
for (const kind of ['live', 'song', 'anime', 'voice', 'game']) {
  const base = `dream.${kind}.offer`;
  CHOICES[base] = (a) => offerText(kind, a);
  CHOICES[`${base}.decline`] = () => '断る';
}
Object.assign(CHOICES, {
  'dream.live.offer.situation': (a) => `${venueText(a)}での${roleText(a)}の話が来た。`,
  'dream.live.offer.accept': () => '引き受ける',
  'dream.live.offer.smaller': () => '規模を小さくして引き受ける',
  'dream.song.offer.situation': () => '作曲を頼んで、自分のオリジナル曲を作る話がまとまりかけている。',
  'dream.song.offer.accept': () => 'オリジナル曲を作る',
  'dream.song.offer.cheaper': () => '歌だけの音源で作る',
  'dream.anime.offer.situation': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の${SLOT_LABELS[a.slot] ?? ''}を歌う話が来た。選考がある。`,
  'dream.anime.offer.accept': () => '選考に参加する',
  'dream.voice.offer.situation': (a) => `${VOICE_KIND_LABELS[a.workKind] ?? ''} ${(a.workName ?? nameLabel(a.workNameId))} に声で出演する話が来た。`,
  'dream.voice.offer.accept': () => '引き受ける',
  'dream.game.offer.situation': (a) => `自分を主役にしたゲーム ${(a.name ?? nameLabel(a.nameId))} を作る話が来た。`,
  'dream.game.offer.accept': () => '引き受ける',
  'dream.fact.subscribers': (a) => `今の登録者は${formatCount(a.subscribers)}人`,
  'dream.fact.available': (a) => `今使える資金は${yen(a.yen)}`,
  'dream.fact.venue': (a) => `会場: ${venueText(a)}、収容 ${formatCount(a.capacity)}人`,
  'dream.fact.date': (a) => `開催の日: ${a.date}ごろ`,
  'dream.fact.role': (a) => `出演: ${roleText(a)}`,
  'dream.fact.weeklyHours': (a) => `準備に、活動の時間から週${a.hours}時間ほどを使う`,
  'dream.fact.fee': (a) => `受け取る出演料・謝礼: ${yen(a.yen)}`,
  'dream.fact.budget': (a) => `${a.shared ? '自分が負う費用（予算の半分）' : '自分が負う費用（予算）'}: ${yen(a.yen)}。引き受けると確保する`,
  'dream.fact.tickets': (a) => `チケット${yen(a.yen)}の売上${a.shared ? 'の半分' : ''}のうち、${Math.round(a.share * 100)}%を受け取る`,
  'dream.fact.cost': (a) => `制作の費用: ${yen(a.yen)}。引き受けると確保する`,
  'dream.fact.hours': (a) => `必要な時間: ${a.hours}時間ほど（活動の時間から使う）`,
  'dream.fact.until': (a) => `期限: ${a.date}`,
  'dream.fact.cheaper': () => 'MVを作らず、歌の音源だけで公開する',
  'dream.fact.animeSlot': (a) => `アニメ ${(a.workName ?? nameLabel(a.workNameId))} の${SLOT_LABELS[a.slot] ?? ''}`,
  'dream.fact.route': (a) => `きっかけ: ${ROUTE_LABELS[a.route] ?? a.route}`,
  'dream.fact.result': (a) => `選考の結果: ${a.date}ごろ`,
  'dream.fact.voiceWork': (a) => `${VOICE_KIND_LABELS[a.workKind] ?? ''} ${(a.workName ?? nameLabel(a.workNameId))} の${ROLE_SIZE_LABELS[a.roleSize] ?? ''}`,
  'dream.fact.gameWork': (a) => `ゲーム ${(a.name ?? nameLabel(a.nameId))}（正式な許諾、自分が主役）`,
  'dream.fact.license': (a) => `引き受けたときに受け取る許諾料: ${yen(a.yen)}`,
  'dream.fact.royalty': (a) => `公開から12か月、販売1本（${yen(a.priceYen)}）ごとに${Math.round(a.share * 100)}%を受け取る`,
  'dream.fact.devUntil': (a) => `公開の予定: ${a.date}ごろ（開発の都合で変わることがある）`,
  'dream.fact.noPenalty': () => '断っても罰はない',
});

const OTHER = {
  'dream.summary.projects': () => '企画と公演',
  'dream.summary.noProjects': () => '大きな企画の話はなかった。',
  'dream.summary.project': (a) => a.text,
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
  // おまかせの理由の行（OMAKASE D4。核の理由の行の前に置く）。
  'dream.omakase.near': () => '夢に近い話',
};

export function render(textKey, args = {}) {
  const f = EVENTS[textKey] ?? CHOICES[textKey] ?? OTHER[textKey];
  return f ? f(args ?? {}) : textKey;
}
