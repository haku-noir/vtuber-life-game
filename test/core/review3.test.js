// 統括の点検（core work 3）で挙がった穴を埋める試験。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDay } from '../../src/core/calendar.js';
import { RefusedError, loadGame, startRun } from '../../src/core/engine.js';
import { createSessionFor, toFacade } from '../../src/core/facade.js';
import { hashJson } from '../../src/core/hash.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { createSession } from '../../src/core/session.js';
import { quickStartWith } from '../../src/core/setup.js';
import { answerKeyed, answerWith, makeGame, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { STUB_AREAS, stubSetup } from '../helpers/stubAreas.js';

const loadWith = (text, params = loadParamFiles()) => loadGame({ params, text, areas: STUB_AREAS, options: { strict: true } });

function playUntil(game, steps, answer = (p) => p.instance.options[0].id) {
  for (let i = 0; i < steps && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
}

test('core: quickStart の結果には渡したシードが入り、そのまま startRun できる（人物が seeds を返さなくてよい）', () => {
  const person = {
    id: 'person',
    version: 't1',
    register(reg) {
      reg.setup({
        quickStart: ({ seeds }) => {
          const { person: p, runSetup, provenance } = stubSetup({ seed: seeds.person });
          return { person: p, runSetup, provenance };
        },
        describe: () => ({}),
      });
    },
  };
  const seeds = seedsFromMaster(77);
  const setup = quickStartWith({ params: loadParamFiles(), seeds, areas: [person] });
  assert.deepEqual(setup.seeds, seeds);
  const game = startRun({ params: loadParamFiles(), setup, areas: [person] });
  assert.equal(game.status, 'RUNNING');
  assert.deepEqual(game.state.run.seeds, seeds);
  assert.throws(() => quickStartWith({ params: loadParamFiles(), seeds: { person: 1 }, areas: [person] }), /seeds.v/);
});

test('core: 画面に渡す窓口は状態と次の境界の日を見せず、停止の制御は窓口からだけ作れる', () => {
  const game = makeGame({ seed: 3 });
  const f = toFacade(game);
  assert.ok(Object.isFrozen(f));
  for (const hidden of ['state', 'nextBoundaryDate', 'tables', 'paramSet', 'devlog']) assert.equal(f[hidden], undefined, hidden);
  for (const shown of ['advance', 'choose', 'endObservation', 'finishEpilogue', 'view', 'views', 'save']) assert.equal(typeof f[shown], 'function', shown);
  assert.equal(f.status, 'RUNNING');
  assert.throws(() => createSessionFor(game), /needs a game returned/);
  const s = createSessionFor(f, { speed: 4 });
  for (let i = 0; i < 50; i += 1) s.tick(250);
  assert.ok(game.state.run.date > game.state.run.startDate);
  assert.equal(s.game, undefined);
});

test('core: 形の壊れた保存は checksum が合っていても例外にならず invalid_state になる', () => {
  const game = makeGame({ seed: 12 });
  playUntil(game, 80);
  const text = game.save();
  const deep = () => {
    let x = { v: 1 };
    for (let i = 0; i < 2000; i += 1) x = { x };
    return x;
  };
  const mutations = [
    (s) => { s.channels = 'nope'; },
    (s) => { s.channels = [null]; },
    (s) => { Object.values(s.ledger.months)[0].entries = {}; },
    (s) => { Object.values(s.ledger.months)[0].shortfalls = 3; },
    (s) => { s.schedule = {}; },
    (s) => { s.weeks[0] = null; },
    (s) => { s.events[0] = 'event'; },
    (s) => { s.personas[0].history = null; },
    (s) => { s.releases[0].totals = []; },
    (s) => { s.week = 5; },
    (s) => { s.pending = { instance: null }; },
    (s) => { s.areas.life = deep(); },
    (s) => { s.areas.activity = null; },
    (s) => { s.ledger = null; },
    (s) => { delete s.nextIds; },
    (s) => { s.epilogue = { kind: 'afterword', cards: [] }; },
    (s) => { s.summary = { sections: [{ id: 'x', area: 'life', data: { titleKey: 'life.x', blocks: [{ type: 'magic' }] } }] }; },
    (s) => { Object.values(s.ledger.months)[0].totals = { income: -1 }; },
  ];
  for (const [i, mutate] of mutations.entries()) {
    const envelope = JSON.parse(text);
    mutate(envelope.state);
    envelope.checksum = hashJson(envelope.state);
    let r;
    assert.doesNotThrow(() => { r = loadWith(JSON.stringify(envelope)); }, `case ${i}`);
    assert.equal(r.ok, false, `case ${i}`);
    assert.equal(r.reason, 'invalid_state', `case ${i}: ${r.detail}`);
  }
  // 中の版が読めない形は「壊れた保存」（corrupt）として拒む。これも例外にしない。
  const envelope = JSON.parse(text);
  envelope.state.run = [];
  envelope.checksum = hashJson(envelope.state);
  const r = loadWith(JSON.stringify(envelope));
  assert.deepEqual([r.ok, r.reason], [false, 'corrupt']);
});

test('core: 境界ごと・回答ごとに保存した文字列はすべて読み込め、続きが同じになる（保存と読込みの検査は同じ）', () => {
  const params = loadParamFiles();
  params.core.entries['run.periodMonths'].value = 24;
  const answer = answerWith({ 'life.checkpoint': 'rest', 'life.return': 'back' }, answerKeyed(5));
  const game = startRun({ params, setup: stubSetup({ seed: 31 }), areas: STUB_AREAS, options: { strict: true } });
  const saves = [];
  for (let i = 0; i < 2000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
    saves.push(game.save());
  }
  game.finishEpilogue();
  saves.push(game.save());
  const expected = stateHash(game.state);
  assert.ok(saves.length > 80, `${saves.length} saves`);
  for (const [i, text] of saves.entries()) {
    const r = loadWith(text, params);
    assert.equal(r.ok, true, `save ${i}: ${r.reason} ${r.detail}`);
    if (i % 25 === 0) {
      runToEnd(r.game, answer);
      assert.equal(stateHash(r.game.state), expected, `continued from save ${i}`);
    }
  }
});

test('core: 保存の検査を通らない状態は保存せず、ゲームを止める', () => {
  const game = makeGame({ seed: 2 });
  playUntil(game, 10);
  game.state.channels[0].subscribers = -1;
  assert.throws(() => game.save(), (e) => e instanceof RefusedError && e.code === 'INVALID_STATE');
  assert.ok(game.error);
  assert.throws(() => game.advance(), (e) => e.code === 'BROKEN');
});

test('core: 後日談の途中と、選択待ちで観察を終えた直後に保存して読み込める', () => {
  let game;
  for (let seed = 1; seed < 60; seed += 1) {
    game = makeGame({ seed });
    for (let i = 0; i < 3000 && game.status === 'RUNNING'; i += 1) game.advance();
    if (game.status === 'CHOICE') break;
  }
  assert.equal(game.status, 'CHOICE');
  const pending = game.state.pending.decisionId;
  game.endObservation();
  const text = game.save();
  const r = loadWith(text);
  assert.equal(r.ok, true, r.detail);
  assert.equal(r.game.status, 'EPILOGUE');
  assert.equal(r.game.state.pending, null);
  assert.ok(r.game.state.decisions.some((d) => d.decisionId === pending && d.status === 'canceled'));
  r.game.finishEpilogue();
  game.finishEpilogue();
  assert.equal(stateHash(r.game.state), stateHash(game.state));

  const ended = makeGame({ seed: 7 });
  runToEnd(ended, answerWith({ 'life.checkpoint': 'continue', 'life.return': 'back' }), { finish: false });
  assert.equal(ended.status, 'EPILOGUE');
  const loaded = loadWith(ended.save());
  assert.equal(loaded.ok, true, loaded.detail);
  assert.deepEqual(loaded.game.view('epilogue'), ended.view('epilogue'));
});

test('core: 読み込んだゲームの停止の制御は選択待ちの理由が戻り、速度は持ち越さない', () => {
  let game;
  for (let seed = 1; seed < 60; seed += 1) {
    game = makeGame({ seed });
    for (let i = 0; i < 3000 && game.status === 'RUNNING'; i += 1) game.advance();
    if (game.status === 'CHOICE') break;
  }
  const s1 = createSession(game, { speed: 4 });
  assert.equal(s1.speed, 4);
  const loaded = loadWith(game.save());
  const s2 = createSession(loaded.game);
  assert.deepEqual(s2.activeReasons(), ['choice']);
  assert.equal(s2.speed, 1, 'the speed is a UI setting and is not saved');
  assert.equal(s2.displayState(), 'CHOICE');
});

test('core: 理由が停止の制御の外で変わっても generation が増え、tick(Infinity) は上限で数える', () => {
  let game;
  for (let seed = 1; seed < 60; seed += 1) {
    game = makeGame({ seed });
    for (let i = 0; i < 3000 && game.status === 'RUNNING'; i += 1) game.advance();
    if (game.status === 'CHOICE') break;
  }
  const s = createSession(game);
  const g0 = s.generation;
  game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
  assert.ok(s.generation > g0, 'answering outside the session bumps generation');
  const g1 = s.generation;
  game.endObservation();
  assert.ok(s.generation > g1, 'the end reason bumps generation');

  const fresh = makeGame({ areas: [STUB_AREAS[0]], setupOptions: { startDate: toDay(2021, 4, 1) } });
  const t = createSession(fresh);
  t.tick(Infinity);
  assert.ok(Math.abs(t.monthProgress() - 250 / 20000) < 1e-12);
});

test('core: 読取りは凍結した写しで、変えても状態は変わらず、確定前の未来を返さない', () => {
  const game = makeGame({ seed: 4 });
  playUntil(game, 120);
  const before = stateHash(game.state);
  const day = game.state.run.date;
  const events = game.view('events');
  assert.ok(events.every((e) => e.day <= day));
  const weeks = game.view('weeks').rows;
  assert.ok(weeks.every((w) => w.endDate < game.view('header').date || w.endDate <= game.view('header').date));
  assert.ok(game.state.weeks.every((w) => w.endDate <= day));
  const current = game.view('currentWeek');
  if (current) assert.ok(current.endDate < game.view('header').date);
  assert.equal(game.view('pending') === null, game.status !== 'CHOICE');
  assert.throws(() => { events[0].text = 'x'; }, TypeError);
  assert.throws(() => { weeks.push({}); }, TypeError);
  assert.equal(stateHash(game.state), before);
});

test('core: 読取りの引数は検査し、JSONでない値を返す領域の読取りは例外にする', () => {
  const game = makeGame({ seed: 4 });
  playUntil(game, 30);
  for (const args of [{ limit: 0 }, { limit: -1 }, { limit: 'a' }, { limit: 1.5 }, { track: 'x' }, { beforeId: 5 }]) {
    assert.throws(() => game.view('events', args), RangeError, JSON.stringify(args));
  }
  assert.throws(() => game.view('weeks', { fromIndex: 1.5 }), RangeError);
  assert.throws(() => game.view('weeks', { channelId: 'ch9' }), RangeError);
  const nan = { id: 'activity', version: 't', register(reg) { reg.view({ name: 'activity.nan', build: () => ({ v: Number.NaN }) }); reg.view({ name: 'activity.undef', build: () => ({ v: undefined }) }); } };
  const g2 = makeGame({ areas: [STUB_AREAS[0], nan] });
  assert.throws(() => g2.view('activity.nan'), TypeError);
  assert.throws(() => g2.view('activity.undef'), TypeError);
});
