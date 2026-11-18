// 確認カードと人物ダイジェスト（UI D2）。人物の領域が作った文だけを出す（AT96）。
// 人物の引き直し・ランダム変更・ロック・編集の操作は置かない（AT92、AT127）。

import { h, button, fill, textBlock } from './h.js';
import { skillBars } from './parts.js';

export function createCard(ctrl) {
  const el = h('main', { class: 'screen card-screen' });
  function render() {
    const s = ctrl.screen;
    const card = s.card;
    const title = card && typeof card.title === 'string' ? card.title : 'この人の人生が始まります';
    const body = card && typeof card === 'object' ? { ...card, title: undefined } : null;
    fill(el,
      h('section', {
        class: `start-card${s.held ? ' held' : ''}`,
        'aria-labelledby': 'card-title',
        onclick: (event) => {
          if (!s.held && event.target.closest('button') === null) ctrl.dispatch('hold');
        },
      },
      h('h1', { id: 'card-title' }, title),
      body ? textBlock(body) : null,
      s.traits && s.traits.length ? h('ul', { class: 'traits' }, s.traits.map((t) => h('li', null, String(t)))) : null,
      s.held
        ? h('div', { class: 'card-actions' }, button('このまま始める', () => ctrl.dispatch('startAsIs'), { class: 'primary', dataset: { focusKey: 'startAsIs' } }))
        : h('div', { class: 'card-actions' },
          h('p', { class: 'soon', role: 'status' }, 'まもなく始まります…'),
          button('止める', () => ctrl.dispatch('hold'), { dataset: { focusKey: 'hold' } })),
      ),
    );
  }
  render();
  return { el, update: render };
}

export function createDigest(ctrl) {
  const el = h('main', { class: 'screen digest-screen' });
  function render() {
    const s = ctrl.screen;
    const scene = s.scenes[s.index];
    const age = scene && Number.isInteger(scene.age) ? `${scene.age}歳` : null;
    const text = scene && typeof scene === 'object' ? (scene.text ?? scene.lines ?? null) : scene;
    fill(el,
      h('section', { class: 'digest', 'aria-labelledby': 'digest-title' },
        h('h1', { id: 'digest-title' }, 'この人のこれまで'),
        h('div', { class: 'scene', 'aria-live': 'polite' },
          age ? h('p', { class: 'scene-age' }, age) : null,
          textBlock(text)),
        h('p', { class: 'scene-count' }, `${s.index + 1} / ${s.scenes.length}`),
        h('div', { class: 'card-actions' },
          button('次へ', () => ctrl.dispatch('next'), { dataset: { focusKey: 'next' } }),
          s.held
            ? button('始める', () => ctrl.dispatch('start'), { class: 'primary', dataset: { focusKey: 'start' } })
            : button('スキップ', () => ctrl.dispatch('skip'), { dataset: { focusKey: 'skip' } })),
        h('details', {
          class: 'fold',
          open: s.radarOpen,
          ontoggle: (event) => {
            if (event.target.open !== ctrl.screen.radarOpen) ctrl.dispatch('toggleRadar');
          },
        },
        h('summary', null, 'はじめの能力'),
        s.radarOpen && s.skills ? skillBars(s.skills, { debutOnly: true }) : null),
      ),
    );
  }
  render();
  return { el, update: render };
}
