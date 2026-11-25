// 表現の出来事への反応（架空のコメント。EXPRESSION D9）。読取り expression.reactions が作る。
// 公開の表現の記録ごとに0〜3件（reactions.counts の重み）。登録者が少ないときは1件・2件まで。
// 初見はその場面だけ、常連はその日までの札と呼び名だけに触れる（31.4、AT82）。表示用の乱数（鍵は記録の id）で選び、
// 状態を書かず、計算に使わないので、反応の表示・再表示・「なし」の設定で人生は変わらない（AT85）。
// 非公開の記録と、話題化の重い局面の記録には反応を作らない。私生活・中の人の推測の語を候補に入れない（AT79、AT82、AT110）。

import { addMonths } from '../core/calendar.js';
import { AREA, personaOfRecord } from './common.js';
import { applyRecord, emptyImpression, shownTags } from './impression.js';

// 初見の候補（種類×関係）。
const FIRST = Object.freeze({
  contrast: ['意外な一面だ', 'こういう感じもあるんだ', '思っていたのと違って面白い', 'ギャップがいい'],
  consistent: ['キャラが立ってる', '見せ方が分かりやすい', 'はじめて見たけど好きかも'],
  neutral: ['はじめて見た', 'いい雰囲気', 'また見てみよう'],
  natural: ['自然体で見やすい', '話し方が落ち着く', 'はじめて見たけど好きかも'],
});
// 種類ごとに足す初見の候補。
const FIRST_BY_KIND = Object.freeze({
  slip: ['今の素っぽい', 'ちょっと崩れたのがいい'],
  competitive: ['熱くなってる', '勝負強い'],
  favorite: ['詳しすぎる', '好きなのが伝わる'],
  care: ['優しい', '気遣いがうれしい'],
  pon: ['かわいいミス', '和んだ'],
  backstage: ['準備がすごい', '裏話ありがたい'],
  peers: ['仲よさそう', '楽しそう'],
  gap: ['はじめて見たけど意外', '見え方がいろいろあるんだ'],
  nickname: ['その呼び方いいね'],
  lookback: ['始めたころも見てみたい'],
  style: ['新しい見せ方も楽しみ'],
});
// 常連の候補: 札に触れる「いつもの」（札ごと。誠実・規格外は札の言い回しを使わない）。
const REGULAR_BY_TAG = Object.freeze({
  heated: ['勝負になると熱いの、いつものやつ', 'やっぱり勝負になると燃える'],
  fastTalk: ['この話になると止まらないの、知ってた', '早口きた'],
  kind: ['今日も面倒見がいい', 'さすがの気配り'],
  pon: ['いつものうっかり', '今日もやってる'],
  careful: ['準備の丁寧さ、さすが', 'いつも段取りがいい'],
  easy: ['この組み合わせは安心する', '仲間といるときの感じ、好き'],
  peeks: ['素が出るの、いつものこと', 'また素が出てる'],
});
// 常連の候補: 呼び名に触れる。
const REGULAR_NICK = Object.freeze([(w) => `${w}きた`, (w) => `今日も${w}だった`, (w) => `さすが${w}`]);
const REGULAR_PLAIN = Object.freeze(['いつもありがとう', '今日も見てる', '待ってた']);
// 話題化の間の初見の戸惑い（注目と信頼を分ける。常連の反応は変えない。D11）。
const PUZZLED = Object.freeze(['話題になっていて来た', 'どういう流れだろう', '前後も見てから判断したい']);
const TOPIC_FIRST = Object.freeze(['話題になっていて来ました', 'はじめて見ました', '落ち着いて見てみます']);

const LABEL = '架空のコメント';
const NO_REACTIONS = Object.freeze(['expression.topic.settled', 'expression.topic.repaired', 'expression.style.successor']);

function reactable(e) {
  return e.area === AREA && e.visibility === 'public' && !NO_REACTIONS.includes(e.textKey) && !(e.args && e.args.heavyPhase);
}

// その記録より前の、その名義の印象（公開の記録だけ）。
function impressionBefore(state, params, personaId, index) {
  const imp = emptyImpression();
  for (let i = 0; i < index; i += 1) {
    const e = state.events[i];
    if (e.area === AREA && e.visibility === 'public' && e.args && e.args.personaId === personaId) applyRecord(imp, e, params);
  }
  return imp;
}

// 話題化の誤解の間か（その名義の話題の記録から、落ち着いた記録まで）。
function inTopic(state, personaId, index) {
  let open = false;
  for (let i = 0; i < index; i += 1) {
    const e = state.events[i];
    if (e.area !== AREA || !e.args || e.args.personaId !== personaId) continue;
    if (e.textKey === 'expression.topic') open = true;
    else if (e.textKey === 'expression.topic.settled' || e.textKey === 'expression.topic.repaired') open = false;
  }
  return open;
}

function subscribersAt(state, e, personaId) {
  const p = state.personas.find((x) => x.id === personaId);
  if (!p || !p.channelId) return 0;
  const week = [...state.weeks].reverse().find((w) => w.channelId === p.channelId && w.startDate <= e.date);
  if (week) return week.subscribersEnd;
  const c = state.channels.find((x) => x.id === p.channelId);
  return c ? c.subscribers : 0;
}

function pickFrom(rng, list, purpose, id) {
  return list[rng.weighted(list.map(() => 1), purpose, id)];
}

function reactionsFor(state, params, displayRng, e, index) {
  const a = e.args ?? {};
  const personaId = a.personaId ?? personaOfRecord(state, e);
  const R = params.reactions;
  let n = displayRng.weighted(R.counts, 'reactCount', e.id);
  const subs = subscribersAt(state, e, personaId);
  if (subs < R.smallAudience[0]) n = Math.min(n, 1);
  else if (subs < R.smallAudience[1]) n = Math.min(n, 2);
  const kind = e.textKey.slice('expression.'.length).split('.')[0];
  if (e.textKey === 'expression.topic') {
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(pickFrom(displayRng, TOPIC_FIRST, `reactTopic${i}`, e.id));
    return { origin: a.origin ?? null, label: LABEL, shown: [...new Set(out)] };
  }
  const first = [...(FIRST[a.relation] ?? FIRST.neutral), ...(FIRST_BY_KIND[kind] ?? [])];
  if (inTopic(state, personaId, index)) first.push(...PUZZLED);
  const imp = impressionBefore(state, params, personaId, index);
  const recentFrom = addMonths(e.date, -params.impression.recentMonths);
  const tags = shownTags(imp, recentFrom, params).filter((t) => REGULAR_BY_TAG[t.tag]);
  const regular = [];
  for (const t of tags) regular.push(...REGULAR_BY_TAG[t.tag]);
  for (const nk of imp.nicknames) for (const f of REGULAR_NICK) regular.push(f(nk.word));
  if (regular.length === 0) regular.push(...REGULAR_PLAIN);
  const shown = [];
  // EV63（初見と常連の印象差）は初見と常連の両方を必ず含める。
  const mustBoth = e.textKey === 'expression.gap';
  if (mustBoth) n = Math.max(n, 2);
  for (let i = 0; i < n; i += 1) {
    const useRegular = mustBoth ? i === 1 : displayRng.chance(0.4, `reactWho${i}`, e.id);
    const list = useRegular ? regular : first;
    const text = pickFrom(displayRng, list, `react${i}`, e.id);
    if (!shown.includes(text)) shown.push(text);
  }
  return { origin: a.origin ?? null, label: LABEL, shown };
}

// 読取り expression.reactions（{ ids }）。公開表現の公開の記録だけを返し、ほかの id は入れない。
export function reactionsView({ state, params, args, displayRng }) {
  const ids = args.ids;
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new RangeError('ids must be a list of record ids');
  if (ids.length > params.reactions.max) throw new RangeError(`at most ${params.reactions.max} ids`);
  const want = new Set(ids);
  const out = {};
  state.events.forEach((e, index) => {
    if (!want.has(e.id) || !reactable(e)) return;
    out[e.id] = reactionsFor(state, params, displayRng, e, index);
  });
  return out;
}

// 試験用: 反応の候補の全部（禁止語の照合）。
export function allReactionTexts() {
  const out = [...PUZZLED, ...TOPIC_FIRST, ...REGULAR_PLAIN];
  for (const l of Object.values(FIRST)) out.push(...l);
  for (const l of Object.values(FIRST_BY_KIND)) out.push(...l);
  for (const l of Object.values(REGULAR_BY_TAG)) out.push(...l);
  for (const f of REGULAR_NICK) out.push(f('呼び名'));
  return out;
}
