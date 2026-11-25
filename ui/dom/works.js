// 作品と配信の欄（UI D6。5.2、5.4、6.6、18.3、19.5）。活動の読取りをそのまま出し、コメントは「架空」と見出しに書いて
// 代表の文だけを出す。配信したことがなければ「配信なし」の文だけを出し、警告の色にしない。生配信のように流れるチャットは作らない。

import { h, button, fill } from './h.js';
import { formatDateJa, formatInt, formatPeople, formatYen, formatYmJa } from '../app/format.js';

const TOPIC = { buzz: 'バズ', late: '遅れて伸びた', rediscovery: '旧作の再発見' };

// 代表コメント。反応の表示が「少なめ」なら決まった件数まで、「なし」なら件数だけ（総数は変えない。EXPRESSION D13）。
export function commentsBlock(c, { density, ui }) {
  if (!c) return null;
  if (density === 'none') {
    return h('section', { class: 'comments', 'aria-label': `${c.label}（架空）` },
      h('h4', null, `${c.label}（架空）`),
      h('p', { class: 'note' }, c.total === 0 ? 'コメントはまだありません。' : `全${formatInt(c.total)}件（文は出していません）`));
  }
  const limit = density === 'few' ? ui.comments.fewShown : c.shown.length;
  const shown = c.shown.slice(0, limit);
  const rest = (c.more ?? 0) + (c.shown.length - shown.length);
  return h('section', { class: 'comments', 'aria-label': `${c.label}（架空）` },
    h('h4', null, `${c.label}（架空）`),
    c.total === 0
      ? h('p', { class: 'empty' }, 'コメントはまだありません。')
      : [h('p', { class: 'note' }, `全${formatInt(c.total)}件のうち、代表の${shown.length}件`),
        h('ul', { class: 'comment-list' }, shown.map((t) => h('li', null, t))),
        rest > 0 ? h('p', { class: 'note' }, `ほか${formatInt(rest)}件`) : null]);
}

function statPairs(card) {
  const pair = (label, value) => [h('dt', null, label), h('dd', null, value)];
  // 有料の音声作品は再生を持たず、販売本数を出す。試聴は「試聴の再生」と書く（DREAM D13、仕様5.5）。
  if (card.sold !== null && card.sold !== undefined) return h('dl', { class: 'pairs compact' }, pair('販売本数', `${formatInt(card.sold)}本`));
  const views = card.kind === 'voice_trial' ? '試聴の再生' : '再生';
  return h('dl', { class: 'pairs compact' },
    pair(`今週の${views}`, formatInt(card.viewsThisWeek)),
    pair(`先週の${views}`, formatInt(card.viewsLastWeek)),
    pair(`累計の${views}`, formatInt(card.views)),
    pair('作品コメント', formatInt(card.comments)),
    pair('登録への寄与', formatPeople(card.subscribersGained)));
}

export function workCard(card, { open = false, detail = null, onToggle = null, density, ui }) {
  if (card.status === 'in_production') {
    return h('article', { class: 'work-card producing', 'aria-label': card.title },
      h('h3', null, card.title),
      h('p', { class: 'note' }, `${card.kindLabel}・制作中（進み具合 ${Math.round((card.progress ?? 0) * 100)}%）`));
  }
  const topics = Array.isArray(card.topics) ? card.topics : [];
  return h('article', { class: `work-card${card.trending ? ' trending' : ''}`, 'aria-label': card.title },
    h('h3', null, card.title, card.trending ? h('span', { class: 'badge hot' }, '話題の作品') : null),
    h('p', { class: 'note' }, [card.kindLabel, card.themeLabel, `${formatDateJa(card.publishDate)}公開`].filter(Boolean).join('・')),
    statPairs(card),
    topics.length ? h('p', { class: 'topics' }, topics.map((t) => `${TOPIC[t.type] ?? t.type} ${formatYmJa(t.date)}`).join('、')) : null,
    onToggle ? button(open ? '閉じる' : '詳しく見る', onToggle, { class: 'quiet', 'aria-expanded': open ? 'true' : 'false', dataset: { focusKey: `work-${card.id}` } }) : null,
    open && detail ? h('div', { class: 'work-detail' },
      typeof detail.work.costYen === 'number' ? h('p', { class: 'note' }, `制作費 ${formatYen(detail.work.costYen)}`) : null,
      commentsBlock(detail.comments, { density, ui })) : null);
}

export function createWorksSection(ctrl, env) {
  const list = h('div', { class: 'work-list' });
  const sorts = h('div', { class: 'sorts', role: 'group', 'aria-label': '作品の並び' });
  const more = button('もっと見る', () => ctrl.dispatch('worksMore'), { class: 'more', dataset: { focusKey: 'works-more' } });
  const empty = h('p', { class: 'empty' }, 'まだ公開した作品はありません。');
  const el = h('section', { class: 'works', 'aria-labelledby': 'works-title' }, h('h2', { id: 'works-title' }, '作品'), sorts, empty, list, more);

  function update() {
    const obs = ctrl.obs;
    if (!obs || !obs.works) return;
    const w = obs.works;
    fill(sorts, [['recent', '新しい順'], ['top', '再生の多い順']].map(([k, label]) => button(label, () => ctrl.dispatch('worksSort', k), {
      class: w.sort === k ? 'range on' : 'range', 'aria-pressed': w.sort === k ? 'true' : 'false', dataset: { focusKey: `works-sort-${k}` },
    })));
    fill(list, w.items.map((card) => workCard(card, {
      open: obs.workOpen === card.id,
      detail: obs.workOpen === card.id ? obs.workDetail : null,
      onToggle: card.status === 'in_production' ? null : () => ctrl.dispatch(obs.workOpen === card.id ? 'closeWork' : 'openWork', card.id),
      density: ctrl.settings.density,
      ui: env.ui,
    })));
    empty.hidden = w.items.length > 0;
    more.hidden = w.items.length >= w.total;
  }
  return { el, update };
}

export function createStreamsSection(ctrl, env) {
  const body = h('div');
  const el = h('section', { class: 'streams', 'aria-labelledby': 'streams-title' }, h('h2', { id: 'streams-title' }, '配信'), body);
  function update() {
    const obs = ctrl.obs;
    const st = obs ? obs.streams : null;
    if (!st) {
      fill(body, h('p', { class: 'empty' }, '配信の記録はありません。'));
      return;
    }
    if (st.count === 0) {
      fill(body, h('p', { class: 'note' }, st.note ?? '配信なし'));
      return;
    }
    const pair = (label, value) => [h('dt', null, label), h('dd', null, value)];
    fill(body,
      h('dl', { class: 'pairs compact' }, pair('配信の回数', `${formatInt(st.count)}回`), pair('配信の合計', `${formatInt(Math.round(st.totalMinutes / 60))}時間`)),
      h('ul', { class: 'stream-list' }, st.items.slice(0, 5).map((s) => h('li', null,
        h('time', { datetime: s.date }, formatDateJa(s.date)),
        h('span', null, [`${s.kindLabel}`, `${formatInt(s.minutes)}分`, `平均同接 ${formatPeople(s.average)}`,
          typeof s.peak === 'number' ? `最高同接 ${formatPeople(s.peak)}` : null, `配信コメント ${formatInt(s.chat)}件`].filter(Boolean).join('・'))))),
      commentsBlock(obs.streamComments, { density: ctrl.settings.density, ui: env.ui }));
  }
  return { el, update };
}
