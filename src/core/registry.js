// 差込口（ARCHITECTURE D2）。領域は { id, version, register(reg) } を書き出し、register で登録する。
// 処理の順は段階の固定の順と、段階の中の番号で決まる。番号は領域ごとの帯の中から選ぶ。

export const AREA_IDS = Object.freeze(['person', 'activity', 'life']);

// 段階（D2の表）。achievements は v0.1.0 では登録しない（夢と到達記録の版のために名前だけ置く）。
export const PHASES = Object.freeze(['monthOpen', 'period', 'afterPeriod', 'weekClose', 'monthClose', 'events', 'achievements']);

// 段階ごとの番号の帯（両端を含む）。核の 0 と 90 は核が自分で使う。
export const ORDER_BANDS = Object.freeze({
  monthOpen: { core: [[0, 0], [90, 90]], life: [[10, 19]], activity: [[30, 39]] },
  period: { life: [[10, 19], [30, 39]], activity: [[20, 29]] },
  afterPeriod: { activity: [[10, 19]], life: [[20, 29]] },
  weekClose: { activity: [[10, 19]], core: [[90, 90]] },
  monthClose: { activity: [[10, 19]], life: [[20, 29]], core: [[90, 90]] },
  events: { activity: [[10, 19]], life: [[20, 29]], core: [[90, 90]] },
  achievements: {},
  // 結果の振り返りの節の番号（段階ではない。D2）。0〜9 と 90〜99 は核。
  summary: { core: [[0, 9], [90, 99]], activity: [[10, 19]], person: [[30, 39]], life: [[50, 59]] },
});

const EVENT_CATEGORIES = ['daily', 'milestone', 'major'];
const EVENT_TRACKS = ['v', 'life'];
const EVENT_TRIGGERS = ['monthly', 'boundary'];
const VISIBILITY = ['public', 'private'];
const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;

function fail(area, message) {
  throw new Error(`[${area}] ${message}`);
}

function needId(area, kind, id) {
  if (typeof id !== 'string' || !ID.test(id)) fail(area, `${kind} needs an id: ${id}`);
}

function needFn(area, kind, id, spec, names) {
  for (const name of names) {
    if (typeof spec[name] !== 'function') fail(area, `${kind} ${id} needs function ${name}`);
  }
}

function checkPriority(area, kind, spec) {
  if (spec.priority !== undefined && !Number.isFinite(spec.priority)) fail(area, `${kind} ${spec.id} priority must be a number`);
}

function needVersion(area, kind, id, version) {
  if (!Number.isSafeInteger(version) || version < 1) fail(area, `${kind} ${id} needs an integer version >= 1`);
}

export function createRegistry({ bands = ORDER_BANDS } = {}) {
  const tables = {
    areas: [],
    slices: {},
    setup: null,
    steps: Object.fromEntries(PHASES.map((p) => [p, []])),
    eventDefs: new Map(),
    choices: new Map(),
    epilogue: null,
    summaries: [],
    views: new Map(),
    texts: [],
  };
  let finalized = null;

  function addStep(area, phase, spec) {
    if (!PHASES.includes(phase)) fail(area, `unknown phase: ${phase}`);
    needId(area, 'step', spec.id);
    if (typeof spec.run !== 'function') fail(area, `step ${spec.id} needs function run`);
    const ranges = (bands[phase] && bands[phase][area]) || [];
    const order = spec.order;
    if (!Number.isSafeInteger(order) || !ranges.some(([lo, hi]) => order >= lo && order <= hi)) {
      fail(area, `order ${order} of ${spec.id} is outside the ${phase} band of ${area}`);
    }
    const list = tables.steps[phase];
    if (list.some((s) => s.order === order)) fail(area, `order ${order} is already used in ${phase}`);
    if (list.some((s) => s.area === area && s.id === spec.id)) fail(area, `step id ${spec.id} is already used in ${phase}`);
    list.push(Object.freeze({ area, phase, id: spec.id, order, run: spec.run }));
  }

  function forArea(area) {
    if (finalized) throw new Error('registry is already finalized');
    return Object.freeze({
      slice(spec) {
        if (tables.slices[area]) fail(area, 'slice is already registered');
        needFn(area, 'slice', area, spec, ['init', 'validate']);
        tables.slices[area] = Object.freeze({ area, init: spec.init, validate: spec.validate });
      },
      setup(spec) {
        if (area !== 'person') fail(area, 'only the person area registers setup');
        if (tables.setup) fail(area, 'setup is already registered');
        needFn(area, 'setup', area, spec, ['quickStart', 'describe']);
        tables.setup = Object.freeze({ area, quickStart: spec.quickStart, describe: spec.describe });
      },
      planner(spec) {
        addStep(area, 'monthOpen', spec);
      },
      processor(spec) {
        if (!['period', 'afterPeriod', 'weekClose', 'monthClose'].includes(spec.phase)) {
          fail(area, `processor phase must be period/afterPeriod/weekClose/monthClose: ${spec.phase}`);
        }
        addStep(area, spec.phase, spec);
      },
      eventSource(spec) {
        addStep(area, 'events', spec);
      },
      eventDef(spec) {
        needId(area, 'eventDef', spec.id);
        if (tables.eventDefs.has(spec.id)) fail(area, `eventDef ${spec.id} is already registered`);
        needVersion(area, 'eventDef', spec.id, spec.version);
        if (!EVENT_CATEGORIES.includes(spec.category)) fail(area, `eventDef ${spec.id} category must be ${EVENT_CATEGORIES.join('/')}`);
        if (!EVENT_TRACKS.includes(spec.track)) fail(area, `eventDef ${spec.id} track must be ${EVENT_TRACKS.join('/')}`);
        if (!EVENT_TRIGGERS.includes(spec.trigger)) fail(area, `eventDef ${spec.id} trigger must be ${EVENT_TRIGGERS.join('/')}`);
        if (!VISIBILITY.includes(spec.visibility)) fail(area, `eventDef ${spec.id} visibility must be ${VISIBILITY.join('/')}`);
        if (typeof spec.textKey !== 'string' || !spec.textKey.startsWith(`${area}.`)) fail(area, `eventDef ${spec.id} textKey must start with ${area}.`);
        needFn(area, 'eventDef', spec.id, spec, ['eligible']);
        const w = spec.weight;
        if (!(w === undefined || typeof w === 'function' || typeof w === 'string' || (Number.isFinite(w) && w >= 0 && w <= 1))) {
          fail(area, `eventDef ${spec.id} weight must be a probability, a param name or a function`);
        }
        if (spec.trigger === 'boundary' && !(w === undefined || w === 1)) fail(area, `eventDef ${spec.id}: a boundary event has no weight (condition only; use trigger monthly for a probability)`);
        if (spec.cooldownMonths !== undefined && !(Number.isSafeInteger(spec.cooldownMonths) && spec.cooldownMonths >= 0)) fail(area, `eventDef ${spec.id} cooldownMonths must be a non-negative integer`);
        if (spec.once !== undefined && typeof spec.once !== 'boolean') fail(area, `eventDef ${spec.id} once must be true or false`);
        if (spec.group !== undefined && (typeof spec.group !== 'string' || !ID.test(spec.group))) fail(area, `eventDef ${spec.id} group must be an id`);
        checkPriority(area, 'eventDef', spec);
        if (spec.category === 'major') {
          needId(area, 'eventDef choice', spec.choice);
        } else {
          needFn(area, 'eventDef', spec.id, spec, ['apply']);
        }
        tables.eventDefs.set(spec.id, Object.freeze({ ...spec, area }));
      },
      choice(spec) {
        needId(area, 'choice', spec.id);
        if (tables.choices.has(spec.id)) fail(area, `choice ${spec.id} is already registered`);
        needVersion(area, 'choice', spec.id, spec.version);
        if (!EVENT_TRACKS.includes(spec.track)) fail(area, `choice ${spec.id} track must be ${EVENT_TRACKS.join('/')}`);
        if (typeof spec.textKey !== 'string' || !spec.textKey.startsWith(`${area}.`)) fail(area, `choice ${spec.id} textKey must start with ${area}.`);
        if (spec.visibility !== undefined && !VISIBILITY.includes(spec.visibility)) fail(area, `choice ${spec.id} visibility must be ${VISIBILITY.join('/')}`);
        checkPriority(area, 'choice', spec);
        needFn(area, 'choice', spec.id, spec, ['eligible', 'build', 'apply']);
        tables.choices.set(spec.id, Object.freeze({ ...spec, area, urgent: spec.urgent === true, visibility: spec.visibility ?? 'private', priority: spec.priority ?? 0 }));
      },
      epilogue(spec) {
        if (area !== 'life') fail(area, 'only the life area registers epilogue');
        if (tables.epilogue) fail(area, 'epilogue is already registered');
        needFn(area, 'epilogue', area, spec, ['build']);
        tables.epilogue = Object.freeze({ area, build: spec.build });
      },
      summary(spec) {
        needId(area, 'summary', spec.id);
        const band = (bands.summary && bands.summary[area]) || [];
        if (!Number.isSafeInteger(spec.order) || !band.some(([lo, hi]) => spec.order >= lo && spec.order <= hi)) {
          fail(area, `summary order ${spec.order} is outside the band of ${area}`);
        }
        if (tables.summaries.some((s) => s.id === spec.id || s.order === spec.order)) fail(area, `summary ${spec.id} duplicates an id or order`);
        needFn(area, 'summary', spec.id, spec, ['build']);
        tables.summaries.push(Object.freeze({ area, id: spec.id, order: spec.order, build: spec.build }));
      },
      view(spec) {
        if (typeof spec.name !== 'string' || !spec.name.startsWith(`${area}.`) || spec.name.length <= area.length + 1) {
          fail(area, `view name must start with ${area}.: ${spec.name}`);
        }
        if (tables.views.has(spec.name)) fail(area, `view ${spec.name} is already registered`);
        needFn(area, 'view', spec.name, spec, ['build']);
        tables.views.set(spec.name, Object.freeze({ area, name: spec.name, build: spec.build }));
      },
      text(spec) {
        if (typeof spec.prefix !== 'string' || !spec.prefix.startsWith(`${area}.`)) fail(area, `text prefix must start with ${area}.: ${spec.prefix}`);
        if (tables.texts.some((t) => t.prefix.startsWith(spec.prefix) || spec.prefix.startsWith(t.prefix))) fail(area, `text prefix ${spec.prefix} overlaps another`);
        needFn(area, 'text', spec.prefix, spec, ['render']);
        tables.texts.push(Object.freeze({ area, prefix: spec.prefix, render: spec.render }));
      },
    });
  }

  return {
    forArea,
    // 領域の書き出し { id, version, register } を登録する。
    addArea(module) {
      if (!module || typeof module !== 'object') throw new TypeError('area module must be an object');
      const { id, version, register } = module;
      if (typeof id !== 'string' || !ID.test(id)) throw new TypeError(`area id is invalid: ${id}`);
      if (id === 'core') throw new TypeError('area id core is reserved');
      if (tables.areas.some((a) => a.id === id)) throw new Error(`area ${id} is already added`);
      if (typeof version !== 'string' || version.length === 0) throw new TypeError(`area ${id} needs a version string`);
      if (typeof register !== 'function') throw new TypeError(`area ${id} needs a register function`);
      tables.areas.push(Object.freeze({ id, version }));
      register(forArea(id));
    },
    // 核が自分の段階の処理を登録する。
    core() {
      return forArea('core');
    },
    finalize() {
      if (!finalized) {
        for (const phase of PHASES) tables.steps[phase].sort((a, b) => a.order - b.order);
        tables.summaries.sort((a, b) => a.order - b.order);
        finalized = Object.freeze({
          areas: Object.freeze([...tables.areas]),
          slices: Object.freeze({ ...tables.slices }),
          setup: tables.setup,
          steps: Object.freeze(Object.fromEntries(PHASES.map((p) => [p, Object.freeze([...tables.steps[p]])]))),
          eventDefs: tables.eventDefs,
          choices: tables.choices,
          epilogue: tables.epilogue,
          summaries: Object.freeze([...tables.summaries]),
          views: tables.views,
          texts: Object.freeze([...tables.texts]),
        });
      }
      return finalized;
    },
  };
}

// 領域の一覧から、登録を済ませた表を作る。
export function buildRegistry(areas, options) {
  const registry = createRegistry(options);
  for (const area of areas) registry.addArea(area);
  return registry;
}
