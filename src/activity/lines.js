// 公開された「VTuberとしての出来事」に付ける代表の発言（CHARACTER D3）。差込口 text の line の中身。
// 文はゲーム用に作った短い架空の文で、声（人物の領域が作る語）の一人称・肩書き・名前・呼びかけ・挨拶を差し込む。
// 語尾の型 ending は核が決める（口癖の kind か、声の口調 style）。口癖は最後の文だけに付け、前の文は声の口調で書く。
// 差し込む語は文字として足すだけで、書式や式として扱わない（AT108）。中の人の普段の言い回しは使わない（AT110）。

import { formatNumber } from './text.js';

// 語尾の型（8つ。全部の文が全部の型に答える。試験で確かめる）。
export const ENDINGS = Object.freeze(['polite', 'soft', 'casual', 'dayo', 'noja', 'desuwa', 'ssu', 'custom']);
const STYLES = Object.freeze(['polite', 'soft', 'casual']);

// 最後の文の型ごとの形。custom は base に口癖の語を足す。
const FINALS = Object.freeze({
  greet: { polite: 'これからよろしくお願いします', soft: 'これからよろしくね', casual: 'これからよろしく！', dayo: 'これからよろしくだよ', noja: 'これからよろしく頼むのじゃ', desuwa: 'これからよろしくお願いしますわ', ssu: 'これからよろしくっす', base: 'これからよろしく' },
  thanks: { polite: 'ありがとうございます', soft: 'ありがとうね', casual: 'ありがとう！', dayo: 'ありがとうだよ', noja: '礼を言うのじゃ', desuwa: 'ありがとうございますわ', ssu: 'ありがとうっす', base: 'ありがとう' },
  watched: { polite: '見ていただいて、ありがとうございます', soft: '見てくれて、ありがとうね', casual: '見てくれてありがとう！', dayo: '見てくれてありがとうだよ', noja: '見てくれて礼を言うのじゃ', desuwa: '見ていただいて、ありがとうございますわ', ssu: '見てくれてありがとうっす', base: '見てくれてありがとう' },
  listened: { polite: '聞いていただいて、ありがとうございます', soft: '聞いてくれて、ありがとうね', casual: '聞いてくれてありがとう！', dayo: '聞いてくれてありがとうだよ', noja: '聞いてくれて礼を言うのじゃ', desuwa: '聞いていただいて、ありがとうございますわ', ssu: '聞いてくれてありがとうっす', base: '聞いてくれてありがとう' },
  fun: { polite: '緊張しましたが、楽しかったです', soft: '緊張したけど、楽しかったな', casual: '緊張したけど楽しかった！', dayo: '緊張したけど、楽しかったんだよ', noja: '緊張したが、楽しかったのじゃ', desuwa: '緊張しましたけれど、楽しかったですわ', ssu: '緊張したけど、楽しかったっす', base: '緊張したけど楽しかった' },
  again: { polite: 'これからもよろしくお願いします', soft: 'これからもよろしくね', casual: 'これからもよろしく！', dayo: 'これからもよろしくだよ', noja: 'これからもよろしく頼むのじゃ', desuwa: 'これからもよろしくお願いしますわ', ssu: 'これからもよろしくっす', base: 'これからもよろしく' },
  funAgain: { polite: 'やっぱり楽しかったです', soft: 'やっぱり楽しかったな', casual: 'やっぱり楽しかった！', dayo: 'やっぱり楽しかったんだよ', noja: 'やはり楽しかったのじゃ', desuwa: 'やっぱり楽しかったですわ', ssu: 'やっぱり楽しかったっす', base: 'やっぱり楽しかった' },
  farewell: { polite: '本当におつかれさまでした', soft: '本当におつかれさまだったね', casual: 'ほんとにおつかれさま！', dayo: '本当におつかれさまだよ', noja: '本当にご苦労であったのじゃ', desuwa: '本当におつかれさまでしたわ', ssu: '本当におつかれさまっす', base: '本当におつかれさま' },
  always: { polite: 'いつも本当にありがとうございます', soft: 'いつも本当にありがとうね', casual: 'いつもほんとにありがとう！', dayo: 'いつも本当にありがとうだよ', noja: 'いつも感謝しておるのじゃ', desuwa: 'いつも本当にありがとうございますわ', ssu: 'いつも本当にありがとうっす', base: 'いつも本当にありがとう' },
  surprised: { polite: '驚いています', soft: 'びっくりしちゃった', casual: 'びっくりした！', dayo: 'びっくりしたんだよ', noja: '驚いたのじゃ', desuwa: '驚きましたわ', ssu: 'びっくりしたっす', base: 'びっくりした' },
});

// 前の文の口調ごとの言い回し（口癖の型の終わり方〈だよ・のじゃ・わ・っす〉で終えない。口癖が2回に見えないように）。
const LEADS = Object.freeze({
  intro: { polite: (who) => `はじめまして、${who}です。`, soft: (who) => `はじめまして、${who}といいます。`, casual: (who) => `はじめまして！${who}だ！` },
  subscribers: { polite: (call, n) => `${call}のおかげで、登録者が${n}人になりました。`, soft: (call, n) => `${call}のおかげで、登録者が${n}人になったよ。`, casual: (call, n) => `${call}のおかげで、登録者${n}人！` },
  views: { polite: (fp, what, n) => `${fp}の${what}が${n}回再生されました。`, soft: (fp, what, n) => `${fp}の${what}が${n}回も再生されたよ。`, casual: (fp, what, n) => `${fp}の${what}、${n}回再生！` },
  trial: { polite: () => 'はじめて生配信をしてみました。', soft: () => 'はじめて生配信してみたよ。', casual: () => 'はじめて生配信してみた！' },
  trialAgain: { polite: () => 'また生配信を試してみました。', soft: () => 'また生配信を試してみたよ。', casual: () => 'また生配信してみた！' },
  special: { polite: (call) => `${call}と過ごす記念の配信です。`, soft: (call) => `${call}と過ごす記念の配信をするね。`, casual: (call) => `${call}と記念の配信！` },
  buzz: { polite: (fp, what) => `${fp}の${what}を、たくさんの人が見てくれているみたいです。`, soft: (fp, what) => `${fp}の${what}を、たくさんの人が見てくれてるみたい。`, casual: (fp, what) => `${fp}の${what}、すごく見られてる！` },
  buzzHeard: { polite: (fp, what) => `${fp}の${what}を、たくさんの人が聞いてくれているみたいです。`, soft: (fp, what) => `${fp}の${what}を、たくさんの人が聞いてくれてるみたい。`, casual: (fp, what) => `${fp}の${what}、すごく聞かれてる！` },
  // 仲間と活動の機会（CONTENT D4 の「発言を付ける記録」）。耐久配信は睡眠を削ったことを称えない。
  anniversary: { polite: (y) => `活動を始めて${y}年になりました。`, soft: (y) => `活動を始めて${y}年になったよ。`, casual: (y) => `活動${y}年！` },
  birthday: { polite: () => '誕生日をお祝いしてもらいました。', soft: () => '誕生日、お祝いしてもらったよ。', casual: () => '誕生日、お祝いしてもらった！' },
  costume: { polite: () => '新しい衣装をお披露目しました。', soft: () => '新しい衣装、お披露目したよ。', casual: () => '新しい衣装、お披露目！' },
  collab: { polite: (p) => `${p}さんと、はじめてコラボしました。`, soft: (p) => `${p}さんと、はじめてコラボしたよ。`, casual: (p) => `${p}と初コラボ！` },
  collabAgain: { polite: (p) => `久しぶりに${p}さんとコラボしました。`, soft: (p) => `久しぶりに${p}さんとコラボしたよ。`, casual: (p) => `${p}と久しぶりのコラボ！` },
  graduate: { polite: (p) => `${p}さんの最後の配信を見送りました。`, soft: (p) => `${p}さんの最後の配信、見送ったよ。`, casual: (p) => `${p}の最後の配信、見送った。` },
  selfIntro: {
    polite: (v) => `自己紹介の企画に参加しました。${v.fanName ? `ファンネームは「${v.fanName}」です。` : ''}${v.mark ? `推しマークは${v.mark}です。` : ''}`,
    soft: (v) => `自己紹介の企画に参加したよ。${v.fanName ? `ファンネームは「${v.fanName}」。` : ''}${v.mark ? `推しマークは${v.mark}。` : ''}`,
    casual: (v) => `自己紹介の企画に参加！${v.fanName ? `ファンネームは「${v.fanName}」。` : ''}${v.mark ? `推しマークは${v.mark}。` : ''}`,
  },
  fanArt: { polite: (call) => `${call}からファンアートが届きました。`, soft: (call) => `${call}からファンアートが届いたよ。`, casual: (call) => `${call}からファンアート！` },
  endurance: { polite: () => '長い配信に、最後まで付き合ってくれました。', soft: () => '長い配信に、最後まで付き合ってくれたね。', casual: () => '長い配信、最後まで一緒！' },
  sold: { polite: (fp) => `${fp}の音声作品を、はじめて買っていただきました。`, soft: (fp) => `${fp}の音声作品、はじめて買ってもらえたの。`, casual: (fp) => `${fp}の音声作品、はじめて売れた！` },
});

// 作品の呼び方。題材の名前がすでに作品の種類を表すとき（「バラードの歌ってみた」「企画動画」）は題材の名前だけにする。
const KIND = Object.freeze({
  video: '動画', shorts: 'ショート動画', music: '歌ってみた', stream_video: '動画', short_video: '短い動画',
  asmr: 'ASMR', voice_product: '音声作品', voice_trial: '試聴', music_original: 'オリジナル曲',
});

// 聞く作品（録音ASMRと音声作品の試聴）は「見て」ではなく「聞いて」と言う（DREAM D13）。
const HEARD = Object.freeze(['asmr', 'voice_trial']);
const heard = (args) => HEARD.includes(args.kind);

function styleOf(voice) {
  return STYLES.includes(voice.style) ? voice.style : 'soft';
}

function finalOf(name, ending, voice) {
  const forms = FINALS[name];
  let text;
  if (ending === 'custom') {
    const word = voice.catchphrase && typeof voice.catchphrase.text === 'string' ? voice.catchphrase.text : '';
    text = `${forms.base}${word}`;
  } else text = forms[ENDINGS.includes(ending) ? ending : styleOf(voice)];
  return /[！。]$/.test(text) ? text : `${text}。`;
}

const who = (voice) => (voice.title ? `${voice.title}の${voice.name}` : String(voice.name));
const callOf = (voice) => voice.call ?? 'みんな';
const firstPersonOf = (voice) => voice.firstPerson ?? '私';
export function workOf(args) {
  const kind = KIND[args.kind] ?? '作品';
  if (args.title) return `${kind}「${args.title}」`;
  const theme = args.themeLabel;
  if (!theme) return kind;
  if (theme.endsWith(kind) || theme.endsWith('動画') || theme.endsWith('歌ってみた')) return theme;
  return `${theme}の${kind}`;
}

// textKey ごとの [前の文, 最後の文の名前]。null なら発言はない。
const LINES = Object.freeze({
  'activity.debut': (a, v, s) => [LEADS.intro[s](who(v)), 'greet'],
  'activity.milestone.subscribers': (a, v, s) => [LEADS.subscribers[s](callOf(v), formatNumber(a.count)), 'thanks'],
  'activity.milestone.views': (a, v, s) => [LEADS.views[s](firstPersonOf(v), workOf(a), formatNumber(a.views)), heard(a) ? 'listened' : 'watched'],
  // 名義の最初の試しの配信だけが「はじめて」（後の試しの配信は「また」）。
  'activity.stream.trial': (a, v, s) => {
    if (!a.done) return null;
    return a.first === false ? [LEADS.trialAgain[s](), 'funAgain'] : [LEADS.trial[s](), 'fun'];
  },
  'activity.stream.special': (a, v, s) => [`${v.greeting && v.greeting.opening ? v.greeting.opening : ''}${LEADS.special[s](v.fanName ?? callOf(v))}`, 'always'],
  'activity.buzz': (a, v, s) => [(heard(a) ? LEADS.buzzHeard : LEADS.buzz)[s](firstPersonOf(v), workOf(a)), 'surprised'],
  // 最初に売れた有料の音声作品（チャンネルに1回。DREAM D13）。
  'activity.sales.first': (a, v, s) => [LEADS.sold[s](firstPersonOf(v)), 'thanks'],
  // 仲間と活動の機会（CONTENT D4）。代表でない記録（2回目からの衣装、2回目からのコラボなど）には発言がない。
  'activity.anniversary': (a, v, s) => [LEADS.anniversary[s](a.years), 'always'],
  'activity.costume': (a, v, s) => (a.first ? [LEADS.costume[s](), 'again'] : null),
  'activity.birthday': (a, v, s) => (a.first ? [LEADS.birthday[s](), 'thanks'] : null),
  'activity.peer.collab': (a, v, s) => {
    if (a.first) return [LEADS.collab[s](a.peer), 'fun'];
    return a.reunion ? [LEADS.collabAgain[s](a.peer), 'funAgain'] : null;
  },
  'activity.peer.graduate': (a, v, s) => [LEADS.graduate[s](a.peer), 'farewell'],
  'activity.selfIntro': (a, v, s) => [LEADS.selfIntro[s](v), 'again'],
  'activity.fanArt': (a, v, s) => (a.first ? [LEADS.fanArt[s](callOf(v)), 'thanks'] : null),
  'activity.endurance': (a, v, s) => (a.first ? [LEADS.endurance[s](), 'thanks'] : null),
});

export const LINE_KEYS = Object.freeze(Object.keys(LINES));

// 差込口 text の line(textKey, args, { voice, ending })。発言のない textKey は null。
export function line(textKey, args, { voice, ending }) {
  const make = LINES[textKey];
  if (!make || !voice) return null;
  const parts = make(args ?? {}, voice, styleOf(voice));
  if (!parts) return null;
  const [lead, last] = parts;
  return `${lead}${finalOf(last, ending, voice)}`;
}
