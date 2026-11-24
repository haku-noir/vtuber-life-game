// 人生の位置（UI12）と出典と方法（UI13）の重ねの画面（CHARACTER D11、仕様36.2、36.4、36.8〜36.10）。
// 免責は閉じられない。区分の印は色だけでなく文字と線の形でも区別し、読み上げでは区分の語を値の前に読む。
// 赤色・警告の記号・「下位」「負け」「失敗」の語は使わない。外部のサイトは確かめてから新しいタブで開く。

import { h, button } from './h.js';
import { OPEN_URL_TEXT, PERIOD_LABEL } from '../app/lifepos-view.js';

function badge(b) {
  return h('span', { class: `class-badge class-${b.style}` }, b.label);
}

function disclaimer(text) {
  return h('p', { class: 'lp-disclaimer', role: 'note' }, text);
}

function bars(list) {
  if (!list.length) return null;
  return h('ul', { class: 'lp-bars', 'aria-label': 'ゲーム内の同じ年に始めた人生の分布（1桁ごと）' }, list.map((b) => h('li', { class: b.here ? 'here' : null },
    h('span', { class: 'lp-bar-label' }, b.label),
    h('span', { class: 'lp-bar-track', 'aria-hidden': 'true' }, h('span', { class: 'lp-bar', style: `width: ${Math.max(b.count > 0 ? 1 : 0, Math.round(b.share * 100))}%` })),
    h('span', { class: 'lp-bar-count' }, `${b.count}人生`),
    b.here ? h('span', { class: 'lp-here' }, '← この人はこのあたり') : null)));
}

function mainPage(ctrl, v) {
  const ig = v.inGame;
  return [
    h('h2', { id: 'lp-title', tabindex: '-1' }, '人生の位置'),
    disclaimer(v.disclaimer),
    h('p', { class: 'lp-person' }, `この人: ${v.person.text}`),
    h('section', { class: 'lp-block', 'aria-labelledby': 'lp-ingame' },
      h('h3', { id: 'lp-ingame' }, badge(ig.badge), ' ', ig.title),
      h('p', { class: 'lp-value' }, ig.text),
      bars(ig.bars)),
    h('section', { class: 'lp-block', 'aria-labelledby': 'lp-real' },
      h('h3', { id: 'lp-real' }, '現実の文脈（参考）'),
      v.real.empty ? h('p', { class: 'note' }, v.real.empty) : null,
      v.real.items.length ? h('ul', { class: 'lp-real' }, v.real.items.map((it) => h('li', null,
        badge(it.badge), ' ',
        h('span', null, `${it.label} `),
        h('strong', null, it.text),
        h('span', { class: 'note' }, `［${it.sourceIds.join('・')}］`),
        it.periodText ? h('span', { class: 'note lp-period' }, it.periodText) : null))) : null),
    h('div', { class: 'card-actions' },
      button('出典と方法を見る', () => ctrl.dispatch('lifeposSources'), { dataset: { focusKey: 'lp-sources' } }),
      button('閉じる', () => ctrl.dispatch('closeLifePosition'), { class: 'primary', dataset: { focusKey: 'lp-close' } })),
  ];
}

function pairs(list) {
  return h('dl', { class: 'pairs' }, list.filter((x) => x.text !== null && x.text !== undefined && x.text !== '').map((x) => [h('dt', null, x.label), h('dd', null, String(x.text))]));
}

function sourcesPage(ctrl, v) {
  const s = v.sources;
  return [
    h('h2', { id: 'lp-title', tabindex: '-1' }, '出典と方法'),
    disclaimer(v.disclaimer),
    h('section', { class: 'lp-block' }, h('h3', null, '注意'), h('ul', { class: 'lines' }, s.notes.map((t) => h('li', null, t)))),
    h('section', { class: 'lp-block' }, h('h3', null, '区分'),
      h('ul', { class: 'lines' }, s.classes.map((c) => h('li', null, badge(c), ' ', c.meaning)))),
    h('section', { class: 'lp-block' }, h('h3', null, '出典'),
      s.sources.length ? s.sources.map((src) => h('div', { class: 'lp-source' },
        h('h4', null, `［${src.sourceId}］${src.title}`),
        pairs([
          { label: 'アドレス', text: src.url },
          { label: '公表日', text: src.publishedDate },
          { label: '取得日', text: src.retrievedDate },
          { label: '定義', text: src.definition },
          { label: '信頼度', text: src.reliability },
          { label: '数値', text: src.bundled ? '同梱した数値があります' : '題名とアドレスだけを示します' },
          { label: '出典の表示', text: src.credit },
          { label: 'ライセンス', text: src.license },
          { label: '注意', text: src.notes },
        ]),
        button('このサイトを開く', () => ctrl.dispatch('askOpenUrl', src.url), { class: 'quiet', dataset: { focusKey: `lp-open-${src.sourceId}` } })))
        : h('p', { class: 'note' }, '出典の一覧を読み込めませんでした。')),
    h('section', { class: 'lp-block' }, h('h3', null, '計算式と入力'),
      s.formulas.length ? s.formulas.map((f) => h('div', null,
        h('p', null, `${f.seriesId}: ${f.label}`),
        h('p', { class: 'note' }, f.formula),
        pairs([
          { label: PERIOD_LABEL, text: f.period },
          ...f.inputs.map((i) => ({ label: i.key === 'count' ? '閾値を超えた数' : i.key === 'denominator' ? '分母' : i.key, text: `${i.value}${i.id ? `（${i.id}）` : ''}` })),
        ])))
        : h('p', { class: 'note' }, '計算した数値はありません。')),
    h('section', { class: 'lp-block' }, h('h3', null, 'ゲーム内の周回分布の作り方'), pairs(s.method)),
    h('p', { class: 'note' }, `統計の版: ${s.statsVersion ?? '—'}`),
    h('div', { class: 'card-actions' },
      button('戻る', () => ctrl.dispatch('lifeposBack'), { dataset: { focusKey: 'lp-back' } }),
      button('閉じる', () => ctrl.dispatch('closeLifePosition'), { class: 'primary', dataset: { focusKey: 'lp-close' } })),
  ];
}

function confirmOpen(ctrl, url) {
  return h('section', { class: 'dialog lp-confirm', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'lp-open-title', 'aria-describedby': 'lp-open-text' },
    h('h2', { id: 'lp-open-title' }, OPEN_URL_TEXT),
    h('p', { id: 'lp-open-text' }, url),
    h('div', { class: 'card-actions' },
      button('やめる', () => ctrl.dispatch('cancelOpenUrl'), { dataset: { focusKey: 'lp-open-cancel' } }),
      button('開く', async () => {
        const target = await ctrl.dispatch('confirmOpenUrl');
        if (typeof target === 'string') window.open(target, '_blank', 'noopener,noreferrer');
      }, { class: 'primary', dataset: { focusKey: 'lp-open-ok' } })));
}

export function lifeposView(ctrl) {
  const lp = ctrl.lifePosition;
  const v = lp.view;
  return h('div', { class: 'backdrop' },
    h('section', { class: 'dialog lifepos', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lp-title' },
      lp.page === 'main' ? mainPage(ctrl, v) : sourcesPage(ctrl, v)),
    lp.confirmUrl ? confirmOpen(ctrl, lp.confirmUrl) : null);
}
