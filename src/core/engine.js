// 境界の進行（ARCHITECTURE D5、D6、D7）。startRun でゲームを作り、advance で次の境界まで進む。
// 領域の一覧は呼ぶ側が渡す（核は src/areas.js を import しない。D1）。

import { nextBoundary, nextMonthStart, weekIndex, ym } from './calendar.js';
import { canonicalJson, deepFreeze } from './hash.js';
import { loadParamSet } from './params.js';
import { buildRegistry } from './registry.js';
import { bindRng } from './rng.js';
import { END_REASONS, assertJson, assertToken, createState } from './state.js';
import { channelApi, personaApi, releaseApi, skillsApi } from './entities.js';
import { metricsApi, finalizeWeek, openWeek } from './weeks.js';
import { closeMonth, depositOpening, isPlanned, ledgerApi, planMonth, shortenMonth } from './ledger.js';
import {
  addRecord, allowedByHistory, boundaryCheck, checkRecordSpec, compareItems, eventsApi,
  monthlyDraw, noteOccurrence, scheduleApi,
} from './events.js';
import { buildView, viewNames } from './views.js';

// 利用者の操作を受け付けられないとき（ゲームは壊さない）。
export class RefusedError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'RefusedError';
    this.code = code;
  }
}

const DEVLOG_LIMIT = 500;

// JSONのデータか確かめて写す。キーの並びは保つ（保存と読込みでも並びは変わらない）。
function cloneJson(value) {
  canonicalJson(value);
  return JSON.parse(JSON.stringify(value));
}

function freezeRecords(state) {
  deepFreeze(state.setup);
  for (const w of state.weeks) deepFreeze(w);
  for (const e of state.events) deepFreeze(e);
}

function makeGame({ paramSet, areas, options, createFrom }) {
  const registry = buildRegistry(areas);
  const coreReg = registry.core();
  let state = null;
  let tables = null;
  let broken = null;
  let endRequested = null;
  const devlog = [];
  const strict = options.strict === true;
  const coreParams = paramSet.values.core;
  const limits = coreParams.limits;

  // 処理の窓。phase、日付の範囲、予定の最小の日、受け渡し欄、選択の id。
  function win(area, phase, spec) {
    return { area, phase, period: null, decision: null, ...spec };
  }
  const dayWin = (area, phase, day, extra = {}) => win(area, phase, { from: day, to: day, date: day, dateMin: day, dateMax: day, minSchedule: day, ...extra });

  function makeCtx(area, w) {
    const ctx = {
      area,
      phase: w.phase,
      from: w.from,
      to: w.to,
      date: w.date,
      ym: ym(Math.min(w.date, state.run.endDate - 1)),
      weekIndex: weekIndex(state.run.startDate, Math.min(w.date, state.run.endDate - 1)),
      state,
      params: paramSet.values[area] ?? {},
      coreParams,
      rng: bindRng(area, state.run.seeds.world),
      persona: personaApi(state, w),
      channel: channelApi(state),
      release: releaseApi(state, w, limits),
      skills: skillsApi(state),
      metrics: metricsApi(state, w),
      ledger: ledgerApi(state, w),
      events: eventsApi(state, w, limits),
      schedule: scheduleApi(state, w, tables),
      period: w.period,
      decision: w.decision,
      end(reason) {
        if (!w.allowEnd) throw new RangeError(`ctx.end is allowed only in a choice apply or a scheduled event apply (${w.phase})`);
        if (reason !== 'final_end') throw new RangeError('areas end a run only with final_end');
        endRequested = reason;
      },
      devlog(message, data) {
        if (devlog.length >= DEVLOG_LIMIT) devlog.shift();
        devlog.push({ date: w.date, area, message: String(message), data: data === undefined ? null : cloneJson(data) });
      },
    };
    if (area === 'core') ctx.forArea = (other) => makeCtx(other, { ...w, area: other });
    return Object.freeze(ctx);
  }

  function runPhase(phase, w) {
    for (const step of tables.steps[phase]) step.run(makeCtx(step.area, { ...w, area: step.area }));
  }

  // 定義のある出来事を適用して記録する（apply が false なら記録しない）。
  function applyEvent(def, ctx, inst) {
    const result = def.apply(ctx, inst);
    if (result === false) return null;
    const r = result ?? {};
    const spec = {
      category: def.category,
      track: def.track,
      textKey: def.textKey,
      visibility: r.visibility ?? def.visibility,
      args: r.args ?? {},
      targetIds: r.targetIds ?? [],
      effects: r.effects ?? [],
      priority: def.priority ?? 0,
    };
    checkRecordSpec(def.area, spec);
    noteOccurrence(state, def.id, inst.date);
    return addRecord(state, limits, { ...spec, area: def.area, date: inst.date, defId: def.id, defVersion: def.version });
  }

  // 核の段階の処理（D2の帯の 0 と 90）。
  coreReg.planner({ id: 'ledgerOpen', order: 0, run: (ctx) => planMonth(state, ctx.date) });
  coreReg.planner({ id: 'monthlyDraw', order: 90, run: (ctx) => monthlyDraw(state, tables, (a) => ctx.forArea(a), ctx.date) });
  coreReg.processor({ id: 'finalizeWeek', phase: 'weekClose', order: 90, run: (ctx) => finalizeWeek(state, ctx.to, ctx.to < state.run.endDate && state.run.status === 'RUNNING' && !finishing, limits) });
  coreReg.processor({ id: 'closeMonth', phase: 'monthClose', order: 90, run: (ctx) => closeMonth(state, ctx.ym) });
  coreReg.eventSource({ id: 'boundaryEvents', order: 90, run: (ctx) => boundaryCheck(state, tables, (a) => ctx.forArea(a), ctx.date, applyEvent) });
  tables = registry.finalize();
  let finishing = false;

  state = createFrom(tables);

  function cancelLog(entry) {
    state.decisions.push({ kind: 'choice', decisionId: null, optionId: null, ...entry });
  }

  function validateQuick(full) {
    const ledger = state.ledger;
    if (!Number.isSafeInteger(ledger.cash) || ledger.cash < 0) throw new RangeError('cash must be a non-negative integer');
    let reserved = 0;
    for (const v of Object.values(ledger.reserves)) {
      if (!Number.isSafeInteger(v) || v < 0) throw new RangeError('reserves must be non-negative integers');
      reserved += v;
    }
    if (reserved > ledger.cash) throw new RangeError('reserves exceed cash');
    for (const c of state.channels) {
      if (!Number.isSafeInteger(c.subscribers) || c.subscribers < 0) throw new RangeError(`channel ${c.id} subscribers must be a non-negative integer`);
    }
    for (const [axis, v] of Object.entries(state.skills.current)) {
      if (!(Number.isFinite(v) && v >= 0 && v <= 100)) throw new RangeError(`skill ${axis} out of range`);
    }
    if (full || strict) {
      for (const [area, slice] of Object.entries(tables.slices)) {
        const problems = slice.validate(state, paramSet.values[area] ?? {});
        if (!Array.isArray(problems)) throw new TypeError(`${area} slice.validate must return a list`);
        if (problems.length > 0) throw new RangeError(`${area}: ${problems.join('; ')}`);
      }
      assertJson(state.areas, 'area slices');
    }
  }

  function guard(fn) {
    if (broken) throw new RefusedError('BROKEN', `the game stopped after an error: ${broken.message}`);
    try {
      return fn();
    } catch (error) {
      // 中で起きた例外は、領域の拒否（RefusedError）を含めて、状態を変えた後かもしれないのでゲームを止める。
      // 利用者の操作の拒否は guard の外（状態を変える前）で投げる。
      broken = error;
      throw error;
    }
  }

  // 選択の日に予定の選択を出す。出したら true。
  function presentChoice(item, day) {
    const def = tables.choices.get(item.defId);
    if (!def) throw new RangeError(`no choice definition ${item.defId}`);
    const ctx = makeCtx(def.area, dayWin(def.area, 'choice', day));
    if (!def.eligible(ctx, item.payload)) {
      cancelLog({ choiceId: def.id, date: day, status: 'canceled', reason: 'ineligible' });
      return false;
    }
    const name = ym(day);
    const count = state.majorByMonth[name] ?? 0;
    if (!def.urgent && count >= coreParams.choices.maxMajorPerMonth) {
      const next = nextMonthStart(day);
      if (next >= state.run.endDate) cancelLog({ choiceId: def.id, date: day, status: 'canceled', reason: 'no_month_left' });
      else {
        state.schedule.push({ ...item, date: next });
        state.schedule.sort(compareItems);
      }
      return false;
    }
    let decisionId = `${def.id}@${day}`;
    for (let n = 2; state.decisions.some((d) => d.decisionId === decisionId); n += 1) decisionId = `${def.id}@${day}#${n}`;
    const buildCtx = makeCtx(def.area, dayWin(def.area, 'choice', day, { decision: { decisionId, optionId: null } }));
    const instance = def.build(buildCtx, item.payload);
    assertJson(instance, `choice ${def.id} instance`);
    const options = instance && instance.options;
    if (!Array.isArray(options) || options.length < 2) throw new RangeError(`choice ${def.id} needs at least two options`);
    const ids = new Set();
    for (const o of options) {
      assertToken(o.id, 'option id');
      if (ids.has(o.id)) throw new RangeError(`choice ${def.id} has duplicate option ${o.id}`);
      ids.add(o.id);
    }
    state.pending = {
      decisionId,
      choiceId: def.id,
      version: def.version,
      area: def.area,
      date: day,
      payload: item.payload,
      sourceEventId: item.sourceEventId,
      instance: cloneJson(instance),
    };
    state.majorByMonth[name] = count + 1;
    if (item.sourceEventId) noteOccurrence(state, item.sourceEventId, day);
    state.run.status = 'CHOICE';
    return true;
  }

  // その日までの予定を順に処理する。選択を出したら 'CHOICE'、活動の終わりが求められたら 'END'。
  function processDue(day) {
    for (;;) {
      const item = state.schedule[0];
      if (!item || item.date > day) return null;
      state.schedule.shift();
      if (item.kind === 'event') {
        const def = tables.eventDefs.get(item.defId);
        if (!def) throw new RangeError(`no event definition ${item.defId}`);
        const check = makeCtx(def.area, dayWin(def.area, 'due', day));
        if (allowedByHistory(state, def, day) && def.eligible(check)) {
          applyEvent(def, makeCtx(def.area, dayWin(def.area, 'due', day, { allowEnd: true })), { defId: def.id, date: day, payload: item.payload });
        } else {
          cancelLog({ kind: 'event', defId: def.id, date: day, status: 'canceled', reason: 'ineligible' });
        }
      } else if (presentChoice(item, day)) return 'CHOICE';
      if (endRequested) return 'END';
    }
  }

  function closeWeekAt(to) {
    const w = state.week;
    runPhase('weekClose', win(null, 'weekClose', { from: w.startDate, to, date: to - 1, dateMin: to - 1, dateMax: to - 1, minSchedule: to }));
  }

  // 月を閉じる。endDay は観察が早く終わった日（その月の観察した範囲と按分の係数を縮める。D4）。
  function closeMonthOf(month, to, endDay) {
    if (endDay !== undefined) shortenMonth(state, month.ym, endDay);
    const day = Math.max(to - 1, month.from);
    runPhase('monthClose', win(null, 'monthClose', { from: month.from, to, date: day, dateMin: day, dateMax: day, minSchedule: to }));
  }

  // 観察の終わり（D7）。進行中の週を partial で確定し、開いている月を閉じ、予定と選択待ちを取り消す。
  function finishRun(reason, day) {
    if (!END_REASONS.includes(reason)) throw new RangeError(`unknown end reason ${reason}`);
    endRequested = null;
    finishing = true;
    try {
      if (state.week && day > state.week.startDate) closeWeekAt(day);
      state.week = null;
      for (const month of Object.values(state.ledger.months).sort((a, b) => (a.ym < b.ym ? -1 : 1))) {
        if (!month.closed) closeMonthOf(month, Math.max(day, month.from), day);
      }
    } finally {
      finishing = false;
    }
    for (const item of state.schedule) {
      if (item.kind === 'choice') cancelLog({ choiceId: item.defId, date: item.date, status: 'canceled', reason: 'run_end' });
      else cancelLog({ kind: 'event', defId: item.defId, date: item.date, status: 'canceled', reason: 'run_end' });
    }
    state.schedule = [];
    // 観察が終わったので、確保した額（取りやめた制作などの分）は使える額に戻す。
    state.ledger.reserves = {};
    if (state.pending) {
      cancelLog({ decisionId: state.pending.decisionId, choiceId: state.pending.choiceId, date: state.pending.date, status: 'canceled', reason: 'run_end' });
      state.pending = null;
    }
    state.run.date = day;
    state.run.end = { reason, date: day };
    state.run.status = 'EPILOGUE';
    const kind = reason === 'final_end' ? 'afterword' : 'snapshot';
    let epilogue = { kind, reason, date: day, cards: [] };
    if (tables.epilogue) {
      const built = tables.epilogue.build(makeCtx(tables.epilogue.area, dayWin(tables.epilogue.area, 'epilogue', day)));
      assertJson(built, 'epilogue');
      if (!built || built.kind !== kind) throw new RangeError(`epilogue kind must be ${kind}`);
      epilogue = cloneJson(built);
    }
    state.epilogue = epilogue;
    validateQuick(true);
  }

  function step() {
    const day = state.run.date;
    const eventsBefore = state.events.length;
    if (!isPlanned(state, day)) runPhase('monthOpen', dayWin(null, 'monthOpen', day));
    const due = processDue(day);
    if (due === 'CHOICE' || due === 'END') {
      state.run.stepCount += 1;
      if (due === 'END') finishRun('final_end', day);
      else validateQuick(true);
      return { status: state.run.status, from: day, to: day, weekClosed: false, monthClosed: false, newEvents: state.events.length - eventsBefore, saveHint: true };
    }
    const end = state.run.endDate;
    const nextItem = state.schedule[0];
    const to = nextBoundary(state.run.startDate, end, day, nextItem ? [nextItem.date] : []);
    const period = { timeBudget: null, activityHours: null };
    const periodWin = (phase) => win(null, phase, { from: day, to, date: day, dateMin: day, dateMax: to - 1, minSchedule: to, period });
    runPhase('period', periodWin('period'));
    runPhase('afterPeriod', periodWin('afterPeriod'));
    const weekClosed = to === state.week.startDate + 7 || to === end;
    if (weekClosed) closeWeekAt(to);
    const monthClosed = to === nextMonthStart(day) || to === end;
    if (monthClosed) closeMonthOf(state.ledger.months[ym(day)], to);
    // 境界の出来事は暦の境界（週の始まり・月の始まり）でだけ判定する。予定の日で増えた境界では判定しないので、
    // 結果が境界の数に依存しない（D6、D8）。
    if (to < end && (weekClosed || monthClosed)) runPhase('events', dayWin(null, 'events', to));
    state.run.date = to;
    state.run.stepCount += 1;
    if (to === end) finishRun('period_limit', end);
    const saveHint = monthClosed || state.run.status !== 'RUNNING';
    // 保存の目安の時点では、領域の検査を含めて全部を検査する（D5、D10）。
    validateQuick(saveHint);
    return { status: state.run.status, from: day, to, weekClosed, monthClosed, newEvents: state.events.length - eventsBefore, saveHint };
  }

  const game = {
    get state() {
      return state;
    },
    get status() {
      return state.run.status;
    },
    get error() {
      return broken ? broken.message : null;
    },
    get tables() {
      return tables;
    },
    get paramSet() {
      return paramSet;
    },
    // 次の境界まで進む（D5）。RUNNING でなければ何もしない。
    advance() {
      return guard(() => {
        if (state.run.status !== 'RUNNING') return { status: state.run.status, from: state.run.date, to: state.run.date, weekClosed: false, monthClosed: false, newEvents: 0, saveHint: false };
        return step();
      });
    },
    // 回答（D6）。今の選択待ちと選択肢が一致するときだけ、一度だけ適用する。
    choose(decisionId, optionId) {
      if (broken) throw new RefusedError('BROKEN', `the game stopped after an error: ${broken.message}`);
      const p = state.pending;
      if (state.run.status !== 'CHOICE' || !p || p.decisionId !== decisionId) throw new RefusedError('NO_PENDING_DECISION', `no pending decision ${decisionId}`);
      if (!p.instance.options.some((o) => o.id === optionId)) throw new RefusedError('NO_SUCH_OPTION', `no option ${optionId} in ${decisionId}`);
      return guard(() => {
        const def = tables.choices.get(p.choiceId);
        if (!def || def.version !== p.version) throw new RangeError(`choice definition ${p.choiceId} v${p.version} is not registered`);
        const ctx = makeCtx(def.area, dayWin(def.area, 'choice', p.date, { decision: { decisionId, optionId }, allowEnd: true }));
        const r = def.apply(ctx, deepFreeze(cloneJson(p.instance)), optionId) ?? {};
        const spec = {
          category: 'major',
          track: def.track,
          textKey: def.textKey,
          visibility: r.visibility ?? def.visibility,
          args: r.args ?? {},
          targetIds: r.targetIds ?? [],
          effects: r.effects ?? [],
          priority: def.priority,
        };
        checkRecordSpec(def.area, spec, { allowMajor: true });
        addRecord(state, limits, { ...spec, area: def.area, date: p.date, defId: def.id, defVersion: def.version, choice: { decisionId, choiceId: def.id, optionId } });
        state.decisions.push({ decisionId, choiceId: def.id, optionId, date: p.date, status: 'answered' });
        state.opLog.push({ op: 'choose', decisionId, optionId, date: p.date, step: state.run.stepCount });
        state.pending = null;
        state.run.status = 'RUNNING';
        if (endRequested) finishRun('final_end', p.date);
        else validateQuick(true);
        return { status: state.run.status, saveHint: true };
      });
    },
    // 利用者が観察を終える（D7）。選択待ちでもよい。
    endObservation() {
      if (broken) throw new RefusedError('BROKEN', `the game stopped after an error: ${broken.message}`);
      if (!['RUNNING', 'CHOICE'].includes(state.run.status)) throw new RefusedError('NOT_RUNNING', 'the observation has already ended');
      return guard(() => {
        state.opLog.push({ op: 'endObservation', date: state.run.date, step: state.run.stepCount });
        finishRun('observer_end', state.run.date);
        return { status: state.run.status, saveHint: true };
      });
    },
    // 後日談から結果へ（D7）。
    finishEpilogue() {
      if (broken) throw new RefusedError('BROKEN', `the game stopped after an error: ${broken.message}`);
      if (state.run.status !== 'EPILOGUE') throw new RefusedError('NOT_EPILOGUE', 'there is no epilogue to finish');
      return guard(() => {
        const day = state.run.date;
        const sections = [];
        for (const s of tables.summaries) {
          const data = s.build(makeCtx(s.area, dayWin(s.area, 'summary', day)));
          assertJson(data ?? null, `summary ${s.id}`);
          sections.push({ id: s.id, area: s.area, data: data === undefined ? null : cloneJson(data) });
        }
        state.summary = { sections };
        state.opLog.push({ op: 'finishEpilogue', date: day, step: state.run.stepCount });
        state.run.status = 'RESULT';
        validateQuick(true);
        return { status: state.run.status, saveHint: true };
      });
    },
    // 次の境界の日（停止の制御が所要時間を求めるため。画面には見せない。D7）。
    nextBoundaryDate() {
      if (state.run.status !== 'RUNNING') return null;
      const day = state.run.date;
      const nextItem = state.schedule[0];
      if (nextItem && nextItem.date <= day) return day;
      return nextBoundary(state.run.startDate, state.run.endDate, day, nextItem ? [nextItem.date] : []);
    },
    view(name, args) {
      return buildView(state, tables, paramSet, name, args);
    },
    views() {
      return viewNames(tables);
    },
    devlog() {
      return devlog.slice();
    },
  };

  game._init = (setupOpening) => guard(() => {
    depositOpening(state, setupOpening);
    openWeek(state, 1, state.run.startDate);
    for (const area of tables.areas) {
      const slice = tables.slices[area.id];
      if (!slice) continue;
      const value = slice.init(makeCtx(area.id, dayWin(area.id, 'init', state.run.startDate)));
      assertJson(value, `${area.id} slice`);
      state.areas[area.id] = cloneJson(value);
    }
    validateQuick(true);
  });
  return game;
}

// ゲームを作る（createRun。D9）。params は params/*.json の中身 { core, person, activity, life }。
export function startRun({ params, setup, areas, options = {} }) {
  if (!Array.isArray(areas)) throw new TypeError('startRun needs the list of areas');
  const paramSet = loadParamSet(params);
  const game = makeGame({
    paramSet,
    areas,
    options,
    createFrom: (tables) => createState({ setup, paramSet, areas: tables.areas }),
  });
  game._init(setup.person.life.openingBalanceYen);
  delete game._init;
  return game;
}

// 状態の写しから続きのゲームを作る（版と形の検査は保存の作業。D10）。
export function resumeGame({ params, state, areas, options = {} }) {
  if (!Array.isArray(areas)) throw new TypeError('resumeGame needs the list of areas');
  const paramSet = loadParamSet(params);
  const copy = cloneJson(state);
  const game = makeGame({
    paramSet,
    areas,
    options,
    createFrom: (tables) => {
      const ids = tables.areas.map((a) => a.id).sort().join(',');
      if (ids !== Object.keys(copy.run.versions.areas).sort().join(',')) throw new RangeError('the areas differ from the saved run');
      freezeRecords(copy);
      return copy;
    },
  });
  delete game._init;
  return game;
}
