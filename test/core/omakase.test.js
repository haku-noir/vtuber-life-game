// 重大な選択のおまかせ（OMAKASE.md）の核の試験。仮の領域の選択に omakase.pick を足して確かめる。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RefusedError, loadGame } from '../../src/core/engine.js';
import { hashJson } from '../../src/core/hash.js';
import { drawOption, score } from '../../src/core/omakase.js';
import { answerKeyed, answerLike, makeGame, omakaseDecisions, replayOps, runToEnd, withoutDecider } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { omakaseSetup, stubActivity, stubLife, stubPerson, withOmakase } from '../helpers/stubAreas.js';

const PARAMS = loadParamFiles();
const OM = PARAMS.core.entries;
const OMAKASE_PARAMS = {
  leanMax: OM['omakase.leanMax'].value,
  reasonMin: OM['omakase.reasonMin'].value,
  reasonAxes: OM['omakase.reasonAxes'].value,
  distanceReason: OM['omakase.distanceReason'].value,
  becauseMax: OM['omakase.becauseMax'].value,
};

// 対象の選択: 配信を始めるか（定期の配信は選ばない）と休止明け（活動を終えるは選ばない）。休養の相談は対象外（止まる）。
const PICKS = {
  'activity.videoToLive': (ctx) => ({
    options: [
      { id: 'keep', ...ctx.omakase.score({ base: 1.2, lean: { caution: 0.4 }, distance: { hobby: 1.4 } }) },
      { id: 'trial', ...ctx.omakase.score({ base: 1, lean: { curiosity: 0.5 } }) },
      { id: 'regular', weight: 0, because: [] },
    ],
  }),
  'life.return': (ctx) => ({ options: [{ id: 'back', weight: 1, because: [{ textKey: 'life.omakase.rested', args: {} }] }, { id: 'end', weight: 0 }] }),
};
const TARGETS = Object.keys(PICKS);

function areasWith(picks = PICKS) {
  return [stubPerson, withOmakase(stubActivity, picks, { outcome: true }), withOmakase(stubLife, picks, { outcome: true })];
}
const AREAS = areasWith();

const gameFor = (seed, areas = AREAS, setupExtra = {}) => makeGame({ setup: omakaseSetup({ seed, ...setupExtra }), areas });
const load = (text, areas = AREAS) => loadGame({ params: PARAMS, text, areas, options: { strict: true } });

function tampered(text, mutate) {
  const envelope = JSON.parse(text);
  mutate(envelope.state);
  envelope.checksum = hashJson(envelope.state);
  return JSON.stringify(envelope);
}

// おまかせを最初から入れて最後まで進めた人生。止まった選択の id と、そのときの注記を集める。
function omakaseLife(seed, areas = AREAS) {
  const game = gameFor(seed, areas);
  game.act('core.omakase', { on: true });
  const stops = [];
  runToEnd(game, (pending, g) => {
    stops.push({ choiceId: pending.choiceId, note: g.view('pending').omakaseNote });
    return answerKeyed(seed)(pending);
  });
  return { game, stops };
}

test('AT103（一部）: おまかせは初めは切ってあり、入れると対象の選択だけを止まらずに決め、対象外の選択では止まる', () => {
  const fresh = gameFor(3);
  assert.deepEqual(fresh.state.omakase, { on: false, since: null });
  assert.deepEqual(fresh.view('omakase'), { on: false, since: null, decided: 0 });
  let decided = 0;
  let outside = 0;
  for (const seed of [3, 5, 8, 12]) {
    const { game, stops } = omakaseLife(seed);
    assert.equal(game.status, 'RESULT');
    for (const s of stops) {
      assert.ok(!TARGETS.includes(s.choiceId), `${s.choiceId} is a target and must not stop`);
      assert.equal(s.note, 'この選択は、おまかせでも自分で決めます');
    }
    outside += stops.length;
    const auto = game.state.decisions.filter((d) => d.status === 'answered' && d.by === 'omakase');
    for (const d of auto) assert.ok(TARGETS.includes(d.choiceId));
    decided += auto.length;
    assert.equal(game.view('omakase').decided, auto.length);
    // 記録: おまかせは理由の行が1行以上、プレイヤーは空。読取りは決めた人と理由の文を返す。
    const rows = game.view('events');
    for (const e of game.state.events.filter((x) => x.choice)) {
      const row = rows.find((r) => r.id === e.id);
      assert.equal(row.decidedBy, e.choice.by);
      if (e.choice.by === 'omakase') {
        assert.ok(e.choice.because.length >= 1 && e.choice.because.length <= OMAKASE_PARAMS.becauseMax);
        assert.ok(row.because.length >= 1 && row.because.every((t) => typeof t === 'string' && t.length > 0));
      } else assert.deepEqual(row.because, []);
    }
    for (const row of rows.filter((r) => r.optionId === null)) assert.equal(row.decidedBy, null);
  }
  assert.ok(decided >= 4, `omakase decided ${decided} choices`);
  assert.ok(outside >= 1, 'a choice outside the range stopped');
});

test('AT103（一部）: 入り切りの操作は { on: 真偽 } だけを受け付け、同じ値と観察の後を拒み、ゲームを止めない', () => {
  const game = gameFor(4);
  const refused = (args) => assert.throws(() => game.act('core.omakase', args), (e) => e instanceof RefusedError && e.code === (args && args.on === false ? 'NO_CHANGE' : 'BAD_ARGS'));
  for (const args of [{ on: 'yes' }, {}, null, { on: true, extra: 1 }, [true]]) refused(args);
  refused({ on: false });
  assert.equal(game.error, null);
  game.act('core.omakase', { on: true });
  assert.throws(() => game.act('core.omakase', { on: true }), (e) => e.code === 'NO_CHANGE');
  assert.deepEqual(game.state.omakase, { on: true, since: game.state.run.date });
  const ops = game.state.opLog.filter((op) => op.op === 'act');
  assert.deepEqual(ops.map((op) => op.args), [{ on: true }]);
  game.act('core.omakase', { on: false });
  assert.deepEqual(game.state.omakase, { on: false, since: null });
  runToEnd(game, answerKeyed(4));
  assert.throws(() => game.act('core.omakase', { on: true }), (e) => e.code === 'NOT_ALLOWED');
});

test('AT103（一部）: 入れたときに来ていた選択待ちは決めず、プレイヤーが答えた後の選択から決める', () => {
  const game = gameFor(5);
  const answer = answerKeyed(5);
  for (let i = 0; i < 5000; i += 1) {
    if (game.status === 'CHOICE' && game.state.pending.choiceId === 'activity.videoToLive') break;
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.equal(game.state.pending.choiceId, 'activity.videoToLive');
  const waiting = game.state.pending.decisionId;
  game.act('core.omakase', { on: true });
  assert.equal(game.status, 'CHOICE');
  assert.equal(game.state.pending.decisionId, waiting);
  assert.equal(game.view('pending').omakaseNote, 'おまかせを入れる前に来た選択です');
  game.choose(waiting, 'keep');
  runToEnd(game, (pending) => {
    assert.ok(!TARGETS.includes(pending.choiceId), `${pending.choiceId} stopped after omakase was turned on`);
    return answer(pending);
  });
  const d = game.state.decisions.find((x) => x.decisionId === waiting);
  assert.equal(d.by, 'player');
  assert.ok(game.state.decisions.some((x) => x.by === 'omakase' && x.choiceId === 'activity.videoToLive'), 'later video-to-live choices are decided by omakase');
});

test('AT103（一部）: 重みの合計が0の選択は止まり、選択待ちに印が付き、保存と読込みができる', () => {
  const zero = { 'activity.videoToLive': () => ({ options: [{ id: 'keep', weight: 0 }, { id: 'trial', weight: 0 }] }) };
  const areas = areasWith(zero);
  const game = gameFor(5, areas);
  game.act('core.omakase', { on: true });
  for (let i = 0; i < 5000 && !(game.status === 'CHOICE' && game.state.pending.choiceId === 'activity.videoToLive'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answerKeyed(5)(game.state.pending));
    else game.advance();
  }
  assert.equal(game.state.pending.choiceId, 'activity.videoToLive');
  assert.equal(game.state.pending.undecided, true);
  assert.equal(game.view('pending').omakaseNote, 'おまかせでは決めきれない選択です');
  const loaded = load(game.save(), areas);
  assert.equal(loaded.ok, true, loaded.detail);
  assert.equal(loaded.game.state.pending.undecided, true);
});

test('AT104（一部）: おまかせの決定は、同じ seed で同じ選択肢を答えた人生と、決めた人・理由・おまかせの状態・操作の列のほかが一致する', () => {
  let compared = 0;
  for (const seed of [3, 7, 11, 19]) {
    const { game: a } = omakaseLife(seed);
    const decided = omakaseDecisions(a.state);
    compared += decided.size;
    const b = gameFor(seed);
    runToEnd(b, answerLike(decided, answerKeyed(seed)));
    assert.equal(b.status, 'RESULT');
    assert.ok(b.state.decisions.filter((d) => d.status === 'answered').every((d) => d.by === 'player'));
    // 結果の抽選（decisionId と optionId のキー）も含めて一致する。
    assert.deepEqual(withoutDecider(b.state), withoutDecider(a.state));
    assert.equal(b.state.run.stepCount, a.state.run.stepCount);
  }
  assert.ok(compared >= 4, `compared ${compared} omakase decisions`);
});

test('AT14（一部）: 入り切りを含む操作の列からやり直すと同じ人生になり、おまかせが入ったままの保存と読込みの後の続きも同じになる', () => {
  const seed = 9;
  const setup = omakaseSetup({ seed });
  const answer = answerKeyed(seed);
  const drive = (game, { toggles = {}, saveAt = null } = {}) => {
    let saved = null;
    for (let i = 0; game.status === 'RUNNING' || game.status === 'CHOICE'; i += 1) {
      if (i in toggles && game.state.omakase.on !== toggles[i]) game.act('core.omakase', { on: toggles[i] });
      if (i === saveAt) saved = game.save();
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
      else game.advance();
    }
    game.finishEpilogue();
    return saved;
  };
  const a = makeGame({ setup, areas: AREAS });
  const saved = drive(a, { toggles: { 0: true, 40: false, 80: true }, saveAt: 120 });
  assert.equal(typeof saved, 'string', 'the life lasted past the save point');
  assert.ok(a.state.opLog.filter((op) => op.op === 'act').length === 3);
  assert.ok(a.state.decisions.some((d) => d.by === 'omakase'));
  const replay = replayOps({ setup, opLog: a.state.opLog, areas: AREAS });
  assert.equal(replay.status, 'RESULT');
  assert.equal(stateHash(replay.state), stateHash(a.state));
  // 保存したとき（入れてある）から読み込んで続けても同じ。
  const loaded = load(saved);
  assert.equal(loaded.ok, true, loaded.detail);
  assert.equal(loaded.game.state.omakase.on, true);
  drive(loaded.game);
  assert.equal(stateHash(loaded.game.state), stateHash(a.state));
  assert.equal(JSON.parse(a.save()).saveFormat, 3);
});

test('core: pick の窓では乱数・予定・記録が使えず、状態を書き換えたり知らない選択肢を返したりするとゲームが止まる', () => {
  const cases = [
    [(ctx) => { ctx.rng.uniform('x'); }, /ctx\.rng is not available/],
    [(ctx) => { ctx.schedule.event('activity.hundred', ctx.date); }, /ctx\.schedule is not available/],
    [(ctx) => { ctx.state.areas.life.friendsMet += 1; return { options: [{ id: 'keep', weight: 1 }] }; }, /changed the state/],
    [() => ({ options: [{ id: 'nope', weight: 1 }] }), /unknown option/],
    [() => ({ options: [{ id: 'keep', weight: -1 }] }), /non-negative/],
    [() => ({ options: [{ id: 'keep', weight: 1, because: [{ textKey: 'life.x', args: {} }] }] }), /textKey/],
  ];
  for (const [pick, pattern] of cases) {
    const game = gameFor(5, areasWith({ 'activity.videoToLive': pick }));
    game.act('core.omakase', { on: true });
    let error = null;
    try {
      runToEnd(game, answerKeyed(5));
    } catch (e) {
      error = e;
    }
    assert.ok(error, `pick ${pattern} should stop the game`);
    assert.match(game.error, pattern);
  }
  // 読める欄: 気質・距離感・資金・名義。
  let seen = null;
  const reader = (ctx) => {
    seen = { cash: ctx.ledger.available(), persona: ctx.persona.current().id, distance: ctx.omakase.distance, caution: ctx.omakase.disposition.caution, phase: ctx.phase };
    return { options: [{ id: 'keep', weight: 1 }] };
  };
  const game = gameFor(5, areasWith({ 'activity.videoToLive': reader }), { distance: 'career' });
  game.act('core.omakase', { on: true });
  runToEnd(game, answerKeyed(5));
  assert.equal(seen.distance, 'career');
  assert.equal(seen.phase, 'omakase');
  assert.equal(seen.persona, 'pn1');
  assert.ok(Number.isSafeInteger(seen.cash) && seen.caution >= 0 && seen.caution <= 1);
});

test('core: score は気質と距離感から重みと理由の行を作り、範囲の外の値を拒む。引きは重み0を選ばず、理由がなければ成り行きの行を入れる', () => {
  const disposition = { sociability: 0.5, caution: 0.9, planning: 0.5, expressiveness: 0.5, competitiveness: 0.5, curiosity: 0.2, careOrientation: 0.5, feedbackSensitivity: 0.55 };
  const r = score({ base: 1, lean: { caution: 0.5, curiosity: -0.5, feedbackSensitivity: 0.5 }, distance: { career: 1.5, hobby: 0.5 } }, { disposition, distance: 'career', params: OMAKASE_PARAMS });
  assert.ok(Math.abs(r.weight - 1 * 1.4 * 1.3 * 1.05 * 1.5) < 1e-12);
  assert.deepEqual(r.because, [
    { textKey: 'core.omakase.axis', args: { axis: 'caution', side: 'high' } },
    { textKey: 'core.omakase.axis', args: { axis: 'curiosity', side: 'low' } },
    { textKey: 'core.omakase.distance', args: { distance: 'career' } },
  ]);
  const plain = score({ base: 2 }, { disposition, distance: 'hobby', params: OMAKASE_PARAMS });
  assert.deepEqual(plain, { weight: 2, because: [] });
  for (const bad of [{ base: 0 }, { base: 1, lean: { caution: 0.7 } }, { base: 1, lean: { mood: 0.1 } }, { base: 1, distance: { pro: 2 } }, { base: 1, distance: { hobby: 0 } }]) {
    assert.throws(() => score(bad, { disposition, distance: 'hobby', params: OMAKASE_PARAMS }), RangeError);
  }
  assert.throws(() => score({ base: 1, lean: { caution: 0.2 } }, { disposition: {}, distance: 'hobby', params: OMAKASE_PARAMS }), RangeError);
  const instance = { options: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  assert.equal(drawOption({ seed: 1, decisionId: 'x@1', instance, picked: { options: [{ id: 'a', weight: 0 }] }, area: 'life', params: OMAKASE_PARAMS }), null);
  const lines = [1, 2, 3, 4, 5].map((n) => ({ textKey: 'life.r', args: { n } }));
  for (let i = 0; i < 40; i += 1) {
    const out = drawOption({ seed: 1, decisionId: `x@${i}`, instance, picked: { options: [{ id: 'a', weight: 0 }, { id: 'b', weight: 1, because: lines }, { id: 'c', weight: 1 }] }, area: 'life', params: OMAKASE_PARAMS });
    assert.notEqual(out.optionId, 'a');
    if (out.optionId === 'b') assert.equal(out.because.length, OMAKASE_PARAMS.becauseMax);
    else assert.deepEqual(out.because, [{ textKey: 'core.omakase.plain', args: {} }]);
  }
});

test('core: 保存の検査は、おまかせの状態と記録・操作の列の食い違いを拒む', () => {
  const { game } = omakaseLife(3);
  const text = game.save();
  assert.equal(load(text).ok, true);
  const autoIndex = (s) => s.decisions.findIndex((d) => d.by === 'omakase');
  const cases = [
    (s) => { s.omakase.on = false; s.omakase.since = null; },
    (s) => { s.decisions[autoIndex(s)].by = 'robot'; },
    (s) => { s.opLog = s.opLog.filter((op) => op.op !== 'act'); s.omakase = { on: false, since: null }; },
    (s) => { const e = s.events.find((x) => x.choice && x.choice.by === 'omakase'); e.choice.because = []; },
    (s) => { const e = s.events.find((x) => x.choice && x.choice.by === 'player'); if (e) e.choice.because = [{ textKey: 'core.omakase.plain', args: {} }]; else s.omakase.on = 'yes'; },
    (s) => { const d = s.decisions.find((x) => x.status === 'answered' && x.by === 'player'); if (d) d.decisionId = 'nobody@1'; else s.omakase.since = -1; },
    (s) => { delete s.omakase; },
  ];
  for (const mutate of cases) {
    const out = load(tampered(text, mutate));
    assert.equal(out.ok, false);
    assert.equal(out.reason, 'invalid_state', out.detail);
  }
});
