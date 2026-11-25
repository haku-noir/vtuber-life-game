// 画面用の読取りの形（UI.md「核と他の領域に求めること」）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDay } from '../../src/core/calendar.js';
import * as api from '../../src/api.js';
import { answerWith, makeGame, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';

function untilChoice(game, id) {
  for (let i = 0; i < 4000; i += 1) {
    if (game.status === 'CHOICE') {
      if (game.state.pending.choiceId === id) return true;
      game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    } else if (game.status === 'RUNNING') game.advance();
    else return false;
  }
  return false;
}

test('core: 選択待ちの読取りは題・状況・分かっていること・選択肢・支援の案内の印を文で返す', () => {
  let game;
  for (let seed = 1; seed < 80; seed += 1) {
    game = makeGame({ seed });
    if (untilChoice(game, 'life.checkpoint')) break;
  }
  const p = game.view('pending');
  assert.match(p.title, /^生活:life.checkpoint:/);
  assert.match(p.situation, /^生活:life.checkpoint.situation:/);
  assert.equal(p.facts.length, 1);
  assert.match(p.facts[0], /^生活:life.fact.cash:/);
  assert.deepEqual(p.options.map((o) => o.id), ['continue', 'rest', 'end']);
  assert.match(p.options[1].label, /^生活:life.checkpoint.rest:/);
  assert.deepEqual(p.options[2].facts, []);
  assert.equal(p.supportCard, true);
  assert.match(p.date, /^\d{4}-\d{2}-\d{2}$/);
  game.choose(p.decisionId, 'rest');
  const [record] = game.view('events', { track: 'life', limit: 1 });
  assert.equal(record.optionId, 'rest');
  assert.match(record.optionText, /^生活:life.checkpoint.rest:/);
  assert.equal(record.category, 'major');
});

test('core: 週の読取りは範囲で絞り、表示用の日付・欠けた値の null・チャンネルの終了の日を返す', () => {
  const game = makeGame({ seed: 3, setupOptions: { startDate: toDay(2020, 1, 6) } });
  runToEnd(game, answerWith({ 'life.checkpoint': 'end', 'life.return': 'end', 'activity.videoToLive': 'keep' }), { finish: false });
  const all = game.view('weeks');
  assert.equal(all.channelId, 'ch1');
  assert.equal(all.label, 'VT-01');
  assert.equal(all.closedDate !== null, game.state.run.end.reason === 'final_end');
  const some = game.view('weeks', { fromIndex: 3, toIndex: 5 });
  assert.deepEqual(some.rows.map((r) => r.weekIndex), [3, 4, 5]);
  const w1 = all.rows[0];
  assert.deepEqual([w1.startDate, w1.endDate], ['2020-01-06', '2020-01-12']);
  for (const key of ['subscribers', 'newSubscribers', 'unsubscribers', 'averageConcurrent', 'specialPeakConcurrent', 'videoViews', 'partial']) assert.ok(key in w1, key);
  assert.equal(w1.averageConcurrent, null);
  assert.equal(w1.specialPeakConcurrent, null);
  assert.equal(game.view('currentWeek'), null, 'no open week after the end');
});

test('core: 出来事の読取りは新しい順で、beforeId・afterId・limit で区切れる', () => {
  const game = makeGame({ seed: 5 });
  for (let i = 0; i < 300 && game.status !== 'EPILOGUE'; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const all = game.view('events');
  assert.ok(all.length >= 6);
  assert.ok(all.every((e, i) => i === 0 || all[i - 1].id > e.id), 'newest first');
  const page = game.view('events', { limit: 3 });
  assert.deepEqual(page.map((e) => e.id), all.slice(0, 3).map((e) => e.id));
  const older = game.view('events', { beforeId: page[2].id, limit: 3 });
  assert.deepEqual(older.map((e) => e.id), all.slice(3, 6).map((e) => e.id));
  const newer = game.view('events', { afterId: all[3].id });
  assert.deepEqual(newer.map((e) => e.id), all.slice(0, 3).map((e) => e.id));
  const lifeOnly = game.view('events', { track: 'life' });
  assert.ok(lifeOnly.every((e) => e.track === 'life'));
  for (const key of ['id', 'date', 'weekIndex', 'category', 'track', 'visibility', 'text', 'releaseId', 'optionText', 'supportCard']) assert.ok(key in all[0], key);
});

test('core: 結果の振り返りは節の形で返し、核の節に名義の区間（デビュー・休止・終わり）を入れる', () => {
  let game;
  for (let seed = 1; seed < 80; seed += 1) {
    game = makeGame({ seed });
    runToEnd(game, answerWith({ 'life.checkpoint': 'rest', 'life.return': 'back', 'activity.videoToLive': 'keep' }), { finish: false });
    if (game.state.personas[0].history.some((h) => h.to === 'hiatus')) break;
  }
  game.finishEpilogue();
  const summary = game.view('summary');
  const [persona, activity, life] = summary.sections;
  assert.equal(persona.id, 'persona');
  assert.equal(persona.title, '名義の区間');
  const pairs = persona.blocks.find((b) => b.type === 'pairs').items;
  assert.deepEqual(pairs.slice(0, 2).map((x) => x.label), ['名義', 'デビューの日']);
  assert.equal(pairs[0].value, 'VT-01');
  assert.match(pairs[2].label, /区切り（観察の上限（まだ活動中）|区切り（/);
  const rows = persona.blocks.find((b) => b.type === 'rows').rows;
  assert.ok(rows.some((r) => r.text.endsWith('休止中')), 'the hiatus period is listed');
  assert.ok(rows[0].text.endsWith('活動中'));
  assert.equal(activity.blocks[0].type, 'releases');
  assert.equal(life.blocks[0].type, 'pairs');
  assert.ok(Object.isFrozen(summary.sections));
  const skills = game.view('skills');
  assert.deepEqual(skills.axes, ['singing', 'drawing', 'dance', 'gaming', 'talk', 'collaboration', 'planning', 'editing']);
  assert.ok('singing' in skills.current && 'singing' in skills.debut);
  assert.match(game.view('meta').runId, /^run-[0-9a-f]{16}$/);
  assert.equal(typeof game.view('money').cash, 'number');
  const epilogue = game.view('epilogue');
  assert.match(epilogue.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(epilogue.cards.every((c) => typeof c.text === 'string'));
});

test('core: 結果の振り返りの節の形が違えば、その人生を止める', () => {
  const bad = { id: 'life', version: 't1', register(reg) { reg.summary({ id: 'x', order: 50, build: () => ({ friends: 3 }) }); } };
  const game = makeGame({ areas: [{ id: 'person', version: 't', register(reg) { reg.slice({ init: () => ({}), validate: () => [] }); } }, bad] });
  game.endObservation();
  assert.throws(() => game.finishEpilogue(), /summary life.x/);
  assert.ok(game.error);
});

test('core: 画面の入口 src/api.js は決めた操作を書き出し、保存でないものを拒む', () => {
  for (const name of ['PARAM_FILES', 'seedsFromMaster', 'quickStart', 'describeSetup', 'setupView', 'setupOptions', 'rerollSetup', 'pickSetupItem', 'checkSetup', 'encodeSetupSeed', 'decodeSetupSeed', 'startRun', 'loadGame', 'createSession', 'RefusedError', 'LOAD_REASONS', 'PAUSE_REASONS']) {
    assert.ok(name in api, name);
  }
  assert.deepEqual(api.PARAM_FILES, ['core', 'person', 'era', 'activity', 'life', 'dream', 'expression']);
  assert.deepEqual(api.LOAD_REASONS, ['not_a_save', 'corrupt', 'other_version', 'invalid_state']);
  const r = api.loadGame({ params: loadParamFiles(), text: 'not a save' });
  assert.deepEqual([r.ok, r.reason], [false, 'not_a_save']);
});
