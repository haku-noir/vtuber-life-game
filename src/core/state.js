// 状態の文書（ARCHITECTURE D3）。関数やクラスを含まない1つのJSON文書。

import { checkJson, deepFreeze, hashJson } from './hash.js';
import { endDateFor } from './calendar.js';
import { CORE_VERSION, GAME_VERSION, SAVE_FORMAT } from './version.js';

// 核が付けるidの接頭辞（D3の表）。領域の接頭辞と重ならない。
export const ID_PREFIXES = Object.freeze({ persona: 'pn', channel: 'ch', release: 'rl', event: 'ev', schedule: 'sc' });
const ID_WIDTH = Object.freeze({ persona: 1, channel: 1, release: 4, event: 6, schedule: 6 });

// 能力の8軸（P-22の順）。
export const SKILL_AXES = Object.freeze(['singing', 'drawing', 'dance', 'gaming', 'talk', 'collaboration', 'planning', 'editing']);

export const PERSONA_STATUSES = Object.freeze(['preparing', 'active', 'hiatus', 'ended']);
export const LIVE_MODES = Object.freeze(['off', 'one_off', 'regular']);
export const RELEASE_STATUSES = Object.freeze(['planned', 'in_production', 'published', 'cancelled']);
// 名義の由来（ERA D8）。最初の名義は initial、後継の名義は名義の交代の理由。
export const PERSONA_ORIGINS = Object.freeze(['initial', 'reincarnation', 'audition', 'independence', 'dissolution']);
export const LINK_KINDS = Object.freeze(['alternate_era']);
export const RUN_STATUSES = Object.freeze(['RUNNING', 'CHOICE', 'EPILOGUE', 'RESULT']);
export const END_REASONS = Object.freeze(['final_end', 'period_limit', 'observer_end']);

const TOKEN = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

// 次に付く id（取らずに見る。後継の名義の設定を、状態を変える前に作るため）。
export function peekId(state, kind) {
  return ID_PREFIXES[kind] + String(state.nextIds[kind]).padStart(ID_WIDTH[kind], '0');
}

export function nextId(state, kind) {
  const n = state.nextIds[kind];
  state.nextIds[kind] = n + 1;
  return ID_PREFIXES[kind] + String(n).padStart(ID_WIDTH[kind], '0');
}

// 値の検査（AT15）。違反は例外にして、その境界の確定を止める。
export function assertCount(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer: ${value}`);
}

export function assertAmount(value, name) {
  if (!(Number.isFinite(value) && value >= 0)) throw new RangeError(`${name} must be a non-negative finite number: ${value}`);
}

export function assertYen(value, name) {
  assertCount(value, name);
}

export function assertToken(value, name) {
  if (typeof value !== 'string' || !TOKEN.test(value)) throw new TypeError(`${name} must be an id-like string: ${value}`);
}

export function assertDay(value, name) {
  if (!Number.isSafeInteger(value)) throw new TypeError(`${name} must be a day number: ${value}`);
}

export function assertJson(value, name) {
  try {
    checkJson(value);
  } catch (error) {
    throw new TypeError(`${name} must be JSON data: ${error.message}`);
  }
}

// 開始設定の検査。核が読む欄だけを確かめる（中身の検査は人物の slice.validate）。
export function validateSetup(setup) {
  if (!setup || typeof setup !== 'object') throw new TypeError('setup is missing');
  const { seeds, person, runSetup } = setup;
  for (const key of ['person', 'v', 'world']) {
    const s = seeds && seeds[key];
    if (!Number.isInteger(s) || s < 0 || s > 0xffffffff) throw new TypeError(`setup.seeds.${key} must be a 32-bit unsigned integer`);
  }
  if (!person || typeof person !== 'object') throw new TypeError('setup.person is missing');
  assertDay(person.startDate, 'setup.person.startDate');
  assertDay(person.birthDay, 'setup.person.birthDay');
  if (person.birthDay >= person.startDate) throw new RangeError('setup.person.birthDay must be before the start');
  const skills = person.skillsInitial;
  if (!skills || typeof skills !== 'object') throw new TypeError('setup.person.skillsInitial is missing');
  for (const axis of SKILL_AXES) {
    const v = skills[axis];
    if (!(Number.isFinite(v) && v >= 0 && v <= 100)) throw new RangeError(`setup.person.skillsInitial.${axis} must be 0..100`);
  }
  assertYen(person.life && person.life.openingBalanceYen, 'setup.person.life.openingBalanceYen');
  const persona = runSetup && runSetup.persona;
  if (!persona || typeof persona !== 'object') throw new TypeError('setup.runSetup.persona is missing');
  if (typeof persona.label !== 'string' || persona.label.length === 0 || persona.label.length > 24) throw new TypeError('setup.runSetup.persona.label must be 1..24 characters');
  assertToken(persona.format, 'setup.runSetup.persona.format');
  if (!LIVE_MODES.includes(persona.liveMode)) throw new TypeError(`setup.runSetup.persona.liveMode must be ${LIVE_MODES.join('/')}`);
  // 名前の台帳の id（ERA D14）。自由入力の名前は null（CHARACTER D5）。
  if (!(persona.nameId === undefined || persona.nameId === null)) assertToken(persona.nameId, 'setup.runSetup.persona.nameId');
  // 世界の部分は年代の領域が作る（中身の検査は年代の slice.validate）。
  if (!(setup.world === undefined || setup.world === null || (typeof setup.world === 'object' && !Array.isArray(setup.world)))) {
    throw new TypeError('setup.world must be an object or null');
  }
  // 別年代の人生のつながり（ERA D10、D13）。
  const link = setup.link;
  if (!(link === undefined || link === null)) {
    if (typeof link !== 'object' || !LINK_KINDS.includes(link.kind)) throw new TypeError(`setup.link.kind must be ${LINK_KINDS.join('/')}`);
    if (typeof link.baseRunId !== 'string' || link.baseRunId.length === 0 || link.baseRunId.length > 80) throw new TypeError('setup.link.baseRunId must be a run id');
    if (!Number.isSafeInteger(link.baseStartYear)) throw new TypeError('setup.link.baseStartYear must be a year');
  }
  assertJson(setup, 'setup');
}

// 開始時の状態。areas は登録した領域の { id, version } の一覧。
export function createState({ setup, paramSet, areas }) {
  validateSetup(setup);
  checkJson(setup);
  const frozenSetup = deepFreeze(JSON.parse(JSON.stringify(setup)));
  const startDate = frozenSetup.person.startDate;
  const endDate = endDateFor(startDate, paramSet.values.core.run.periodMonths);
  const skills = Object.fromEntries(SKILL_AXES.map((axis) => [axis, frozenSetup.person.skillsInitial[axis]]));
  const persona = frozenSetup.runSetup.persona;
  return {
    run: {
      runId: `run-${hashJson({ seeds: frozenSetup.seeds, startDate })}`,
      versions: {
        saveFormat: SAVE_FORMAT,
        game: GAME_VERSION,
        core: CORE_VERSION,
        areas: Object.fromEntries(areas.map((a) => [a.id, a.version])),
        paramsHash: paramSet.hash,
      },
      seeds: { ...frozenSetup.seeds },
      startDate,
      endDate,
      date: startDate,
      status: 'RUNNING',
      stepCount: 0,
      end: null,
      // 発言の番号（CHARACTER D3）。line の印のある記録ごとに1増やす。
      lineCount: 0,
    },
    setup: frozenSetup,
    skills: { current: { ...skills }, atDebut: { ...skills } },
    personas: [{
      id: 'pn1',
      label: persona.label,
      nameId: persona.nameId ?? null,
      status: 'active',
      channelId: 'ch1',
      liveMode: persona.liveMode,
      format: persona.format,
      settings: null,
      predecessorId: null,
      origin: 'initial',
      createdDay: startDate,
      debutDay: startDate,
      history: [],
    }],
    channels: [{ id: 'ch1', personaId: 'pn1', subscribers: 0, openedDate: startDate, closedDate: null }],
    releases: [],
    areas: {},
    week: null,
    weeks: [],
    ledger: { cash: 0, reserves: {}, months: {} },
    events: [],
    eventMeta: {},
    schedule: [],
    pending: null,
    decisions: [],
    majorByMonth: {},
    epilogue: null,
    summary: null,
    opLog: [],
    // 重大な選択のおまかせ（OMAKASE D2）。初めは切ってあり、核の操作 core.omakase で入り切りする。
    omakase: { on: false, since: null },
    nextIds: { persona: 2, channel: 2, release: 1, event: 1, schedule: 1 },
  };
}
