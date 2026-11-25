// 公開表現の記録の発言（EXPRESSION D7）。差込口 text の line の中身。
// 「演出の型の頭の言い回し＋種類と関係ごとの文（2通り）＋語尾」でつなぐ。頭と文は声の口調が polite なら丁寧、ほかは普段の言い方。
// 最後の文は語尾の型8つ（CHARACTER D3）で、口癖は最後の文だけに付ける。文は全年齢の短い架空の文で、
// 実在の決め台詞・流行語を使わず、中の人の性格を断定する語（「本当は」「本性」など）を使わない。
// 普段の言い回しは EV69・EV56 の記録の引数（公開の場面で発言された語）だけから入れ、声には入れない（CHARACTER D2、AT110）。

export const ENDINGS = Object.freeze(['polite', 'soft', 'casual', 'dayo', 'noja', 'desuwa', 'ssu', 'custom']);
const STYLES = Object.freeze(['polite', 'soft', 'casual']);

// 型ごとの頭の言い回し（variant ごとに2通り）。
export const OPENERS = Object.freeze({
  bright: [{ polite: 'わあ、', plain: 'わっ、' }, { polite: 'ねえ、', plain: 'ねえ、' }],
  calm: [{ polite: '……ええと、', plain: '……ふむ、' }, { polite: 'そうですね、', plain: 'まあ、' }],
  gentle: [{ polite: 'ふふ、', plain: 'ふふ、' }, { polite: 'えっと、', plain: 'えっと、' }],
  elegant: [{ polite: 'まあ、', plain: 'あら、' }, { polite: '失礼、', plain: '失礼、' }],
  bold: [{ polite: 'よし、', plain: 'よし、' }, { polite: 'さあ、', plain: 'さあ、' }],
  playful: [{ polite: 'あれっ、', plain: 'あれっ、' }, { polite: 'ふふん、', plain: 'ふふん、' }],
  explainer: [{ polite: 'なるほど、', plain: 'なるほど、' }, { polite: 'ええと、', plain: 'えーと、' }],
  mystic: [{ polite: '……ほう、', plain: '……ほう、' }, { polite: '……ふむ、', plain: '……ふむ、' }],
  tender: [{ polite: 'あの、', plain: 'あの、' }, { polite: 'その、', plain: 'その、' }],
});

// 種類と関係（contrast とそれ以外）ごとの文。[variant 0, variant 1]。
export const BODIES = Object.freeze({
  competitive: {
    contrast: [
      { polite: '予定どおり……いえ、今のは自分でも驚きました。', plain: '予定どおり……いや、今のは自分でも驚いた。' },
      { polite: '落ち着いていくつもりが、つい本気になってしまいました。', plain: '落ち着いていくつもりが、つい本気になった。' },
    ],
    other: [
      { polite: 'ここは譲れません。最後まで全力でいきます。', plain: 'ここは譲れない。最後まで全力でいく。' },
      { polite: '勝ち負けがかかると、やっぱり燃えますね。', plain: '勝ち負けがかかると、やっぱり燃える。' },
    ],
  },
  favorite: {
    contrast: [
      { polite: 'あ、すみません、この話になると止まらなくて。', plain: 'あ、ごめん、この話になると止まらなくて。' },
      { polite: 'つい語りすぎてしまいました。でも、ここが一番好きなところなんです。', plain: 'つい語りすぎた。でも、ここが一番好きなところなんだ。' },
    ],
    other: [
      { polite: 'この題材は、細かいところまで見てほしいんです。順番にお話ししますね。', plain: 'この題材は、細かいところまで見てほしい。順番に話すね。' },
      { polite: '好きなものの話は、いくらでもできてしまいます。', plain: '好きなものの話なら、いくらでもできる。' },
    ],
  },
  care: {
    contrast: [
      { polite: 'ここは任せてください。焦らなくていいですから。', plain: 'ここは任せて。焦らなくていいから。' },
      { polite: '強く言いましたけど、無理はしないでください。', plain: '強く言ったけど、無理はしないで。' },
    ],
    other: [
      { polite: '無理していませんか。少し休んでから続けましょう。', plain: '無理してない？少し休んでから続けよう。' },
      { polite: '困ったら、いつでも声をかけてください。', plain: '困ったら、いつでも声かけて。' },
    ],
  },
  pon: {
    contrast: [
      { polite: 'あっ、今のは見なかったことにしてください。', plain: 'あっ、今のは見なかったことにして。' },
      { polite: '……失礼しました。少し手順を飛ばしてしまいました。', plain: '……失礼。ちょっと手順を飛ばした。' },
    ],
    other: [
      { polite: 'あれ、また押すところを間違えました。', plain: 'あれ、また押すところ間違えた。' },
      { polite: 'やってしまいました。でも、これも込みで楽しんでください。', plain: 'やっちゃった。でも、これも込みで楽しんで。' },
    ],
  },
  backstage: {
    contrast: [
      { polite: '勢いで作ったように見えて、実は段取りを決めてありました。', plain: '勢いで作ったように見えて、実は段取りを決めてあった。' },
      { polite: '意外かもしれませんが、準備の時間がいちばん長いんです。', plain: '意外かもだけど、準備の時間がいちばん長いんだ。' },
    ],
    other: [
      { polite: '自由に進めましょう。先に全員の予定だけ確認させてください。', plain: '自由に進めよう。先に全員の予定だけ確認させて。' },
      { polite: '今回は、構成を三回組み直してから収録しました。', plain: '今回は、構成を三回組み直してから収録した。' },
    ],
  },
  peers: {
    contrast: [
      { polite: 'いつもより気の抜けた話し方になってしまいました。', plain: 'いつもより気の抜けた話し方になっちゃった。' },
      { polite: 'この人の前だと、作っていた口調を忘れてしまいます。', plain: 'この人の前だと、作ってた口調を忘れちゃう。' },
    ],
    other: [
      { polite: '気心の知れた人とだと、話が弾みますね。', plain: '気心の知れた人とだと、話が弾むね。' },
      { polite: 'いつもの調子で、のんびり話せました。', plain: 'いつもの調子で、のんびり話せた。' },
    ],
  },
  gap: {
    contrast: [
      { polite: '最近来てくださった方と、前から見てくださっている方で、見え方が違うみたいですね。', plain: '最近来てくれた人と、前から見てくれてる人で、見え方が違うみたい。' },
      { polite: '意外と言われたり、いつもどおりと言われたり。どちらもうれしいです。', plain: '意外って言われたり、いつもどおりって言われたり。どっちもうれしい。' },
    ],
    other: [
      { polite: '最近来てくださった方と、前から見てくださっている方で、見え方が違うみたいですね。', plain: '最近来てくれた人と、前から見てくれてる人で、見え方が違うみたい。' },
      { polite: '意外と言われたり、いつもどおりと言われたり。どちらもうれしいです。', plain: '意外って言われたり、いつもどおりって言われたり。どっちもうれしい。' },
    ],
  },
});

// 素の言い回し（EV69 は一人称、EV56 は相づち）。[variant 0, variant 1]。
const SLIP = Object.freeze({
  firstPerson: [
    { polite: (fp) => `${fp}は、思わず声が出ました。`, plain: (fp) => `${fp}は、思わず声が出た。` },
    { polite: (fp) => `${fp}は、うれしくて言葉が崩れました。`, plain: (fp) => `${fp}は、うれしくて言葉が崩れた。` },
  ],
  aizuchi: [
    { polite: () => '失礼しました。つい普段の調子が出ました。', plain: () => 'ごめん、つい普段の調子が出た。' },
    { polite: () => '今のは聞かなかったことにしてください。', plain: () => '今のは聞かなかったことにして。' },
  ],
});

// 最後の文の型ごとの形。custom は base に口癖の語を足す。
export const FINALS = Object.freeze({
  surprised: { polite: '驚きました', soft: 'びっくりしちゃった', casual: 'びっくりした！', dayo: 'びっくりしたんだよ', noja: '驚いたのじゃ', desuwa: '驚きましたわ', ssu: 'びっくりしたっす', base: 'びっくりした' },
  fun: { polite: '楽しかったです', soft: '楽しかったな', casual: '楽しかった！', dayo: '楽しかったんだよ', noja: '楽しかったのじゃ', desuwa: '楽しかったですわ', ssu: '楽しかったっす', base: '楽しかった' },
  more: { polite: 'また話させてください', soft: 'また話させてね', casual: 'また話させて！', dayo: 'また話させてほしいんだよ', noja: 'また話させてほしいのじゃ', desuwa: 'また話させてほしいですわ', ssu: 'また話させてほしいっす', base: 'また話させて' },
  together: { polite: '一緒にがんばりましょう', soft: '一緒にがんばろうね', casual: '一緒にがんばろう！', dayo: '一緒にがんばるんだよ', noja: '共にがんばるのじゃ', desuwa: '一緒にがんばりますわ', ssu: '一緒にがんばるっす', base: '一緒にがんばろう' },
  laugh: { polite: '笑ってくださって、ありがとうございます', soft: '笑ってくれて、ありがとうね', casual: '笑ってくれてありがとう！', dayo: '笑ってくれてありがとうだよ', noja: '笑ってくれて礼を言うのじゃ', desuwa: '笑ってくださって、ありがとうございますわ', ssu: '笑ってくれてありがとうっす', base: '笑ってくれてありがとう' },
  watched: { polite: '見ていただいて、ありがとうございます', soft: '見てくれて、ありがとうね', casual: '見てくれてありがとう！', dayo: '見てくれてありがとうだよ', noja: '見てくれて礼を言うのじゃ', desuwa: '見ていただいて、ありがとうございますわ', ssu: '見てくれてありがとうっす', base: '見てくれてありがとう' },
  thanks: { polite: 'ありがとうございます', soft: 'ありがとうね', casual: 'ありがとう！', dayo: 'ありがとうだよ', noja: '礼を言うのじゃ', desuwa: 'ありがとうございますわ', ssu: 'ありがとうっす', base: 'ありがとう' },
  always: { polite: 'いつも本当にありがとうございます', soft: 'いつも本当にありがとうね', casual: 'いつもほんとにありがとう！', dayo: 'いつも本当にありがとうだよ', noja: 'いつも感謝しておるのじゃ', desuwa: 'いつも本当にありがとうございますわ', ssu: 'いつも本当にありがとうっす', base: 'いつも本当にありがとう' },
  again: { polite: 'これからもよろしくお願いします', soft: 'これからもよろしくね', casual: 'これからもよろしく！', dayo: 'これからもよろしくだよ', noja: 'これからもよろしく頼むのじゃ', desuwa: 'これからもよろしくお願いしますわ', ssu: 'これからもよろしくっす', base: 'これからもよろしく' },
});

const KIND_FINALS = Object.freeze({
  slip: 'surprised', competitive: 'fun', favorite: 'more', care: 'together', pon: 'laugh', backstage: 'watched', peers: 'fun', gap: 'thanks',
});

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
  return /[！。？]$/.test(text) ? text : `${text}。`;
}

const opener = (family, tone, variant) => (OPENERS[family] ?? OPENERS.gentle)[variant === 1 ? 1 : 0][tone];
const pick = (list, variant) => list[variant === 1 ? 1 : 0];

// [頭と文, 最後の文の型]。発言のない textKey は null。
function partsOf(textKey, a, voice, tone) {
  const kind = textKey.slice('expression.'.length);
  if (kind === 'slip') {
    const fp = voice.firstPerson ?? '私';
    const natural = a.natural ?? {};
    // EV69: 普段の一人称が声の一人称と同じなら、相づちの形（EV56）にする。
    const form = a.form === 'firstPerson' && natural.firstPerson && natural.firstPerson !== fp ? 'firstPerson' : 'aizuchi';
    const body = pick(SLIP[form], a.variant)[tone](fp);
    const head = form === 'firstPerson' ? `（${natural.firstPerson}……じゃなくて）` : `${natural.acknowledgement ?? 'うん'}、${natural.acknowledgement ?? 'うん'}……あっ、`;
    return [`${opener(a.family, tone, a.variant)}${head}${body}`, KIND_FINALS.slip];
  }
  if (BODIES[kind]) {
    const rel = a.relation === 'contrast' ? 'contrast' : 'other';
    return [`${opener(a.family, tone, a.variant)}${pick(BODIES[kind][rel], a.variant)[tone]}`, KIND_FINALS[kind]];
  }
  if (kind === 'nickname') {
    const body = tone === 'polite' ? `「${a.word}」と呼んでもらえるようになりました。` : `「${a.word}」って呼んでもらえるようになった。`;
    return [body, 'thanks'];
  }
  if (kind === 'lookback') {
    let body;
    if (a.firstNatural) body = tone === 'polite' ? '始めたころの配信や作品を見返しました。いま見ると懐かしいです。' : '始めたころの配信や作品を見返した。いま見ると懐かしい。';
    else body = tone === 'polite' ? `始めたころは「${a.firstStyle}」を目指していました。いま見返すと懐かしいです。` : `始めたころは「${a.firstStyle}」を目指してた。いま見返すと懐かしい。`;
    if (a.firstNickname) body += tone === 'polite' ? `最初に呼んでもらえた「${a.firstNickname}」も、大切な思い出です。` : `最初に呼んでもらえた「${a.firstNickname}」も、大切な思い出。`;
    return [body, 'always'];
  }
  if (kind === 'style.changed') {
    let body;
    if (a.mode === 'blend') body = tone === 'polite' ? 'これからは、少し素の部分も見せていきます。' : 'これからは、少し素の部分も見せていく。';
    else if (a.mode === 'natural') body = tone === 'polite' ? 'これからは、飾らない話し方で続けていきます。' : 'これからは、飾らない話し方で続けていく。';
    else body = tone === 'polite' ? `これからは「${a.to}」の姿でお届けします。` : `これからは「${a.to}」の姿で届けていく。`;
    return [body, 'again'];
  }
  return null;
}

// 差込口 text の line(textKey, args, { voice, ending })。発言のない textKey は null。
export function line(textKey, args, { voice, ending }) {
  if (!voice || typeof textKey !== 'string') return null;
  const tone = styleOf(voice) === 'polite' ? 'polite' : 'plain';
  const parts = partsOf(textKey, args ?? {}, voice, tone);
  if (!parts) return null;
  const [lead, last] = parts;
  return `${lead}${finalOf(last, ending, voice)}`;
}

export const LINE_KEYS = Object.freeze([
  'expression.slip', 'expression.competitive', 'expression.favorite', 'expression.care', 'expression.pon', 'expression.backstage',
  'expression.peers', 'expression.gap', 'expression.nickname', 'expression.lookback', 'expression.style.changed',
]);

// 試験用: 発言の文の部品の全部（禁止語の照合。AT84）。
export function allLineTexts() {
  const out = [];
  for (const list of Object.values(OPENERS)) for (const o of list) out.push(o.polite, o.plain);
  for (const k of Object.values(BODIES)) for (const rel of Object.values(k)) for (const v of rel) out.push(v.polite, v.plain);
  for (const f of Object.values(SLIP)) for (const v of f) out.push(v.polite('私'), v.plain('私'));
  for (const f of Object.values(FINALS)) out.push(...Object.values(f));
  return out;
}
