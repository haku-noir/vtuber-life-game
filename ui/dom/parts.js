// 画面の部品（UI D5、D7）。能力の簡単な表示、出来事の行。

import { h } from './h.js';
import { SKILL_AXES } from '../app/labels.js';
import { formatDateJa } from '../app/format.js';

// 能力を軸の順の棒で示す（数は出さない。レーダーの図は週グラフとレーダーの作業で置く）。
export function skillBars(skills, { debutOnly = false } = {}) {
  const rows = SKILL_AXES.map(([id, label]) => {
    const now = debutOnly ? skills.debut[id] : skills.current[id];
    const debut = skills.debut[id];
    return h('li', null,
      h('span', { class: 'axis' }, label),
      h('span', { class: 'bar', role: 'img', 'aria-label': `${label}` },
        h('span', { class: 'fill', style: `width:${Math.max(0, Math.min(100, now ?? 0))}%` }),
        debutOnly ? null : h('span', { class: 'debut-mark', style: `left:${Math.max(0, Math.min(100, debut ?? 0))}%` })));
  });
  return h('div', { class: 'skills' },
    h('ul', { class: 'skill-bars' }, rows),
    debutOnly ? null : h('p', { class: 'note' }, '棒は今の技術、縦の線はデビューのとき。'));
}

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
