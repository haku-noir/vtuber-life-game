// 公開表現の領域の文（EXPRESSION D6〜D12）。差込口 text の render。画面はここで作った日本語を表示するだけにする。
// 中の人の性別・年齢・本名・前世・居住地を推測する文と、私生活を指す語を書かない（D7、D9）。
// 演出の記録も中の人の性格を断定しない（「本当は」「本性」などを使わない。31.5、AT83）。

import { OMAKASE_TEXTS } from '../core/omakase.js';
import { line as lineOf } from './lines.js';

const KIND = Object.freeze({
  video: '動画', shorts: 'ショート動画', music: '歌ってみた', stream_video: '動画', short_video: '短い動画',
  asmr: 'ASMR', voice_product: '音声作品', voice_trial: '試聴', music_original: 'オリジナル曲',
});

export function workText(work) {
  if (!work) return '作品';
  const kind = KIND[work.kind] ?? '作品';
  const theme = work.themeLabel;
  if (!theme) return kind;
  if (theme.endsWith(kind) || theme.endsWith('動画') || theme.endsWith('歌ってみた')) return theme;
  return `${theme}の${kind}`;
}

// 場面の言い方。
export function sceneText(a) {
  switch (a.scene) {
    case 'buzz': return `話題になった${workText(a.work)}の反響`;
    case 'rediscovery': return `また見られ始めた${workText(a.work)}`;
    case 'clip': return '切り抜き';
    case 'milestone': return '節目の報告';
    case 'debut': return '初配信';
    case 'trial': return '生配信';
    case 'special': return '記念の配信';
    case 'endurance': return '長い配信';
    case 'collab': return 'コラボ';
    case 'relay': return 'リレー企画';
    case 'contest': return '大会の企画';
    case 'advice': return 'お悩み相談の企画';
    case 'release': return `${workText(a.work)}`;
    case 'week': return 'いつもの配信';
    default: return '公開した場面';
  }
}

const withPeer = (a, text) => (a.peer ? `${a.peer}さんとの${text}` : text);

const NARRATION = Object.freeze({
  slip: (a) => (a.form === 'firstPerson' ? `${sceneText(a)}で、普段の一人称がふと出た` : `${sceneText(a)}で、普段の相づちがふと出た`),
  competitive: (a) => (a.origin === 'staged' ? `${sceneText(a)}で、勝負の熱を見せた` : `${sceneText(a)}で、思わず勝負に熱くなった`),
  favorite: (a) => (a.origin === 'staged' ? `好きな題材の${sceneText(a)}で、熱量たっぷりに語った` : `好きな題材の${sceneText(a)}で、つい早口で語った`),
  care: (a) => (a.origin === 'staged' ? `${withPeer(a, sceneText(a))}で、面倒見のよさを見せた` : `${withPeer(a, sceneText(a))}で、共演者をさりげなく気遣った`),
  pon: (a) => (a.origin === 'staged' ? `${sceneText(a)}で、お決まりのうっかりを見せた` : `${sceneText(a)}で、小さなうっかりが話題になった`),
  backstage: (a) => `${sceneText(a)}の制作の舞台裏を、少し話した`,
  peers: (a) => `${withPeer(a, sceneText(a))}で、肩の力の抜けた話し方になった`,
  gap: (a) => (a.variant === 1 ? '「意外」と「いつもどおり」の声が、同じ場面に並んだ' : '最近見始めた人と、前から見ている人とで、受け取り方が違うことが話題になった'),
});

const MODE_TEXTS = Object.freeze({
  blend: (a) => `${a.from}に、少し素を混ぜることにした`,
  natural: () => '演じ分けず、自然な見せ方にすることにした',
  restyle: (a) => `見せ方を${a.from}から${a.to}に変えることにした`,
});

const TOPIC_OPTION_TEXTS = Object.freeze({
  explain: '経緯を短く説明する',
  quiet: 'しばらく触れずに活動を続ける',
  consult: '信頼できる人に相談する',
});

const topicContext = (c) => {
  if (!c) return '公開した場面';
  if (c.kind === 'release') return '公開した作品';
  return sceneText({ scene: c.scene, work: c.work });
};

const decidedText = (a) => (a.decidedBy === 'omakase' ? '（おまかせ）' : '');

// 札の文（印象）。
export const TAG_TEXTS = Object.freeze({
  heated: '勝負になると熱い',
  fastTalk: '好きなことになると早口',
  kind: '面倒見がいい',
  pon: '抜けたところがかわいい',
  careful: '準備が丁寧',
  easy: '仲間の前だと自然',
  peeks: 'ときどき素が出る',
  sincere: '誠実',
  extraordinary: '規格外',
});

const TEXTS = Object.freeze({
  'expression.take': (a) => `${workText(a.work)}を、撮り直して完成させた`,
  'expression.nickname': (a) => `視聴者から「${a.word}」と呼ばれるようになった`,
  'expression.settled': (a) => (a.level >= 1 ? `${a.style}のキャラが板についた` : '演じることが馴染んできた'),
  'expression.strain': (a) => `${a.style}を演じ続けることの負担に気づいた`,
  'expression.lookback': (a) => (a.firstNatural ? `活動${a.years}年の節目に、始めたころの姿を振り返った` : `活動${a.years}年の節目に、始めたころの「${a.firstStyle}」の姿を振り返った`),
  'expression.style.changed': (a) => `${(MODE_TEXTS[a.mode] ?? MODE_TEXTS.restyle)(a)}${decidedText(a)}`,
  'expression.style.kept': (a) => `${a.style}のキャラを、このまま続けると決めた${decidedText(a)}`,
  'expression.style.successor': (a) => (a.natural ? '新しい名義は、自然体で始めた' : `新しい名義でも、${a.style}の見せ方を続ける`),
  'expression.topic': (a) => `${topicContext(a.context)}が話題になり、受け取り方が分かれた`,
  'expression.topic.settled': () => '話題が落ち着いた',
  'expression.topic.repaired': () => '受け取り方が落ち着いた',
  // 重い局面の選択（EV14。事実と選べる対処だけを短く書く）。
  'expression.topic.heavy': () => '公開した場面の受け取り方が広がっている',
  'expression.topic.heavy.situation': () => '公開した場面の一部だけが広まり、意図と違う受け取り方をする人が増えている。',
  'expression.topic.heavy.explain': () => TOPIC_OPTION_TEXTS.explain,
  'expression.topic.heavy.quiet': () => TOPIC_OPTION_TEXTS.quiet,
  'expression.topic.heavy.consult': () => TOPIC_OPTION_TEXTS.consult,
  'expression.topic.heavy.done': (a) => `受け取り方の広がりに、「${TOPIC_OPTION_TEXTS[a.optionId] ?? a.optionId}」で向き合った`,
  'expression.topic.fact.publicOnly': () => '公開した場面についての受け取り方の違いで、私生活は関係しない',
  'expression.topic.fact.noNumbers': () => 'どの対処を選んでも、登録者や再生は変わらない',
  'expression.topic.fact.explain': (a) => `受け取り方が落ち着くまで、およそ${a.from}〜${a.to}日`,
  'expression.topic.fact.quiet': (a) => `受け取り方が落ち着くまで、およそ${a.from}〜${a.to}日`,
  'expression.topic.fact.consult': (a) => `受け取り方が落ち着くまで、およそ${a.from}〜${a.to}日`,
  // 結果の振り返りの節「キャラと印象の歩み」（D12）。
  'expression.summary.title': () => 'キャラと印象の歩み',
  'expression.summary.persona': (a) => `${a.label}`,
  'expression.summary.start': (a) => `始めの見せ方: ${a.style}`,
  'expression.summary.review': (a) => `見せ方を見直した: ${a.text}${a.decidedBy === 'omakase' ? '（おまかせ）' : ''}`,
  'expression.summary.kept': (a) => `見せ方を見直し、このまま続けると決めた${a.decidedBy === 'omakase' ? '（おまかせ）' : ''}`,
  'expression.summary.successor': (a) => `新しい名義に、${a.style}の見せ方を引き継いだ`,
  'expression.summary.nickname': (a) => `「${a.word}」と呼ばれるようになった`,
  'expression.summary.settled': (a) => (a.level >= 1 ? 'キャラが板についた' : '演じることが馴染んできた'),
  'expression.summary.strain': () => '演じることの負担に気づいた',
  'expression.summary.counts': (a) => `公開した表現 ${a.total}件（演出 ${a.staged}件、自然な反応 ${a.spontaneous}件）、非公開の撮り直し ${a.takes}件`,
  'expression.summary.none': () => '公開した表現の記録はなかった',
  // 理由の行（おまかせの見直し。核の文と同じ）。
  ...OMAKASE_TEXTS,
});

export function render(textKey, args) {
  const a = args ?? {};
  if (Object.hasOwn(TEXTS, textKey)) return TEXTS[textKey](a);
  const kind = typeof textKey === 'string' && textKey.startsWith('expression.') ? textKey.slice('expression.'.length) : null;
  if (kind && NARRATION[kind]) return NARRATION[kind](a);
  return null;
}

export function line(textKey, args, opts) {
  return lineOf(textKey, args, opts);
}

// 理由の行を文にする（おまかせの見直しの記録の because）。
export function becauseTexts(because) {
  return (because ?? []).map((b) => render(b.textKey, b.args) ?? '').filter((t) => t.length > 0);
}

// 試験用: 文の候補の全部（禁止語の照合。AT84）。
export function allNarrationSamples() {
  const samples = [];
  const scenes = ['buzz', 'rediscovery', 'clip', 'milestone', 'debut', 'trial', 'special', 'endurance', 'collab', 'relay', 'contest', 'advice', 'release', 'week'];
  for (const scene of scenes) {
    for (const origin of ['staged', 'spontaneous']) {
      for (const [, f] of Object.entries(NARRATION)) samples.push(f({ scene, origin, form: 'firstPerson', peer: 'VF-01', work: { kind: 'video', themeLabel: 'ゲーム実況' } }));
    }
  }
  for (const [k, f] of Object.entries(TEXTS)) {
    if (k.startsWith('core.')) continue;
    samples.push(f({ style: 'クール', word: '勝負師', years: 1, firstStyle: 'クール', from: 'クール', to: 'PON', mode: 'restyle', optionId: 'explain', label: 'VT-01', text: 'x', total: 1, staged: 0, spontaneous: 1, takes: 0, level: 1, context: { kind: 'expression', scene: 'buzz', work: null } }));
  }
  return samples;
}
