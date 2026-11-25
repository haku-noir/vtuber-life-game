// おまかせの通しの試験（OMAKASE D1、D5、D7、D8、D10）: 実際の人物・年代・活動・生活・夢・公開表現で、入力なしの開始（QS1）から
// 結果まで動かし、止まった選択と決めた選択（AT103）、同じ選択肢を答えた人生との一致（AT104）、種族と一人称だけを変えた
// 人生の設定を生かした企画（AT106 の統合の部分）、おまかせの人生の再現と保存・読込み（AT14 の一部）を確かめる。

import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { buildRegistry } from '../../src/core/registry.js';
import { answerLike, omakaseDecisions, omakaseReviews, replayOps, withoutDecider } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { AREAS, answerFor, runOmakaseLife, setupFor } from './support.js';

// OMAKASE D1 の表: おまかせで決める選択と、入れていても止まる選択。
const TARGETS = Object.freeze([
  'activity.video_to_live', 'activity.format_review', 'era.agency.offer',
  'dream.live.offer', 'dream.song.offer', 'dream.anime.offer', 'dream.voice.offer', 'dream.game.offer',
  'life.job.first', 'life.money.shortfall', 'life.rest.consider', 'life.rest.return', 'life.family.return',
]);
const STOPS = Object.freeze([
  'life.love.confess', 'life.love.future', 'life.family.child_wish', 'life.rel.crisis', 'life.job.fulltime', 'life.home.move',
  'era.audition', 'era.independence', 'era.agency.dissolve', 'life.end.consider',
  'life.heavy.comments', 'life.heavy.stalking', 'life.heavy.health', 'expression.topic.heavy',
]);
// おまかせでは選ばない選択肢（重み0。D1）。
const NEVER = Object.freeze({ 'life.rest.return': 'end', 'life.family.return': 'consider_end' });
const OUTSIDE = 'この選択は、おまかせでも自分で決めます';
const UNDECIDED = 'おまかせでは決めきれない選択です';

const PARAMS = loadParamFiles();

test('AT103: 実際の領域で、おまかせを入れた人生が止まったのは D1 の「止まる」選択と決めきれない選択だけで、決めたのは「おまかせ」の選択だけ', () => {
  // 登録された重大な選択は、どれも D1 の表のどちらかにある（新しい選択はその設計で決めて表に足す）。
  const choices = [...buildRegistry(AREAS).finalize().choices.values()];
  assert.deepEqual(choices.filter((d) => d.omakase).map((d) => d.id).sort(), [...TARGETS].sort());
  for (const d of choices.filter((x) => !x.omakase)) assert.ok(STOPS.includes(d.id), `${d.id} is in neither list of OMAKASE D1`);
  const decidedIds = new Set();
  let decided = 0;
  let stopped = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const { game, stops } = runOmakaseLife(seed);
    assert.equal(game.status, 'RESULT');
    assert.equal(game.state.omakase.on, true);
    for (const s of stops) {
      if (s.undecided) assert.equal(s.note, UNDECIDED);
      else {
        assert.ok(STOPS.includes(s.choiceId), `${s.choiceId} stopped while omakase was on`);
        assert.equal(s.note, OUTSIDE);
      }
    }
    stopped += stops.length;
    const auto = game.state.decisions.filter((d) => d.status === 'answered' && d.by === 'omakase');
    for (const d of auto) {
      assert.ok(TARGETS.includes(d.choiceId), `${d.choiceId} was decided by omakase`);
      assert.notEqual(d.optionId, NEVER[d.choiceId], `${d.choiceId} ${d.optionId}`);
      decidedIds.add(d.choiceId);
    }
    decided += auto.length;
    // 記録: おまかせの決定は理由の文を1〜3行持ち、プレイヤーの回答は持たない。
    const rows = game.view('events');
    for (const e of game.state.events.filter((x) => x.choice)) {
      const row = rows.find((r) => r.id === e.id);
      assert.equal(row.decidedBy, e.choice.by);
      if (e.choice.by === 'omakase') assert.ok(row.because.length >= 1 && row.because.length <= 3 && row.because.every((t) => t.length > 0 && !t.includes('undefined')));
      else assert.deepEqual(row.because, []);
    }
    assert.equal(game.view('omakase').decided, auto.length);
  }
  assert.ok(decided >= 16, `${decided} decisions by omakase`);
  assert.ok(decidedIds.size >= 4, [...decidedIds].join(' '));
  assert.ok(stopped >= 1, 'some choices stopped');
});

test('AT104: 実際の領域の複数の seed で、おまかせの人生と、その決定と同じ選択肢を答えた人生が、決めた人・理由・おまかせの状態・操作の列のほかで一致する', () => {
  let compared = 0;
  for (const seed of [2, 5, 9, 13]) {
    const a = runOmakaseLife(seed).game;
    const decided = omakaseDecisions(a.state);
    compared += decided.size;
    const b = startRun({ params: PARAMS, setup: setupFor(seed, PARAMS), areas: AREAS, options: { strict: false } });
    const answer = answerLike(decided, answerFor('keyed', seed));
    for (let i = 0; i < 20000 && (b.status === 'RUNNING' || b.status === 'CHOICE'); i += 1) {
      if (b.status === 'CHOICE') b.choose(b.state.pending.decisionId, answer(b.state.pending, b));
      else b.advance();
    }
    if (b.status === 'EPILOGUE') b.finishEpilogue();
    assert.equal(b.status, 'RESULT');
    assert.ok(b.state.decisions.filter((d) => d.status === 'answered').every((d) => d.by === 'player'));
    assert.equal(b.state.run.stepCount, a.state.run.stepCount);
    assert.deepEqual(withoutDecider(b.state), withoutDecider(a.state));
  }
  assert.ok(compared >= 8, `compared ${compared} omakase decisions`);
});

// 見せたいキャラを選んで始めた人生（EXPRESSION D10 の見直しが勧められることがある）。
function styledSetup(seed, primary, secondary = null) {
  let setup = api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(seed) });
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.primary', id: primary });
  if (secondary) setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.secondary', id: secondary });
  return setup;
}

function drive(setup, answer, { omakase = false } = {}) {
  const game = startRun({ params: PARAMS, setup, areas: AREAS, options: { strict: false } });
  if (omakase) game.act('core.omakase', { on: true });
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending, game));
    else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  return game;
}

test('AT104: 公開表現が、おまかせの決めた転換期の選択の後に見直しを決めた人生でも、同じ選択肢と同じ見直しを答えた人生と一致する', () => {
  const modes = new Set();
  for (const [seed, primary, secondary] of [[22, 'PT17', null], [25, 'PT17', null], [10, 'PT03', 'PT02']]) {
    const setup = styledSetup(seed, primary, secondary);
    const a = drive(setup, answerFor('keyed', seed), { omakase: true });
    const reviews = omakaseReviews(a.state);
    assert.ok(reviews.size >= 1, `seed ${seed}: the expression area decided a review after an omakase decision`);
    for (const r of reviews.values()) modes.add(r.mode);
    const b = drive(setup, answerLike(omakaseDecisions(a.state), answerFor('keyed', seed), reviews));
    assert.equal(b.status, 'RESULT');
    const ops = b.state.opLog.filter((op) => op.op === 'act' && op.id === 'expression.style.review');
    assert.deepEqual(ops.map((op) => op.args.decisionId).sort(), [...reviews.keys()].sort());
    assert.equal(b.state.run.stepCount, a.state.run.stepCount);
    assert.deepEqual(withoutDecider(b.state), withoutDecider(a.state));
  }
  assert.ok(modes.size >= 2, [...modes].join(','));
});

test('AT106（一部: 種族と一人称だけを変えた2つの人生の設定を生かした企画・誕生日・ファンアート）: 記録の日と相手と親しさの変化が同じ', () => {
  // 設定にちなむ企画を起こりやすくした調整値（効果の値はそのまま）。
  const params = loadParamFiles();
  const occ = params.activity.entries.occasions;
  params.activity.entries.occasions = { ...occ, value: { ...occ.value, motifProject: 0.2 } };
  let checked = 0;
  for (const m of [1, 3, 8]) {
    const base = api.quickStart({ params, seeds: api.seedsFromMaster(m) });
    if (!base.runSetup.characterProfile || typeof base.runSetup.characterProfile.species !== 'string') continue;
    const item = api.setupOptions({ params, setup: base }).items.find((i) => i.key === 'v.characterProfile.species');
    const other = item.candidates.find((c) => c.id !== item.value);
    let changed = api.pickSetupItem({ params, setup: base, key: 'v.characterProfile.species', id: other.id });
    changed = api.pickSetupItem({ params, setup: changed, key: 'v.characterProfile.firstPerson', text: 'わたくし' });
    assert.notEqual(changed.runSetup.characterProfile.species, base.runSetup.characterProfile.species);
    const run = (setup) => {
      const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
      for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
        if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
        else game.advance();
      }
      if (game.status === 'EPILOGUE') game.finishEpilogue();
      return game;
    };
    const a = run(base);
    const b = run(changed);
    const records = (g) => g.state.events
      .filter((e) => ['activity.motifProject', 'activity.birthday', 'activity.fanArt'].includes(e.textKey))
      .map((e) => [e.date, e.textKey, e.args.peerId ?? null]);
    assert.deepEqual(records(b), records(a));
    const peers = (g) => g.state.areas.activity.peers.map((p) => [p.id, p.closeness, p.lastDay, p.state]);
    assert.deepEqual(peers(b), peers(a));
    assert.ok(records(a).filter((r) => r[1] === 'activity.motifProject').length >= 1, `seed ${m} has motif projects`);
    checked += 1;
  }
  assert.ok(checked >= 2, `${checked} pairs`);
});

test('AT14（一部）: おまかせを入れた実際の人生は、操作の列から同じ人生にやり直せ、入ったままの保存と読込みの後の続きも同じになる', () => {
  const seed = 4;
  const life = runOmakaseLife(seed);
  assert.ok(life.game.state.decisions.some((d) => d.by === 'omakase'));
  assert.deepEqual(life.game.state.opLog.filter((op) => op.op === 'act').map((op) => [op.id, op.args.on, op.step]), [['core.omakase', true, 0]]);
  const replay = replayOps({ setup: life.setup, opLog: life.game.state.opLog, areas: AREAS, params: PARAMS, options: { strict: false } });
  assert.equal(replay.status, 'RESULT');
  assert.equal(stateHash(replay.state), stateHash(life.game.state));
  // 途中で保存し、読み込んで同じ回答で続ける。
  const answer = answerFor('keyed', seed);
  const game = startRun({ params: PARAMS, setup: setupFor(seed, PARAMS), areas: AREAS, options: { strict: false } });
  game.act('core.omakase', { on: true });
  for (let i = 0; i < 400 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.ok(game.state.decisions.some((d) => d.by === 'omakase'), 'omakase decided before the save');
  const loaded = loadGame({ params: PARAMS, text: game.save(), areas: AREAS, options: { strict: false } });
  assert.equal(loaded.ok, true, loaded.detail);
  const g = loaded.game;
  assert.equal(g.state.omakase.on, true);
  for (let i = 0; i < 20000 && (g.status === 'RUNNING' || g.status === 'CHOICE'); i += 1) {
    if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answer(g.state.pending));
    else g.advance();
  }
  if (g.status === 'EPILOGUE') g.finishEpilogue();
  assert.equal(stateHash(g.state), stateHash(life.game.state));
});
