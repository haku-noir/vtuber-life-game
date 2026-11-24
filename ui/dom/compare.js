// 比較の画面（ERA D12、仕様5.1 UI07、16.3〜16.5）。前提の表、2つの人生の週グラフ（デビューからの経過週・同じ軸の範囲）、
// 数と代表作、経過月でそろえた年表、常に出す注意書き。広い画面はグラフを上下に並べ、狭い画面は「年」の切替えで1つずつ出す。
// 総合点・勝ち負け・順位は出さない（15.5）。形の計算は ui/app/compare-model.js。

import { h, button, fill } from './h.js';
import { createGraph } from './graph.js';
import { channelSwitch } from './parts.js';
import { formatDateJa, formatElapsed, formatInt, formatPeople } from '../app/format.js';
import { SIDES } from '../app/compare-model.js';

const MARK = { differs: '違う選択', only: 'この人生だけの選択' };

function figureValue(f, key) {
  if (!f) return '—';
  if (key === 'lastSubscribers') return formatPeople(f.lastSubscribers);
  if (key === 'peakConcurrent') return f.peakConcurrent === null ? '配信なし' : formatPeople(Math.round(f.peakConcurrent));
  if (key === 'works') return f.works === null ? '—' : `${formatInt(f.works)}件`;
  if (key === 'activeMonths') return f.activeMonths === null ? '—' : `${formatInt(f.activeMonths)}か月`;
  return '—';
}

const FIGURES = [
  ['lastSubscribers', '最後の登録者'],
  ['peakConcurrent', '最高の同接'],
  ['works', '作品の数'],
  ['activeMonths', '活動の月数'],
];

function entryItem(e) {
  return h('li', { class: `cmp-entry${e.mark ? ` mark-${e.mark}` : ''}` },
    h('time', { datetime: e.date }, formatDateJa(e.date)),
    h('span', null, e.text),
    e.optionText ? h('span', { class: 'event-option' }, `（選んだこと: ${e.optionText}）`) : null,
    e.mark ? h('span', { class: 'badge mark' }, MARK[e.mark]) : null);
}

export function createCompare(ctrl, env) {
  const el = h('main', { class: 'screen compare-screen' });
  const graphs = {};
  for (const side of SIDES) {
    graphs[side] = createGraph({
      ctrl,
      ui: env.ui,
      interactive: false,
      getModel: () => {
        const m = ctrl.compareModel();
        return m ? m.sides[side].graph : null;
      },
      weekLabel: (w) => `デビューから${w}週目`,
      label: '週グラフ（横軸はデビューからの経過週）',
    });
  }

  function render() {
    const s = ctrl.screen;
    const m = ctrl.compareModel();
    if (!m) return;
    const sides = m.sides;
    const yearOf = (side) => `${sides[side].startYear}年`;
    fill(el,
      h('h1', null, '前の人生と比べる'),
      h('aside', { class: 'cmp-notes', 'aria-label': '注意書き' }, m.notes.map((t) => h('p', null, t))),

      h('section', { class: 'result-block', 'aria-labelledby': 'cmp-premise' },
        h('h2', { id: 'cmp-premise' }, '前提'),
        h('h3', null, '2つの人生で同じもの'),
        h('ul', { class: 'lines' }, m.premise.same.map((t) => h('li', null, t))),
        h('table', { class: 'cmp-table' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, '項目'), SIDES.map((side) => h('th', { scope: 'col' }, sides[side].title)))),
          h('tbody', null, m.premise.rows.map((r) => h('tr', { class: r.changed ? 'changed' : null },
            h('th', { scope: 'row' }, r.label),
            h('td', null, r.base ?? '—'),
            h('td', null, r.alt ?? '—', r.changed ? h('span', { class: 'badge mark' }, '変わった') : null))))),
        h('h3', null, '変わったもの'),
        m.premise.changed.length
          ? h('ul', { class: 'lines' }, m.premise.changed.map((t) => h('li', null, t)))
          : h('p', { class: 'note' }, '開始年のほかに変わった項目はありません。')),

      h('section', { class: 'result-block', 'aria-labelledby': 'cmp-weeks' },
        h('h2', { id: 'cmp-weeks' }, '週の記録'),
        h('p', { class: 'note' }, `横軸はデビューからの経過週（${formatInt(m.span)}週）、目盛りは2つの人生で同じです。名義が替わった人生は、名義ごとのチャンネルを選べます（登録者は合算しません）。`),
        h('div', { class: 'year-toggle', role: 'group', 'aria-label': '表示する人生' },
          SIDES.map((side) => button(yearOf(side), () => ctrl.dispatch('compareShow', side), {
            class: s.shown === side ? 'range on' : 'range', 'aria-pressed': s.shown === side ? 'true' : 'false', dataset: { focusKey: `cmp-show-${side}` },
          }))),
        h('div', { class: `cmp-graphs show-${s.shown}` },
          SIDES.map((side) => h('div', { class: `cmp-life cmp-${side}` },
            h('h3', null, sides[side].title, sides[side].channelLabel ? `・${sides[side].channelLabel}` : ''),
            channelSwitch({ channels: sides[side].channels, selected: sides[side].channelId, onPick: (id) => ctrl.dispatch('compareChannel', { side, channelId: id }), focusPrefix: `cmp-${side}-channel` }),
            graphs[side].el)))),

      h('section', { class: 'result-block', 'aria-labelledby': 'cmp-figures' },
        h('h2', { id: 'cmp-figures' }, '数と代表作'),
        h('table', { class: 'cmp-table' },
          h('thead', null, h('tr', null, h('th', { scope: 'col' }, '項目'), SIDES.map((side) => h('th', { scope: 'col' }, yearOf(side))))),
          h('tbody', null, FIGURES.map(([key, label]) => h('tr', null,
            h('th', { scope: 'row' }, label),
            SIDES.map((side) => h('td', null, figureValue(sides[side].figures, key))))))),
        h('div', { class: 'cmp-pair' }, SIDES.map((side) => {
          const top = sides[side].figures ? sides[side].figures.topWorks : [];
          return h('div', { class: 'cmp-col' },
            h('h3', null, `${yearOf(side)}の代表作（再生の多い順）`),
            top.length
              ? h('ol', { class: 'lines' }, top.map((w) => h('li', null, `${w.title}（${w.kindLabel}・${formatDateJa(w.publishDate)}公開・再生 ${formatInt(w.views)}）`)))
              : h('p', { class: 'empty' }, '公開した作品はありません。'));
        }))),

      h('section', { class: 'result-block', 'aria-labelledby': 'cmp-timeline' },
        h('h2', { id: 'cmp-timeline' }, '年表（デビューからの経過月でそろえる）'),
        h('p', { class: 'note' }, '重大選択と選んだこと、上京・仕事・形式・所属・名義の変化を並べます。同じ選択で違う選択肢を選んだ行と、片方の人生にしかない選択に印を付けます。'),
        m.timeline.length
          ? h('ol', { class: 'cmp-timeline' }, m.timeline.map((row) => h('li', { class: 'cmp-month' },
            h('h3', null, formatElapsed(row.monthIndex)),
            h('div', { class: 'cmp-pair' }, SIDES.map((side) => h('div', { class: 'cmp-col' },
              h('p', { class: 'cmp-year' }, yearOf(side)),
              row[side].length ? h('ul', { class: 'lines' }, row[side].map(entryItem)) : h('p', { class: 'empty' }, '—')))))))
          : h('p', { class: 'empty' }, '並べる出来事はありません。')),

      h('div', { class: 'card-actions' },
        button('結果へ戻る', () => ctrl.dispatch('backToResult'), { class: 'primary', dataset: { focusKey: 'backToResult' } }),
        button('タイトルへ', () => ctrl.dispatch('toTitle'), { dataset: { focusKey: 'toTitle' } })),
    );
    for (const side of SIDES) graphs[side].update();
  }
  render();
  return { el, update: render };
}
