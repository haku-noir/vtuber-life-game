// 保存の形と読込みの検査（ARCHITECTURE D10。17.2〜17.4、AT15、AT19）。
// 保存は版付きの1つのJSON文字列。版が1つでも違えば読み込まず、古い保存の移行・変換はしない。

import { canonicalJson, hashJson } from './hash.js';
import { weekIndex } from './calendar.js';
import { SKILL_AXES, PERSONA_ORIGINS, PERSONA_STATUSES, LIVE_MODES, RELEASE_STATUSES, RUN_STATUSES, END_REASONS, validateSetup } from './state.js';
import { LEDGER_KINDS } from './ledger.js';
import { checkSummarySection } from './views.js';
import { CORE_VERSION, GAME_VERSION, SAVE_FORMAT } from './version.js';
import { DECIDERS, omakaseOnAt, omakaseToggles } from './omakase.js';

export const SAVE_KIND = 'vtuber-life-save';
export const LOAD_REASONS = Object.freeze(['not_a_save', 'corrupt', 'other_version', 'invalid_state']);

// 今の版の組（保存に書き、読込みで比べる）。
export function currentVersions(tables, paramSet) {
  return {
    saveFormat: SAVE_FORMAT,
    game: GAME_VERSION,
    core: CORE_VERSION,
    areas: Object.fromEntries(tables.areas.map((a) => [a.id, a.version])),
    paramsHash: paramSet.hash,
  };
}

// 保存の文字列を作る。キーの並びは状態のまま保つ（D8）。
export function serializeState(state) {
  const envelope = {
    kind: SAVE_KIND,
    saveFormat: SAVE_FORMAT,
    game: GAME_VERSION,
    versions: state.run.versions,
    paramsHash: state.run.versions.paramsHash,
    checksum: hashJson(state),
    state,
  };
  return JSON.stringify(envelope);
}

export class LoadRefused extends Error {
  constructor(reason, detail) {
    super(`${reason}: ${detail}`);
    this.name = 'LoadRefused';
    this.reason = reason;
    this.detail = detail;
  }
}

// 文字列を JSON として解釈し（コードとして実行しない）、種類・版・checksum を確かめて状態を返す。
export function parseSave(text, versions) {
  if (typeof text !== 'string' || text.length === 0) throw new LoadRefused('not_a_save', 'not a string');
  let envelope;
  try {
    envelope = JSON.parse(text);
  } catch {
    // 保存の印を含むのに解釈できないなら、途中で切れた・壊れた保存。
    throw new LoadRefused(text.includes(`"kind":"${SAVE_KIND}"`) ? 'corrupt' : 'not_a_save', 'not JSON');
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope) || envelope.kind !== SAVE_KIND) {
    throw new LoadRefused('not_a_save', 'not a vtuber-life save');
  }
  const same = envelope.saveFormat === versions.saveFormat
    && envelope.game === versions.game
    && envelope.paramsHash === versions.paramsHash
    && sameJson(envelope.versions, versions);
  if (!same) {
    throw new LoadRefused('other_version', `save ${envelope.game}/${envelope.saveFormat}, this build ${versions.game}/${versions.saveFormat}`);
  }
  const state = envelope.state;
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw new LoadRefused('corrupt', 'no state');
  let checksum;
  try {
    checksum = hashJson(state);
  } catch (error) {
    throw new LoadRefused('corrupt', error.message);
  }
  if (checksum !== envelope.checksum) throw new LoadRefused('corrupt', 'checksum mismatch');
  if (!state.run || !sameJson(state.run.versions, versions)) throw new LoadRefused('corrupt', 'versions inside the state differ');
  return state;
}

function sameJson(a, b) {
  try {
    return canonicalJson(a) === canonicalJson(b);
  } catch {
    return false;
  }
}

// ---------------- 状態の検査（17.4）。問題の文の一覧を返す ----------------

const isInt = (v) => Number.isSafeInteger(v);
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;
const isAmount = (v) => Number.isFinite(v) && v >= 0;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const isToken = (v) => typeof v === 'string' && TOKEN.test(v);

// 保存と読込みで同じ検査（D10）: 状態の形の検査（validateState）と、領域の slice.validate。
// 例外は投げず、問題の文の一覧を返す（形の壊れた保存でも読込みが例外で止まらないように）。
export function checkState(state, { tables, paramSet }) {
  let problems;
  try {
    problems = validateState(state, { tables, paramSet });
  } catch (error) {
    return [`state check failed: ${error && error.message ? error.message : String(error)}`];
  }
  if (problems.length > 0) return problems;
  for (const [area, slice] of Object.entries(tables.slices)) {
    if (state.areas[area] === undefined) {
      problems.push(`area slice ${area} is missing`);
      continue;
    }
    try {
      const found = slice.validate(state, paramSet.values[area] ?? {});
      if (!Array.isArray(found)) problems.push(`${area} slice.validate must return a list`);
      else problems.push(...found.map((x) => `${area}: ${x}`));
    } catch (error) {
      problems.push(`${area} slice.validate failed: ${error && error.message ? error.message : String(error)}`);
    }
  }
  return problems;
}

// 最上位の形（配列・オブジェクト）。違えば中を読まない。
const SHAPE = Object.freeze({
  run: 'object', setup: 'object', skills: 'object', personas: 'array', channels: 'array', releases: 'array', areas: 'object',
  week: 'object?', weeks: 'array', ledger: 'object', events: 'array', eventMeta: 'object', schedule: 'array', pending: 'object?',
  decisions: 'array', majorByMonth: 'object', epilogue: 'object?', summary: 'object?', opLog: 'array', omakase: 'object', nextIds: 'object',
});

function shapeProblems(state) {
  if (!isObj(state)) return ['state must be an object'];
  const p = [];
  for (const [key, kind] of Object.entries(SHAPE)) {
    const v = state[key];
    const ok = kind === 'array' ? Array.isArray(v) : kind === 'object' ? isObj(v) : v === null || isObj(v);
    if (!ok) p.push(`${key} must be ${kind}`);
  }
  if (p.length) return p;
  const each = (list, name, test) => list.forEach((x, i) => { if (!test(x)) p.push(`${name}[${i}] has a wrong shape`); });
  each(state.personas, 'personas', (x) => isObj(x) && Array.isArray(x.history) && x.history.every(isObj));
  each(state.channels, 'channels', isObj);
  each(state.releases, 'releases', (x) => isObj(x) && isObj(x.totals) && isObj(x.data));
  each(state.weeks, 'weeks', (x) => isObj(x) && Array.isArray(x.eventIds));
  each(state.events, 'events', (x) => isObj(x) && Array.isArray(x.targetIds) && isObj(x.args) && Array.isArray(x.effects) && (x.choice === null || isObj(x.choice)));
  each(state.schedule, 'schedule', isObj);
  each(state.decisions, 'decisions', isObj);
  each(state.opLog, 'opLog', isObj);
  if (!isObj(state.run.seeds) || !isObj(state.run.versions)) p.push('run.seeds and run.versions must be objects');
  if (!isObj(state.skills.current) || !isObj(state.skills.atDebut)) p.push('skills must have current and atDebut');
  if (!isObj(state.ledger.reserves) || !isObj(state.ledger.months)) p.push('ledger.reserves and ledger.months must be objects');
  else for (const [name, m] of Object.entries(state.ledger.months)) {
    if (!isObj(m) || !Array.isArray(m.entries) || !Array.isArray(m.shortfalls) || !m.entries.every(isObj) || !m.shortfalls.every(isObj)) p.push(`ledger month ${name} has a wrong shape`);
  }
  if (state.week !== null && !isObj(state.week.channels)) p.push('week.channels must be an object');
  if (state.pending !== null && (!isObj(state.pending.instance) || !Array.isArray(state.pending.instance.options) || !state.pending.instance.options.every(isObj))) p.push('pending has a wrong shape');
  if (state.epilogue !== null && !Array.isArray(state.epilogue.cards)) p.push('epilogue.cards must be an array');
  if (state.summary !== null && (!Array.isArray(state.summary.sections) || !state.summary.sections.every(isObj))) p.push('summary.sections must be an array');
  return p;
}

export function validateState(state, { tables, paramSet }) {
  const p = shapeProblems(state);
  if (p.length) return p;
  const limits = paramSet.values.core.limits;
  const becauseMax = paramSet.values.core.omakase.becauseMax;
  const need = (cond, message) => { if (!cond) p.push(message); };

  // 文字列の長さと制御文字（どこにあっても）。
  walkStrings(state, (s, path) => {
    if (s.length > limits.textLength) p.push(`${path}: text longer than ${limits.textLength}`);
    else if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s)) p.push(`${path}: control character`);
  });

  const run = state.run;
  need(typeof run.runId === 'string', 'run.runId');
  need(isInt(run.startDate) && isInt(run.endDate) && run.startDate < run.endDate, 'run dates');
  need(isInt(run.date) && run.date >= run.startDate && run.date <= run.endDate, 'run.date out of range');
  need(RUN_STATUSES.includes(run.status), `run.status ${run.status}`);
  need(isCount(run.stepCount), 'run.stepCount');
  need(isCount(run.lineCount), 'run.lineCount');
  for (const key of ['person', 'v', 'world']) need(isCount(run.seeds && run.seeds[key]) && run.seeds[key] <= 0xffffffff, `run.seeds.${key}`);
  if (run.end !== null) {
    need(isObj(run.end) && END_REASONS.includes(run.end.reason) && run.end.date === run.date, 'run.end');
    need(['EPILOGUE', 'RESULT'].includes(run.status), 'an ended run must be EPILOGUE or RESULT');
  } else {
    need(['RUNNING', 'CHOICE'].includes(run.status), 'a running run has no end');
  }
  try {
    validateSetup(state.setup);
  } catch (error) {
    p.push(`setup: ${error.message}`);
  }
  need(state.setup && state.setup.person && state.setup.person.startDate === run.startDate, 'setup.person.startDate differs from run.startDate');

  for (const part of ['current', 'atDebut']) {
    const values = state.skills && state.skills[part];
    need(isObj(values) && SKILL_AXES.every((a) => Number.isFinite(values[a]) && values[a] >= 0 && values[a] <= 100), `skills.${part}`);
  }

  // 名義・チャンネル・公開物（id の重複と参照先）。
  const personaIds = new Set();
  const channelIds = new Set(state.channels.map((c) => c.id));
  for (const persona of state.personas) {
    need(isToken(persona.id) && !personaIds.has(persona.id), `persona id ${persona.id}`);
    personaIds.add(persona.id);
    need(PERSONA_STATUSES.includes(persona.status), `persona ${persona.id} status`);
    need(LIVE_MODES.includes(persona.liveMode), `persona ${persona.id} liveMode`);
    need(isToken(persona.format), `persona ${persona.id} format`);
    // 準備中の名義はまだチャンネルを持たない。準備中のまま終わった名義も持たない。チャンネルのある名義は準備中でない（ERA D8）。
    if (persona.channelId === null) need(['preparing', 'ended'].includes(persona.status), `persona ${persona.id} has no channel`);
    else need(channelIds.has(persona.channelId) && persona.status !== 'preparing', `persona ${persona.id} channel`);
    need(persona.nameId === null || isToken(persona.nameId), `persona ${persona.id} nameId`);
    need(persona.settings === null || isObj(persona.settings), `persona ${persona.id} settings`);
    need(PERSONA_ORIGINS.includes(persona.origin), `persona ${persona.id} origin`);
    need(isInt(persona.createdDay) && persona.createdDay >= run.startDate && persona.createdDay <= run.date, `persona ${persona.id} createdDay`);
    need(isInt(persona.debutDay) && persona.debutDay >= persona.createdDay, `persona ${persona.id} debutDay`);
    need(Array.isArray(persona.history) && persona.history.every((h) => isInt(h.date) && h.date <= run.date), `persona ${persona.id} history`);
  }
  const byId = new Map(state.personas.map((x) => [x.id, x]));
  for (const persona of state.personas) {
    const before = persona.predecessorId === null ? null : byId.get(persona.predecessorId);
    need(persona.predecessorId === null || (before !== undefined && persona.predecessorId !== persona.id && before.status === 'ended'), `persona ${persona.id} predecessor must be an ended persona`);
    need((persona.origin === 'initial') === (persona.predecessorId === null), `persona ${persona.id} origin and predecessor`);
    // 観察の途中で、準備中の名義のデビューの日が観察の中なら、その日の核の予定がある（予定の側の検査は下）。
    if (persona.status === 'preparing' && run.end === null && isInt(persona.debutDay) && persona.debutDay < run.endDate) {
      need(state.schedule.some((item) => item.kind === 'debut' && isObj(item.payload) && item.payload.personaId === persona.id), `persona ${persona.id} is preparing without its debut`);
    }
  }
  need(state.personas.filter((x) => x.status !== 'ended').length <= 1, 'more than one persona is not ended');
  need(channelIds.size === state.channels.length, 'duplicate channel id');
  for (const channel of state.channels) {
    need(personaIds.has(channel.personaId), `channel ${channel.id} persona`);
    need(isCount(channel.subscribers), `channel ${channel.id} subscribers`);
    need(isInt(channel.openedDate) && (channel.closedDate === null || (isInt(channel.closedDate) && channel.closedDate <= run.date)), `channel ${channel.id} dates`);
  }
  need(state.releases.length <= limits.releases, 'too many releases');
  const releaseIds = new Set();
  for (const r of state.releases) {
    need(isToken(r.id) && !releaseIds.has(r.id), `release id ${r.id}`);
    releaseIds.add(r.id);
    need(channelIds.has(r.channelId), `release ${r.id} channel`);
    need(isToken(r.kind) && RELEASE_STATUSES.includes(r.status), `release ${r.id} kind or status`);
    need(isInt(r.createdDate) && r.createdDate <= run.date, `release ${r.id} createdDate`);
    if (r.status === 'published') need(isInt(r.publishDate) && r.publishDate >= r.createdDate && r.publishDate <= run.date, `release ${r.id} publishDate`);
    else need(r.publishDate === null, `release ${r.id} unpublished with a date`);
    need(isCount(r.costYen) && isObj(r.totals) && ['views', 'workComments', 'subscribersGained'].every((k) => isCount(r.totals[k])), `release ${r.id} numbers`);
  }

  // 出来事。
  need(state.events.length <= limits.events, 'too many events');
  const eventIds = new Set();
  let prevEvent = '';
  let prevLine = 0;
  for (const e of state.events) {
    need(isToken(e.id) && e.id > prevEvent, `event id order ${e.id}`);
    prevEvent = e.id;
    // 発言の番号（CHARACTER D3）: 1以上で、記録の順に増え、run.lineCount 以下。発言を書いた時点の名義 lineBy を持つ。
    if (e.lineNo !== null) {
      need(isInt(e.lineNo) && e.lineNo > prevLine && e.lineNo <= run.lineCount, `event ${e.id} lineNo`);
      need(typeof e.lineBy === 'string' && personaIds.has(e.lineBy), `event ${e.id} lineBy`);
      if (isInt(e.lineNo)) prevLine = e.lineNo;
    } else need(e.lineBy === null, `event ${e.id} has lineBy without lineNo`);
    eventIds.add(e.id);
    need(isInt(e.date) && e.date >= run.startDate && e.date <= run.date, `event ${e.id} date`);
    need(['daily', 'milestone', 'major'].includes(e.category) && ['v', 'life'].includes(e.track) && ['public', 'private'].includes(e.visibility), `event ${e.id} kind`);
    need(typeof e.textKey === 'string' && Array.isArray(e.targetIds) && e.targetIds.every(isToken), `event ${e.id} text or targets`);
    // 選択の記録の決めた人と理由（OMAKASE D6）。おまかせは理由の行が1行以上、プレイヤーは空。
    if (e.choice !== null) {
      const c = e.choice;
      need(DECIDERS.includes(c.by), `event ${e.id} choice.by`);
      const because = c.because;
      need(Array.isArray(because) && because.length <= becauseMax && because.every((b) => isObj(b) && typeof b.textKey === 'string'
        && (b.textKey.startsWith('core.omakase.') || b.textKey.startsWith(`${e.area}.`)) && isObj(b.args)), `event ${e.id} choice.because`);
      if (Array.isArray(because)) need(c.by === 'omakase' ? because.length >= 1 : because.length === 0, `event ${e.id} because does not match the decider`);
    }
  }

  need(prevLine === run.lineCount, `run.lineCount ${run.lineCount} differs from the last lineNo ${prevLine}`);

  // 週の記録（チャンネルごとに1からの連番、S = 前の週の S + G − U）。
  need(state.weeks.length <= limits.weeks, 'too many weeks');
  const lastByChannel = new Map();
  const firstWeek = new Map(state.channels.map((c) => [c.id, isInt(c.openedDate) ? weekIndex(run.startDate, c.openedDate) : 1]));
  for (const w of state.weeks) {
    const prev = lastByChannel.get(w.channelId);
    need(channelIds.has(w.channelId), `week ${w.weekIndex} channel`);
    // チャンネルごとに、開いた日の週の番号からの連番（後継のチャンネルは途中の週から始まる。ERA D8）。
    need(w.weekIndex === (prev ? prev.weekIndex + 1 : firstWeek.get(w.channelId)), `week ${w.weekIndex} of ${w.channelId} is not contiguous`);
    need(prev === undefined || w.subscribersStart === prev.subscribersEnd, `week ${w.weekIndex} start differs from the previous end`);
    need(['subscribersStart', 'newSubscribers', 'unsubscribers', 'subscribersEnd', 'videoViews', 'liveChatCount', 'workCommentCount'].every((k) => isCount(w[k])), `week ${w.weekIndex} counts`);
    need(w.subscribersEnd === w.subscribersStart + w.newSubscribers - w.unsubscribers, `week ${w.weekIndex} S != start + G - U`);
    need(isAmount(w.regularStreamMinutes) && isAmount(w.regularViewerMinutes), `week ${w.weekIndex} minutes`);
    need(w.regularStreamMinutes > 0 ? Number.isFinite(w.averageConcurrent) : w.averageConcurrent === null, `week ${w.weekIndex} concurrent`);
    need(w.specialPeakConcurrent === null || isCount(w.specialPeakConcurrent), `week ${w.weekIndex} special peak`);
    need(isInt(w.startDate) && isInt(w.endDate) && w.startDate < w.endDate && w.endDate - w.startDate <= 7 && w.endDate <= run.date, `week ${w.weekIndex} dates`);
    need(Array.isArray(w.eventIds) && w.eventIds.every((id) => eventIds.has(id)), `week ${w.weekIndex} eventIds`);
    lastByChannel.set(w.channelId, w);
  }
  if (state.week !== null) {
    need(isObj(state.week) && isInt(state.week.index) && isInt(state.week.startDate) && state.week.startDate <= run.date, 'current week');
    need(['RUNNING', 'CHOICE'].includes(run.status), 'an ended run has no open week');
  } else {
    need(['EPILOGUE', 'RESULT'].includes(run.status), 'a running run needs an open week');
  }

  // 台帳（txId の重複、金額、資金の合計）。
  const ledger = state.ledger;
  need(isCount(ledger.cash), 'ledger.cash');
  let reserved = 0;
  for (const v of Object.values(ledger.reserves ?? {})) {
    need(isCount(v), 'ledger reserve');
    reserved += isCount(v) ? v : 0;
  }
  need(reserved <= ledger.cash, 'reserves exceed cash');
  const txIds = new Set();
  let cash = 0;
  for (const [name, month] of Object.entries(ledger.months ?? {})) {
    need(month.ym === name && isInt(month.from) && isInt(month.to) && month.from <= month.to, `month ${name}`);
    for (const e of month.entries) {
      need(typeof e.txId === 'string' && !txIds.has(e.txId), `duplicate or bad txId ${e.txId}`);
      txIds.add(e.txId);
      need(e.kind in LEDGER_KINDS && isCount(e.amountYen) && (e.paidYen === undefined || (isCount(e.paidYen) && e.paidYen <= e.amountYen)), `entry ${e.txId}`);
      const sign = LEDGER_KINDS[e.kind];
      if (sign > 0) cash += e.amountYen;
      if (sign < 0) cash -= e.paidYen ?? e.amountYen;
    }
    need(month.shortfalls.every((s) => isCount(s.amountYen)), `month ${name} shortfalls`);
  }
  need(cash === ledger.cash, `cash ${ledger.cash} differs from the entries (${cash})`);

  // 予定と選択待ち。
  for (const item of state.schedule) {
    need(isInt(item.date) && item.date >= run.date && item.date < run.endDate, `schedule ${item.id} date`);
    if (item.kind === 'debut') {
      const target = isObj(item.payload) ? state.personas.find((x) => x.id === item.payload.personaId) : undefined;
      need(target !== undefined && target.status === 'preparing', `schedule ${item.id} debut of an unknown or not preparing persona`);
      continue;
    }
    const known = item.kind === 'choice' ? tables.choices.has(item.defId) : item.kind === 'event' && tables.eventDefs.has(item.defId);
    need(known, `schedule ${item.id} refers to an unknown definition ${item.defId}`);
  }
  if (state.pending) {
    const def = tables.choices.get(state.pending.choiceId);
    need(def && def.version === state.pending.version, `pending choice ${state.pending.choiceId} is not registered`);
    need(state.pending.date === run.date && run.status === 'CHOICE', 'pending choice date or status');
    const options = state.pending.instance && state.pending.instance.options;
    need(Array.isArray(options) && options.length >= 2 && options.every((o) => isToken(o.id)), 'pending options');
  } else {
    need(run.status !== 'CHOICE', 'CHOICE without a pending decision');
  }
  for (const d of state.decisions) need(['answered', 'canceled'].includes(d.status) && isInt(d.date), 'a decision entry');
  // おまかせ（OMAKASE D7）: 状態は操作の列の最後の入り切りと合い、おまかせの回答はその時点で入っていたもの、
  // プレイヤーの回答は操作の列に同じ回答があるもの。
  const om = state.omakase;
  need(typeof om.on === 'boolean' && (om.on ? isInt(om.since) && om.since >= run.startDate && om.since <= run.date : om.since === null), 'omakase state');
  const toggles = omakaseToggles(state.opLog);
  for (const t of toggles) need(typeof t.on === 'boolean', 'an omakase toggle needs { on: true|false }');
  const last = toggles[toggles.length - 1];
  need(om.on === (last ? last.on === true : false) && (!om.on || om.since === last.date), 'omakase state differs from the operation log');
  const chosen = new Set(state.opLog.filter((op) => op.op === 'choose').map((op) => op.decisionId));
  for (const d of state.decisions) {
    if (d.status !== 'answered') continue;
    need(DECIDERS.includes(d.by) && isCount(d.step), `decision ${d.decisionId} by and step`);
    if (d.by === 'omakase') need(omakaseOnAt(toggles, d.step), `decision ${d.decisionId} was decided by omakase while it was off`);
    if (d.by === 'player') need(chosen.has(d.decisionId), `decision ${d.decisionId} has no answer in the operation log`);
  }
  if (state.pending && state.pending.undecided !== undefined) need(state.pending.undecided === true, 'pending undecided');
  for (const op of state.opLog) {
    need(['choose', 'endObservation', 'finishEpilogue', 'act'].includes(op.op) && isInt(op.date) && isCount(op.step), 'an opLog entry');
    if (op.op === 'act') {
      need(typeof op.id === 'string' && tables.operations.has(op.id), `opLog act ${op.id} is not a registered operation`);
      let size = Infinity;
      try {
        size = canonicalJson(op.args === undefined ? null : op.args).length;
      } catch {
        // JSON でない args は下で誤りにする
      }
      need(op.args !== undefined && size <= limits.textLength * 10, `opLog act ${op.id} args must be JSON within the size limit`);
    }
  }
  for (const [name, month] of Object.entries(ledger.months)) {
    need(typeof month.planned === 'boolean' && typeof month.closed === 'boolean' && Number.isFinite(month.factor), `month ${name} flags`);
    if (month.closed) need(isObj(month.totals) && ['income', 'costs', 'sales', 'shortfall'].every((k) => isCount(month.totals[k])), `month ${name} totals`);
    else need(month.totals === null, `month ${name} has totals before it closes`);
  }
  // 後日談と結果（終わった人生だけが持つ）。
  if (run.end) {
    const e = state.epilogue;
    need(e !== null && e.kind === (run.end.reason === 'final_end' ? 'afterword' : 'snapshot') && e.reason === run.end.reason && e.date === run.end.date, 'epilogue does not match the end');
    if (e) for (const c of e.cards) need(isObj(c) && (c.textKey === undefined || typeof c.textKey === 'string'), 'an epilogue card');
  } else need(state.epilogue === null, 'a running run has no epilogue');
  if (run.status === 'RESULT') {
    need(state.summary !== null, 'a result needs the summary');
    if (state.summary) {
      for (const s of state.summary.sections) {
        try {
          need(typeof s.id === 'string' && typeof s.area === 'string', 'a summary section id');
          checkSummarySection(s.area, s.id, s.data);
        } catch (error) {
          p.push(error.message);
        }
      }
    }
  } else need(state.summary === null, 'only a result has the summary');
  need(Object.values(state.nextIds).every((n) => isCount(n) && n >= 1), 'nextIds');
  need(isObj(state.areas), 'areas');
  for (const id of Object.keys(state.areas)) need(tables.slices[id] !== undefined, `area slice ${id} is not registered`);
  return p;
}

function walkStrings(value, fn, path = '$') {
  if (typeof value === 'string') fn(value, path);
  else if (Array.isArray(value)) value.forEach((v, i) => walkStrings(v, fn, `${path}[${i}]`));
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walkStrings(v, fn, `${path}.${k}`);
}
