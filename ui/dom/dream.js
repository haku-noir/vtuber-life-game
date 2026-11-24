// 夢の描画（DREAM D15、UI10）: 横の欄の夢のカード、演出の帯、選択の対話の中の「夢を見直す（任意）」、企画の関連カード、
// 夢の画面（観察に重ねる）。文は夢の領域の読取りが返したものだけを出し、割合・確率・順位は出さない（5.5、26.2）。
// 状態は色だけでなく文字で示す。帯は操作を待たずに消え、動きを減らす設定では動かさない（CSS）。

import { h, button } from './h.js';
import { formatDateJa, formatInt, formatYen } from '../app/format.js';
import { DREAM_TABS, bandText, dreamOps } from '../app/dream-model.js';

const STATE_LABEL = Object.freeze({ unset: '夢は未設定', active: '目指している', on_hold: '保留中', reached: '届いた' });

// 状態の文が印の文と同じなら繰り返さない（届いた日などはそのまま添える）。
function statusNote(card) {
  return card.statusText && card.statusText !== STATE_LABEL[card.state] ? card.statusText : null;
}

function valueLine(v) {
  if (!v) return null;
  if (v.current === null || v.current === undefined) return h('p', { class: 'note' }, `${v.label}: ${v.note ?? '—'}（目標 ${formatInt(v.target)}${v.unit}）`);
  return h('p', { class: 'dream-value' }, `${v.label}: ${formatInt(v.current)}${v.unit} ／ 目標 ${formatInt(v.target)}${v.unit}`, v.note ? h('span', { class: 'note' }, `（${v.note}）`) : null);
}

// 横の欄の夢のカード。押すと夢の画面を開く（止めない）。「次の夢を考える」は止めて開く。
export function dreamCardBlock(ctrl, card) {
  if (!card) return null;
  const head = card.state === 'unset'
    ? h('p', { class: 'dream-title' }, card.statusText)
    : h('p', { class: 'dream-title' }, h('span', { class: `dream-state state-${card.state}` }, STATE_LABEL[card.state] ?? ''), ` 「${card.title}」`);
  return h('div', { class: 'dream-card' },
    head,
    card.role ? h('p', { class: 'note' }, `役割: ${card.role}`) : null,
    card.state !== 'unset' ? h('p', { class: 'note' }, [card.setText, statusNote(card), card.declared ? '伝えている夢' : '自分だけの夢'].filter(Boolean).join('・')) : null,
    valueLine(card.value),
    card.phaseText ? h('p', { class: 'note' }, card.phaseText) : null,
    h('div', { class: 'card-actions' },
      button('夢の画面を開く', () => ctrl.dispatch('openDream'), { dataset: { focusKey: 'dream-open' } }),
      card.showNext ? button('次の夢を考える', () => ctrl.dispatch('thinkNextDream'), { class: 'primary', dataset: { focusKey: 'dream-next' } }) : null));
}

// 演出の帯（約3秒。操作を待たない）。
export function bandView(ctrl, band) {
  if (!band) return null;
  const t = bandText(band);
  return h('div', { class: 'dream-band', role: 'status' },
    h('p', { class: 'dream-band-title' }, t.title),
    h('ul', { class: 'lines' }, t.lines.map((x) => h('li', null, x))),
    h('div', { class: 'card-actions' },
      button('次の夢を考える', () => ctrl.dispatch('thinkNextDream'), { dataset: { focusKey: 'band-next' } }),
      button('閉じる', () => ctrl.dispatch('dismissBand'), { class: 'quiet', dataset: { focusKey: 'band-close' } })));
}

// 夢の候補の選び方（夢・公演の役割・曲の対象）。候補は id の順で、順位を付けない。
function pickFields(ctrl, catalog, pick, action, prefix) {
  const items = catalog && Array.isArray(catalog.items) ? catalog.items : [];
  const item = items.find((x) => x.id === pick.id) ?? null;
  const reachedText = (r) => (r ? `（${r.ym}にもう届いています）` : '');
  return h('div', { class: 'dream-pick' },
    h('label', null, '夢',
      h('select', {
        dataset: { focusKey: `${prefix}-dream` },
        onchange: (event) => ctrl.dispatch(action, { id: event.target.value || null }),
      },
      h('option', { value: '', selected: pick.id === null ? true : undefined }, '選んでください'),
      items.map((x) => h('option', { value: x.id, selected: x.id === pick.id ? true : undefined, disabled: x.available ? undefined : true },
        `${x.title}（${x.kindLabel}）${x.current ? '・今の夢' : ''}${x.roles ? '' : reachedText(x.reached)}`)))),
    item && item.roles ? h('fieldset', { class: 'setting' }, h('legend', null, '公演の役割'),
      item.roles.map((r) => h('label', null,
        h('input', { type: 'radio', name: `${prefix}-role`, checked: pick.role === r.id, onchange: () => ctrl.dispatch(action, { role: r.id }), dataset: { focusKey: `${prefix}-role-${r.id}` } }),
        `${r.label}${reachedText(r.reached)}`))) : null,
    item && item.targets ? h('fieldset', { class: 'setting' }, h('legend', null, '対象の曲'),
      item.targets.map((t, i) => h('label', null,
        h('input', { type: 'radio', name: `${prefix}-song`, checked: (pick.song ?? null) === t.id, onchange: () => ctrl.dispatch(action, { song: t.id }), dataset: { focusKey: `${prefix}-song-${i}` } }),
        `${t.label}${reachedText(t.reached)}`))) : null);
}

// 選択の対話の中の「夢を見直す（任意）」。既定は「変えない」。
export function reviewBlock(ctrl, review) {
  if (!review) return null;
  const v = review.view;
  return h('details', {
    class: 'fold dream-review',
    open: review.open,
    ontoggle: (event) => { if (event.target.open !== review.open) ctrl.dispatch('reviewToggle'); },
  },
  h('summary', { dataset: { focusKey: 'review-toggle' } }, '夢を見直す（任意）'),
  review.open ? [
    h('p', { class: 'note' }, v.currentTitle ? `今の夢: 「${v.currentTitle}」（${v.currentStatus}）` : '今は夢を決めていません。'),
    h('fieldset', { class: 'setting' }, h('legend', null, '夢をどうするか'),
      v.options.map((o) => h('label', null,
        h('input', { type: 'radio', name: 'review-option', checked: review.selected === o.id, onchange: () => ctrl.dispatch('reviewSelect', o.id), dataset: { focusKey: `review-${o.id}` } }),
        o.label))),
    review.selected === 'set' ? pickFields(ctrl, review.catalog, review.pick, 'reviewPick', 'review') : null,
    review.message ? h('p', { class: 'dream-message', role: 'alert' }, review.message) : null,
  ] : null);
}

// 企画の関連カード（来場者・外部配信の視聴者・販売本数は別の単位で、週グラフに混ぜない）。
export function projectCard(p) {
  const pair = (label, value) => (value === null || value === undefined ? null : [h('dt', null, label), h('dd', null, value)]);
  return h('article', { class: 'project-card', 'aria-label': p.title },
    h('h3', null, p.title),
    h('p', { class: 'note' }, [p.kindLabel, p.statusText, p.dueDate ? `${formatDateJa(p.dueDate)}${p.status === 'completed' ? '' : 'の予定'}` : null].filter(Boolean).join('・')),
    h('dl', { class: 'pairs compact' },
      pair('来場者', p.attendance === null ? null : `${formatInt(p.attendance)}人`),
      pair('主催者の配信の視聴', p.externalViewers === null ? null : `${formatInt(p.externalViewers)}人`),
      pair('販売本数', p.units === null ? null : `${formatInt(p.units)}本`),
      pair('受け取った額', p.receivedYen > 0 ? formatYen(p.receivedYen) : null),
      pair('払った費用', p.spentYen > 0 ? formatYen(p.spentYen) : null)),
    p.progressText ? h('p', { class: 'note' }, p.progressText) : null);
}

export function projectsBlock(view) {
  const items = view && Array.isArray(view.items) ? view.items : [];
  return h('section', { class: 'projects', 'aria-labelledby': 'projects-title' },
    h('h2', { id: 'projects-title' }, '企画と公演'),
    items.length ? h('div', { class: 'work-list' }, items.map(projectCard)) : h('p', { class: 'empty' }, '大きな企画の話は、まだありません。'));
}

function nowPage(ctrl, v) {
  const card = v.card;
  const ops = dreamOps(card);
  const current = v.overview ? v.overview.dreams.find((m) => m.current) : null;
  return [
    dreamCardBody(card),
    current && current.history.length ? h('ol', { class: 'rows' }, current.history.map((r) => h('li', null, `${formatDateJa(r.date)} ${r.text}`))) : null,
    ops.length ? h('div', { class: 'card-actions' }, ops.map((o) => button(o.label, () => ctrl.dispatch('dreamOp', o.op), { dataset: { focusKey: `dream-op-${o.op}` } }))) : null,
    h('p', { class: 'note' }, '夢を変えたり、保留したり、決めずにいても、登録者・能力・お金は変わりません。'),
  ];
}

function dreamCardBody(card) {
  if (!card) return null;
  if (card.state === 'unset') return h('p', null, card.statusText);
  return h('div', { class: 'dream-card' },
    h('p', { class: 'dream-title' }, h('span', { class: `dream-state state-${card.state}` }, STATE_LABEL[card.state] ?? ''), ` 「${card.title}」`),
    card.role ? h('p', { class: 'note' }, `役割: ${card.role}`) : null,
    h('p', { class: 'note' }, [card.setText, statusNote(card), card.declared ? '伝えている夢' : '自分だけの夢'].filter(Boolean).join('・')),
    valueLine(card.value),
    card.phaseText ? h('p', { class: 'note' }, card.phaseText) : null);
}

function pickPage(ctrl, d) {
  return [
    h('p', { class: 'note' }, '候補は12件です。どれを選んでも、選ばなくても、活動の計算は変わりません。'),
    pickFields(ctrl, d.view.catalog, d.pick, 'dreamPick', 'dream'),
    h('div', { class: 'card-actions' }, button('この夢にする', () => ctrl.dispatch('dreamSet'), { class: 'primary', dataset: { focusKey: 'dream-set' } })),
  ];
}

// 今の夢でないものは、最後に変わった理由を添える（「区切った（ほかの夢に変えた）」）。
function reasonOf(m) {
  const last = m.history.length ? m.history[m.history.length - 1].text : null;
  return !m.current && last && last !== m.statusText ? `（${last}）` : '';
}

function historyPage(v) {
  const o = v.overview;
  if (!o) return h('p', { class: 'empty' }, 'まだ記録はありません。');
  return [
    h('h3', null, '夢の移り変わり'),
    o.dreams.length ? h('ul', { class: 'lines' }, o.dreams.map((m) => h('li', null, `「${m.title}」 ${m.statusText}${reasonOf(m)}${m.laterReached ? `（${formatDateJa(m.laterReached)}に、今になって届いていた）` : ''}`))) : h('p', { class: 'empty' }, 'まだ夢を決めたことはありません。'),
    h('h3', null, '届いた節目'),
    o.achievements.length ? h('ul', { class: 'lines' }, o.achievements.map((a) => h('li', null, `${formatDateJa(a.date)} ${a.text}`))) : h('p', { class: 'empty' }, 'まだありません。'),
    h('h3', null, '夢に届いたとき'),
    o.presentations.length ? h('ul', { class: 'lines' }, o.presentations.map((p) => h('li', null, `「${p.title}」 ${p.setText}夢に、${p.reachedText}`,
      p.recall.length ? h('ul', { class: 'lines' }, p.recall.map((r) => h('li', null, `${formatDateJa(r.date)} ${r.text}`))) : null))) : h('p', { class: 'empty' }, 'まだありません。'),
  ];
}

// 夢の画面（観察に重ねる。開いても観察は止まらない）。
export function dreamOverlayView(ctrl) {
  const d = ctrl.dreamScreen;
  const v = d.view;
  const tabs = h('div', { class: 'sorts', role: 'group', 'aria-label': '夢の画面の欄' },
    DREAM_TABS.map(([k, label]) => h('button', {
      type: 'button', 'aria-pressed': d.tab === k ? 'true' : 'false', class: d.tab === k ? 'range on' : 'range',
      onclick: () => ctrl.dispatch('dreamTab', k), dataset: { focusKey: `dream-tab-${k}` },
    }, label)));
  let body;
  if (d.tab === 'pick') body = pickPage(ctrl, d);
  else if (d.tab === 'history') body = historyPage(v);
  else body = nowPage(ctrl, v);
  return h('div', { class: 'backdrop' },
    h('section', { class: 'dialog dream-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dream-title' },
      h('h2', { id: 'dream-title', tabindex: '-1' }, '夢'),
      tabs,
      d.message ? h('p', { class: 'dream-message', role: 'status' }, d.message) : null,
      h('div', { class: 'dream-body' }, body),
      h('div', { class: 'card-actions' }, button('閉じる', () => ctrl.dispatch('closeDream'), { dataset: { focusKey: 'dream-close' } }))));
}
