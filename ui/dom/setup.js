// 開始前のVの設定の画面（QS2・QS3）と、たねコードの入力（CHARACTER D8）。
// 文は人物の領域の setupOptions・checkSetup が返したものだけを出す。人物の項目は変えられない（AT96、AT127）。
// 希少度・総合点・成功確率・予想登録者は出さない。「この人について」と「はじめの能力」は初めは閉じる。

import { h, button, fill } from './h.js';

function pairList(list) {
  return h('dl', { class: 'pairs card-pairs' }, list.map((x) => [h('dt', null, String(x.label)), h('dd', null, String(x.text ?? x.value ?? ''))]));
}

// 自由入力の欄（欄を分けて書く項目は欄ごと）。書いた語は文字としてだけ扱う。
function freeForm(ctrl, item) {
  if (!item.free) return null;
  const parts = item.free.parts;
  // 断られた自由入力は、欄を開いたまま書いた文字を残す（キーボードで直せるように）。
  const s = ctrl.screen;
  const draft = s.freeKey === item.key ? s.freeDraft : null;
  const draftOf = (part) => (draft === null || draft === undefined ? '' : parts ? String(draft[part] ?? '') : String(draft));
  const inputs = (parts ?? ['text']).map((part) => h('input', {
    value: draftOf(part),
    type: 'text',
    class: 'free-input',
    maxlength: String(item.free.limit * 2),
    'aria-label': parts ? `${item.label}（${PART_LABELS[part] ?? part}）` : `${item.label}を自由に書く`,
    placeholder: parts ? (PART_LABELS[part] ?? part) : `${item.free.limit}文字まで`,
    dataset: { focusKey: `free-${item.key}-${part}` },
  }));
  const submit = () => {
    const text = parts ? Object.fromEntries(parts.map((p, i) => [p, inputs[i].value])) : inputs[0].value;
    ctrl.dispatch('setupFree', { key: item.key, text });
  };
  return h('details', { class: 'free', open: s.freeKey === item.key },
    h('summary', null, '自由に書く'),
    h('form', { onsubmit: (event) => { event.preventDefault(); submit(); } },
      inputs,
      h('button', { type: 'submit', dataset: { focusKey: `free-ok-${item.key}` } }, 'これにする'),
      h('p', { class: 'note' }, `${item.free.limit}文字まで。改行やURLは使えません。`)));
}

const PART_LABELS = Object.freeze({ opening: 'はじめの挨拶', closing: 'おわりの挨拶', age: '設定の年齢', activity: '活動のタグ', fanArt: 'ファンアートのタグ' });

function itemRow(ctrl, item) {
  if (!item.applicable) return null;
  const select = h('select', {
    'aria-label': item.label,
    dataset: { focusKey: `pick-${item.key}` },
    onchange: (event) => ctrl.dispatch('setupPick', { key: item.key, id: event.target.value }),
  },
  item.value === 'custom' ? h('option', { value: 'custom', selected: true }, `自由入力: ${item.valueText}`) : null,
  item.value === null ? h('option', { value: '', selected: true }, item.valueText || '—') : null,
  item.candidates.map((c) => h('option', { value: c.id, selected: c.id === item.value ? true : undefined }, c.text)));
  return h('div', { class: 'setup-item', dataset: { key: item.key } },
    h('div', { class: 'setup-item-head' },
      h('span', { class: 'setup-label' }, item.label),
      select,
      item.canNext ? button('別の候補', () => ctrl.dispatch('setupNext', { key: item.key }), { class: 'quiet', dataset: { focusKey: `next-${item.key}` } }) : null,
      item.blank ? button(item.blankLabel ?? '空欄にする', () => ctrl.dispatch('setupBlank', { key: item.key }), { class: 'quiet', dataset: { focusKey: `blank-${item.key}` } }) : null),
    item.hint ? h('p', { class: 'note' }, item.hint) : null,
    item.meaning ? h('p', { class: 'note' }, item.meaning) : null,
    freeForm(ctrl, item),
    item.notes.length ? h('ul', { class: 'setup-notes' }, item.notes.map((n) => h('li', null, n))) : null);
}

function fold(ctrl, { open, action, title, body, key }) {
  return h('details', {
    class: 'fold',
    open,
    ontoggle: (event) => {
      if (event.target.open !== open) ctrl.dispatch(action);
    },
  }, h('summary', { dataset: { focusKey: key } }, title), open ? body : null);
}

export function createSetup(ctrl) {
  const el = h('main', { class: 'screen setup-screen' });
  function render() {
    const s = ctrl.screen;
    const acts = new Set(ctrl.actions());
    fill(el,
      h('h1', null, 'Vの設定を少し変える'),
      h('p', { class: 'lead' }, '中の人はそのまま、Vとしての設定だけを選べます。'),
      h('section', { class: 'setup-person', 'aria-label': 'この人（変えられません）' },
        h('h2', { class: 'card-sub' }, 'この人（変えられません）'),
        pairList(s.person)),
      h('section', { class: 'setup-locks', 'aria-label': 'ロック' },
        h('h2', { class: 'card-sub' }, 'ランダムに変えるときに残す組'),
        h('div', { class: 'locks', role: 'group' }, s.groups.map((g) => button(`${g.locked ? '🔒' : '🔓'} ${g.label}`, () => ctrl.dispatch('toggleLock', g.id), {
          class: g.locked ? 'range on' : 'range',
          'aria-pressed': g.locked ? 'true' : 'false',
          dataset: { focusKey: `lock-${g.id}` },
        })))),
      h('section', { class: 'setup-main', 'aria-label': 'Vの主な設定' }, s.main.map((item) => itemRow(ctrl, item))),
      fold(ctrl, { open: s.detailsOpen, action: 'toggleDetails', title: '詳しい設定', key: 'details', body: h('section', { class: 'setup-details' }, s.details.map((item) => itemRow(ctrl, item))) }),
      fold(ctrl, {
        open: s.profileOpen,
        action: 'toggleSetupProfile',
        title: 'この人について',
        key: 'setup-profile',
        body: h('div', { class: 'setup-profile' },
          s.digest.length ? h('ul', { class: 'lines' }, s.digest.map((d) => h('li', null, `${d.ageText ?? ''} ${d.text ?? ''}`))) : null,
          fold(ctrl, { open: s.radarOpen, action: 'toggleSetupRadar', title: 'はじめの能力', key: 'setup-radar', body: pairList(s.skills.map((x) => ({ label: x.label, text: String(x.value) }))) })),
      }),
      s.message ? h('p', { class: 'message', role: 'alert' }, s.message) : null,
      s.errors.length ? h('ul', { class: 'message', role: 'alert', 'aria-label': '始められない理由' }, s.errors.map((t) => h('li', null, t))) : null,
      s.seedCode ? h('section', { class: 'seed-code', 'aria-label': 'たねコード' },
        h('p', null, 'たねコード: ', h('code', null, s.seedCode.code)),
        s.seedCode.notice ? h('p', { class: 'note' }, s.seedCode.notice) : null) : null,
      h('div', { class: 'setup-actions card-actions' },
        button('Vの設定をランダムに変える', () => ctrl.dispatch('reroll'), { disabled: !acts.has('reroll'), dataset: { focusKey: 'reroll' } }),
        button('ひとつ前に戻る', () => ctrl.dispatch('undo'), { disabled: !acts.has('undo'), dataset: { focusKey: 'undo' } }),
        button('たねコード', () => ctrl.dispatch('showSeed'), { dataset: { focusKey: 'showSeed' } }),
        button('タイトルへ', () => ctrl.dispatch('backToTitle'), { class: 'quiet', dataset: { focusKey: 'backToTitle' } }),
        button('始める', () => ctrl.dispatch('startSetup'), { class: 'primary', dataset: { focusKey: 'startSetup' } })),
    );
    // 自由入力を受け付けた後など、フォーカスしていた欄がなくなったときは、画面の論理が示す欄へ移す。
    if (s.focusKey && (!el.contains(document.activeElement) || document.activeElement === document.body)) {
      const target = el.querySelector(`[data-focus-key="${s.focusKey}"]`);
      if (target) target.focus();
    }
  }
  render();
  return { el, update: render };
}

// 「たねコードから始める」の入力。読めなければ理由を出し、何も始めない（AT99）。
export function createSeed(ctrl) {
  const el = h('main', { class: 'screen seed-screen' });
  function render() {
    const s = ctrl.screen;
    const input = h('input', { type: 'text', class: 'seed-input', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'たねコード', placeholder: 'VTL5-…', value: s.code ?? '', dataset: { focusKey: 'seed-input' } });
    fill(el,
      h('h1', null, 'たねコードから始める'),
      h('p', { class: 'lead' }, 'たねコードを入れると、同じ人と同じVの設定で人生が始まります。自由に書いた項目は共有されません。'),
      h('form', { class: 'seed-form', onsubmit: (event) => { event.preventDefault(); ctrl.dispatch('seedSubmit', input.value); } },
        input,
        h('button', { type: 'submit', class: 'primary', dataset: { focusKey: 'seed-ok' } }, '読み込む')),
      s.message ? h('p', { class: 'message', role: 'alert' }, s.message) : null,
      h('div', { class: 'card-actions' }, button('タイトルへ', () => ctrl.dispatch('backToTitle'), { class: 'quiet', dataset: { focusKey: 'backToTitle' } })));
  }
  render();
  return { el, update: render };
}
