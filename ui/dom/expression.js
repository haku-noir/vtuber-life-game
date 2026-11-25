// キャラと印象の描画（EXPRESSION D13、UI D6〜D9）: 横の欄と結果の「キャラと印象」のカード、出来事の行の反応、
// 転換期の選択の対話の「キャラの続け方を見直す（任意）」。文は公開表現の読取りが作ったものを出すだけにする。
// 8軸の能力レーダーは変えず、性格を軸にしない（AT90）。

import { h, button } from './h.js';
import { formatDateJa } from '../app/format.js';
import { ORIGIN_LABELS, reactionLimit, styleChoices } from '../app/expression-model.js';

function styleLine(style) {
  const parts = [style.primary, style.secondary].filter(Boolean);
  return parts.map((p) => `${p.label}${p.meaning ? `（${p.meaning}）` : ''}`);
}

// カードの中身。open なら根拠の記録と見せ方の履歴も出す。
export function expressionCardBody(card, { open = true } = {}) {
  if (!card) return h('p', { class: 'empty' }, 'まだ表示できるキャラと印象はありません。');
  return [
    h('dl', { class: 'pairs compact' },
      h('dt', null, '演じたい像'), h('dd', null, card.style.label),
      h('dt', null, '慣れ'), h('dd', null, card.stage),
      h('dt', null, '初めて見た人の印象'), h('dd', null, card.firstTime),
      h('dt', null, '呼び名'), h('dd', null, card.nicknames.length ? card.nicknames.map((n) => `「${n.word}」`).join('、') : 'まだない')),
    card.strained ? h('p', { class: 'note' }, '演じることの負担に気づいています。次の転換期の選択で、見せ方を見直せます。') : null,
    h('h4', null, 'いつも見ている人の印象'),
    card.regulars.length
      ? h('ul', { class: 'lines' }, card.regulars.map((r) => h('li', null, `${r.text}（${r.strength}。演出 ${r.staged}・自然な反応 ${r.spontaneous}）`)))
      : h('p', { class: 'empty' }, 'まだ決まった印象はありません。'),
    open ? [
      h('h4', null, '見せ方の中身'),
      h('ul', { class: 'lines' }, styleLine(card.style).map((t) => h('li', null, t))),
      card.regulars.some((r) => r.evidence.length) ? [
        h('h4', null, '印象のもとになった出来事'),
        h('ul', { class: 'lines' }, card.regulars.flatMap((r) => r.evidence.map((e) => h('li', null, `${formatDateJa(e.date)} ${e.text}`)))),
      ] : null,
      h('h4', null, '見せ方の歩み'),
      h('ul', { class: 'lines' }, card.history.map((x) => h('li', null, `${formatDateJa(x.date)} ${x.text}${x.because && x.because.length ? `（理由: ${x.because.join('・')}）` : ''}`))),
    ] : null,
  ];
}

// 横の欄の折り畳みのカード「キャラと印象」。初めは閉じ、開くと詳しい中身を出す。
export function expressionSide(ctrl, card, open) {
  return h('section', { class: 'side-expression', 'aria-labelledby': 'side-expression' },
    h('h2', { id: 'side-expression' }, 'キャラと印象'),
    card ? h('p', { class: 'note' }, `${card.style.label}・${card.stage}${card.nicknames.length ? `・呼び名「${card.nicknames[card.nicknames.length - 1].word}」` : ''}`) : null,
    button(open ? '閉じる' : '詳しく見る', () => ctrl.dispatch('toggleExpression'), { class: 'quiet', 'aria-expanded': open ? 'true' : 'false', dataset: { focusKey: 'expression-toggle' } }),
    open ? h('div', { class: 'expression-card' }, expressionCardBody(card, { open: true })) : null);
}

// 出来事の行の反応（架空のコメント）と、演出か自然な反応かの印。反応の表示が「なし」なら件数だけ。
export function reactionBlock(reaction, { density, fewShown }) {
  if (!reaction) return null;
  const limit = reactionLimit(density, fewShown);
  const shown = reaction.shown.slice(0, limit);
  return h('div', { class: 'reaction' },
    reaction.origin && ORIGIN_LABELS[reaction.origin] ? h('span', { class: `badge origin-${reaction.origin}` }, ORIGIN_LABELS[reaction.origin]) : null,
    reaction.shown.length === 0
      ? h('span', { class: 'note' }, `${reaction.label}: 反応なし`)
      : shown.length === 0
        ? h('span', { class: 'note' }, `${reaction.label} ${reaction.shown.length}件`)
        : [h('span', { class: 'note' }, `${reaction.label}:`), h('ul', { class: 'reaction-list', 'aria-label': reaction.label }, shown.map((t) => h('li', null, t)))]);
}

function pickSelect(ctrl, label, key, list, value, emptyLabel) {
  return h('label', { class: 'style-pick' }, label,
    h('select', {
      'aria-label': label,
      dataset: { focusKey: `style-${key}` },
      onchange: (event) => ctrl.dispatch('styleReviewPick', { [key]: event.target.value || null }),
    },
    h('option', { value: '', selected: !value }, emptyLabel),
    list.map((c) => h('option', { value: c.id, selected: c.id === value ? true : undefined }, c.label))));
}

// 転換期の選択の対話の「キャラの続け方を見直す（任意）」（EXPRESSION D10）。既定は「このまま続ける」。
export function styleReviewBlock(ctrl, review) {
  if (!review) return null;
  const v = review.view;
  const choices = styleChoices(review);
  const meaningOf = (id) => (v.candidates.find((c) => c.id === id) ?? {}).meaning ?? null;
  return h('details', {
    class: 'fold style-review',
    open: review.open,
    ontoggle: (event) => { if (event.target.open !== review.open) ctrl.dispatch('styleReviewToggle'); },
  },
  h('summary', { dataset: { focusKey: 'style-review-toggle' } }, 'キャラの続け方を見直す（任意）'),
  review.open ? [
    h('p', { class: 'note' }, `今の見せ方: ${v.current ? v.current.label : '—'}`),
    v.note ? h('p', { class: 'note' }, v.note) : null,
    v.successorNote ? h('p', { class: 'note' }, v.successorNote) : null,
    h('fieldset', { class: 'setting' }, h('legend', null, 'キャラをどうするか'),
      v.modes.map((m) => h('label', null,
        h('input', { type: 'radio', name: 'style-review-mode', checked: review.selected === m.id, onchange: () => ctrl.dispatch('styleReviewSelect', m.id), dataset: { focusKey: `style-mode-${m.id}` } }),
        m.label))),
    review.selected === 'restyle' ? h('div', { class: 'style-picks' },
      pickSelect(ctrl, '新しい見せ方（主）', 'primary', choices.primary, review.primary, '選んでください'),
      review.primary && meaningOf(review.primary) ? h('p', { class: 'note' }, meaningOf(review.primary)) : null,
      review.primary ? pickSelect(ctrl, '副（任意）', 'secondary', choices.secondary, review.secondary, 'なし') : null,
      review.secondary && meaningOf(review.secondary) ? h('p', { class: 'note' }, meaningOf(review.secondary)) : null) : null,
    h('p', { class: 'note' }, '見直しは次の月の初めから反映します。どれを選んでも、登録者や再生は変わりません。'),
    review.message ? h('p', { class: 'dream-message', role: 'alert' }, review.message) : null,
  ] : null);
}
