// 画面の部品（UI D7）。出来事の行、支援の案内、名義のチャンネルの切替え。

import { h, button } from './h.js';
import { reactionBlock } from './expression.js';
import { formatDateJa } from '../app/format.js';
import { OMAKASE } from '../app/labels.js';

// 出来事の1行。非公開の印、選んだ選択肢、おまかせの印と理由、支援の案内を添える（UI D7、OMAKASE D6）。
// 公開表現の記録には、発言の下に反応（架空のコメント）と演出か自然な反応かの印を出す（EXPRESSION D13）。
export function eventItem(e, supportCard, display = null) {
  const byOmakase = e.decidedBy === 'omakase';
  return h('li', { class: byOmakase ? 'event by-omakase' : 'event', dataset: { id: e.id } },
    h('time', { datetime: e.date }, formatDateJa(e.date)),
    h('span', { class: 'event-text' }, e.text),
    // 代表の発言は出来事の文の下に引用の形で出す。読み上げでは「発言」と読む。反応の表示を少なめにしても出す（CHARACTER D3）。
    e.line ? h('p', { class: 'event-line' }, h('span', { class: 'visually-hidden' }, '発言: '), `「${e.line}」`) : null,
    e.reaction && display ? reactionBlock(e.reaction, display) : null,
    e.optionText ? h('span', { class: 'event-option' }, `（${byOmakase ? OMAKASE.chose : '選んだこと'}: ${e.optionText}）`) : null,
    byOmakase ? h('span', { class: 'badge omakase' }, OMAKASE.badge) : null,
    byOmakase && Array.isArray(e.because) && e.because.length ? h('p', { class: 'event-because' }, `${OMAKASE.because}: ${e.because.join('・')}`) : null,
    e.visibility === 'private' ? h('span', { class: 'badge' }, '非公開（視聴者は知らない）') : null,
    e.supportCard && supportCard ? supportBlock(supportCard) : null);
}

// 名義のチャンネルの切替え（ERA D8、D12）。名義が1つなら出さない。登録者は名義の間で合算しない。
export function channelSwitch({ channels, selected, onPick, focusPrefix, label = '名義のチャンネル' }) {
  if (!channels || channels.length < 2) return null;
  return h('div', { class: 'channel-switch', role: 'group', 'aria-label': label },
    channels.map((c) => button(c.originName ? `${c.label}（${c.originName}）` : c.label, () => onPick(c.channelId), {
      class: c.channelId === selected ? 'range on' : 'range',
      'aria-pressed': c.channelId === selected ? 'true' : 'false',
      dataset: { focusKey: `${focusPrefix}-${c.channelId}` },
    })));
}

// たねコード（CHARACTER D7）。写せるように文字で出す。自由入力があれば共有されないことを添える。
export function seedBlock(seed) {
  if (!seed || typeof seed.code !== 'string') return null;
  const copy = typeof navigator !== 'undefined' && navigator.clipboard
    ? button('写す', () => navigator.clipboard.writeText(seed.code).catch(() => {}), { class: 'quiet', dataset: { focusKey: 'seed-copy' } })
    : null;
  return h('section', { class: 'seed-code', 'aria-label': 'たねコード' },
    h('p', null, 'たねコード: ', h('code', null, seed.code), copy),
    seed.notice ? h('p', { class: 'note' }, seed.notice) : null);
}

export function supportBlock(card) {
  if (!card) return null;
  return h('aside', { class: 'support' },
    card.title ? h('p', { class: 'support-title' }, card.title) : null,
    card.body ? h('p', null, card.body) : null);
}
