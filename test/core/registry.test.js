import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from '../../src/areas.js';
import { AREA_IDS, PHASES, buildRegistry, createRegistry } from '../../src/core/registry.js';

const noop = () => {};

test('core: 領域の入口は person・activity・life の順で、空のまま登録できる', () => {
  assert.deepEqual(AREAS.map((a) => a.id), AREA_IDS);
  for (const area of AREAS) {
    assert.equal(typeof area.version, 'string');
    assert.equal(typeof area.register, 'function');
  }
  const tables = buildRegistry(AREAS).finalize();
  assert.deepEqual(tables.areas.map((a) => a.id), AREA_IDS);
  for (const phase of PHASES) assert.ok(Array.isArray(tables.steps[phase]));
});

function area(id, register) {
  return { id, version: 't1', register };
}

test('core: 段階の番号は領域の帯の中だけで、同じ番号は拒む（D2）', () => {
  const ok = createRegistry();
  ok.addArea(area('life', (reg) => {
    reg.processor({ id: 'timeBudget', phase: 'period', order: 10, run: noop });
    reg.processor({ id: 'progress', phase: 'period', order: 30, run: noop });
    reg.planner({ id: 'income', order: 10, run: noop });
    reg.eventSource({ id: 'lifeEvents', order: 20, run: noop });
  }));
  ok.addArea(area('activity', (reg) => {
    reg.processor({ id: 'progress', phase: 'period', order: 20, run: noop });
    reg.planner({ id: 'reserve', order: 30, run: noop });
    reg.processor({ id: 'weekly', phase: 'weekClose', order: 10, run: noop });
  }));
  ok.core().processor({ id: 'finalizeWeek', phase: 'weekClose', order: 90, run: noop });
  const tables = ok.finalize();
  assert.deepEqual(tables.steps.period.map((s) => `${s.area}.${s.id}`), ['life.timeBudget', 'activity.progress', 'life.progress']);
  assert.deepEqual(tables.steps.monthOpen.map((s) => s.order), [10, 30]);
  assert.deepEqual(tables.steps.weekClose.map((s) => s.area), ['activity', 'core']);
  assert.throws(() => ok.addArea(area('extra', noop)), /finalized/);

  const outside = [
    ['activity', (reg) => reg.processor({ id: 'p', phase: 'period', order: 10, run: noop })],
    ['life', (reg) => reg.processor({ id: 'p', phase: 'period', order: 20, run: noop })],
    ['person', (reg) => reg.planner({ id: 'p', order: 10, run: noop })],
    ['life', (reg) => reg.processor({ id: 'p', phase: 'achievements', order: 1, run: noop })],
    ['life', (reg) => reg.processor({ id: 'p', phase: 'nope', order: 10, run: noop })],
    ['life', (reg) => reg.processor({ id: 'p', phase: 'period', order: 10.5, run: noop })],
  ];
  for (const [id, register] of outside) {
    assert.throws(() => createRegistry().addArea(area(id, register)), Error, id);
  }
  const dup = createRegistry();
  assert.throws(() => dup.addArea(area('life', (reg) => {
    reg.processor({ id: 'a', phase: 'period', order: 11, run: noop });
    reg.processor({ id: 'b', phase: 'period', order: 11, run: noop });
  })), /already used/);
});

test('core: 公開表現の領域は夢の後に入り、月初 60〜69・月末 40〜49・境界の出来事 50〜59・節 80〜89 の帯を持つ', () => {
  assert.deepEqual(AREA_IDS, ['person', 'era', 'activity', 'life', 'dream', 'expression']);
  assert.equal(AREAS.at(-1).id, 'expression');
  const ok = createRegistry();
  ok.addArea(area('expression', (reg) => {
    reg.planner({ id: 'styleApply', order: 60, run: noop });
    reg.planner({ id: 'last', order: 69, run: noop });
    reg.processor({ id: 'strain', phase: 'monthClose', order: 40, run: noop });
    reg.eventSource({ id: 'publicScan', order: 50, run: noop });
    reg.summary({ id: 'expression.summary', order: 80, build: noop });
  }));
  const tables = ok.finalize();
  assert.deepEqual(tables.steps.monthOpen.map((s) => s.order), [60, 69]);
  assert.deepEqual(tables.steps.monthClose.map((s) => `${s.area}.${s.order}`), ['expression.40']);
  assert.deepEqual(tables.steps.events.map((s) => `${s.area}.${s.order}`), ['expression.50']);
  const outside = [
    (reg) => reg.planner({ id: 'p', order: 59, run: noop }),
    (reg) => reg.planner({ id: 'p', order: 70, run: noop }),
    (reg) => reg.processor({ id: 'p', phase: 'monthClose', order: 39, run: noop }),
    (reg) => reg.processor({ id: 'p', phase: 'period', order: 20, run: noop }),
    (reg) => reg.processor({ id: 'p', phase: 'afterPeriod', order: 40, run: noop }),
    (reg) => reg.processor({ id: 'p', phase: 'weekClose', order: 40, run: noop }),
    (reg) => reg.eventSource({ id: 'p', order: 40, run: noop }),
    (reg) => reg.summary({ id: 'p', order: 70, build: noop }),
  ];
  for (const register of outside) assert.throws(() => createRegistry().addArea(area('expression', register)), /outside/);
  // 実際の入口は持ち分と、月初・月末・境界の出来事・節の処理を帯の中に登録する。
  const real = buildRegistry(AREAS).finalize();
  assert.equal(real.slices.expression.area, 'expression');
  for (const phase of ['monthOpen', 'monthClose', 'events']) {
    for (const s of real.steps[phase].filter((x) => x.area === 'expression')) {
      const [lo, hi] = { monthOpen: [60, 69], monthClose: [40, 49], events: [50, 59] }[phase];
      assert.ok(s.order >= lo && s.order <= hi, `${phase} ${s.order}`);
    }
  }
});

test('core: 持ち主の決まった差込口と、名前の決まり', () => {
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.setup({ quickStart: noop, describe: noop }))), /only the person/);
  assert.throws(() => createRegistry().addArea(area('activity', (reg) => reg.epilogue({ build: noop }))), /only the life/);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.view({ name: 'activity.works', build: noop }))), /view name/);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.text({ prefix: 'activity.', render: noop }))), /text prefix/);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.slice({ init: noop }))), /validate/);
  const r = createRegistry();
  r.addArea(area('person', (reg) => {
    reg.setup({ quickStart: noop, describe: noop });
    reg.slice({ init: noop, validate: noop });
    reg.view({ name: 'person.profile', build: noop });
    reg.text({ prefix: 'person.', render: noop });
  }));
  const t = r.finalize();
  assert.equal(t.setup.area, 'person');
  assert.ok(t.views.has('person.profile'));
  assert.throws(() => createRegistry().addArea({ id: 'core', version: '1', register: noop }), /reserved/);
  const twice = createRegistry();
  twice.addArea(area('life', noop));
  assert.throws(() => twice.addArea(area('life', noop)), /already added/);
  assert.throws(() => createRegistry().addArea({ id: 'life', version: '', register: noop }), /version/);
});

test('core: 出来事と重大選択の定義の形を検査する（D6）', () => {
  const event = {
    id: 'EV15', version: 1, category: 'daily', track: 'life', trigger: 'monthly', visibility: 'private',
    textKey: 'life.ev15', eligible: noop, apply: noop,
  };
  const r = createRegistry();
  r.addArea(area('life', (reg) => {
    reg.eventDef(event);
    reg.eventDef({ ...event, id: 'move', category: 'major', choice: 'life.moveToTokyo', apply: undefined });
    reg.choice({ id: 'life.moveToTokyo', version: 1, track: 'life', textKey: 'life.move', eligible: noop, build: noop, apply: noop });
  }));
  const t = r.finalize();
  assert.equal(t.eventDefs.get('EV15').area, 'life');
  assert.equal(t.choices.get('life.moveToTokyo').urgent, false);
  assert.equal(t.choices.get('life.moveToTokyo').visibility, 'private');
  const bad = [
    { ...event, category: 'rare' },
    { ...event, track: 'both' },
    { ...event, trigger: 'weekly' },
    { ...event, visibility: 'secret' },
    { ...event, textKey: 'activity.x' },
    { ...event, version: 0 },
    { ...event, apply: undefined },
    { ...event, category: 'major' },
    { ...event, weight: 1.5 },
    { ...event, weight: -0.1 },
    { ...event, cooldownMonths: 1.5 },
    { ...event, once: 'yes' },
    { ...event, group: 'a b' },
    { ...event, priority: 'high' },
  ];
  for (const spec of bad) assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.eventDef(spec))), Error);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.choice({ id: 'c', version: 1, track: 'life', textKey: 'life.c', eligible: noop, build: noop }))), /apply/);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.choice({ id: 'c', version: 1, textKey: 'life.c', eligible: noop, build: noop, apply: noop }))), /track/);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.choice({ id: 'c', version: 1, track: 'life', textKey: 'activity.c', eligible: noop, build: noop, apply: noop }))), /textKey/);
  for (const ok of [0.3, 'events.ev15.weight', () => 0.2]) createRegistry().addArea(area('life', (reg) => reg.eventDef({ ...event, weight: ok })));
});

test('core: 結果の振り返りの節の番号は領域の帯の中だけ（活動10〜19、人物30〜39、生活50〜59）', () => {
  const ok = createRegistry();
  ok.addArea(area('activity', (reg) => reg.summary({ id: 'a', order: 10, build: noop })));
  ok.addArea(area('life', (reg) => reg.summary({ id: 'l', order: 50, build: noop })));
  ok.addArea(area('person', (reg) => reg.summary({ id: 'p', order: 30, build: noop })));
  assert.deepEqual(ok.finalize().summaries.map((s) => s.order), [10, 30, 50]);
  assert.throws(() => createRegistry().addArea(area('life', (reg) => reg.summary({ id: 'l', order: 10, build: noop }))), /band/);
  assert.throws(() => createRegistry().addArea(area('activity', (reg) => reg.summary({ id: 'a', order: 50, build: noop }))), /band/);
});
