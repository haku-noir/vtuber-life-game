// 描画のつなぎ（UI D10、D13、D14）。画面の切替え、重ねる対話（確かめ、設定、知らせ）、
// フレームごとの時間、見えているか、キー操作、ファイルの書出しを受け持つ。

import { h, button, setTextFilter, shown } from './h.js';
import { createTitle } from './title.js';
import { createCard, createDigest } from './start.js';
import { createObserve } from './observe.js';
import { createEpilogue, createResult, createError } from './ending.js';
import { createCompare } from './compare.js';
import { createSeed, createSetup } from './setup.js';
import { lifeposView } from './lifepos.js';
import { dreamOverlayView } from './dream.js';
import { formatYmJa } from '../app/format.js';
import { STORAGE_NOTE } from '../app/labels.js';
import { aliasText } from '../app/expression-model.js';

const SCREENS = {
  title: createTitle,
  card: createCard,
  digest: createDigest,
  observe: createObserve,
  epilogue: createEpilogue,
  result: createResult,
  compare: createCompare,
  setup: createSetup,
  seed: createSeed,
  error: createError,
};

export function mountApp({ root, overlay, announcer, controller: ctrl, ui }) {
  let instance = null;
  let instanceKey = '';
  let overlayKey = '';
  let overlayKindKey = '';

  const env = {
    ui,
    async exportSave() {
      const data = await ctrl.dispatch('exportSave');
      if (!data) return;
      const blob = new Blob([data.text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: data.name, class: 'visually-hidden' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    },
    // 結果の共有（CONTENT D8）: 文をクリップボードへ写す。写せなければ、対話の文を選んで写すよう知らせる。
    async copyShare() {
      const text = await ctrl.dispatch('copyShare');
      if (typeof text !== 'string') return;
      try {
        await navigator.clipboard.writeText(text);
        ctrl.dispatch('shareStatus', 'copied');
      } catch {
        ctrl.dispatch('shareStatus', 'copyFailed');
      }
    },
    async saveShare() {
      const data = await ctrl.dispatch('saveShare');
      if (!data) return;
      const blob = new Blob([data.text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: data.name, class: 'visually-hidden' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      ctrl.dispatch('shareStatus', 'saved');
    },
  };

  function applySettings() {
    const s = ctrl.settings;
    const html = document.documentElement;
    html.style.setProperty('--text-scale', String(s.textScale));
    html.dataset.motion = s.motion;
    // 見せたいキャラの語の言い換え（EXPRESSION D13）。表示するすべての文に効く。
    const pairs = ctrl.styleAliases ?? [];
    setTextFilter(s.styleAlias && pairs.length ? (text) => aliasText(text, pairs, true) : null);
  }

  function focusKeyOf(el) {
    return el && el.dataset ? el.dataset.focusKey ?? null : null;
  }

  function restoreFocus(key, scope) {
    if (!key) return;
    const target = scope.querySelector(`[data-focus-key="${key}"]`);
    if (target && document.activeElement !== target) target.focus();
  }

  function render() {
    applySettings();
    const s = ctrl.screen;
    // 語の言い換えを切り替えたら、画面を作り直してすべての文に効かせる。
    const key = `${s.name}#${s.seq}#${ctrl.settings.styleAlias ? 'alias' : ''}`;
    const focused = focusKeyOf(document.activeElement);
    if (key !== instanceKey) {
      instanceKey = key;
      const make = SCREENS[s.name];
      instance = make ? make(ctrl, env) : null;
      root.replaceChildren(instance ? instance.el : h('p', { class: 'boot' }, '読み込んでいます…'));
      // 画面を付けた後にフォーカスを移す（付ける前の要素にはフォーカスできない）。選択を待っていれば選択の説明へ（UI D8）。
      const choiceTitle = root.querySelector('#choice-title');
      const heading = root.querySelector('h1');
      if (choiceTitle) choiceTitle.focus();
      else if (heading && s.name !== 'observe') {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      }
    } else if (instance && instance.update) {
      instance.update();
      restoreFocus(focused, root);
    }
    renderOverlay(focused);
    const said = ctrl.takeAnnouncements();
    if (said.length) announcer.textContent = shown(said[said.length - 1]);
  }

  // 人生の位置の重ねの画面の前の状態（フォーカスを戻す先を決める）。
  let lpWas = { open: false, confirm: null, returnKey: null };

  function renderOverlay(focused) {
    const d = ctrl.dialog;
    const n = ctrl.notice;
    const lp = ctrl.lifePosition;
    const dm = ctrl.dreamScreen;
    const kindKey = `${d ? d.kind : ''}|${ctrl.settingsOpen}|${lp ? lp.page : ''}|${dm ? 'dream' : ''}`;
    const key = `${kindKey}|${d && d.kind === 'anotherEra' ? d.selected : ''}|${d && d.kind === 'share' ? d.message : ''}|${n ? n.text : ''}|${ctrl.settingsOpen ? JSON.stringify(ctrl.settings) : ''}|${lp ? `${lp.confirmUrl}` : ''}|${dm ? `${dm.tab}|${dm.message}|${dm.version}|${JSON.stringify(dm.pick)}` : ''}`;
    const opening = kindKey !== overlayKindKey && (d || ctrl.settingsOpen || lp || dm);
    if (key === overlayKey) return;
    overlayKey = key;
    overlayKindKey = kindKey;
    const parts = [];
    if (n) {
      parts.push(h('div', { class: 'notice', role: 'status' }, h('span', null, n.text), button('閉じる', () => ctrl.dispatch('dismissNotice'), { class: 'quiet', dataset: { focusKey: 'notice-close' } })));
    }
    if (d) parts.push(dialogView(d));
    else if (dm) parts.push(dreamOverlayView(ctrl));
    else if (lp) parts.push(lifeposView(ctrl));
    else if (ctrl.settingsOpen) parts.push(settingsView());
    overlay.replaceChildren(...parts);
    if (dm && !d) {
      // 夢の画面は見出しから読む。閉じたら夢のカードの入口へ戻る。
      if (opening) {
        const title = overlay.querySelector('#dream-title');
        if (title) title.focus();
      } else restoreFocus(focused, overlay);
    } else if (!dm && dmWas && !d) {
      const entry = root.querySelector('[data-focus-key="dream-open"]');
      if (entry) entry.focus();
    } else if (lp && !d) {
      // 人生の位置は見出しから読む（免責が先に読まれる）。URL を開く確かめでは「やめる」へ移り、やめたら押したボタンへ戻る。
      if (lp.confirmUrl && !lpWas.confirm) {
        lpWas.returnKey = focused;
        const first = overlay.querySelector('.lp-confirm button');
        if (first) first.focus();
      } else if (!lp.confirmUrl && lpWas.confirm) {
        const back = lpWas.returnKey ? overlay.querySelector(`[data-focus-key="${lpWas.returnKey}"]`) : null;
        (back ?? overlay.querySelector('#lp-title')).focus();
      } else if (opening) {
        const title = overlay.querySelector('#lp-title');
        if (title) title.focus();
      } else restoreFocus(focused, overlay);
    } else if (opening) {
      const first = overlay.querySelector('[role="alertdialog"] button, [role="dialog"] input, [role="dialog"] button');
      if (first) first.focus();
    } else if (!lp && lpWas.open && !d) {
      // 閉じたら入口のボタンへ戻る。
      const entry = root.querySelector('[data-focus-key="lifepos"]');
      if (entry) entry.focus();
    } else if (!d && shareWas) {
      // 共有の対話を閉じたら「結果を共有する」へ戻る。
      const entry = root.querySelector('[data-focus-key="share"]');
      if (entry) entry.focus();
    } else restoreFocus(focused, overlay);
    shareWas = Boolean(d && d.kind === 'share');
    lpWas = { open: Boolean(lp), confirm: lp ? lp.confirmUrl : null, returnKey: lpWas.returnKey };
    dmWas = Boolean(dm);
  }
  let dmWas = false;
  let shareWas = false;

  // 「同じ人を別の年で」（ERA D10）。開始年だけを選ぶ。元の年は候補にない。
  function anotherEraView(d) {
    return h('div', { class: 'backdrop' },
      h('section', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title', 'aria-describedby': 'dlg-text' },
        h('h2', { id: 'dlg-title' }, '同じ人を別の年で'),
        h('p', { id: 'dlg-text' }, `${d.fromYear}年に始めたこの人を、別の年に置いて始め直します。年齢・経歴・能力・暮らし・世帯・Vの設定は同じで、変わるのは開始の年とその時代（事務所の募集、モデルの方式、使える公開先）です。`),
        h('p', { class: 'note' }, d.replacesBase
          ? 'この人生の結果は「比べる元」として残り、新しい人生の結果の画面から比べられます。前に残した「比べる元」は置き換わります。'
          : 'この人生の結果は「比べる元」として残り、新しい人生の結果の画面から比べられます。'),
        h('fieldset', { class: 'setting years' }, h('legend', null, '開始の年'),
          d.years.map((y) => h('label', null,
            h('input', { type: 'radio', name: 'alt-year', checked: d.selected === y, onchange: () => ctrl.dispatch('selectYear', y), dataset: { focusKey: `year-${y}` } }),
            `${y}年`))),
        h('div', { class: 'card-actions' },
          button('やめる', () => ctrl.dispatch('cancelDialog'), { dataset: { focusKey: 'dlg-cancel' } }),
          button('この年で始める', () => ctrl.dispatch('confirmDialog'), { class: 'primary', disabled: d.selected === null, dataset: { focusKey: 'dlg-ok' } }))));
  }

  // 始める前に確かめること（CHARACTER D6。前の肩書きの空欄など）。選択肢は人物の領域の文。
  function setupConfirmView(d) {
    const c = d.confirm;
    return h('div', { class: 'backdrop' },
      h('section', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title', 'aria-describedby': 'dlg-text' },
        h('h2', { id: 'dlg-title' }, '始める前に確かめます'),
        h('p', { id: 'dlg-text' }, c.text),
        h('div', { class: 'card-actions' },
          button('やめる', () => ctrl.dispatch('cancelDialog'), { dataset: { focusKey: 'dlg-cancel' } }),
          (c.options ?? []).map((o, i) => button(o.label, () => ctrl.dispatch('chooseConfirm', o.id), { class: i === 0 ? 'primary' : undefined, dataset: { focusKey: `dlg-${o.id}` } })))));
  }

  // 結果の共有（CONTENT D8）。文は読むだけの欄に出し、写す・ファイルに保存する。通信はしない。
  function shareView(d) {
    const canCopy = typeof navigator !== 'undefined' && Boolean(navigator.clipboard);
    return h('div', { class: 'backdrop' },
      h('section', { class: 'dialog share-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title', 'aria-describedby': 'dlg-text' },
        h('h2', { id: 'dlg-title' }, '結果を共有する'),
        h('p', { id: 'dlg-text' }, 'この人生の結果を短い文にしました。写すか、ファイルに保存して、渡したい相手に渡してください。ゲームは文をどこにも送りません。'),
        h('textarea', { class: 'share-text', readonly: true, rows: 12, 'aria-label': '共有の文', dataset: { focusKey: 'share-text' } }, d.text),
        d.message ? h('p', { class: 'note', role: 'status' }, d.message) : null,
        h('div', { class: 'card-actions' },
          button('閉じる', () => ctrl.dispatch('cancelDialog'), { dataset: { focusKey: 'dlg-cancel' } }),
          canCopy ? button('写す', () => env.copyShare(), { class: 'primary', dataset: { focusKey: 'share-copy' } }) : null,
          button('ファイルに保存する', () => env.saveShare(), { class: canCopy ? undefined : 'primary', dataset: { focusKey: 'share-save' } }))));
  }

  function dialogView(d) {
    if (d.kind === 'share') return shareView(d);
    if (d.kind === 'anotherEra') return anotherEraView(d);
    if (d.kind === 'setupConfirm') return setupConfirmView(d);
    let title;
    let text;
    let ok;
    const extra = [];
    if (d.kind === 'confirmNew') {
      title = '新しい人生を始めますか';
      const info = d.info;
      const what = info ? `${info.label}（${formatYmJa(info.ym)}）` : '今の人生';
      text = info && info.status === 'RESULT'
        ? `新しい人生を始めると、前の人生 ${what} の結果は消えます。残したいときは、先にファイルに書き出してください。`
        : `新しい人生を始めると、今の人生 ${what} の続きは消えます。残したいときは、先にファイルに書き出してください。`;
      ok = '新しく始める';
      extra.push(button('ファイルに書き出す', () => env.exportSave(), { dataset: { focusKey: 'dlg-export' } }));
    } else if (d.kind === 'confirmReplace') {
      title = '読み込んだ人生にしますか';
      text = '読み込んだ人生で、今の続きを置き換えます。今の続きは消えます。';
      ok = '置き換える';
    } else {
      title = '観察を終えますか';
      text = 'この人生の観察をここで終えます。活動はまだ続いている扱いのまま、今の暮らしを短く描いて結果へ進みます。';
      ok = '終える';
    }
    return h('div', { class: 'backdrop' },
      h('section', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title', 'aria-describedby': 'dlg-text' },
        h('h2', { id: 'dlg-title' }, title),
        h('p', { id: 'dlg-text' }, text),
        h('div', { class: 'card-actions' },
          button('やめる', () => ctrl.dispatch('cancelDialog'), { dataset: { focusKey: 'dlg-cancel' } }),
          ...extra,
          button(ok, () => ctrl.dispatch('confirmDialog'), { class: 'primary', dataset: { focusKey: 'dlg-ok' } }))));
  }

  function radioGroup(legend, key, options) {
    const value = ctrl.settings[key];
    return h('fieldset', { class: 'setting' }, h('legend', null, legend),
      options.map(([v, label]) => h('label', null,
        h('input', { type: 'radio', name: `set-${key}`, checked: v === value, onchange: () => ctrl.dispatch('setSetting', { key, value: v }), dataset: { focusKey: `set-${key}-${v}` } }),
        label)));
  }

  function settingsView() {
    const scaleNames = ['標準', '大', '特大'];
    return h('div', { class: 'backdrop' },
      h('section', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'set-title' },
        h('h2', { id: 'set-title' }, '設定'),
        radioGroup('文字の大きさ', 'textScale', ui.text.scales.map((v, i) => [v, scaleNames[i] ?? `${v}倍`])),
        radioGroup('反応の表示', 'density', [['normal', '標準'], ['few', '少なめ'], ['none', 'なし']]),
        h('p', { class: 'note' }, '「なし」は反応とコメントの文を出さず、件数だけを出します。どれを選んでも人生は変わりません。'),
        radioGroup('見せたいキャラの語', 'styleAlias', [[false, 'そのまま'], [true, '言い換える']]),
        radioGroup('動き', 'motion', [['system', '端末の設定に従う'], ['reduce', '減らす'], ['full', '減らさない']]),
        radioGroup('人生の位置', 'lifePosition', [[true, '表示する'], [false, '表示しない']]),
        h('p', { class: 'note' }, '音は使っていません。'),
        h('p', { class: 'note' }, STORAGE_NOTE),
        h('div', { class: 'card-actions' }, button('閉じる', () => ctrl.dispatch('closeSettings'), { class: 'primary', dataset: { focusKey: 'set-close' } }))));
  }

  // キー操作（UI D10）。入力欄・ボタンの上の Space はその要素に任せる。
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const s = ctrl.screen;
    const target = event.target;
    const onControl = target && target.closest && target.closest('button, input, select, textarea, summary, a');
    if (event.key === 'Escape') {
      if (ctrl.dialog) ctrl.dispatch('cancelDialog');
      else if (ctrl.dreamScreen) ctrl.dispatch('closeDream');
      else if (ctrl.lifePosition) ctrl.dispatch(ctrl.lifePosition.confirmUrl ? 'cancelOpenUrl' : 'closeLifePosition');
      else if (ctrl.settingsOpen) ctrl.dispatch('closeSettings');
      return;
    }
    if (ctrl.dialog || ctrl.settingsOpen || ctrl.lifePosition || ctrl.dreamScreen) return;
    if (s.name === 'card' && !s.held && !['Tab', 'Shift'].includes(event.key)) {
      if (!onControl) event.preventDefault();
      ctrl.dispatch('hold');
      return;
    }
    if (s.name !== 'observe' || (s.choice && !s.choice.collapsed)) return;
    if (event.key === ' ' && !onControl) {
      event.preventDefault();
      ctrl.dispatch('togglePause');
    } else if (event.key === '-' && !onControl) ctrl.dispatch('speedDown');
    else if ((event.key === '+' || event.key === '=') && !onControl) ctrl.dispatch('speedUp');
  });

  document.addEventListener('visibilitychange', () => ctrl.setVisible(document.visibilityState !== 'hidden'));
  ctrl.setVisible(document.visibilityState !== 'hidden');

  ctrl.onChange(render);

  function loop(t) {
    ctrl.frame(t);
    if (instance && instance.frame) instance.frame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  render();
}
