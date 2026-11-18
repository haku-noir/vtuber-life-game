import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDay } from '../../src/core/calendar.js';
import { RefusedError, loadGame } from '../../src/core/engine.js';
import { hashJson } from '../../src/core/hash.js';
import { answerKeyed, answerWith, makeGame, replayOps, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { STUB_AREAS, stubSetup } from '../helpers/stubAreas.js';

const load = (text, extra = {}) => loadGame({ params: loadParamFiles(), text, areas: STUB_AREAS, options: { strict: true }, ...extra });

// 状態を書き換え、checksum を合わせた保存の文字列を作る（形の検査だけで拒むことを確かめるため）。
function tampered(text, mutate) {
  const envelope = JSON.parse(text);
  mutate(envelope.state);
  envelope.checksum = hashJson(envelope.state);
  return JSON.stringify(envelope);
}

test('AT14: 同じ開始設定・版・選択の列から、週の記録・台帳・出来事・後日談を再現できる', () => {
  for (const seed of [2, 13]) {
    const setup = stubSetup({ seed });
    const a = makeGame({ setup });
    runToEnd(a, answerKeyed(seed));
    const b = replayOps({ setup, opLog: a.state.opLog });
    assert.equal(b.status, 'RESULT');
    assert.deepEqual(b.state.weeks, a.state.weeks);
    assert.deepEqual(b.state.ledger, a.state.ledger);
    assert.deepEqual(b.state.events, a.state.events);
    assert.deepEqual(b.state.epilogue, a.state.epilogue);
    assert.equal(stateHash(b.state), stateHash(a.state));
  }
  const observed = makeGame({ seed: 4 });
  for (let i = 0; i < 40; i += 1) {
    if (observed.status === 'CHOICE') observed.choose(observed.state.pending.decisionId, observed.state.pending.instance.options[0].id);
    else observed.advance();
  }
  observed.endObservation();
  observed.finishEpilogue();
  const again = replayOps({ setup: observed.state.setup, opLog: observed.state.opLog });
  assert.equal(stateHash(again.state), stateHash(observed.state));
});

test('AT06: 週の途中・月の境界・選択待ちで保存して読み込んでも、抽選と支払いが重ならず続きが同じになる', () => {
  const answer = answerKeyed(17);
  const reference = makeGame({ seed: 23 });
  runToEnd(reference, answer);
  const expected = stateHash(reference.state);
  const game = makeGame({ seed: 23 });
  const kinds = new Set();
  let resumedRuns = 0;
  for (let i = 0; i < 4000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    const s = game.state;
    let kind = null;
    if (game.status === 'CHOICE') kind = 'choice';
    else if (s.week && s.run.date > s.week.startDate) kind = 'midweek';
    else if (fromDay(s.run.date).d === 1) kind = 'month';
    if (kind && !kinds.has(kind)) {
      kinds.add(kind);
      const text = game.save();
      const loaded = load(text);
      assert.equal(loaded.ok, true, `${kind}: ${loaded.reason} ${loaded.detail}`);
      assert.equal(loaded.game.save(), text, 'save → load → save gives the same text');
      runToEnd(loaded.game, answer);
      assert.equal(stateHash(loaded.game.state), expected, kind);
      const ids = Object.values(loaded.game.state.ledger.months).flatMap((m) => m.entries.map((e) => e.txId));
      assert.equal(new Set(ids).size, ids.length);
      resumedRuns += 1;
    }
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.deepEqual([...kinds].sort(), ['choice', 'midweek', 'month']);
  assert.equal(resumedRuns, 3);
});

test('core: 結果まで終えた人生も保存して読み込め、読取りが同じになる', () => {
  const game = makeGame({ seed: 6 });
  runToEnd(game, answerWith({ 'life.checkpoint': 'continue', 'life.return': 'back' }));
  const text = game.save();
  const loaded = load(text);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.game.status, 'RESULT');
  for (const name of ['header', 'weeks', 'events', 'epilogue', 'summary', 'money', 'meta']) {
    assert.deepEqual(loaded.game.view(name), game.view(name), name);
  }
  // 保存の大きさ（18.4）。仮の領域の180暦月で測る。
  assert.ok(text.length < 2000000, `save is ${text.length} characters`);
  console.log(`# save size of a 180-month stub life: ${text.length} characters`);
});

test('AT19: 保存でないもの・壊れた保存・別の版を安全に拒否し、渡した文字列を変えない', () => {
  const game = makeGame({ seed: 9 });
  for (let i = 0; i < 30; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const text = game.save();
  const copy = String(text);
  const cases = [
    ['not_a_save', 'hello'],
    ['not_a_save', ''],
    ['not_a_save', '{"kind":"something-else"}'],
    ['not_a_save', '[1,2,3]'],
    ['corrupt', text.slice(0, Math.floor(text.length / 2))],
    ['corrupt', text.replace('"subscribers":', '"subscribers":1')],
    ['other_version', text.replace(`"game":"${JSON.parse(text).game}"`, '"game":"0.0.9"')],
  ];
  for (const [reason, bad] of cases) {
    const r = load(bad);
    assert.equal(r.ok, false, reason);
    assert.equal(r.reason, reason, `${reason}: ${r.detail}`);
    assert.equal(r.game, undefined);
  }
  const params = loadParamFiles();
  params.core.entries['run.periodMonths'].value = 179;
  assert.equal(load(text, { params }).reason, 'other_version', 'different params refuse the save');
  const otherAreas = STUB_AREAS.map((a) => (a.id === 'life' ? { ...a, version: 'stub-2' } : a));
  assert.equal(load(text, { areas: otherAreas }).reason, 'other_version', 'a different area version refuses the save');
  assert.equal(text, copy, 'the given text is unchanged');
  assert.equal(load(text).ok, true, 'the original still loads');
});

test('AT15（読込みの検査）: 負の数・非数・存在しない参照・範囲外の日付・重複を持つ保存を拒む', () => {
  const game = makeGame({ seed: 12 });
  for (let i = 0; i < 60; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const text = game.save();
  const mutations = {
    negativeSubscribers: (s) => { s.channels[0].subscribers = -1; },
    fractionalViews: (s) => { s.releases[0].totals.views = 1.5; },
    missingChannel: (s) => { s.releases[0].channelId = 'ch9'; },
    futureEvent: (s) => { s.events[0].date = s.run.endDate + 10; },
    futurePublish: (s) => { s.releases[0].publishDate = s.run.date + 30; },
    duplicateTx: (s) => { const m = Object.values(s.ledger.months)[0]; m.entries.push({ ...m.entries[0] }); },
    cashMismatch: (s) => { s.ledger.cash += 1; },
    weekMath: (s) => { s.weeks[1].subscribersEnd += 1; },
    weekGap: (s) => { s.weeks.splice(1, 1); },
    longText: (s) => { s.personas[0].label = 'x'.repeat(500); },
    controlChar: (s) => { s.personas[0].label = 'VT\u0001'; },
    nan: (s) => { s.skills.current.singing = null; },
    unknownSchedule: (s) => { s.schedule.push({ id: 'sc999999', kind: 'choice', defId: 'life.nothing', area: 'life', date: s.run.date + 3, priority: 0, payload: null, sourceEventId: null }); },
    unknownSlice: (s) => { s.areas.unknown = {}; },
    endWithoutEnding: (s) => { s.run.status = 'RESULT'; },
  };
  for (const [name, mutate] of Object.entries(mutations)) {
    const r = load(tampered(text, mutate));
    assert.equal(r.ok, false, name);
    assert.equal(r.reason, 'invalid_state', `${name}: ${r.detail}`);
  }
  const badSlice = load(tampered(text, (s) => { s.areas.life.friendsMet = -3; }));
  assert.equal(badSlice.reason, 'invalid_state', 'the area slice.validate runs at load');
});

test('core: エラーで止まったゲームは保存できない', () => {
  const life = { id: 'life', version: 't1', register(reg) { reg.processor({ id: 'p', phase: 'period', order: 10, run: () => { throw new Error('boom'); } }); } };
  const game = makeGame({ areas: [STUB_AREAS[0], life] });
  assert.throws(() => game.advance(), /boom/);
  assert.throws(() => game.save(), (e) => e instanceof RefusedError && e.code === 'BROKEN');
});
