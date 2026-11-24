// 確認カードと人物ダイジェスト（UI D2）。人物と年代の領域が作った文だけを出す（AT96）。
// 別年代の人生では、年代の欄に「同じ人を○年に置きます」と置換の行を出す（ERA D10、AT13（一部））。
// 止めたときは「このまま始める」と「Vの設定を少し変える」（CHARACTER D8）。人物の引き直しの操作は置かない（AT92、AT127）。
// たねコードから始めたときは、読込みの知らせ（自由入力の除外、名前の置換）を添えて、自動で閉じない。

import { h, button, fill, textBlock } from './h.js';
import { createRadar } from './radar.js';

const isPairs = (list) => Array.isArray(list) && list.length > 0 && list.every((x) => x && typeof x === 'object' && typeof x.label === 'string');

// 項目と値を2列に並べる（狭い画面では値を項目の下に寄せる）。
function pairList(list) {
  return h('dl', { class: 'pairs card-pairs' }, list.map((x) => [h('dt', null, x.label), h('dd', null, String(x.text ?? x.value ?? ''))]));
}

function cardBody(card) {
  if (!card || typeof card !== 'object') return null;
  if (isPairs(card.person) || isPairs(card.v)) {
    return h('div', { class: 'card-body' },
      isPairs(card.person) ? h('section', { 'aria-label': 'この人' }, h('h2', { class: 'card-sub' }, 'この人'), pairList(card.person)) : null,
      isPairs(card.v) ? h('section', { 'aria-label': 'V' }, h('h2', { class: 'card-sub' }, 'Vとして'), pairList(card.v)) : null,
      typeof card.method === 'string' ? h('p', { class: 'note' }, card.method) : null);
  }
  return textBlock({ ...card, title: undefined });
}

// 年代の欄（describeSetup の world）。時代・所属・モデルの行と、別年代なら置換の行。
function worldBlock(world) {
  if (!world || !Array.isArray(world.rows)) return null;
  const replacements = Array.isArray(world.replacements) ? world.replacements : [];
  return h('section', { class: 'card-world', 'aria-label': '年代' },
    h('h2', { class: 'card-sub' }, '年代'),
    world.alternate && typeof world.alternate.title === 'string' ? h('p', { class: 'alt-title' }, world.alternate.title) : null,
    pairList(world.rows),
    world.alternate ? h('div', { class: 'replacements' },
      h('h3', { class: 'card-sub' }, '元の人生から変わったこと'),
      replacements.length ? h('ul', null, replacements.map((t) => h('li', null, String(t)))) : h('p', { class: 'note' }, '開始年のほかに変わった項目はありません。')) : null);
}

export function createCard(ctrl) {
  const el = h('main', { class: 'screen card-screen' });
  function render() {
    const s = ctrl.screen;
    const card = s.card;
    const title = card && typeof card.title === 'string' ? card.title : 'この人の人生が始まります';
    const body = cardBody(card);
    fill(el,
      h('section', {
        class: `start-card${s.held ? ' held' : ''}`,
        'aria-labelledby': 'card-title',
        onclick: (event) => {
          if (!s.held && event.target.closest('button') === null) ctrl.dispatch('hold');
        },
      },
      h('h1', { id: 'card-title' }, title),
      body,
      worldBlock(s.world),
      s.traits && s.traits.length ? h('ul', { class: 'traits' }, s.traits.map((t) => h('li', null, String(t)))) : null,
      s.notices && s.notices.length ? h('ul', { class: 'notices', role: 'status' }, s.notices.map((t) => h('li', null, String(t)))) : null,
      s.held
        ? h('div', { class: 'card-actions' },
          button('Vの設定を少し変える', () => ctrl.dispatch('adjust'), { dataset: { focusKey: 'adjust' } }),
          button('このまま始める', () => ctrl.dispatch('startAsIs'), { class: 'primary', dataset: { focusKey: 'startAsIs' } }))
        : h('div', { class: 'card-actions' },
          h('p', { class: 'soon', role: 'status' }, 'まもなく始まります…'),
          button('止める', () => ctrl.dispatch('hold'), { dataset: { focusKey: 'hold' } })),
      ),
    );
  }
  render();
  return { el, update: render };
}

export function createDigest(ctrl, env) {
  const el = h('main', { class: 'screen digest-screen' });
  function render() {
    const s = ctrl.screen;
    const scene = s.scenes[s.index];
    const age = scene && typeof scene.ageText === 'string' ? scene.ageText : scene && Number.isInteger(scene.age) ? `${scene.age}歳` : null;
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
        s.radarOpen && s.skills ? radarHost : null),
      ),
    );
    if (s.radarOpen && s.skills) {
      if (!radar) {
        radar = createRadar({ skills: s.skills, debutOnly: true, ui: env.ui });
        radarHost.append(radar.el);
      }
      radar.update();
    }
  }
  const radarHost = h('div');
  let radar = null;
  render();
  return { el, update: render };
}
