// 画面の部品（UI D7）。出来事の行と支援の案内。

import { h } from './h.js';
import { formatDateJa } from '../app/format.js';

// 出来事の1行。非公開の印、選んだ選択肢、支援の案内を添える（UI D7）。
export function eventItem(e, supportCard) {
  return h('li', { class: 'event', dataset: { id: e.id } },
    h('time', { datetime: e.date }, formatDateJa(e.date)),
    h('span', { class: 'event-text' }, e.text),
    e.optionText ? h('span', { class: 'event-option' }, `（選んだこと: ${e.optionText}）`) : null,
    e.visibility === 'private' ? h('span', { class: 'badge' }, '非公開（視聴者は知らない）') : null,
    e.supportCard && supportCard ? supportBlock(supportCard) : null);
}

export function supportBlock(card) {
  if (!card) return null;
  return h('aside', { class: 'support' },
    card.title ? h('p', { class: 'support-title' }, card.title) : null,
    card.body ? h('p', null, card.body) : null);
}
