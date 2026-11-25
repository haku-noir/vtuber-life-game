// キャラと印象の画面の形（EXPRESSION D13、UI D6〜D9）。公開表現の読取りの写しから、カード・反応・見直しの欄の形を作る。
// 文は公開表現の領域が作ったものを出すだけにする。語の言い換えは、表示するすべての文の語を言い換えの名前に置き換える。

// 言い換えの組（[元の名前, 言い換えの名前]）。styles は読取り expression.styles の結果。
export function aliasPairs(styles) {
  if (!styles || !Array.isArray(styles.styles)) return [];
  return styles.styles.filter((r) => typeof r.altLabel === 'string' && r.altLabel.length > 0).map((r) => [r.label, r.altLabel]);
}

// 文の中の元の名前を言い換えの名前に置き換える（on でなければそのまま）。計算と記録は id だけを持つので、表示だけを変える。
export function aliasText(text, pairs, on) {
  if (!on || typeof text !== 'string' || pairs.length === 0) return text;
  let out = text;
  for (const [from, to] of pairs) out = out.split(from).join(to);
  return out;
}

// 反応の表示の件数（設定の「反応の表示」: 標準は全部、少なめは fewShown 件、なしは0件）。
export function reactionLimit(density, fewShown) {
  if (density === 'none') return 0;
  if (density === 'few') return fewShown;
  return Infinity;
}

// 横の欄のカードの一行（演じたい像・慣れ・最新の呼び名を「・」でつなぐ）。慣れの文が演じたい像の名前と同じとき
// （自然体なら慣れも「自然体」）は慣れを省き、同じ語を二度並べない。
export function sideSummary(card) {
  if (!card) return null;
  const parts = [card.style.label];
  if (card.stage && card.stage !== card.style.label) parts.push(card.stage);
  const last = card.nicknames.length ? card.nicknames[card.nicknames.length - 1] : null;
  if (last) parts.push(`呼び名「${last.word}」`);
  return parts.join('・');
}

// 演出か自然な反応かの小さな印（EXPRESSION D6。表示の補助で、記録の文には書かない）。
export const ORIGIN_LABELS = Object.freeze({ staged: '演出', spontaneous: '自然な反応' });

// 出来事の行に反応を付ける（公開表現の公開の記録だけ。ほかの行はそのまま）。
export function withReactions(events, reactions) {
  return events.map((e) => (reactions.has(e.id) ? { ...e, reaction: reactions.get(e.id) } : e));
}

// まだ反応を読んでいない、公開表現の公開の記録の id。
export function missingReactionIds(events, reactions) {
  return events.filter((e) => e.area === 'expression' && e.visibility === 'public' && !reactions.has(e.id)).map((e) => e.id);
}

// 見直しの欄の始めの形。勧めているときは開いた状態（それでも既定は「このまま続ける」）。
export function initialStyleReview(view) {
  if (!view || !view.offered) return null;
  return { view, open: Boolean(view.suggested), selected: 'keep', primary: null, secondary: null, message: null };
}

// 見直しの欄で選べる候補（主は候補、副は「なし」か主と違う候補）。
export function styleChoices(review) {
  const list = review.view.candidates;
  return {
    primary: list,
    secondary: review.primary ? list.filter((c) => c.id !== review.primary) : [],
  };
}

// 見直しの操作の引数（送らないなら null、形が足りなければ { error }）。勧めていない欄を「このまま続ける」のまま決めたら送らない。
export function styleReviewArgs(review) {
  if (!review) return null;
  const v = review.view;
  if (review.selected === 'keep') return v.suggested ? { decisionId: v.decisionId, mode: 'keep' } : null;
  if (review.selected !== 'restyle') return { decisionId: v.decisionId, mode: review.selected };
  if (!review.primary) return { error: '新しい見せ方を選んでください。' };
  const cur = v.current;
  const secondary = review.secondary ?? null;
  if (cur && !cur.blend && cur.primary === review.primary && (cur.secondary ?? null) === secondary) return { error: '今と同じ見せ方です。別の見せ方を選んでください。' };
  return { decisionId: v.decisionId, mode: 'restyle', primary: review.primary, secondary };
}

// 断られたときの文。
export const STYLE_REFUSED = Object.freeze({
  NOT_TARGET: 'この選択では見せ方を見直せません。',
  BAD_MODE: '見直しの形を選び直してください。',
  BAD_STYLE: '見せ方の組を選び直してください。',
  SAME_STYLE: '今と同じ見せ方です。別の見せ方を選んでください。',
});
