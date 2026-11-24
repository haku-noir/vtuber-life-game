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
  fun: { polite: '緊張しましたが、楽しかったです', soft: '緊張したけど、楽しかったな', casual: '緊張したけど楽しかった！', dayo: '緊張したけど、楽しかったんだよ', noja: '緊張したが、楽しかったのじゃ', desuwa: '緊張しましたけれど、楽しかったですわ', ssu: '緊張したけど、楽しかったっす', base: '緊張したけど楽しかった' },
  again: { polite: 'これからもよろしくお願いします', soft: 'これからもよろしくね', casual: 'これからもよろしく！', dayo: 'これからもよろしくだよ', noja: 'これからもよろしく頼むのじゃ', desuwa: 'これからもよろしくお願いしますわ', ssu: 'これからもよろしくっす', base: 'これからもよろしく' },
  surprised: { polite: '驚いています', soft: 'びっくりしちゃった', casual: 'びっくりした！', dayo: 'びっくりしたんだよ', noja: '驚いたのじゃ', desuwa: '驚きましたわ', ssu: 'びっくりしたっす', base: 'びっくりした' },
});

// 前の文の口調ごとの言い回し（口癖の型の終わり方〈だよ・のじゃ・わ・っす〉で終えない。口癖が2回に見えないように）。
const LEADS = Object.freeze({
  intro: { polite: (who) => `はじめまして、${who}です。`, soft: (who) => `はじめまして、${who}といいます。`, casual: (who) => `はじめまして！${who}だ！` },
  subscribers: { polite: (call, n) => `${call}のおかげで、登録者が${n}人になりました。`, soft: (call, n) => `${call}のおかげで、登録者が${n}人になったよ。`, casual: (call, n) => `${call}のおかげで、登録者${n}人！` },
  views: { polite: (fp, what, n) => `${fp}の${what}が${n}回再生されました。`, soft: (fp, what, n) => `${fp}の${what}が${n}回も再生されたよ。`, casual: (fp, what, n) => `${fp}の${what}、${n}回再生！` },
  trial: { polite: () => 'はじめて生配信をしてみました。', soft: () => 'はじめて生配信してみたよ。', casual: () => 'はじめて生配信してみた！' },
  special: { polite: (call) => `今日は${call}と過ごす記念の配信です。`, soft: (call) => `今日は${call}と過ごす記念の配信をするね。`, casual: (call) => `今日は${call}と記念の配信！` },
  buzz: { polite: (fp, what) => `${fp}の${what}を、たくさんの人が見てくれているみたいです。`, soft: (fp, what) => `${fp}の${what}を、たくさんの人が見てくれてるみたい。`, casual: (fp, what) => `${fp}の${what}、すごく見られてる！` },
});

const KIND = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '歌ってみた', stream_video: '配信の企画動画', short_video: '短い動画' });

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
const workOf = (args) => (args.themeLabel ? `${args.themeLabel}の${KIND[args.kind] ?? '作品'}` : (KIND[args.kind] ?? '作品'));

// textKey ごとの [前の文, 最後の文の名前]。null なら発言はない。
const LINES = Object.freeze({
  'activity.debut': (a, v, s) => [LEADS.intro[s](who(v)), 'greet'],
  'activity.milestone.subscribers': (a, v, s) => [LEADS.subscribers[s](callOf(v), formatNumber(a.count)), 'thanks'],
  'activity.milestone.views': (a, v, s) => [LEADS.views[s](firstPersonOf(v), workOf(a), formatNumber(a.views)), 'watched'],
  'activity.stream.trial': (a, v, s) => (a.done ? [LEADS.trial[s](), 'fun'] : null),
  'activity.stream.special': (a, v, s) => [`${v.greeting && v.greeting.opening ? v.greeting.opening : ''}${LEADS.special[s](v.fanName ?? callOf(v))}`, 'again'],
  'activity.buzz': (a, v, s) => [LEADS.buzz[s](firstPersonOf(v), workOf(a)), 'surprised'],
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
