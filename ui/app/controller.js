// 画面の論理（UI D1〜D11、D14）。画面の状態の遷移、時間の進め方、保存の時点を決める。
// DOM・window・保存先・時計を直接使わず、引数で受け取る。描画は onChange で知らせた後に screen と obs を読む。
//
// 受け取るもの:
//   api       src/api.js の書き出し（試験では偽物でもよい）
//   params    計算の調整値のファイルの中身 { core, person, activity, life }
//   ui        画面の調整値（params/ui.json を入れ子にした値）
//   store     saves.js の createSaveStore の結果
//   settings  画面の設定（settings.js）と、それを残す persistSettings(settings)
//   random    32ビットの元の値を返す関数（ブラウザの乱数）
//   now       今の日時（Date）を返す関数（書き出すファイルの名前だけに使う）

import { END_REASON, LOAD_REASON, REASON, SAVE_FAILED, speedLabel } from './labels.js';
import { applySetting } from './settings.js';
import { exportFileName } from './format.js';
import { buildGraphModel, isMarkerEvent, lastIndexOf, spanFor, toMarker } from './graph-model.js';

const SCREENS_WITH_GAME = new Set(['card', 'digest', 'observe', 'epilogue', 'result']);

export function createController({ api, params, ui, store, settings, persistSettings = () => {}, random, now = () => new Date() }) {
  const listeners = new Set();
  const announcements = [];
  let screen = { name: 'boot' };
  let seq = 0;
  let game = null;
  let session = null;
  let viewNames = new Set();
  let obs = null;
  let dialog = null;
  let settingsOpen = false;
  let current = { ...settings };
  let notice = null;
  let titleInfo = null;
  let titleMessage = null;
  let described = null;
  let visible = true;
  let lastFrame = null;
  let dirty = false;
  let saving = { pending: null, queued: false };
  // 週グラフの見え方（UI D4）。追従と「最新へ」は停止の理由を変えない（AT24）。
  let graph = { range: settings.graphRange, following: true, end: null, axis: null };

  // ---------------- 知らせ ----------------

  function emit() {
    for (const fn of listeners) fn();
  }

  function announce(text) {
    announcements.push(text);
  }

  function setScreen(next) {
    seq += 1;
    screen = { ...next, seq };
  }

  // ---------------- ゲームと読取り ----------------

  function has(name) {
    return viewNames.has(name);
  }

  function view(name, args) {
    return game.view(name, args);
  }

  // 領域の読取りは、登録されていて例外がなければ使う（まだ作られていない読取りは null）。
  function tryView(name, args) {
    if (!game || !has(name)) return null;
    try {
      return game.view(name, args);
    } catch {
      return null;
    }
  }

  function attachGame(g) {
    game = g;
    viewNames = new Set(g.views());
    session = api.createSession(g, {});
    if (session.speeds.includes(current.speed)) session.setSpeed(current.speed);
    obs = null;
    dirty = false;
    if (!visible) session.setHidden(true);
  }

  function detachGame() {
    game = null;
    session = null;
    obs = null;
    viewNames = new Set();
    described = null;
  }

  function errorState() {
    return Boolean(game && (game.error || (session && session.displayState() === 'ERROR')));
  }

  // ---------------- 観察の読取りの写し ----------------

  function pageSize() {
    return ui.events.pageSize;
  }

  function freshObs() {
    obs = {
      header: view('header'),
      weeks: view('weeks').rows,
      weeksInfo: null,
      currentWeek: view('currentWeek'),
      events: { v: [], life: [] },
      eventsEnd: { v: false, life: false },
      money: view('money'),
      skills: view('skills'),
      profile: tryView('person.profile'),
      policy: tryView('activity.policy'),
      load: tryView('activity.load'),
      lifeStatus: tryView('life.status'),
      skillNotes: tryView('activity.skillNotes'),
      markers: view('events', {}).filter(isMarkerEvent).map(toMarker).reverse(),
      version: 0,
    };
    const w = view('weeks');
    obs.weeksInfo = { channelId: w.channelId, label: w.label, openedDate: w.openedDate, closedDate: w.closedDate };
    for (const track of ['v', 'life']) {
      obs.events[track] = view('events', { track, limit: pageSize() }).slice();
      obs.eventsEnd[track] = obs.events[track].length < pageSize();
    }
    graph = { range: current.graphRange, following: true, end: null, axis: null };
    obs.works = { sort: 'recent', shown: ui.works.pageSize, items: [], total: 0 };
    obs.workOpen = null;
    obs.workDetail = null;
    loadWorks();
    loadStreams();
  }

  // ---------------- 作品と配信（UI D6） ----------------

  // 作品カードを並びの順に、見せる数だけ読む（読取りの上限は1回50件）。
  function loadWorks() {
    if (!has('activity.works')) return;
    const w = obs.works;
    const items = [];
    let total = 0;
    for (let offset = 0; offset < w.shown; offset += 50) {
      const r = view('activity.works', { sort: w.sort, limit: Math.min(50, w.shown - offset), offset });
      total = r.total;
      items.push(...r.items);
      if (offset + 50 >= r.total) break;
    }
    obs.works = { ...w, items, total };
    if (obs.workOpen) loadWorkDetail(obs.workOpen);
  }

  function loadWorkDetail(id) {
    const work = tryView('activity.work', { id });
    obs.workDetail = work ? { work, comments: tryView('activity.comments', { target: 'release', id }) } : null;
    if (!work) obs.workOpen = null;
  }

  // 直近の配信と、最新の配信の配信コメント。配信したことがなければコメントを読まない。
  function loadStreams() {
    const streams = tryView('activity.streams');
    obs.streams = streams;
    obs.streamComments = streams && streams.count > 0 ? tryView('activity.comments', { target: 'stream', index: 0 }) : null;
  }

  function refreshAfter(results) {
    let weekClosed = false;
    let monthClosed = false;
    let newEvents = 0;
    for (const r of results) {
      weekClosed = weekClosed || Boolean(r.weekClosed);
      monthClosed = monthClosed || Boolean(r.monthClosed);
      newEvents += r.newEvents ?? 0;
    }
    obs.header = view('header');
    obs.currentWeek = view('currentWeek');
    if (weekClosed || results.some((r) => r.status !== 'RUNNING')) {
      const last = obs.weeks.length ? obs.weeks[obs.weeks.length - 1].weekIndex : 0;
      const fresh = view('weeks', { fromIndex: last + 1 });
      if (fresh.rows.length) obs.weeks = obs.weeks.concat(fresh.rows);
      obs.skills = view('skills');
      obs.load = tryView('activity.load');
      obs.lifeStatus = tryView('life.status');
      obs.skillNotes = tryView('activity.skillNotes');
      obs.weeksInfo = { ...obs.weeksInfo, closedDate: fresh.closedDate };
    }
    if (monthClosed) {
      obs.money = view('money');
      obs.policy = tryView('activity.policy');
      obs.profile = tryView('person.profile');
    }
    if (newEvents > 0) {
      for (const track of ['v', 'life']) {
        const newest = obs.events[track][0];
        const added = view('events', newest ? { track, afterId: newest.id } : { track, limit: pageSize() });
        if (added.length) obs.events[track] = added.concat(obs.events[track]);
        const known = new Set(obs.markers.map((m) => m.id));
        for (const e of added.slice().reverse()) if (isMarkerEvent(e) && !known.has(e.id)) obs.markers.push(toMarker(e));
      }
    }
    // 作品と配信は、週が確定したときと出来事（公開・配信）があったときだけ読み直す（代表コメントを描画ごとに変えない）。
    if (weekClosed || newEvents > 0) {
      loadWorks();
      const before = obs.streams ? obs.streams.count : 0;
      const streams = tryView('activity.streams');
      if (weekClosed || !streams || streams.count !== before) loadStreams();
    }
    obs.version += 1;
  }

  function loadOlderEvents(track) {
    if (!obs || !['v', 'life'].includes(track) || obs.eventsEnd[track]) return;
    const list = obs.events[track];
    const oldest = list[list.length - 1];
    const more = oldest ? view('events', { track, beforeId: oldest.id, limit: pageSize() }) : [];
    obs.events[track] = list.concat(more);
    obs.eventsEnd[track] = more.length < pageSize();
    obs.version += 1;
  }

  // ---------------- 保存 ----------------

  function canSave() {
    return Boolean(game) && !errorState();
  }

  function requestSave() {
    if (!canSave()) return saving.pending ?? Promise.resolve();
    if (saving.pending) {
      saving.queued = true;
      return saving.pending;
    }
    saving.pending = (async () => {
      do {
        saving.queued = false;
        if (!canSave()) break;
        dirty = false;
        const r = await store.save(game);
        if (r.ok) {
          titleInfo = r.record;
          if (notice && notice.kind === 'saveFailed') notice = null;
        } else {
          dirty = true;
          notice = { kind: 'saveFailed', text: SAVE_FAILED };
        }
        emit();
      } while (saving.queued);
      saving.pending = null;
    })();
    return saving.pending;
  }

  // ---------------- 画面への移り ----------------

  async function goTitle(message = null) {
    detachGame();
    dialog = null;
    titleMessage = message;
    titleInfo = await store.peek();
    setScreen({ name: 'title' });
    emit();
  }

  function goError(text) {
    dialog = null;
    setScreen({ name: 'error', errorText: text ?? (session ? session.errorText : null) });
    announce('問題が起きたため、観察を止めました');
    emit();
  }

  function goCard() {
    session.setManual(true);
    setScreen({ name: 'card', card: described ? described.card : null, traits: described ? described.traits ?? [] : [], held: false, elapsed: 0 });
  }

  function goDigest() {
    const scenes = described && Array.isArray(described.digest) ? described.digest : [];
    if (scenes.length === 0) {
      goObserve({ debut: true });
      return;
    }
    setScreen({ name: 'digest', scenes, index: 0, elapsed: 0, held: false, radarOpen: false, skills: view('skills') });
  }

  function debutBanner() {
    const startDate = obs.header.startDate;
    const list = obs.events.v;
    const oldest = list.length ? list[list.length - 1] : null;
    return oldest && oldest.date === startDate ? oldest.text : null;
  }

  function goObserve({ debut = false } = {}) {
    session.setManual(false);
    freshObs();
    setScreen({ name: 'observe', banner: debut ? debutBanner() : null, bannerElapsed: 0, choice: null, profileOpen: false });
    syncChoice();
  }

  function goEpilogue() {
    dialog = null;
    const epilogue = view('epilogue');
    setScreen({ name: 'epilogue', epilogue, index: 0, elapsed: 0, held: false });
    announce(epilogue && epilogue.kind === 'afterword' ? '後日談' : '観察の終わりの時点');
  }

  // 結果の振り返りの「作品の公開物id」の節を、作品カードにして見せるための読取り（UI D9）。
  function resultWorks(summary) {
    const cards = {};
    for (const sec of (summary && summary.sections) || []) {
      for (const b of sec.blocks) {
        if (b.type !== 'releases') continue;
        for (const id of b.ids) {
          const w = tryView('activity.work', { id });
          if (w) cards[id] = { work: w, comments: tryView('activity.comments', { target: 'release', id }) };
        }
      }
    }
    return cards;
  }

  function goResult() {
    dialog = null;
    const summary = view('summary');
    setScreen({
      name: 'result',
      workCards: resultWorks(summary),
      summary,
      header: view('header'),
      epilogue: view('epilogue'),
      meta: view('meta'),
      weeks: view('weeks').rows,
      closedDate: view('weeks').closedDate,
      markers: view('events', {}).filter(isMarkerEvent).map(toMarker).reverse(),
      skills: view('skills'),
      skillNotes: tryView('activity.skillNotes'),
    });
    announce('結果');
  }

  // 読み込んだゲームを、計算の状態に合った画面で始める（UI D1）。
  function routeLoaded() {
    if (errorState()) {
      goError(session.errorText);
      return;
    }
    const status = game.status;
    if (status === 'EPILOGUE') goEpilogue();
    else if (status === 'RESULT') goResult();
    else goObserve();
  }

  function syncChoice() {
    if (screen.name !== 'observe') return;
    if (game.status !== 'CHOICE') {
      if (screen.choice) screen = { ...screen, choice: null };
      return;
    }
    const pending = view('pending');
    if (screen.choice && screen.choice.pending.decisionId === pending.decisionId) return;
    const supportCard = pending.supportCard ? tryView('life.supportCard') : null;
    screen = { ...screen, choice: { pending, supportCard, selected: null, armed: false, armedMs: 0, collapsed: false } };
    announce(`選択が来ました: ${pending.title}`);
  }

  // ---------------- 始め方 ----------------

  async function startNew() {
    dialog = null;
    let g;
    try {
      const master = random() >>> 0;
      const seeds = api.seedsFromMaster(master);
      const setup = api.quickStart({ params, seeds });
      described = api.describeSetup({ params, setup });
      g = api.startRun({ params, setup });
    } catch (error) {
      detachGame();
      setScreen({ name: 'error', errorText: error && error.message ? error.message : String(error), startFailed: true });
      emit();
      return;
    }
    const keep = described;
    attachGame(g);
    described = keep;
    goCard();
    emit();
    await requestSave();
  }

  async function continueSaved() {
    const r = await store.loadLatest((text) => api.loadGame({ params, text }));
    if (!r.ok) {
      await goTitle(LOAD_REASON[r.reason] ?? LOAD_REASON.corrupt);
      return;
    }
    dialog = null;
    attachGame(r.game);
    notice = r.fallback ? { kind: 'info', text: '最新の保存が読めなかったため、1つ前の保存から続けます。' } : null;
    routeLoaded();
    emit();
  }

  async function importText(text, size) {
    if (typeof size === 'number' && size > ui.import.maxBytes) {
      titleMessage = LOAD_REASON.too_large;
      emit();
      return;
    }
    if (typeof text !== 'string') {
      titleMessage = LOAD_REASON.unreadable;
      emit();
      return;
    }
    const r = api.loadGame({ params, text });
    if (!r.ok) {
      titleMessage = LOAD_REASON[r.reason] ?? LOAD_REASON.corrupt;
      emit();
      return;
    }
    if (titleInfo) {
      dialog = { kind: 'confirmReplace', game: r.game };
      emit();
      return;
    }
    await adoptImported(r.game);
  }

  async function adoptImported(g) {
    dialog = null;
    titleMessage = null;
    attachGame(g);
    routeLoaded();
    emit();
    await requestSave();
  }

  // ファイルへの書出しの中身 { name, text }。ゲームがあればその今の保存、なければ置き場の今の保存。
  async function exportData() {
    let text = null;
    let label = null;
    if (game && !errorState()) {
      try {
        text = game.save();
        label = view('header').persona.label;
      } catch {
        text = null;
      }
    }
    if (text === null) {
      text = await store.latestText();
      label = titleInfo ? titleInfo.label : null;
    }
    if (text === null) {
      notice = { kind: 'info', text: '書き出せる保存がありません。' };
      emit();
      return null;
    }
    return { name: exportFileName(label, now()), text };
  }

  // ---------------- 観察の操作 ----------------

  function afterGameStep() {
    if (errorState()) {
      goError(session.errorText);
      return;
    }
    if (game.status === 'EPILOGUE') {
      goEpilogue();
      return;
    }
    if (game.status === 'RESULT') {
      goResult();
      return;
    }
    syncChoice();
  }

  function confirmChoice() {
    const c = screen.choice;
    if (!c || !c.armed || !c.selected) return;
    try {
      game.choose(c.pending.decisionId, c.selected);
    } catch (error) {
      if (errorState()) {
        goError(error && error.message ? error.message : String(error));
        return;
      }
      notice = { kind: 'info', text: 'この選択には答えられませんでした。' };
      return;
    }
    screen = { ...screen, choice: null };
    dirty = true;
    refreshAfter([{ weekClosed: false, monthClosed: false, newEvents: 1, status: game.status }]);
    announce('選びました');
    afterGameStep();
    requestSave();
  }

  function confirmEnd() {
    dialog = null;
    try {
      game.endObservation();
    } catch (error) {
      if (errorState()) goError(error && error.message ? error.message : String(error));
      return;
    }
    dirty = true;
    afterGameStep();
    requestSave();
  }

  function toResult() {
    if (game.status === 'EPILOGUE') {
      try {
        game.finishEpilogue();
      } catch (error) {
        goError(error && error.message ? error.message : String(error));
        return;
      }
      dirty = true;
      requestSave();
    }
    if (errorState()) {
      goError(session.errorText);
      return;
    }
    goResult();
  }

  function setSpeed(x) {
    if (!session || !session.speeds.includes(x)) return;
    session.setSpeed(x);
    current = applySetting(current, 'speed', x, ui);
    persistSettings(current);
    announce(`速度 ${speedLabel(x)}`);
  }

  function stepSpeed(delta) {
    if (!session) return;
    const list = session.speeds;
    const i = list.indexOf(session.speed);
    const j = Math.max(0, Math.min(list.length - 1, i + delta));
    if (j !== i) setSpeed(list[j]);
  }

  // ---------------- 時間 ----------------

  function frame(nowMs) {
    const elapsed = lastFrame === null ? 0 : Math.max(0, nowMs - lastFrame);
    lastFrame = nowMs;
    if (!visible) return;
    switch (screen.name) {
      case 'card':
        if (!screen.held) {
          screen.elapsed += elapsed;
          if (screen.elapsed >= ui.confirmCard.autoCloseMs) {
            goDigest();
            emit();
          }
        }
        break;
      case 'digest':
        if (!screen.held) {
          screen.elapsed += elapsed;
          if (screen.elapsed >= ui.digest.sceneMs) {
            nextScene();
            emit();
          }
        }
        break;
      case 'observe':
        observeFrame(elapsed);
        break;
      case 'epilogue':
        if (!screen.held) {
          screen.elapsed += elapsed;
          if (screen.elapsed >= ui.epilogue.cardMs) {
            nextCard();
            emit();
          }
        }
        break;
      default:
        break;
    }
  }

  function observeFrame(elapsed) {
    let changed = false;
    if (screen.banner) {
      screen.bannerElapsed += elapsed;
      if (screen.bannerElapsed >= ui.observe.bannerMs) {
        screen = { ...screen, banner: null };
        changed = true;
      }
    }
    if (screen.choice && !screen.choice.armed) {
      const armedMs = screen.choice.armedMs + elapsed;
      const armed = armedMs >= ui.choice.armDelayMs;
      screen = { ...screen, choice: { ...screen.choice, armedMs, armed } };
      if (armed) changed = true;
    }
    const results = session.tick(elapsed);
    if (results.length > 0) {
      dirty = true;
      refreshAfter(results);
      if (results.some((r) => r.saveHint)) requestSave();
      afterGameStep();
      changed = true;
    } else if (errorState()) {
      goError(session.errorText);
      changed = true;
    }
    if (changed) emit();
  }

  function nextScene() {
    if (screen.index + 1 < screen.scenes.length) screen = { ...screen, index: screen.index + 1, elapsed: 0 };
    else goObserve({ debut: true });
  }

  function nextCard() {
    const cards = screen.epilogue && Array.isArray(screen.epilogue.cards) ? screen.epilogue.cards : [];
    if (screen.index + 1 < cards.length) screen = { ...screen, index: screen.index + 1, elapsed: 0 };
    else toResult();
  }

  // 見えているか（visibilitychange）。隠れたら非表示の理由を立て、戻った最初のフレームの経過を0にする（UI D10）。
  function setVisible(on) {
    visible = Boolean(on);
    lastFrame = null;
    if (session) session.setHidden(!visible);
    if (!visible && dirty && canSave() && SCREENS_WITH_GAME.has(screen.name)) requestSave();
    emit();
  }

  // ---------------- 操作の一覧 ----------------

  // 今の画面で押せる操作の名前（描画と試験が使う）。人物の引き直し・ロック・編集の操作はどこにもない（AT127）。
  function actions() {
    if (dialog) return ['confirmDialog', 'cancelDialog'].concat(dialog.kind === 'confirmNew' ? ['exportSave'] : []);
    const list = [];
    switch (screen.name) {
      case 'title':
        list.push('born');
        if (titleInfo) list.push('continue', 'exportSave');
        list.push('importFile', 'openSettings');
        break;
      case 'card':
        list.push(screen.held ? 'startAsIs' : 'hold');
        break;
      case 'digest':
        list.push('next', screen.held ? 'start' : 'skip', 'toggleRadar');
        break;
      case 'observe':
        if (screen.choice && !screen.choice.collapsed) {
          if (screen.choice.armed) list.push('selectOption');
          if (screen.choice.armed && screen.choice.selected) list.push('confirmChoice');
          list.push('collapseChoice');
        } else {
          if (screen.choice) list.push('expandChoice');
          list.push('togglePause', 'setSpeed', 'graphRange', 'graphScroll', 'askEnd', 'toggleProfile', 'loadOlderEvents', 'worksSort', 'openWork', 'exportSave', 'openSettings');
          if (obs && obs.works.items.length < obs.works.total) list.push('worksMore');
          if (obs && obs.workOpen) list.push('closeWork');
          if (!graph.following) list.push('graphLatest');
        }
        break;
      case 'epilogue':
        list.push('next', screen.held ? 'toResult' : 'hold', 'skip');
        break;
      case 'result':
        list.push('nextLife', 'exportSave', 'toTitle');
        break;
      case 'error':
        list.push('resumeLast', 'exportSave', 'toTitle');
        break;
      default:
        break;
    }
    return list;
  }

  // ---------------- 操作 ----------------

  async function dispatch(type, payload) {
    if (type === 'openSettings') {
      settingsOpen = true;
      emit();
      return;
    }
    if (type === 'closeSettings') {
      settingsOpen = false;
      emit();
      return;
    }
    if (type === 'setSetting') {
      current = applySetting(current, payload.key, payload.value, ui);
      persistSettings(current);
      emit();
      return;
    }
    if (type === 'dismissNotice') {
      notice = null;
      emit();
      return;
    }
    if (dialog) {
      if (type === 'cancelDialog') {
        dialog = null;
        emit();
      } else if (type === 'confirmDialog') {
        if (dialog.kind === 'confirmNew') await startNew();
        else if (dialog.kind === 'confirmReplace') await adoptImported(dialog.game);
        else if (dialog.kind === 'confirmEnd') {
          confirmEnd();
          emit();
        }
      } else if (type === 'exportSave') return exportData();
      return undefined;
    }
    switch (screen.name) {
      case 'title':
        if (type === 'born') {
          if (titleInfo) {
            dialog = { kind: 'confirmNew', info: titleInfo };
            emit();
          } else await startNew();
        } else if (type === 'continue' && titleInfo) await continueSaved();
        else if (type === 'importText') await importText(payload.text, payload.size);
        else if (type === 'exportSave') return exportData();
        break;
      case 'card':
        if (type === 'hold' && !screen.held) {
          screen = { ...screen, held: true };
          emit();
        } else if (type === 'startAsIs' && screen.held) {
          goDigest();
          emit();
        }
        break;
      case 'digest':
        if (type === 'next') nextScene();
        else if (type === 'skip' || type === 'start') goObserve({ debut: true });
        else if (type === 'toggleRadar') screen = { ...screen, radarOpen: !screen.radarOpen, held: screen.held || !screen.radarOpen };
        else break;
        emit();
        break;
      case 'observe':
        observeAction(type, payload);
        if (type === 'exportSave') return exportData();
        break;
      case 'epilogue':
        if (type === 'next') nextCard();
        else if (type === 'skip' || type === 'toResult') toResult();
        else if (type === 'hold') screen = { ...screen, held: true };
        else break;
        emit();
        break;
      case 'result':
        if (type === 'nextLife') {
          dialog = { kind: 'confirmNew', info: titleInfo, fromResult: true };
          emit();
        } else if (type === 'toTitle') await goTitle();
        else if (type === 'exportSave') return exportData();
        break;
      case 'error':
        if (type === 'resumeLast') {
          detachGame();
          await continueSaved();
        } else if (type === 'toTitle') await goTitle();
        else if (type === 'exportSave') {
          detachGame();
          return exportData();
        }
        break;
      default:
        break;
    }
    return undefined;
  }

  function observeAction(type, payload) {
    const c = screen.choice;
    if (c && !c.collapsed) {
      if (type === 'selectOption' && c.armed && c.pending.options.some((o) => o.id === payload)) {
        screen = { ...screen, choice: { ...c, selected: payload } };
      } else if (type === 'confirmChoice') confirmChoice();
      else if (type === 'collapseChoice') screen = { ...screen, choice: { ...c, collapsed: true } };
      else return;
      emit();
      return;
    }
    switch (type) {
      case 'expandChoice':
        if (c) screen = { ...screen, choice: { ...c, collapsed: false } };
        break;
      case 'togglePause': {
        const on = session.toggleManual();
        announce(on ? '停止しました' : '再開しました');
        break;
      }
      case 'setSpeed':
        setSpeed(payload);
        break;
      case 'speedUp':
        stepSpeed(1);
        break;
      case 'speedDown':
        stepSpeed(-1);
        break;
      case 'askEnd':
        dialog = { kind: 'confirmEnd' };
        break;
      case 'toggleProfile':
        screen = { ...screen, profileOpen: !screen.profileOpen };
        break;
      case 'loadOlderEvents':
        loadOlderEvents(payload);
        break;
      case 'dismissBanner':
        screen = { ...screen, banner: null };
        break;
      case 'graphRange':
        if (!ui.graph.ranges.includes(payload)) return;
        graph = { ...graph, range: payload, axis: null };
        current = applySetting(current, 'graphRange', payload, ui);
        persistSettings(current);
        break;
      case 'graphScroll':
        scrollGraph(payload);
        break;
      case 'worksSort':
        if (!['recent', 'top'].includes(payload) || !obs) return;
        obs.works = { ...obs.works, sort: payload, shown: ui.works.pageSize };
        loadWorks();
        obs.version += 1;
        break;
      case 'worksMore':
        if (!obs || obs.works.items.length >= obs.works.total) return;
        obs.works = { ...obs.works, shown: obs.works.shown + ui.works.pageSize };
        loadWorks();
        obs.version += 1;
        break;
      case 'openWork':
        if (!obs || typeof payload !== 'string') return;
        obs.workOpen = payload;
        loadWorkDetail(payload);
        obs.version += 1;
        break;
      case 'closeWork':
        if (!obs) return;
        obs.workOpen = null;
        obs.workDetail = null;
        obs.version += 1;
        break;
      case 'graphLatest':
        graph = { ...graph, following: true, end: null, axis: null };
        break;
      default:
        return;
    }
    emit();
  }

  // 過去へ（負）・新しい方へ（正）週の数だけ動かす。最後の週まで戻れば追従に戻る。停止の理由は変えない（AT24）。
  function scrollGraph(delta) {
    if (!obs || !Number.isInteger(delta) || delta === 0) return;
    const lastIndex = lastIndexOf(obs.weeks, obs.currentWeek);
    if (graph.range === 'all') return;
    const span = spanFor(graph.range, lastIndex);
    const base = graph.following || graph.end === null ? lastIndex : graph.end;
    const next = base + delta;
    if (next >= lastIndex) graph = { ...graph, following: true, end: null, axis: null };
    else graph = { ...graph, following: false, end: Math.max(Math.min(lastIndex, span), next), axis: null };
  }

  // 観察の画面の週グラフの形。目盛りの上端を覚えて、追従中は下げない（UI D4）。
  function graphModel() {
    if (!obs) return null;
    const m = buildGraphModel({
      weeks: obs.weeks,
      current: obs.currentWeek,
      markers: obs.markers,
      range: graph.range,
      following: graph.following,
      end: graph.end,
      axis: graph.axis,
      closedDate: obs.weeksInfo.closedDate,
      niceSteps: ui.graph.niceSteps,
    });
    graph = { ...graph, axis: m.axis, end: graph.following ? null : m.endIdx };
    return m;
  }

  // ---------------- 公開 ----------------

  return {
    async init() {
      await goTitle();
    },
    dispatch,
    frame,
    setVisible,
    actions,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    takeAnnouncements() {
      return announcements.splice(0, announcements.length);
    },
    // 保存が終わるのを待つ（試験と、ページを離れる前に使う）。
    idle() {
      return saving.pending ?? Promise.resolve();
    },
    get screen() {
      return screen;
    },
    get obs() {
      return obs;
    },
    get dialog() {
      return dialog;
    },
    get settingsOpen() {
      return settingsOpen;
    },
    get settings() {
      return current;
    },
    get notice() {
      return notice;
    },
    get titleInfo() {
      return titleInfo;
    },
    get titleMessage() {
      return titleMessage;
    },
    get storeAvailable() {
      return store.available;
    },
    get profile() {
      if (obs && obs.profile) return { kind: 'profile', data: obs.profile };
      if (described) return { kind: 'setup', data: described };
      return null;
    },
    // 停止の制御の読取り（描画が毎フレーム読む）。
    sessionInfo() {
      if (!session) return null;
      return {
        speed: session.speed,
        speeds: session.speeds,
        reasons: session.activeReasons(),
        reasonTexts: session.activeReasons().map((r) => REASON[r]),
        state: session.displayState(),
        monthProgress: session.monthProgress(),
        generation: session.generation,
      };
    },
    endReasonText(reason) {
      return END_REASON[reason] ?? '';
    },
    get graph() {
      return graph;
    },
    graphModel,
    hasView: has,
    tryView,
  };
}
