// 画面の論理（UI D1〜D11、D14）。画面の状態の遷移、時間の進め方、保存の時点を決める。
// DOM・window・保存先・時計を直接使わず、引数で受け取る。描画は onChange で知らせた後に screen と obs を読む。
//
// 受け取るもの:
//   api       src/api.js の書き出し（試験では偽物でもよい）
//   params    計算の調整値のファイルの中身 { core, person, era, activity, life, dream }。画面が読むのは、人物の開始年の候補
//             start.years（別年代の開始年。ERA D10）と年代の futureFrom（架空の将来の印。ERA D2）だけで、変えない
//   ui        画面の調整値（params/ui.json を入れ子にした値）
//   store     saves.js の createSaveStore の結果
//   settings  画面の設定（settings.js）と、それを残す persistSettings(settings)
//   random    32ビットの元の値を返す関数（ブラウザの乱数）
//   now       今の日時（Date）を返す関数（書き出すファイルの名前だけに使う）

import {
  ANOTHER_ERA_FAILED, COMPARE_BASE_FAILED, COMPARE_OTHER_VERSION, COMPARE_UNREADABLE, END_REASON, LOAD_REASON, OMAKASE, REASON, SAVE_FAILED, speedLabel,
} from './labels.js';
import { applySetting } from './settings.js';
import { exportFileName } from './format.js';
import { buildGraphModel, isMarkerEvent, lastIndexOf, spanFor, toMarker } from './graph-model.js';
import { SIDES, buildCompare, canCompare, readLife } from './compare-model.js';
import { buildShareText, shareFileName } from './share-model.js';

const SHARE_STATUS = Object.freeze({
  copied: '写しました。',
  copyFailed: '写せませんでした。上の文を選んで写してください。',
  saved: 'ファイルに保存しました。',
});
import { buildLifePosition, openableUrl } from './lifepos-view.js';
import { SEED_REASON, buildSetupScreen, nextCandidate, pushHistory, setupActions, withoutBlankFormer } from './setup-model.js';
import { DREAM_TABS, dreamMarkers, dreamOps, mergeBand, normalizePick, refusedText as dreamRefusedText, setArgs } from './dream-model.js';
import { STYLE_REFUSED, aliasPairs, initialStyleReview, missingReactionIds, styleReviewArgs, withReactions } from './expression-model.js';

const SCREENS_WITH_GAME = new Set(['card', 'digest', 'observe', 'epilogue', 'result', 'compare']);

// 計算の調整値のファイルから、1つの値を読む（なければ null）。
function paramValue(params, area, name) {
  const file = params && params[area];
  const entry = file && file.entries ? file.entries[name] : null;
  return entry ? entry.value : null;
}

export function createController({ api, params, ui, store, settings, persistSettings = () => {}, random, now = () => new Date(), nameStatus = null, lifepos = null }) {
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
  // 今のゲームの開始設定（たねコードと「Vの設定を少し変える」に使う。読み込んだゲームでは保存から読む）。
  let currentSetup = null;
  let seedMemo = { game: null, value: null };
  // 確認カードの人生は、カードを閉じて始まるまで保存しない（CHARACTER D8、UI D2。「少し変える」で捨てられる）。
  let startPending = false;
  // 人生の位置（UI12・UI13）の重ねの画面。開いても閉じても停止の理由を変えない（CHARACTER D11、仕様5.8）。
  let lifeposOverlay = null;
  // 夢の画面（UI10。観察に重ねる）。開くだけでは止めない（DREAM D5）。演出の帯と、どこまで見せたか（保存しない。D15）。
  let dreamOverlay = null;
  let dreamBand = null;
  let presentationAfter = null;
  let visible = true;
  let lastFrame = null;
  let dirty = false;
  let saving = { pending: null, queued: false };
  // 比較の元の要約（ERA D13。置き場の1件）。タイトルへ戻るときと、比較の元を置いたときに読み直す。
  let compareInfo = null;
  let compareMemo = { key: null, model: null };
  const futureFrom = paramValue(params, 'era', 'futureFrom');
  const startYears = Array.isArray(paramValue(params, 'person', 'start.years')) ? paramValue(params, 'person', 'start.years') : [];
  // 見せたいキャラの候補表と言い換えの組（EXPRESSION D13。ゲームを作る前にも読める）。
  const styleTable = (() => {
    try {
      return api.setupView('expression.styles', { params });
    } catch {
      return null;
    }
  })();
  const styleAliases = aliasPairs(styleTable);
  // 表現の出来事の反応（架空のコメント）。記録の id ごとに一度だけ読む（表示用の乱数で決まり、読み直しても同じ）。
  let reactions = new Map();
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
    reactions = new Map();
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
    currentSetup = null;
    startPending = false;
    lifeposOverlay = null;
    dreamOverlay = null;
    dreamBand = null;
    presentationAfter = null;
  }

  // 今のゲームの開始設定。新しく始めた人生は手元の写し、読み込んだ人生は保存の写しから読む。
  function setupOfGame() {
    if (currentSetup) return currentSetup;
    if (!game) return null;
    try {
      currentSetup = JSON.parse(game.save()).state.setup;
    } catch {
      currentSetup = null;
    }
    return currentSetup;
  }

  // 今のゲームのたねコード { code, notice }（CHARACTER D7）。作れなければ null。
  function seedCodeOfGame() {
    if (!game) return null;
    if (seedMemo.game === game) return seedMemo.value;
    let value = null;
    try {
      const setup = setupOfGame();
      value = setup ? api.encodeSetupSeed({ params, setup }) : null;
    } catch {
      value = null;
    }
    seedMemo = { game, value };
    return value;
  }

  function errorState() {
    return Boolean(game && (game.error || (session && session.displayState() === 'ERROR')));
  }

  // ---------------- 観察の読取りの写し ----------------

  function pageSize() {
    return ui.events.pageSize;
  }

  // 名義ごとのチャンネル（ERA D8）。チャンネルを持つ名義だけを作った順に。
  function channelsOf(personas) {
    return personas.filter((p) => p.channelId !== null).map((p) => ({ channelId: p.channelId, label: p.label, status: p.status, originName: p.originName }));
  }

  // 観察の週グラフと作品に出すチャンネル。選んでいなければ核の既定（今の名義のチャンネル。準備中なら最後に開いたチャンネル）。
  function loadChannelWeeks() {
    const w = view('weeks', obs.channelId ? { channelId: obs.channelId } : {});
    obs.weeks = w.rows;
    obs.weeksInfo = { channelId: w.channelId, label: w.label, openedDate: w.openedDate, closedDate: w.closedDate };
    obs.currentWeek = view('currentWeek', { channelId: w.channelId });
    graph = { range: current.graphRange, following: true, end: null, axis: null };
  }

  function freshObs() {
    obs = {
      header: view('header'),
      weeks: [],
      weeksInfo: null,
      currentWeek: null,
      channelId: null,
      personas: view('personas'),
      era: tryView('era.now'),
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
      // 重大な選択のおまかせ { on, since, decided }（OMAKASE D2、D6）。
      omakase: view('omakase'),
      version: 0,
    };
    obs.channels = channelsOf(obs.personas);
    loadChannelWeeks();
    for (const track of ['v', 'life']) {
      obs.events[track] = view('events', { track, limit: pageSize() }).slice();
      obs.eventsEnd[track] = obs.events[track].length < pageSize();
    }
    obs.works = { sort: 'recent', shown: ui.works.pageSize, items: [], total: 0 };
    obs.workOpen = null;
    obs.workDetail = null;
    loadWorks();
    loadStreams();
    loadDream();
    loadExpression();
    // 読み込んだ・始めた時点より前の演出は自動で出さない（夢の画面の履歴から見直せる。D15）。
    const shown = tryView('dream.presentations', {});
    presentationAfter = shown && shown.items.length ? shown.items[shown.items.length - 1].id : null;
    dreamBand = null;
  }

  // ---------------- キャラと印象（EXPRESSION D13） ----------------

  // 横の欄の「キャラと印象」のカードと、出来事の行の反応。
  function loadExpression() {
    obs.expression = has('expression.card') ? tryView('expression.card') : null;
    attachReactions();
  }

  // VTuberとしての出来事のうち、公開表現の公開の記録に反応を付ける（50件ずつ読む）。
  function attachReactions() {
    if (!obs || !has('expression.reactions')) return;
    const ids = missingReactionIds(obs.events.v, reactions);
    for (let i = 0; i < ids.length; i += 50) {
      const part = ids.slice(i, i + 50);
      const got = tryView('expression.reactions', { ids: part }) ?? {};
      for (const id of part) reactions.set(id, got[id] ?? null);
    }
    obs.events.v = withReactions(obs.events.v, reactions);
  }

  // ---------------- 夢（DREAM D5、D7、D15） ----------------

  // 横の欄の夢のカード、企画の関連カード、週グラフの夢の印。
  function loadDream() {
    obs.dream = has('dream.card') ? { card: tryView('dream.card'), projects: tryView('dream.projects', { limit: ui.dream.projectsShown }) } : null;
    obs.dreamMarks = dreamMarkers(tryView('dream.marks', {}));
  }

  // 新しく来た演出を帯にまとめる。
  function pollPresentations() {
    const r = tryView('dream.presentations', presentationAfter ? { afterId: presentationAfter } : {});
    if (!r || r.items.length === 0) return;
    presentationAfter = r.items[r.items.length - 1].id;
    dreamBand = mergeBand(dreamBand, r.items);
    announce(`夢に届きました: ${r.items.map((x) => x.title).join('、')}`);
  }

  function dreamScreenView() {
    return { card: tryView('dream.card'), catalog: tryView('dream.catalog'), overview: tryView('dream.overview') };
  }

  // 夢の操作を送る。断られたら理由の文を返し、通れば読取りを読み直して保存する（act は保存の目安を返す）。
  function dreamAct(op, args) {
    try {
      game.act(op, args);
    } catch (error) {
      if (errorState()) {
        goError(error && error.message ? error.message : String(error));
        return { ok: false, fatal: true };
      }
      return { ok: false, text: dreamRefusedText(error) };
    }
    dirty = true;
    refreshAfter([{ weekClosed: false, monthClosed: false, newEvents: 1, status: game.status }]);
    requestSave();
    return { ok: true };
  }

  function openDream({ pause = false } = {}) {
    if (!game || screen.name !== 'observe' || !has('dream.card')) return;
    if (pause && session && !session.activeReasons().includes('manual')) {
      session.setManual(true);
      announce('停止しました');
    }
    const view = dreamScreenView();
    const tab = pause || (view.card && view.card.state === 'unset') ? 'pick' : 'now';
    dreamOverlay = { tab, view, pick: normalizePick(view.catalog, { id: null }), message: null, version: 0 };
    announce('夢の画面を開きました');
  }

  // 夢の画面の操作。扱ったら true、扱わなければ undefined。
  function dreamAction(type, payload) {
    if (type === 'openDream' || type === 'thinkNextDream') {
      if (!dialog && !lifeposOverlay) openDream({ pause: type === 'thinkNextDream' });
      emit();
      return true;
    }
    if (!dreamOverlay) return undefined;
    const d = dreamOverlay;
    switch (type) {
      case 'closeDream':
        dreamOverlay = null;
        announce('夢の画面を閉じました');
        break;
      case 'dreamTab':
        if (!DREAM_TABS.some(([k]) => k === payload)) return true;
        dreamOverlay = { ...d, tab: payload, message: null };
        break;
      case 'dreamPick':
        dreamOverlay = { ...d, pick: normalizePick(d.view.catalog, { ...d.pick, ...(payload ?? {}) }), message: null };
        break;
      case 'dreamSet': {
        const args = setArgs(d.view.catalog, d.pick);
        if (!args) {
          dreamOverlay = { ...d, message: '夢を選んでください。' };
          break;
        }
        const r = dreamAct('dream.set', args);
        if (r.fatal) return true;
        dreamOverlay = r.ok
          ? { ...d, view: dreamScreenView(), tab: 'now', message: '夢を決めました。', version: d.version + 1 }
          : { ...d, message: r.text };
        if (r.ok) announce('夢を決めました');
        break;
      }
      case 'dreamOp': {
        if (!dreamOps(d.view.card).some((o) => o.op === payload)) return true;
        const r = dreamAct(payload, {});
        if (r.fatal) return true;
        dreamOverlay = r.ok ? { ...d, view: dreamScreenView(), message: '変えました。', version: d.version + 1 } : { ...d, message: r.text };
        break;
      }
      default:
        return undefined;
    }
    emit();
    return true;
  }

  // ---------------- 作品と配信（UI D6） ----------------

  // 作品カードを並びの順に、見せる数だけ読む（読取りの上限は1回50件）。
  function loadWorks() {
    if (!has('activity.works')) return;
    const w = obs.works;
    const items = [];
    let total = 0;
    for (let offset = 0; offset < w.shown; offset += 50) {
      const r = view('activity.works', { sort: w.sort, limit: Math.min(50, w.shown - offset), offset, channelId: obs.weeksInfo.channelId });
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
    const before = obs.header;
    obs.header = view('header');
    // 名義が替わった（後継の名義ができた、デビューしてチャンネルが開いた）ら、名義の一覧と年代の読取りを読み直し、
    // チャンネルを選んでいなければ今の名義のチャンネルへ移る（ERA D8）。
    if (obs.header.personaCount !== before.personaCount || obs.header.persona.channelId !== before.persona.channelId || obs.header.persona.status !== before.persona.status) {
      obs.personas = view('personas');
      obs.channels = channelsOf(obs.personas);
      obs.era = tryView('era.now');
      if (obs.channelId === null && view('weeks').channelId !== obs.weeksInfo.channelId) {
        loadChannelWeeks();
        weekClosed = true;
      }
    }
    obs.currentWeek = view('currentWeek', { channelId: obs.weeksInfo.channelId });
    if (weekClosed || results.some((r) => r.status !== 'RUNNING')) {
      const last = obs.weeks.length ? obs.weeks[obs.weeks.length - 1].weekIndex : 0;
      const fresh = view('weeks', { channelId: obs.weeksInfo.channelId, fromIndex: last + 1 });
      if (fresh.rows.length) obs.weeks = obs.weeks.concat(fresh.rows);
      obs.skills = view('skills');
      obs.load = tryView('activity.load');
      obs.lifeStatus = tryView('life.status');
      obs.skillNotes = tryView('activity.skillNotes');
      obs.weeksInfo = { ...obs.weeksInfo, closedDate: fresh.closedDate };
    }
    if (monthClosed || newEvents > 0) obs.era = tryView('era.now');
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
        // おまかせが決めた選択は読み上げで知らせる。観察は止めない（OMAKASE D6）。
        for (const e of added.slice().reverse()) if (e.decidedBy === 'omakase') announce(`${OMAKASE.decided}: ${e.text}`);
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
    if (weekClosed || monthClosed || newEvents > 0) {
      loadDream();
      pollPresentations();
    }
    if (monthClosed || newEvents > 0) loadExpression();
    if (newEvents > 0) obs.omakase = view('omakase');
    obs.version += 1;
  }

  // 重大な選択のおまかせの入り切り（OMAKASE D2）。核の操作で変え、操作の列に残る。停止の理由は変えない。
  // 来ている選択待ちは決めず、対話の注記（pending.omakaseNote）だけを読み直す。
  function toggleOmakase() {
    if (!game || !obs) return;
    const on = !obs.omakase.on;
    try {
      game.act('core.omakase', { on });
    } catch (error) {
      if (errorState()) {
        goError(error && error.message ? error.message : String(error));
        return;
      }
      notice = { kind: 'info', text: OMAKASE.failed };
      return;
    }
    obs.omakase = view('omakase');
    obs.version += 1;
    if (screen.choice && game.status === 'CHOICE') screen = { ...screen, choice: { ...screen.choice, pending: view('pending') } };
    dirty = true;
    announce(on ? OMAKASE.turnedOn : OMAKASE.turnedOff);
    requestSave();
  }

  function loadOlderEvents(track) {
    if (!obs || !['v', 'life'].includes(track) || obs.eventsEnd[track]) return;
    const list = obs.events[track];
    const oldest = list[list.length - 1];
    const more = oldest ? view('events', { track, beforeId: oldest.id, limit: pageSize() }) : [];
    obs.events[track] = list.concat(more);
    obs.eventsEnd[track] = more.length < pageSize();
    if (track === 'v') attachReactions();
    obs.version += 1;
  }

  // ---------------- 保存 ----------------

  function idleSave() {
    return saving.pending ?? Promise.resolve();
  }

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
    compareInfo = await store.peekCompareBase();
    setScreen({ name: 'title' });
    emit();
  }

  function goError(text) {
    dialog = null;
    setScreen({ name: 'error', errorText: text ?? (session ? session.errorText : null) });
    announce('問題が起きたため、観察を止めました');
    emit();
  }

  // 確認カード。たねコードから始めたときは自動で閉じず（held）、読込みの知らせを添える（CHARACTER D8）。
  // adjustable: 止めた後に「Vの設定を少し変える」を出すか（QS1 とたねの人生。別年代の人生は開始年を保てないので出さない）。
  function goCard({ held = false, notices = [], adjustable = false } = {}) {
    session.setManual(true);
    startPending = true;
    setScreen({ name: 'card', card: described ? described.card : null, traits: described ? described.traits ?? [] : [], world: described ? described.world ?? null : null, held, elapsed: 0, notices: [...notices], adjustable });
  }

  // 確認カードを閉じて人生を始める（自動で閉じるか「このまま始める」）。ここで初めて保存する。
  function startFromCard() {
    goDigest();
    if (startPending) {
      startPending = false;
      requestSave();
    }
  }

  // ---------------- 開始前のVの設定（CHARACTER D5〜D8） ----------------

  function newQuickSetup() {
    const seeds = api.seedsFromMaster(random() >>> 0);
    return api.quickStart({ params, seeds });
  }

  function refusedText(error) {
    if (error && Array.isArray(error.errors) && error.errors.length) return error.errors.map((e) => e.text).join(' ');
    return error && error.message ? error.message : String(error);
  }

  // 設定の画面を開く（今のゲームは捨てる）。history・locks などは画面の状態に持つだけで保存しない。
  function goSetup(setup, keep = {}) {
    detachGame();
    dialog = null;
    const shown = api.describeSetup({ params, setup });
    const next = buildSetupScreen({ api, params, setup, described: shown, ...keep });
    // 設定の画面の中の操作では画面を作り直さず（同じ seq）、押した場所にフォーカスを残す（キーボードの操作。UI D13）。
    if (screen.name === 'setup') screen = { ...next, seq: screen.seq };
    else setScreen(next);
  }

  function keepOf(s, extra = {}) {
    return { locks: s.locks, history: s.history, detailsOpen: s.detailsOpen, profileOpen: s.profileOpen, ...extra };
  }

  // 新しい開始設定にする（今のものを履歴に足す）。
  // refused は断られたときに画面に残すもの（自由入力の欄と書いた文字。キーボードで直せるように）。
  function changeSetup(make, refused = {}, done = {}) {
    const s = screen;
    let next;
    try {
      next = make(s.setup);
    } catch (error) {
      if (error && error.name === 'RefusedError') {
        screen = { ...s, message: refusedText(error), ...refused };
        return;
      }
      throw error;
    }
    goSetup(next, keepOf(s, { history: pushHistory(s.history, s.setup, ui.setup.historySize), ...done }));
  }

  // 設定の画面から始める。誤りがあれば始めず、確かめることがあれば聞く。確認カードは出さずダイジェストへ（CHARACTER D8）。
  async function startFromSetup(setup, { confirmed = false } = {}) {
    const s = screen;
    const check = api.checkSetup({ params, setup });
    if (check.errors.length) {
      screen = { ...s, message: check.errors.map((e) => e.text).join(' ') };
      emit();
      return;
    }
    if (check.confirms.length && !confirmed) {
      dialog = { kind: 'setupConfirm', confirm: check.confirms[0], setup };
      emit();
      return;
    }
    const vc = setup.provenance.vChoices;
    const choices = { entry: s.detailsOpen ? 'QS3' : 'QS2', roll: vc.roll, fixed: vc.fixed, worldFixed: vc.fixed.filter((f) => f.key.startsWith('world.')) };
    let started;
    let g;
    try {
      started = api.quickStart({ params, seeds: setup.seeds, choices });
      described = api.describeSetup({ params, setup: started });
      g = api.startRun({ params, setup: started });
    } catch (error) {
      screen = { ...s, message: refusedText(error) };
      emit();
      return;
    }
    const keep = described;
    attachGame(g);
    described = keep;
    currentSetup = started;
    dialog = null;
    goDigest();
    emit();
    await requestSave();
  }

  // 「たねコードから始める」で読み込む。読めたら確認カードを自動で閉じずに出す（CHARACTER D8）。
  async function startFromSeed(code) {
    const r = api.decodeSetupSeed({ params, code, nameStatus });
    if (!r.ok) {
      screen = { ...screen, message: SEED_REASON[r.reason] ?? SEED_REASON.unreadable, code };
      emit();
      return;
    }
    let g;
    try {
      described = api.describeSetup({ params, setup: r.setup });
      g = api.startRun({ params, setup: r.setup });
    } catch (error) {
      screen = { ...screen, message: refusedText(error), code };
      emit();
      return;
    }
    const keep = described;
    attachGame(g);
    described = keep;
    currentSetup = r.setup;
    goCard({ held: true, notices: r.notices, adjustable: true });
    emit();
  }

  function setupItem(key) {
    return [...screen.main, ...screen.details].find((i) => i.key === key) ?? null;
  }

  async function setupAction(type, payload) {
    const s = screen;
    switch (type) {
      case 'setupPick':
        if (payload && setupItem(payload.key)) changeSetup((setup) => api.pickSetupItem({ params, setup, key: payload.key, id: payload.id }));
        break;
      case 'setupNext': {
        const item = payload ? setupItem(payload.key) : null;
        const id = item ? nextCandidate(item) : null;
        if (id !== null) changeSetup((setup) => api.pickSetupItem({ params, setup, key: item.key, id }));
        break;
      }
      case 'setupFree':
        if (payload && setupItem(payload.key)) changeSetup((setup) => api.pickSetupItem({ params, setup, key: payload.key, text: payload.text }), { freeKey: payload.key, freeDraft: payload.text }, { focusKey: `pick-${payload.key}` });
        break;
      case 'setupBlank':
        if (payload && setupItem(payload.key) && setupItem(payload.key).blank) changeSetup((setup) => api.pickSetupItem({ params, setup, key: payload.key, blank: true }));
        break;
      case 'toggleLock': {
        if (!s.groups.some((g) => g.id === payload)) break;
        const locks = s.locks.includes(payload) ? s.locks.filter((l) => l !== payload) : [...s.locks, payload];
        goSetup(s.setup, keepOf(s, { locks }));
        break;
      }
      case 'reroll':
        if (!s.allLocked) changeSetup((setup) => api.rerollSetup({ params, setup, locks: s.locks }));
        break;
      case 'undo':
        if (s.history.length) goSetup(s.history[s.history.length - 1], keepOf(s, { history: s.history.slice(0, -1) }));
        break;
      case 'toggleDetails':
        screen = { ...s, detailsOpen: !s.detailsOpen };
        break;
      case 'toggleSetupProfile':
        screen = { ...s, profileOpen: !s.profileOpen };
        break;
      case 'toggleSetupRadar':
        screen = { ...s, radarOpen: !s.radarOpen };
        break;
      case 'showSeed':
        screen = { ...s, seedCode: api.encodeSetupSeed({ params, setup: s.setup }) };
        break;
      case 'startSetup':
        await startFromSetup(s.setup);
        return;
      case 'backToTitle':
        await goTitle();
        return;
      default:
        return;
    }
    emit();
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

  // 結果の全期間の週グラフのチャンネル（名義ごと。登録者を合算しない。ERA D8）。
  function resultChannel(channelId) {
    const w = view('weeks', channelId ? { channelId } : {});
    return { channelId: w.channelId, label: w.label, weeks: w.rows, closedDate: w.closedDate };
  }

  // 結果の共有の文とファイルの名前（CONTENT D8、UI D18）。自由入力の名前は、最初の名義の名前を利用者が書いたとき。
  function shareOfGame() {
    if (!game || game.status !== 'RESULT') return null;
    try {
      const life = readLife(game, { topWorks: ui.share.works });
      const setup = setupOfGame();
      const rs = setup ? setup.runSetup : null;
      const freeNames = rs && rs.persona && rs.persona.nameId === null ? [rs.persona.label] : [];
      const text = buildShareText({ life, summary: screen.summary, epilogue: screen.epilogue, seedCode: seedCodeOfGame(), freeNames, maxChars: ui.share.maxChars, works: ui.share.works });
      return { text, fileName: shareFileName(view('header').persona.label) };
    } catch {
      return null;
    }
  }

  // 「前の人生と比べる」を出すか: 今の人生が別年代の人生で、比較の元がその元の人生のとき（ERA D13）。
  function compareAvailable(meta) {
    const link = meta ? meta.link : null;
    return Boolean(link && link.kind === 'alternate_era' && compareInfo && compareInfo.runId === link.baseRunId);
  }

  function goResult() {
    dialog = null;
    const summary = view('summary');
    const meta = view('meta');
    setScreen({
      name: 'result',
      workCards: resultWorks(summary),
      summary,
      header: view('header'),
      epilogue: view('epilogue'),
      meta,
      channels: channelsOf(view('personas')),
      channel: resultChannel(null),
      markers: view('events', {}).filter(isMarkerEvent).map(toMarker).reverse().concat(dreamMarkers(tryView('dream.marks', {}))),
      skills: view('skills'),
      skillNotes: tryView('activity.skillNotes'),
      // 最後の名義の「キャラと印象」のカード（EXPRESSION D13）。
      expressionCard: tryView('expression.card'),
      compare: compareAvailable(meta),
      alternateYears: startYears.filter((y) => y !== meta.startYear),
    });
    announce('結果');
  }

  // 結果の全期間の週グラフの形（追従なし）。
  function resultGraphModel() {
    if (screen.name !== 'result') return null;
    const c = screen.channel;
    return buildGraphModel({
      weeks: c.weeks,
      markers: screen.markers,
      range: 'all',
      closedDate: c.closedDate,
      niceSteps: ui.graph.niceSteps,
      firstIndex: c.weeks.length ? c.weeks[0].weekIndex : 1,
      futureFrom,
    });
  }

  // ---------------- 別年代の人生と比較（ERA D10、D12、D13） ----------------

  // 結果の状態のゲームから、開始年だけを変えた別年代の人生を始める。元の人生の結果の保存を比較の元に置く（前の比較の元は置き換える）。
  async function startAnotherEra(startYear) {
    if (!game || game.status !== 'RESULT' || !Number.isInteger(startYear)) return;
    let setup;
    try {
      setup = game.alternateEraSetup({ startYear });
    } catch {
      dialog = null;
      notice = { kind: 'info', text: ANOTHER_ERA_FAILED };
      emit();
      return;
    }
    const kept = await store.setCompareBase(game);
    compareInfo = await store.peekCompareBase();
    dialog = null;
    let g;
    let next;
    try {
      next = api.describeSetup({ params, setup });
      g = api.startRun({ params, setup });
    } catch (error) {
      detachGame();
      setScreen({ name: 'error', errorText: error && error.message ? error.message : String(error), startFailed: true });
      emit();
      return;
    }
    attachGame(g);
    described = next;
    currentSetup = setup;
    notice = kept.ok ? null : { kind: 'info', text: COMPARE_BASE_FAILED };
    goCard();
    announce(`同じ人を${startYear}年に置きます`);
    emit();
  }

  // 比較の元を読み込み、2つの人生の写しで比較の画面を開く。別の版の保存なら比べない（AT40（一部））。
  async function openCompare() {
    if (!game || !compareAvailable(view('meta'))) return;
    const text = await store.compareBaseText();
    const r = text === null ? { ok: false, reason: 'none' } : api.loadGame({ params, text });
    if (!r.ok) {
      notice = { kind: 'info', text: r.reason === 'other_version' ? COMPARE_OTHER_VERSION : COMPARE_UNREADABLE };
      emit();
      return;
    }
    const base = readLife(r.game, { topWorks: ui.compare.topWorks });
    const alt = readLife(game, { topWorks: ui.compare.topWorks });
    if (!canCompare(base, alt)) {
      notice = { kind: 'info', text: COMPARE_UNREADABLE };
      emit();
      return;
    }
    const first = (life) => (life.channels.length ? life.channels[0].channelId : null);
    setScreen({ name: 'compare', base, alt, channel: { base: first(base), alt: first(alt) }, shown: 'alt' });
    announce('前の人生と比べる');
    emit();
  }

  // 比較の画面の形（チャンネルを選び直したときだけ作り直す）。
  function compareModel() {
    if (screen.name !== 'compare') return null;
    const key = `${screen.seq}|${screen.channel.base}|${screen.channel.alt}`;
    if (compareMemo.key !== key) {
      compareMemo = { key, model: buildCompare({ base: screen.base, alt: screen.alt, channel: screen.channel, futureFrom, niceSteps: ui.graph.niceSteps }) };
    }
    return compareMemo.model;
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
    // 転換期の選択では「夢を見直す（任意）」を畳んで置く。既定は「変えない」（DREAM D5）。
    const rv = tryView('dream.review');
    const review = rv && rv.offered ? { view: rv, open: false, selected: 'keep', catalog: null, pick: { id: null, role: null, song: null }, message: null } : null;
    // 転換期の選択では「キャラの続け方を見直す（任意）」も畳んで置く。勧めているときは開いておく（EXPRESSION D10）。
    const styleReview = initialStyleReview(tryView('expression.review'));
    screen = { ...screen, choice: { pending, supportCard, review, styleReview, selected: null, armed: false, armedMs: 0, collapsed: false } };
    announce(`選択が来ました: ${pending.title}`);
  }

  // ---------------- 始め方 ----------------

  async function startNew() {
    dialog = null;
    let g;
    let startedSetup = null;
    try {
      const master = random() >>> 0;
      const seeds = api.seedsFromMaster(master);
      const setup = api.quickStart({ params, seeds });
      described = api.describeSetup({ params, setup });
      g = api.startRun({ params, setup });
      startedSetup = setup;
    } catch (error) {
      detachGame();
      setScreen({ name: 'error', errorText: error && error.message ? error.message : String(error), startFailed: true });
      emit();
      return;
    }
    const keep = described;
    attachGame(g);
    described = keep;
    currentSetup = startedSetup;
    goCard({ adjustable: true });
    emit();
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
    // キャラの見直しの形を先に確かめる（夢の操作を送る前に、足りない選びを知らせる）。
    const styleArgs = styleReviewArgs(c.styleReview);
    if (styleArgs && styleArgs.error) {
      screen = { ...screen, choice: { ...c, styleReview: { ...c.styleReview, open: true, message: styleArgs.error } } };
      return;
    }
    // 夢の見直しを選んでいれば、答える前に夢の操作を送る。断られたら答えずに理由を出す。
    const rv = c.review;
    if (rv && rv.selected !== 'keep') {
      const opt = rv.view.options.find((o) => o.id === rv.selected);
      const args = opt && opt.op === 'dream.set' ? setArgs(rv.catalog, rv.pick) : {};
      if (!opt || !args) {
        screen = { ...screen, choice: { ...c, review: { ...rv, open: true, message: '見直す夢を選んでください。' } } };
        return;
      }
      const r = dreamAct(opt.op, args);
      if (r.fatal) return;
      if (!r.ok) {
        screen = { ...screen, choice: { ...c, review: { ...rv, open: true, message: r.text } } };
        return;
      }
    }
    // 夢の操作の後、答える前にキャラの見直しの操作を送る（EXPRESSION D10。反映は次の月初）。
    if (styleArgs) {
      try {
        game.act('expression.style.review', styleArgs);
      } catch (error) {
        if (errorState()) {
          goError(error && error.message ? error.message : String(error));
          return;
        }
        const text = STYLE_REFUSED[error && error.code] ?? '見直しを送れませんでした。';
        screen = { ...screen, choice: { ...c, styleReview: { ...c.styleReview, open: true, message: text } } };
        return;
      }
    }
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
            startFromCard();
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
    // 演出の帯は約3秒で消える。重大選択の対話が出ている間は待ち、閉じた後に出す（D15）。
    if (dreamBand && !(screen.choice && !screen.choice.collapsed)) {
      dreamBand = { ...dreamBand, elapsed: dreamBand.elapsed + elapsed };
      if (dreamBand.elapsed >= ui.dream.presentationMs) {
        dreamBand = null;
        changed = true;
      }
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
    if (dialog && dialog.kind === 'anotherEra') return ['selectYear', 'cancelDialog'].concat(dialog.selected ? ['confirmDialog'] : []);
    if (dialog && dialog.kind === 'setupConfirm') return ['chooseConfirm', 'cancelDialog'];
    if (dialog && dialog.kind === 'share') return ['copyShare', 'saveShare', 'shareStatus', 'cancelDialog'];
    if (!dialog && dreamOverlay) {
      return ['closeDream', 'dreamTab', 'dreamPick', 'dreamSet'].concat(dreamOps(dreamOverlay.view.card).length ? ['dreamOp'] : []);
    }
    if (!dialog && lifeposOverlay) {
      if (lifeposOverlay.confirmUrl) return ['confirmOpenUrl', 'cancelOpenUrl'];
      return ['closeLifePosition', lifeposOverlay.page === 'main' ? 'lifeposSources' : 'lifeposBack'].concat(lifeposOverlay.page === 'sources' ? ['askOpenUrl'] : []);
    }
    if (dialog) return ['confirmDialog', 'cancelDialog'].concat(dialog.kind === 'confirmNew' ? ['exportSave'] : []);
    const list = [];
    switch (screen.name) {
      case 'title':
        list.push('born', 'pickStart', 'seedStart');
        if (titleInfo) list.push('continue', 'exportSave');
        list.push('importFile', 'openSettings');
        break;
      case 'card':
        // 止めたときだけ「Vの設定を少し変える」と「このまま始める」（AT92）。ランダム変更はここにない。
        if (screen.held) list.push('startAsIs', ...(screen.adjustable ? ['adjust'] : []));
        else list.push('hold');
        break;
      case 'setup':
        list.push(...setupActions(screen), 'toggleSetupRadar');
        break;
      case 'seed':
        list.push('seedSubmit', 'backToTitle');
        break;
      case 'digest':
        list.push('next', screen.held ? 'start' : 'skip', 'toggleRadar');
        break;
      case 'observe':
        if (screen.choice && !screen.choice.collapsed) {
          if (screen.choice.armed) list.push('selectOption');
          if (screen.choice.armed && screen.choice.selected) list.push('confirmChoice');
          list.push('collapseChoice');
          if (screen.choice.review) list.push('reviewToggle', 'reviewSelect', 'reviewPick');
          if (screen.choice.styleReview) list.push('styleReviewToggle', 'styleReviewSelect', 'styleReviewPick');
        } else {
          if (screen.choice) list.push('expandChoice');
          list.push('togglePause', 'setSpeed', 'toggleOmakase', 'graphRange', 'graphScroll', 'askEnd', 'toggleProfile', 'loadOlderEvents', 'worksSort', 'openWork', 'exportSave', 'openSettings');
          if (obs && obs.expression) list.push('toggleExpression');
          if (obs && obs.works.items.length < obs.works.total) list.push('worksMore');
          if (obs && obs.workOpen) list.push('closeWork');
          if (!graph.following) list.push('graphLatest');
          if (obs && obs.channels.length > 1) list.push('graphChannel');
          if (current.lifePosition) list.push('openLifePosition');
          if (obs && obs.dream) list.push('openDream');
          if (obs && obs.dream && obs.dream.card && obs.dream.card.showNext) list.push('thinkNextDream');
          if (dreamBand) list.push('dismissBand');
        }
        break;
      case 'epilogue':
        list.push('next', screen.held ? 'toResult' : 'hold', 'skip');
        break;
      case 'result':
        list.push('nextLife');
        if (screen.alternateYears.length) list.push('anotherEra');
        if (screen.compare) list.push('compare');
        if (screen.channels.length > 1) list.push('resultChannel');
        if (current.lifePosition) list.push('openLifePosition');
        list.push('share', 'exportSave', 'toTitle');
        break;
      case 'compare':
        list.push('compareShow', 'backToResult', 'toTitle');
        if (SIDES.some((side) => screen[side].channels.length > 1)) list.push('compareChannel');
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

  // 人生の位置の操作。扱ったら true（URL を開く確認では開く URL）、扱わなければ undefined。
  function lifeposAction(type, payload) {
    if (type === 'openLifePosition') {
      if (!game || !current.lifePosition || !['observe', 'result'].includes(screen.name)) return true;
      lifeposOverlay = { view: buildLifePosition({ api, game, data: lifepos }), page: 'main', confirmUrl: null };
      announce('人生の位置を開きました');
      emit();
      return true;
    }
    if (!lifeposOverlay) return undefined;
    switch (type) {
      case 'closeLifePosition':
        lifeposOverlay = null;
        break;
      case 'lifeposSources':
        lifeposOverlay = { ...lifeposOverlay, page: 'sources' };
        break;
      case 'lifeposBack':
        lifeposOverlay = { ...lifeposOverlay, page: 'main' };
        break;
      case 'askOpenUrl': {
        const allowed = lifeposOverlay.view.sources.sources.map((x) => x.url);
        const url = openableUrl(payload, allowed);
        if (url) lifeposOverlay = { ...lifeposOverlay, confirmUrl: url };
        break;
      }
      case 'confirmOpenUrl': {
        const url = lifeposOverlay.confirmUrl;
        lifeposOverlay = { ...lifeposOverlay, confirmUrl: null };
        emit();
        return url ?? true;
      }
      case 'cancelOpenUrl':
        lifeposOverlay = { ...lifeposOverlay, confirmUrl: null };
        break;
      default:
        return undefined;
    }
    emit();
    return true;
  }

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
      if (!current.lifePosition) lifeposOverlay = null;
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
      } else if (type === 'selectYear' && dialog.kind === 'anotherEra') {
        if (dialog.years.includes(payload)) {
          dialog = { ...dialog, selected: payload };
          emit();
        }
      } else if (dialog.kind === 'share' && type === 'copyShare') {
        return dialog.text;
      } else if (dialog.kind === 'share' && type === 'saveShare') {
        return { name: dialog.fileName, text: dialog.text };
      } else if (dialog.kind === 'share' && type === 'shareStatus' && Object.hasOwn(SHARE_STATUS, payload)) {
        dialog = { ...dialog, message: SHARE_STATUS[payload] };
        emit();
      } else if (type === 'chooseConfirm' && dialog.kind === 'setupConfirm') {
        // 前の肩書きの空欄（AT133）: 自動の候補を入れるか、空欄のまま始める。
        const d = dialog;
        dialog = null;
        if (payload === 'auto') {
          const auto = api.quickStart({ params, seeds: d.setup.seeds, choices: withoutBlankFormer(d.setup) });
          goSetup(auto, keepOf(screen, { history: pushHistory(screen.history, d.setup, ui.setup.historySize) }));
          await startFromSetup(auto);
        } else if (payload === 'blank') await startFromSetup(d.setup, { confirmed: true });
        else emit();
      } else if (type === 'confirmDialog') {
        if (dialog.kind === 'anotherEra') {
          if (dialog.selected !== null) await startAnotherEra(dialog.selected);
        } else if (dialog.kind === 'confirmNew' && dialog.target === 'setup') {
          goSetup(newQuickSetup());
          emit();
        } else if (dialog.kind === 'confirmNew' && dialog.target === 'seed') {
          dialog = null;
          setScreen({ name: 'seed', message: null, code: '' });
          emit();
        } else if (dialog.kind === 'confirmNew') await startNew();
        else if (dialog.kind === 'confirmReplace') await adoptImported(dialog.game);
        else if (dialog.kind === 'confirmEnd') {
          confirmEnd();
          emit();
        }
      } else if (type === 'exportSave') return exportData();
      return undefined;
    }
    if (screen.name === 'observe' && dreamAction(type, payload) !== undefined) return undefined;
    const handled = lifeposAction(type, payload);
    if (handled !== undefined) return handled === true ? undefined : handled;
    switch (screen.name) {
      case 'title':
        if (type === 'born') {
          if (titleInfo) {
            dialog = { kind: 'confirmNew', info: titleInfo };
            emit();
          } else await startNew();
        } else if (type === 'pickStart' || type === 'seedStart') {
          // 保存があるときは、「生まれる」と同じく前の人生が消えることを確かめる（CHARACTER D8、UI D1）。
          const target = type === 'pickStart' ? 'setup' : 'seed';
          if (titleInfo) dialog = { kind: 'confirmNew', info: titleInfo, target };
          else if (target === 'setup') goSetup(newQuickSetup());
          else setScreen({ name: 'seed', message: null, code: '' });
          emit();
        } else if (type === 'continue' && titleInfo) await continueSaved();
        else if (type === 'importText') await importText(payload.text, payload.size);
        else if (type === 'exportSave') return exportData();
        break;
      case 'card':
        if (type === 'hold' && !screen.held) {
          screen = { ...screen, held: true };
          emit();
        } else if (type === 'startAsIs' && screen.held) {
          startFromCard();
          emit();
          await idleSave();
        } else if (type === 'adjust' && screen.held && screen.adjustable) {
          // 作ったゲームを捨て、同じシードで設定の画面へ（人物は変わらない）。
          const setup = setupOfGame();
          if (setup) {
            goSetup(setup);
            emit();
          }
        }
        break;
      case 'setup':
        await setupAction(type, payload);
        break;
      case 'seed':
        if (type === 'seedSubmit') await startFromSeed(typeof payload === 'string' ? payload : '');
        else if (type === 'backToTitle') await goTitle();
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
        } else if (type === 'anotherEra' && screen.alternateYears.length) {
          const meta = view('meta');
          dialog = { kind: 'anotherEra', years: screen.alternateYears.slice(), fromYear: meta.startYear, selected: null, replacesBase: Boolean(compareInfo && compareInfo.runId !== meta.runId) };
          emit();
        } else if (type === 'share') {
          const share = shareOfGame();
          if (share) {
            dialog = { kind: 'share', ...share, message: null };
            emit();
          }
        } else if (type === 'compare' && screen.compare) await openCompare();
        else if (type === 'resultChannel' && screen.channels.some((c) => c.channelId === payload)) {
          screen = { ...screen, channel: resultChannel(payload) };
          emit();
        } else if (type === 'toTitle') await goTitle();
        else if (type === 'exportSave') return exportData();
        break;
      case 'compare':
        if (type === 'compareChannel' && payload && SIDES.includes(payload.side) && screen[payload.side].channels.some((c) => c.channelId === payload.channelId)) {
          screen = { ...screen, channel: { ...screen.channel, [payload.side]: payload.channelId } };
          emit();
        } else if (type === 'compareShow' && SIDES.includes(payload)) {
          screen = { ...screen, shown: payload };
          emit();
        } else if (type === 'backToResult') {
          goResult();
          emit();
        } else if (type === 'toTitle') await goTitle();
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
      else if (c.review && type === 'reviewToggle') screen = { ...screen, choice: { ...c, review: { ...c.review, open: !c.review.open } } };
      else if (c.review && type === 'reviewSelect' && c.review.view.options.some((o) => o.id === payload)) {
        const catalog = payload === 'set' ? c.review.catalog ?? tryView('dream.catalog') : c.review.catalog;
        screen = { ...screen, choice: { ...c, review: { ...c.review, selected: payload, catalog, message: null } } };
      } else if (c.review && type === 'reviewPick') {
        screen = { ...screen, choice: { ...c, review: { ...c.review, pick: normalizePick(c.review.catalog, { ...c.review.pick, ...(payload ?? {}) }), message: null } } };
      } else if (c.styleReview && type === 'styleReviewToggle') {
        screen = { ...screen, choice: { ...c, styleReview: { ...c.styleReview, open: !c.styleReview.open } } };
      } else if (c.styleReview && type === 'styleReviewSelect' && c.styleReview.view.modes.some((m) => m.id === payload)) {
        screen = { ...screen, choice: { ...c, styleReview: { ...c.styleReview, selected: payload, message: null } } };
      } else if (c.styleReview && type === 'styleReviewPick') {
        const ids = new Set(c.styleReview.view.candidates.map((x) => x.id));
        const p = payload ?? {};
        const primary = Object.hasOwn(p, 'primary') ? (ids.has(p.primary) ? p.primary : null) : c.styleReview.primary;
        let secondary = Object.hasOwn(p, 'secondary') ? (ids.has(p.secondary) ? p.secondary : null) : c.styleReview.secondary;
        if (secondary === primary) secondary = null;
        screen = { ...screen, choice: { ...c, styleReview: { ...c.styleReview, primary, secondary, message: null } } };
      } else return;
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
      case 'toggleOmakase':
        toggleOmakase();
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
      case 'toggleExpression':
        screen = { ...screen, expressionOpen: !screen.expressionOpen };
        break;
      case 'loadOlderEvents':
        loadOlderEvents(payload);
        break;
      case 'dismissBanner':
        screen = { ...screen, banner: null };
        break;
      case 'dismissBand':
        dreamBand = null;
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
      case 'graphChannel':
        if (!obs || !obs.channels.some((c) => c.channelId === payload)) return;
        obs.channelId = payload === view('weeks').channelId ? null : payload;
        loadChannelWeeks();
        obs.works = { ...obs.works, shown: ui.works.pageSize };
        obs.workOpen = null;
        obs.workDetail = null;
        loadWorks();
        obs.version += 1;
        break;
      default:
        return;
    }
    emit();
  }

  function firstWeekIndex() {
    if (obs.weeks.length) return obs.weeks[0].weekIndex;
    return obs.currentWeek ? obs.currentWeek.weekIndex : 1;
  }

  // 過去へ（負）・新しい方へ（正）週の数だけ動かす。最後の週まで戻れば追従に戻る。停止の理由は変えない（AT24）。
  function scrollGraph(delta) {
    if (!obs || !Number.isInteger(delta) || delta === 0) return;
    const lastIndex = lastIndexOf(obs.weeks, obs.currentWeek);
    if (graph.range === 'all') return;
    const first = firstWeekIndex();
    const span = spanFor(graph.range, lastIndex, first);
    const base = graph.following || graph.end === null ? lastIndex : graph.end;
    const next = base + delta;
    if (next >= lastIndex) graph = { ...graph, following: true, end: null, axis: null };
    else graph = { ...graph, following: false, end: Math.max(Math.min(lastIndex, first + span - 1), next), axis: null };
  }

  // 観察の画面の週グラフの形。目盛りの上端を覚えて、追従中は下げない（UI D4）。
  function graphModel() {
    if (!obs) return null;
    const m = buildGraphModel({
      weeks: obs.weeks,
      current: obs.currentWeek,
      markers: obs.markers.concat(obs.dreamMarks ?? []),
      range: graph.range,
      following: graph.following,
      end: graph.end,
      axis: graph.axis,
      closedDate: obs.weeksInfo.closedDate,
      niceSteps: ui.graph.niceSteps,
      firstIndex: firstWeekIndex(),
      futureFrom,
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
    // 人生の位置の重ねの画面 { view, page, confirmUrl } か null。
    get lifePosition() {
      return lifeposOverlay;
    },
    // 夢の画面 { tab, view: { card, catalog, overview }, pick, message, version } か null。
    get dreamScreen() {
      return dreamOverlay;
    },
    // 演出の帯 { items, elapsed } か null。
    get dreamBand() {
      return dreamBand;
    },
    // 週の夢の印と出来事の印（観察の週グラフの週の説明）。
    markersAt(weekIndex) {
      if (!obs) return [];
      return obs.markers.concat(obs.dreamMarks ?? []).filter((m) => m.weekIndex === weekIndex);
    },
    get settings() {
      return current;
    },
    // 見せたいキャラの言い換えの組（[元の名前, 言い換えの名前]。EXPRESSION D13）。
    get styleAliases() {
      return styleAliases;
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
    resultGraphModel,
    compareModel,
    get futureFrom() {
      return futureFrom;
    },
    hasView: has,
    tryView,
    // 今の人生のたねコード（「この人について」と結果の画面。CHARACTER D7）。
    seedCode: seedCodeOfGame,
  };
}
