// 観察の画面（UI D3、D7、D8、D10）。見出しと操作、月内進捗、週の記録、横の欄、二つの生活の一覧、選択の対話。
// 画面を作り直さずに部分ごとに更新し、一覧の読んでいる位置とフォーカスを保つ。

import { h, button, clear, fill, textBlock } from './h.js';
import { eventItem, skillBars, supportBlock } from './parts.js';
import { formatElapsed, formatInt, formatPeople, formatYen, formatYmJa, formatMonthDay } from '../app/format.js';
import { FORMAT, LIVE_MODE, PERSONA_STATUS, speedLabel } from '../app/labels.js';

const TRACKS = [
  ['v', 'VTuberとしての出来事'],
  ['life', '中の人としての出来事'],
];

export function createObserve(ctrl, env) {
  const headLine = h('p', { class: 'head-date' });
  const headPersona = h('p', { class: 'head-persona' });
  const reasonPill = h('p', { class: 'reason', role: 'status' });
  const pauseButton = button('停止', () => ctrl.dispatch('togglePause'), { class: 'pause', dataset: { focusKey: 'pause' } });
  const speedGroup = h('div', { class: 'speeds', role: 'group', 'aria-label': '速度' });
  const progress = h('progress', { max: '1', value: '0', 'aria-label': '今月の進み' });
  const progressLabel = h('span', { class: 'progress-label' }, '今月の進み');
  const banner = h('div', { class: 'banner', role: 'status' });
  const weekBox = h('div', { class: 'week-now' });
  const sideSkills = h('div');
  const sideLife = h('div');
  const sideLoad = h('div');
  const sideMoney = h('div');
  const profile = h('section', { class: 'profile', 'aria-label': 'この人について' });
  const choiceHost = h('div', { class: 'choice-host' });
  const lists = {};

  for (const [track, title] of TRACKS) {
    const ol = h('ol', { class: 'events', 'aria-label': title });
    const pill = button('', () => {
      ol.scrollTop = 0;
      pill.hidden = true;
    }, { class: 'new-pill', hidden: true });
    ol.addEventListener('scroll', () => {
      if (ol.scrollTop <= 4) pill.hidden = true;
    });
    const more = button('もっと前を見る', () => ctrl.dispatch('loadOlderEvents', track), { class: 'more', dataset: { focusKey: `more-${track}` } });
    const empty = h('p', { class: 'empty' }, 'まだ出来事はありません。');
    lists[track] = { ol, pill, more, empty, ids: new Set(), section: h('section', { class: `lives-list lives-${track}`, 'aria-labelledby': `lives-${track}` }, h('h2', { id: `lives-${track}` }, title), pill, empty, ol, more) };
  }

  const el = h('main', { class: 'screen observe' },
    h('header', { class: 'obs-head' }, headLine, headPersona, reasonPill),
    h('div', { class: 'obs-controls' },
      pauseButton,
      speedGroup,
      h('div', { class: 'progress' }, progressLabel, progress),
      h('div', { class: 'obs-more' },
        button('この人について', () => ctrl.dispatch('toggleProfile'), { dataset: { focusKey: 'profile' } }),
        button('ファイルに書き出す', () => env.exportSave(), { dataset: { focusKey: 'export' } }),
        button('設定', () => ctrl.dispatch('openSettings'), { dataset: { focusKey: 'settings' } }),
        button('観察を終える', () => ctrl.dispatch('askEnd'), { class: 'quiet', dataset: { focusKey: 'end' } }))),
    banner,
    profile,
    choiceHost,
    h('section', { class: 'obs-graph', 'aria-labelledby': 'obs-graph-title' }, h('h2', { id: 'obs-graph-title' }, '今週の記録'), weekBox),
    h('aside', { class: 'obs-side' },
      h('section', { 'aria-labelledby': 'side-skills' }, h('h2', { id: 'side-skills' }, '能力'), sideSkills),
      h('section', { 'aria-labelledby': 'side-life' }, h('h2', { id: 'side-life' }, '今の暮らし'), sideLife, sideLoad, sideMoney)),
    h('div', { class: 'obs-lives' }, TRACKS.map(([track]) => lists[track].section)),
  );

  let lastSpeedKey = '';
  let lastObsVersion = -1;
  let lastChoiceKey = '';

  function renderSpeeds(info) {
    const key = `${info.speeds.join(',')}|${info.speed}`;
    if (key === lastSpeedKey) return;
    lastSpeedKey = key;
    fill(speedGroup, ...info.speeds.map((x) => button(speedLabel(x), () => ctrl.dispatch('setSpeed', x), {
      'aria-pressed': x === info.speed ? 'true' : 'false',
      class: x === info.speed ? 'speed on' : 'speed',
      dataset: { focusKey: `speed-${x}` },
    })));
  }

  function renderHeader(obs) {
    const hd = obs.header;
    const week = obs.currentWeek;
    const weekText = week ? `第${week.weekIndex}週（${formatMonthDay(week.startDate)}〜${formatMonthDay(week.endDate)}、途中）` : `第${hd.weekIndex}週`;
    headLine.textContent = `${formatYmJa(hd.date)} ${weekText}・${formatElapsed(hd.monthIndex)}・${hd.age}歳`;
    const p = hd.persona;
    const policy = obs.policy;
    const formatName = (policy && typeof policy.formatLabel === 'string' && policy.formatLabel) || FORMAT[p.format] || p.format;
    const liveName = (policy && typeof policy.liveModeLabel === 'string' && policy.liveModeLabel) || LIVE_MODE[p.liveMode] || p.liveMode;
    const affiliation = obs.profile && typeof obs.profile.affiliationLabel === 'string' ? obs.profile.affiliationLabel : null;
    headPersona.textContent = [p.label, affiliation, formatName, liveName, PERSONA_STATUS[p.status] ?? p.status].filter(Boolean).join('・');
  }

  function renderWeek(obs) {
    const last = obs.weeks.length ? obs.weeks[obs.weeks.length - 1] : null;
    const cur = obs.currentWeek;
    const row = (label, value) => [h('dt', null, label), h('dd', null, value)];
    fill(weekBox,
      h('dl', { class: 'pairs' },
        row('登録者', formatPeople(obs.header.subscribers)),
        row('今週の新規登録（途中）', cur ? formatPeople(cur.newSubscribers) : '—'),
        row('先週の新規登録', last ? formatPeople(last.newSubscribers) : '—'),
        row('先週の同接', last ? (last.averageConcurrent === null ? '配信なし' : formatPeople(last.averageConcurrent)) : '—'),
        row('先週の動画の再生', last ? formatInt(last.videoViews) : '—'),
        row('記録した週', `${obs.weeks.length}週`)),
    );
  }

  function renderSide(obs) {
    fill(sideSkills, skillBars(obs.skills));
    const ls = obs.lifeStatus;
    fill(sideLife, ls ? textBlock(ls) : h('p', { class: 'empty' }, '暮らしの様子はまだ表示できません。'));
    fill(sideLoad, obs.load ? h('div', null, h('h3', null, '負荷'), textBlock(obs.load)) : null);
    fill(sideMoney, h('dl', { class: 'pairs' }, h('dt', null, '資金'), h('dd', null, formatYen(obs.money.cash))));
  }

  function renderLists(obs) {
    const support = ctrl.tryView('life.supportCard');
    for (const [track] of TRACKS) {
      const L = lists[track];
      const items = obs.events[track];
      const fresh = [];
      for (const e of items) {
        if (L.ids.has(e.id)) break;
        fresh.push(e);
      }
      if (L.ids.size === 0) {
        fill(L.ol, ...items.map((e) => eventItem(e, support)));
        for (const e of items) L.ids.add(e.id);
      } else {
        if (fresh.length) {
          const first = L.ol.firstChild;
          for (const e of fresh) {
            L.ol.insertBefore(eventItem(e, support), first);
            L.ids.add(e.id);
          }
          if (L.ol.scrollTop > 4) {
            const n = Number(L.pill.dataset.count ?? 0) + fresh.length;
            L.pill.dataset.count = String(n);
            L.pill.textContent = `新しい出来事 ${n}件`;
            L.pill.hidden = false;
          } else L.pill.dataset.count = '0';
        }
        for (const e of items) {
          if (!L.ids.has(e.id)) {
            L.ol.append(eventItem(e, support));
            L.ids.add(e.id);
          }
        }
      }
      L.empty.hidden = items.length > 0;
      L.more.hidden = obs.eventsEnd[track];
    }
  }

  function renderProfile() {
    const s = ctrl.screen;
    profile.hidden = !s.profileOpen;
    if (!s.profileOpen) return;
    const p = ctrl.profile;
    fill(profile,
      h('h2', null, 'この人について'),
      p ? textBlock(p.kind === 'setup' ? { card: p.data.card, traits: p.data.traits } : p.data) : h('p', { class: 'empty' }, 'この人についての文はまだありません。'),
      button('閉じる', () => ctrl.dispatch('toggleProfile'), { dataset: { focusKey: 'profile-close' } }),
    );
  }

  function renderChoice() {
    const c = ctrl.screen.choice;
    const key = c ? `${c.pending.decisionId}|${c.collapsed}|${c.armed}|${c.selected}` : '';
    if (key === lastChoiceKey) return;
    const isNew = c && !lastChoiceKey.startsWith(`${c.pending.decisionId}|`);
    const reopened = c && !c.collapsed && lastChoiceKey.startsWith(`${c.pending.decisionId}|true`);
    lastChoiceKey = key;
    clear(choiceHost);
    if (!c) return;
    if (c.collapsed) {
      choiceHost.append(h('div', { class: 'choice-bar', role: 'status' }, '選択を待っています',
        button('選択に戻る', () => ctrl.dispatch('expandChoice'), { class: 'primary', dataset: { focusKey: 'choice-back' } })));
      return;
    }
    const p = c.pending;
    const title = h('h2', { id: 'choice-title', tabindex: '-1' }, p.title);
    const options = p.options.map((o) => h('label', { class: `option${c.selected === o.id ? ' selected' : ''}` },
      h('input', {
        type: 'radio',
        name: 'choice-option',
        value: o.id,
        checked: c.selected === o.id,
        disabled: !c.armed,
        onchange: () => ctrl.dispatch('selectOption', o.id),
        dataset: { focusKey: `option-${o.id}` },
      }),
      h('span', { class: 'option-label' }, o.label),
      o.facts.length ? h('ul', { class: 'lines' }, o.facts.map((f) => h('li', null, f))) : null));
    choiceHost.append(h('div', { class: 'choice-backdrop' },
      h('section', { class: 'choice', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'choice-title' },
        title,
        p.situation ? h('p', { class: 'situation' }, p.situation) : null,
        p.facts.length ? h('div', null, h('h3', null, '分かっていること'), h('ul', { class: 'lines' }, p.facts.map((f) => h('li', null, f)))) : null,
        c.supportCard ? supportBlock(c.supportCard) : null,
        h('fieldset', { class: 'options' }, h('legend', null, '選択肢'), options),
        h('div', { class: 'card-actions' },
          button('これで決める', () => ctrl.dispatch('confirmChoice'), { class: 'primary', disabled: !(c.armed && c.selected), dataset: { focusKey: 'choice-confirm' } }),
          button('グラフや出来事を見る', () => ctrl.dispatch('collapseChoice'), { dataset: { focusKey: 'choice-collapse' } })))));
    if (isNew || reopened) title.focus();
  }

  function update() {
    const obs = ctrl.obs;
    const s = ctrl.screen;
    banner.hidden = !s.banner;
    banner.textContent = s.banner ? `デビュー: ${s.banner}` : '';
    renderProfile();
    renderChoice();
    if (obs && obs.version !== lastObsVersion) {
      lastObsVersion = obs.version;
      renderHeader(obs);
      renderWeek(obs);
      renderSide(obs);
      renderLists(obs);
    }
    frame();
  }

  function frame() {
    const info = ctrl.sessionInfo();
    if (!info) return;
    renderSpeeds(info);
    progress.value = info.monthProgress;
    const manual = info.reasons.includes('manual');
    const label = manual ? '再開' : '停止';
    if (pauseButton.textContent !== label) {
      pauseButton.textContent = label;
      pauseButton.setAttribute('aria-pressed', manual ? 'true' : 'false');
    }
    const text = info.reasonTexts.join('・');
    if (reasonPill.textContent !== text) reasonPill.textContent = text;
    reasonPill.hidden = text === '';
  }

  update();
  return { el, update, frame };
}
