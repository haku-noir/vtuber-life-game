// 後日談・観察の終わりの時点、結果、エラーの画面（UI D9、D11）。総合点や勝敗は出さない。

import { h, button, fill } from './h.js';
import { expressionCardBody } from './expression.js';
import { createGraph } from './graph.js';
import { createRadar } from './radar.js';
import { workCard } from './works.js';
import { seedBlock, channelSwitch } from './parts.js';
import { formatDateJa, formatPeople, formatYmJa } from '../app/format.js';
import { END_REASON } from '../app/labels.js';

export function createEpilogue(ctrl) {
  const el = h('main', { class: 'screen epilogue-screen' });
  function render() {
    const s = ctrl.screen;
    const e = s.epilogue;
    const cards = e && Array.isArray(e.cards) ? e.cards : [];
    const card = cards[s.index];
    const heading = e && e.kind === 'afterword' ? '後日談' : '観察の終わりの時点';
    fill(el, h('section', {
      class: 'epilogue',
      'aria-labelledby': 'epilogue-title',
      onclick: (event) => {
        if (!ctrl.screen.held && event.target.closest('button') === null) ctrl.dispatch('hold');
      },
    },
    h('h1', { id: 'epilogue-title' }, heading),
    e ? h('p', { class: 'note' }, `${formatDateJa(e.date)}・${END_REASON[e.reason] ?? ''}`) : null,
    h('div', { class: 'epilogue-card', 'aria-live': 'polite' }, card && card.text ? h('p', null, card.text) : h('p', { class: 'empty' }, '描く記録はありません。')),
    cards.length > 1 ? h('p', { class: 'scene-count' }, `${s.index + 1} / ${cards.length}`) : null,
    h('div', { class: 'card-actions' },
      cards.length > 1 && s.index + 1 < cards.length ? button('次へ', () => ctrl.dispatch('next'), { dataset: { focusKey: 'next' } }) : null,
      s.held
        ? button('結果を見る', () => ctrl.dispatch('toResult'), { class: 'primary', dataset: { focusKey: 'toResult' } })
        : button('スキップ', () => ctrl.dispatch('skip'), { dataset: { focusKey: 'skip' } }))));
  }
  render();
  return { el, update: render };
}

function renderBlock(b, ctx) {
  if (b.type === 'text') return h('p', null, b.text);
  if (b.type === 'pairs') return h('dl', { class: 'pairs' }, b.items.map((it) => [h('dt', null, it.label), h('dd', null, it.value === null ? '—' : String(it.value))]));
  if (b.type === 'rows') {
    return h('ol', { class: 'rows' }, b.rows.map((r) => h('li', null,
      h('time', { datetime: r.date ?? r.ym ?? '' }, r.date ? formatDateJa(r.date) : formatYmJa(r.ym)),
      h('span', null, r.text))));
  }
  if (b.type === 'releases') {
    const cards = b.ids.map((id) => ctx.workCards[id]).filter(Boolean);
    if (!cards.length) return h('p', { class: 'note' }, `作品 ${b.ids.length}件`);
    return h('div', { class: 'work-list' }, cards.map((c) => workCard(c.work, { open: true, detail: c, density: ctx.density, ui: ctx.ui })));
  }
  return null;
}

// 結果（UI D9。15.5）。全期間の週グラフ（追従なし。名義ごとのチャンネルを切替え）とレーダーを、振り返りの節と並べる。
// 下に「次の人生へ」「同じ人を別の年で」（ERA D10）、別年代の人生なら「前の人生と比べる」（ERA D12、D13）。
export function createResult(ctrl, env) {
  const el = h('main', { class: 'screen result-screen' });
  const first = ctrl.screen;
  const graph = createGraph({
    ctrl,
    ui: env.ui,
    interactive: false,
    getModel: () => ctrl.resultGraphModel(),
    markersFor: (weekIndex) => first.markers.filter((m) => m.weekIndex === weekIndex),
  });
  const radar = createRadar({ skills: first.skills, notes: first.skillNotes, ui: env.ui });
  function render() {
    const s = ctrl.screen;
    const sections = s.summary && Array.isArray(s.summary.sections) ? s.summary.sections : [];
    const weeks = s.channel.weeks;
    const lastWeek = weeks.length ? weeks[weeks.length - 1] : null;
    const end = s.meta && s.meta.end ? s.meta.end : null;
    const cards = s.epilogue && Array.isArray(s.epilogue.cards) ? s.epilogue.cards : [];
    fill(el,
      h('h1', null, '結果'),
      h('p', { class: 'lead' }, `${s.header.persona.label}・${end ? `${formatDateJa(s.header.date)}　${END_REASON[end.reason] ?? ''}` : ''}`),
      h('section', { class: 'result-block', 'aria-labelledby': 'res-weeks' },
        h('h2', { id: 'res-weeks' }, '週の記録（全期間）'),
        channelSwitch({ channels: s.channels, selected: s.channel.channelId, onPick: (id) => ctrl.dispatch('resultChannel', id), focusPrefix: 'res-channel' }),
        h('dl', { class: 'pairs' },
          s.channels.length > 1 ? [h('dt', null, '名義'), h('dd', null, s.channel.label ?? '—')] : null,
          h('dt', null, '記録した週'), h('dd', null, `${weeks.length}週`),
          h('dt', null, '最後の週の登録者'), h('dd', null, lastWeek ? formatPeople(lastWeek.subscribers) : '—')),
        graph.el),
      sections.map((sec) => h('section', { class: 'result-block' }, h('h2', null, sec.title),
        sec.blocks.map((b) => renderBlock(b, { workCards: s.workCards ?? {}, density: ctrl.settings.density, ui: env.ui })))),
      h('section', { class: 'result-block', 'aria-labelledby': 'res-skills' }, h('h2', { id: 'res-skills' }, '能力'), radar.el),
      // 最後の名義の「キャラと印象」（EXPRESSION D13）。歩みは結果の節「キャラと印象の歩み」が書く。
      s.expressionCard ? h('section', { class: 'result-block', 'aria-labelledby': 'res-expression' },
        h('h2', { id: 'res-expression' }, `キャラと印象（${s.expressionCard.label}）`),
        expressionCardBody(s.expressionCard, { open: false })) : null,
      cards.length ? h('section', { class: 'result-block', 'aria-labelledby': 'res-epilogue' },
        h('h2', { id: 'res-epilogue' }, s.epilogue.kind === 'afterword' ? '後日談' : '観察の終わりの時点'),
        cards.map((c) => (c.text ? h('p', null, c.text) : null))) : null,
      // 人生の位置は結果の画面の最後（年表・後日談の後）にだけ入口を置く（36.10）。
      ctrl.settings.lifePosition ? h('section', { class: 'result-block' },
        h('h2', null, '人生の位置'),
        h('p', { class: 'note' }, '同じ年に始めたゲーム内の人生と、現実の参考の数値を並べて見られます。'),
        button('人生の位置を見る', () => ctrl.dispatch('openLifePosition'), { dataset: { focusKey: 'lifepos' } })) : null,
      seedBlock(ctrl.seedCode()),
      h('div', { class: 'card-actions' },
        button('次の人生へ', () => ctrl.dispatch('nextLife'), { class: 'primary', dataset: { focusKey: 'nextLife' } }),
        s.compare ? button('前の人生と比べる', () => ctrl.dispatch('compare'), { dataset: { focusKey: 'compare' } }) : null,
        s.alternateYears.length ? button('同じ人を別の年で', () => ctrl.dispatch('anotherEra'), { dataset: { focusKey: 'anotherEra' } }) : null,
        button('結果を共有する', () => ctrl.dispatch('share'), { dataset: { focusKey: 'share' } }),
        button('ファイルに書き出す', () => env.exportSave(), { dataset: { focusKey: 'export' } }),
        button('タイトルへ', () => ctrl.dispatch('toTitle'), { dataset: { focusKey: 'toTitle' } })),
    );
    graph.update();
    radar.update();
  }
  render();
  return { el, update: render };
}

export function createError(ctrl, env) {
  const el = h('main', { class: 'screen error-screen' });
  function render() {
    const s = ctrl.screen;
    fill(el,
      h('h1', null, '問題が起きました'),
      h('p', { role: 'alert' }, s.startFailed ? '人生を始められませんでした。' : '計算で問題が起きたため、この人生をここから進められません。最後に保存した時点から続けられます。'),
      h('div', { class: 'card-actions' },
        button('最後の保存から再開', () => ctrl.dispatch('resumeLast'), { class: 'primary', dataset: { focusKey: 'resume' } }),
        button('ファイルに書き出す（最後の保存）', () => env.exportSave(), { dataset: { focusKey: 'export' } }),
        button('タイトルへ', () => ctrl.dispatch('toTitle'), { dataset: { focusKey: 'toTitle' } })),
      s.errorText ? h('details', { class: 'fold' }, h('summary', null, '開発用の情報'), h('pre', null, s.errorText)) : null,
    );
  }
  render();
  return { el, update: render };
}
