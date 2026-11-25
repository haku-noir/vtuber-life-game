// 観察の画面（UI D3〜D8、D10）。見出しと操作、月内進捗、週グラフ、作品と配信、横の欄（能力・暮らし）、
// 二つの生活の一覧、選択の対話。画面を作り直さずに部分ごとに更新し、一覧の読んでいる位置とフォーカスを保つ。
// 狭い画面（layout.wideMinPx 未満）では、週グラフの下を「出来事」「作品」「能力」「暮らし」のタブに分ける。
// 生配信をしない人（liveMode が off）は作品の欄を先に置き、タブの初期を「作品」にする。

import { h, button, clear, fill, textBlock } from './h.js';
import { channelSwitch, eventItem, seedBlock, supportBlock } from './parts.js';
import { createGraph } from './graph.js';
import { createRadar } from './radar.js';
import { createStreamsSection, createWorksSection } from './works.js';
import { bandView, dreamCardBlock, projectsBlock, reviewBlock } from './dream.js';
import { expressionSide, styleReviewBlock } from './expression.js';
import { formatElapsed, formatYen, formatYmJa, formatMonthDay } from '../app/format.js';
import { FORMAT, FUTURE_LABEL, LIVE_MODE, OMAKASE, PERSONA_STATUS, speedLabel } from '../app/labels.js';
import { monthIndexOf } from '../app/compare-model.js';

const TRACKS = [
  ['v', 'VTuberとしての出来事'],
  ['life', '中の人としての出来事'],
];

const TABS = [
  ['events', '出来事'],
  ['works', '作品'],
  ['skills', '能力'],
  ['life', '暮らし'],
];

// 読取りの { label, value } の行だけを、項目と値の2列で出す。
function rowsList(rows) {
  return h('dl', { class: 'pairs' }, rows.map((r) => [h('dt', null, String(r.label)), h('dd', null, r.value === null || r.value === undefined ? '—' : String(r.value))]));
}

export function createObserve(ctrl, env) {
  const ui = env.ui;
  const headLine = h('p', { class: 'head-date' });
  const headPersona = h('p', { class: 'head-persona' });
  const reasonPill = h('p', { class: 'reason', role: 'status' });
  const futurePill = h('p', { class: 'future-pill', hidden: true }, `${FUTURE_LABEL}（2026年10月より後はゲームの中の想像の年代です）`);
  const channelHost = h('div');
  const pauseButton = button('停止', () => ctrl.dispatch('togglePause'), { class: 'pause', dataset: { focusKey: 'pause' } });
  const speedGroup = h('div', { class: 'speeds', role: 'group', 'aria-label': '速度' });
  // 重大な選択のおまかせの切替え（OMAKASE D2、UI D3）。名前は変えず、入り切りは aria-pressed と「入」「切」の印で示す。
  const omakaseState = h('span', { class: 'omakase-state', 'aria-hidden': 'true' }, OMAKASE.off);
  const omakaseButton = button('', () => ctrl.dispatch('toggleOmakase'), { class: 'omakase', 'aria-label': OMAKASE.toggle, 'aria-pressed': 'false', dataset: { focusKey: 'omakase' } });
  omakaseButton.append(h('span', null, OMAKASE.toggle), omakaseState);
  const progress = h('progress', { max: '1', value: '0', 'aria-label': '今月の進み' });
  const progressLabel = h('span', { class: 'progress-label' }, '今月の進み');
  const banner = h('div', { class: 'banner', role: 'status' });
  const graph = createGraph({
    ctrl,
    ui,
    getModel: () => ctrl.graphModel(),
    markersFor: (weekIndex) => ctrl.markersAt(weekIndex),
  });
  const sideSkills = h('div');
  // 夢のカード（能力レーダーの下。DREAM D15）と演出の帯、企画の関連カード。
  const sideDream = h('section', { class: 'side-dream', 'aria-labelledby': 'side-dream' });
  const dreamBandHost = h('div', { class: 'dream-band-host' });
  const projectsHost = h('div');
  // キャラと印象のカード（夢のカードの下。EXPRESSION D13）。
  const sideExpression = h('div', { class: 'side-expression-host' });
  let radar = null;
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

  // 狭い画面のタブ（UI D3）。広い画面ではタブを隠し、全部の欄を出す。
  const panels = {
    skills: h('section', { class: 'tab-panel', id: 'panel-skills', 'aria-labelledby': 'side-skills' }, h('h2', { id: 'side-skills' }, '能力'), sideSkills, sideDream, sideExpression),
    life: h('section', { class: 'tab-panel', id: 'panel-life', 'aria-labelledby': 'side-life' }, h('h2', { id: 'side-life' }, '今の暮らし'), sideLife, sideLoad, sideMoney),
    events: h('div', { class: 'obs-lives tab-panel', id: 'panel-events' }, TRACKS.map(([track]) => lists[track].section)),
    works: h('div', { class: 'obs-works tab-panel', id: 'panel-works' }),
  };
  const worksSection = createWorksSection(ctrl, env);
  const streamsSection = createStreamsSection(ctrl, env);
  const videoFirst = ctrl.obs && ctrl.obs.header.persona.liveMode === 'off';
  if (videoFirst) panels.works.append(worksSection.el, streamsSection.el);
  else panels.works.append(streamsSection.el, worksSection.el);
  panels.works.append(projectsHost);
  let activeTab = videoFirst ? 'works' : 'events';
  const tabButtons = {};
  const tablist = h('div', { class: 'obs-tabs', role: 'tablist', 'aria-label': '観察の欄' });
  for (const [key, label] of TABS) {
    tabButtons[key] = h('button', {
      type: 'button',
      role: 'tab',
      id: `tab-${key}`,
      'aria-controls': `panel-${key}`,
      dataset: { focusKey: `tab-${key}` },
      onclick: () => selectTab(key),
      onkeydown: (event) => {
        const k = TABS.findIndex(([x]) => x === key);
        const next = event.key === 'ArrowRight' ? TABS[(k + 1) % TABS.length] : event.key === 'ArrowLeft' ? TABS[(k + TABS.length - 1) % TABS.length] : null;
        if (next) {
          event.preventDefault();
          selectTab(next[0]);
          tabButtons[next[0]].focus();
        }
      },
    }, label);
    tablist.append(tabButtons[key]);
  }
  const wideQuery = typeof window.matchMedia === 'function' ? window.matchMedia(`(min-width: ${ui.layout.wideMinPx}px)`) : null;
  function applyTabs() {
    const wide = wideQuery ? wideQuery.matches : true;
    tablist.hidden = wide;
    for (const [key] of TABS) {
      const on = key === activeTab;
      tabButtons[key].setAttribute('aria-selected', on ? 'true' : 'false');
      tabButtons[key].tabIndex = on ? 0 : -1;
      panels[key].hidden = !wide && !on;
      if (wide) panels[key].removeAttribute('role');
      else panels[key].setAttribute('role', 'tabpanel');
    }
  }
  function selectTab(key) {
    activeTab = key;
    applyTabs();
    if (key === 'skills' && radar) radar.update();
  }
  if (wideQuery) wideQuery.addEventListener('change', applyTabs);

  // 人生の位置（CHARACTER D11）。設定で表示しないときは出さない。開いても観察は止まらない。
  const lifeposButton = button('人生の位置', () => ctrl.dispatch('openLifePosition'), { dataset: { focusKey: 'lifepos' } });
  const el = h('main', { class: 'screen observe' },
    h('header', { class: 'obs-head' }, headLine, headPersona, futurePill, reasonPill),
    h('div', { class: 'obs-controls' },
      pauseButton,
      speedGroup,
      omakaseButton,
      h('div', { class: 'progress' }, progressLabel, progress),
      h('div', { class: 'obs-more' },
        button('この人について', () => ctrl.dispatch('toggleProfile'), { dataset: { focusKey: 'profile' } }),
        lifeposButton,
        button('ファイルに書き出す', () => env.exportSave(), { dataset: { focusKey: 'export' } }),
        button('設定', () => ctrl.dispatch('openSettings'), { dataset: { focusKey: 'settings' } }),
        button('観察を終える', () => ctrl.dispatch('askEnd'), { class: 'quiet', dataset: { focusKey: 'end' } }))),
    banner,
    dreamBandHost,
    profile,
    choiceHost,
    h('section', { class: 'obs-graph', 'aria-labelledby': 'obs-graph-title' }, h('h2', { id: 'obs-graph-title' }, '週の記録'), channelHost, graph.el),
    tablist,
    h('aside', { class: 'obs-side' }, panels.skills, panels.life),
    panels.works,
    panels.events,
  );

  let lastSpeedKey = '';
  let lastObsVersion = -1;
  let lastGraphKey = '';
  let lastChannelKey = '';
  let lastChoiceKey = '';
  let lastDreamKey = '';
  let lastBandKey = '';
  let lastExpressionKey = '';

  function renderExpression(obs) {
    const open = Boolean(ctrl.screen.expressionOpen);
    const key = `${obs.version}|${open}`;
    if (key === lastExpressionKey) return;
    lastExpressionKey = key;
    fill(sideExpression, obs.expression ? expressionSide(ctrl, obs.expression, open) : null);
  }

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
    // 経過は今の名義のデビューから数える（後継の名義なら新しいデビューから。準備中はデビューの前。ERA D8）。
    const elapsed = hd.persona.channelId === null
      ? '新しい名義のデビューの前'
      : formatElapsed(hd.personaCount > 1 ? monthIndexOf(hd.persona.debutDate, hd.date) : hd.monthIndex);
    headLine.textContent = `${formatYmJa(hd.date)} ${weekText}・${elapsed}・${hd.age}歳`;
    const p = hd.persona;
    const policy = obs.policy;
    const formatName = (policy && typeof policy.formatLabel === 'string' && policy.formatLabel) || FORMAT[p.format] || p.format;
    const liveName = (policy && typeof policy.liveModeLabel === 'string' && policy.liveModeLabel) || LIVE_MODE[p.liveMode] || p.liveMode;
    // 所属とモデルは年代の読取り era.now（今の名義の所属・契約・モデル。ERA D6）。
    const era = obs.era;
    const affiliation = era && typeof era.affiliation === 'string' ? era.affiliation : null;
    const model = era && typeof era.model === 'string' ? `モデル ${era.model}` : null;
    headPersona.textContent = [p.label, affiliation, model, formatName, liveName, PERSONA_STATUS[p.status] ?? p.status].filter(Boolean).join('・');
    futurePill.hidden = !(era && era.future);
    const om = obs.omakase;
    const on = Boolean(om && om.on);
    omakaseButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    omakaseButton.classList.toggle('on', on);
    omakaseState.textContent = on ? OMAKASE.on : OMAKASE.off;
  }

  function renderChannels(obs) {
    const key = `${obs.channels.map((c) => c.channelId).join(',')}|${obs.weeksInfo.channelId}`;
    if (key === lastChannelKey) return;
    lastChannelKey = key;
    fill(channelHost, channelSwitch({ channels: obs.channels, selected: obs.weeksInfo.channelId, onPick: (id) => ctrl.dispatch('graphChannel', id), focusPrefix: 'obs-channel' }));
  }

  function renderGraph(obs) {
    const g = ctrl.graph;
    const key = `${obs.version}|${g.range}|${g.following}|${g.end}`;
    if (key === lastGraphKey) return;
    lastGraphKey = key;
    graph.update();
  }

  function renderSide(obs) {
    if (!radar) {
      radar = createRadar({ skills: obs.skills, notes: obs.skillNotes, ui });
      fill(sideSkills, radar.el);
    }
    radar.update({ skills: obs.skills, notes: obs.skillNotes });
    // 生活の読取りは、名前の付いた行（rows）だけを出す。ほかの欄は計算のための値なので出さない。
    const ls = obs.lifeStatus;
    fill(sideLife, ls && Array.isArray(ls.rows) && ls.rows.length ? rowsList(ls.rows) : h('p', { class: 'empty' }, '暮らしの様子はまだありません。'));
    const load = obs.load;
    fill(sideLoad, load ? rowsList([
      { label: '負荷', value: typeof load.stage === 'string' ? load.stage : null },
      { label: '活動のペース', value: typeof load.paceLabel === 'string' ? load.paceLabel : null },
    ]) : null);
    fill(sideMoney, rowsList([{ label: '資金', value: formatYen(obs.money.cash) }]));
  }

  // 夢のカードと企画の関連カード（読取りが変わったときだけ描き直す）。
  function renderDream(obs) {
    const dream = obs.dream;
    const key = dream ? JSON.stringify(dream) : '';
    if (key === lastDreamKey) return;
    lastDreamKey = key;
    sideDream.hidden = !dream;
    fill(sideDream, dream ? [h('h2', { id: 'side-dream' }, '夢'), dreamCardBlock(ctrl, dream.card)] : null);
    fill(projectsHost, dream ? projectsBlock(dream.projects) : null);
  }

  // 演出の帯。重大選択の対話が出ている間は出さない（閉じた後に出す）。
  function renderBand() {
    const band = ctrl.dreamBand;
    const c = ctrl.screen.choice;
    const show = band && !(c && !c.collapsed);
    const key = show ? band.items.map((x) => x.id).join(',') : '';
    if (key === lastBandKey) return;
    lastBandKey = key;
    fill(dreamBandHost, show ? bandView(ctrl, band) : null);
  }

  function renderLists(obs) {
    const support = ctrl.tryView('life.supportCard');
    const display = { density: ctrl.settings.density, fewShown: ui.comments.fewShown };
    for (const [track] of TRACKS) {
      const L = lists[track];
      const items = obs.events[track];
      const fresh = [];
      for (const e of items) {
        if (L.ids.has(e.id)) break;
        fresh.push(e);
      }
      if (L.ids.size === 0) {
        fill(L.ol, ...items.map((e) => eventItem(e, support, display)));
        for (const e of items) L.ids.add(e.id);
      } else {
        if (fresh.length) {
          const first = L.ol.firstChild;
          for (const e of fresh) {
            L.ol.insertBefore(eventItem(e, support, display), first);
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
            L.ol.append(eventItem(e, support, display));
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
      seedBlock(ctrl.seedCode()),
      button('閉じる', () => ctrl.dispatch('toggleProfile'), { dataset: { focusKey: 'profile-close' } }),
    );
  }

  function renderChoice() {
    const c = ctrl.screen.choice;
    const rv = c && c.review ? `${c.review.open}|${c.review.selected}|${JSON.stringify(c.review.pick)}|${c.review.message}` : '';
    const sr = c && c.styleReview ? `${c.styleReview.open}|${c.styleReview.selected}|${c.styleReview.primary}|${c.styleReview.secondary}|${c.styleReview.message}` : '';
    const key = c ? `${c.pending.decisionId}|${c.collapsed}|${c.armed}|${c.selected}|${rv}|${sr}|${c.pending.omakaseNote ?? ''}` : '';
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
    const title = h('h2', { id: 'choice-title', tabindex: '-1', dataset: { focusKey: 'choice-title' } }, p.title);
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
        // おまかせが入っているのに止まった理由（OMAKASE D6）。
        p.omakaseNote ? h('p', { class: 'omakase-note' }, p.omakaseNote) : null,
        p.situation ? h('p', { class: 'situation' }, p.situation) : null,
        p.facts.length ? h('div', null, h('h3', null, '分かっていること'), h('ul', { class: 'lines' }, p.facts.map((f) => h('li', null, f)))) : null,
        c.supportCard ? supportBlock(c.supportCard) : null,
        h('fieldset', { class: 'options' }, h('legend', null, '選択肢'), options),
        reviewBlock(ctrl, c.review),
        styleReviewBlock(ctrl, c.styleReview),
        h('div', { class: 'card-actions' },
          button('これで決める', () => ctrl.dispatch('confirmChoice'), { class: 'primary', disabled: !(c.armed && c.selected), dataset: { focusKey: 'choice-confirm' } }),
          button('グラフや出来事を見る', () => ctrl.dispatch('collapseChoice'), { dataset: { focusKey: 'choice-collapse' } })))));
    if (isNew || reopened) title.focus();
  }

  function update() {
    lifeposButton.hidden = !ctrl.settings.lifePosition;
    const obs = ctrl.obs;
    const s = ctrl.screen;
    banner.hidden = !s.banner;
    banner.textContent = s.banner ? `デビュー: ${s.banner}` : '';
    renderProfile();
    renderChoice();
    renderBand();
    const density = ctrl.settings.density;
    if (obs && (obs.version !== lastObsVersion || density !== lastDensity)) {
      // 反応の表示を変えたら、出来事の一覧を作り直す。
      if (lastDensity !== null && density !== lastDensity) {
        for (const [track] of TRACKS) {
          lists[track].ids.clear();
          clear(lists[track].ol);
        }
      }
      lastObsVersion = obs.version;
      lastDensity = density;
      renderHeader(obs);
      renderChannels(obs);
      renderSide(obs);
      renderDream(obs);
      renderLists(obs);
      worksSection.update();
      streamsSection.update();
    }
    if (obs) {
      renderExpression(obs);
      renderGraph(obs);
    }
    frame();
  }
  let lastDensity = null;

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

  applyTabs();
  update();
  return { el, update, frame };
}
