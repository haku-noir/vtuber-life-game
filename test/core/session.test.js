import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDay } from '../../src/core/calendar.js';
import { createSession } from '../../src/core/session.js';
import { answerWith, makeGame, runToEnd } from '../helpers/game.js';
import { stateHash } from '../helpers/state.js';
import { STUB_AREAS, stubPerson } from '../helpers/stubAreas.js';

const ANSWER = answerWith({ 'life.checkpoint': 'continue', 'life.return': 'back', 'activity.videoToLive': 'trial' });

// 停止の制御で最後まで動かす。pattern(i, session, game) で tick の長さと操作を決める。
function runWithSession(game, session, pattern, maxTicks = 2000000) {
  for (let i = 0; i < maxTicks; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, ANSWER(game.state.pending));
    if (game.status === 'EPILOGUE' || game.status === 'RESULT') return;
    session.tick(pattern(i, session, game));
  }
  throw new Error('did not end');
}

// 決めた日に届くまで進める（答えは ANSWER）。
function stepUntil(game, cutoff) {
  while (game.status === 'RUNNING' || game.status === 'CHOICE') {
    if (game.state.run.date >= cutoff && game.status === 'RUNNING') return;
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, ANSWER(game.state.pending));
    else game.advance();
  }
}

// 比べる前に、決めた日の後の最初の境界まで同じ手順で進める（決めた日にちょうど選択の予定があると、
// 停止の制御の tick はその日の選択を先に出していることがあるため）。
function settleAfter(game, cutoff) {
  while (game.status === 'CHOICE' || (game.status === 'RUNNING' && game.state.run.date <= cutoff)) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, ANSWER(game.state.pending));
    else game.advance();
  }
}

test('AT05: 速度・停止・非表示・読取りの呼出しが結果を変えない', () => {
  const plain = makeGame({ seed: 19 });
  runToEnd(plain, ANSWER, { finish: false });
  const expected = stateHash(plain.state);

  const fast = makeGame({ seed: 19 });
  const s1 = createSession(fast, { speed: 4 });
  runWithSession(fast, s1, () => 250);
  assert.equal(stateHash(fast.state), expected, 'big ticks at 4x');

  // 細かい tick と操作は最初の48暦月で比べる（同じ境界で止めて比べる）。
  const ref = makeGame({ seed: 19 });
  const cutoff = ref.state.run.startDate + 1461;
  stepUntil(ref, cutoff);
  const fussy = makeGame({ seed: 19 });
  const s2 = createSession(fussy, { speed: 4 });
  for (let i = 0; i < 1000000; i += 1) {
    if (fussy.status === 'CHOICE') fussy.choose(fussy.state.pending.decisionId, ANSWER(fussy.state.pending));
    if (fussy.state.run.date >= cutoff && fussy.status === 'RUNNING') break;
    if (i % 97 === 0) s2.setSpeed(s2.speeds[(i / 97) % 4]);
    if (i % 53 === 0) s2.setManual(true);
    if (i % 53 === 5) s2.setManual(false);
    if (i % 71 === 0) s2.setHidden(true);
    if (i % 71 === 9) s2.setHidden(false);
    if (i % 13 === 0) {
      fussy.view('weeks');
      fussy.view('events', { limit: 5 });
      fussy.view('activity.works');
      fussy.view('currentWeek');
      s2.monthProgress();
    }
    s2.tick(7 + (i % 40));
  }
  settleAfter(ref, cutoff);
  settleAfter(fussy, cutoff);
  assert.equal(fussy.state.run.date, ref.state.run.date);
  assert.equal(stateHash(fussy.state), stateHash(ref.state), 'small ticks with pauses, speed changes and views');
});

test('AT24（一部）: 停止の理由は独立に持ち、非表示から戻るとほかの理由がなければ自動で進む', () => {
  const game = makeGame({ seed: 3 });
  const s = createSession(game);
  assert.deepEqual(s.speeds, [0.5, 1, 2, 4]);
  assert.equal(s.speed, 1);
  const g0 = s.generation;
  s.setManual(true);
  s.setHidden(true);
  assert.deepEqual(s.activeReasons(), ['manual', 'hidden']);
  assert.equal(s.displayState(), 'PAUSED');
  s.setHidden(false);
  assert.deepEqual(s.activeReasons(), ['manual'], 'returning from hidden leaves the manual reason');
  const date = game.state.run.date;
  s.tick(250);
  assert.equal(game.state.run.date, date, 'no progress while paused');
  s.setManual(false);
  assert.equal(s.isRunning(), true);
  s.setHidden(true);
  s.setHidden(false);
  assert.equal(s.isRunning(), true, 'hidden then visible resumes on its own');
  assert.ok(s.generation > g0, 'each change invalidates old callbacks');
  assert.throws(() => s.setSpeed(3), RangeError);
  for (let i = 0; i < 400; i += 1) s.tick(250);
  assert.ok(game.state.run.date > date, 'it runs again');
});

test('AT24（一部）: 月内進捗は停止の理由のない有効時間だけ進み、停止中は保たれ、月の境で0に戻る', () => {
  const start = toDay(2021, 4, 1);
  const game = makeGame({ areas: [stubPerson], setupOptions: { startDate: start } });
  const s = createSession(game);
  assert.equal(s.monthProgress(), 0);
  s.tick(200);
  const p1 = s.monthProgress();
  assert.ok(Math.abs(p1 - 200 / 20000) < 1e-12, `${p1}`);
  s.setManual(true);
  s.tick(250);
  assert.equal(s.monthProgress(), p1, 'kept while paused');
  s.setManual(false);
  s.setSpeed(2);
  s.tick(100);
  assert.ok(Math.abs(s.monthProgress() - 400 / 20000) < 1e-12, 'speed scales the effective time');
  for (let i = 0; i < 200 && game.state.run.date < toDay(2021, 5, 1); i += 1) s.tick(250);
  assert.equal(game.state.run.date, toDay(2021, 5, 1));
  assert.ok(s.monthProgress() < 0.05, 'reset at the month start');
  const mid = makeGame({ areas: [stubPerson], setupOptions: { startDate: toDay(2021, 4, 16) } });
  assert.ok(Math.abs(createSession(mid).monthProgress() - 15 / 30) < 1e-12, 'a mid-month start begins at its position');
});

test('core: 1回の tick は上限まで（離席分を追いつかない）', () => {
  const game = makeGame({ areas: [stubPerson], setupOptions: { startDate: toDay(2021, 4, 1) } });
  const s = createSession(game, { speed: 4 });
  s.tick(10 * 60 * 60 * 1000);
  // 上限 250ms × 4倍 = 1,000ms 分（4月は1日 666.7ms）。
  assert.equal(game.state.run.date, toDay(2021, 4, 1));
  assert.ok(Math.abs(s.monthProgress() - 1000 / 20000) < 1e-12);
  assert.deepEqual(s.tick(Number.NaN), []);
  assert.deepEqual(s.tick(-5), []);
});

test('AT04（停止の制御）: 選択待ちの間は tick しても日付・収支・週の記録が止まり、tick は進めた結果を返す', () => {
  const game = makeGame({ seed: 8 });
  const s = createSession(game, { speed: 4 });
  let results = [];
  for (let i = 0; i < 100000 && game.status === 'RUNNING'; i += 1) results = results.concat(s.tick(250));
  assert.equal(game.status, 'CHOICE');
  assert.ok(results.length > 0 && results.every((r) => typeof r.status === 'string'));
  assert.equal(results.at(-1).status, 'CHOICE');
  assert.deepEqual(s.activeReasons(), ['choice']);
  assert.equal(s.displayState(), 'CHOICE');
  const before = stateHash(game.state);
  for (let i = 0; i < 50; i += 1) assert.deepEqual(s.tick(250), []);
  assert.equal(stateHash(game.state), before);
  game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
  assert.equal(s.isRunning(), true);
});

test('core: tick は advance の例外を受け止めてエラーの理由にし、画面へ投げない', () => {
  const bad = { id: 'life', version: 't1', register(reg) { reg.processor({ id: 'p', phase: 'period', order: 10, run: (ctx) => { if (ctx.from > ctx.state.run.startDate + 20) throw new Error('boom'); } }); } };
  const game = makeGame({ areas: [STUB_AREAS[0], bad] });
  const s = createSession(game, { speed: 4 });
  for (let i = 0; i < 2000; i += 1) s.tick(250);
  assert.deepEqual(s.activeReasons(), ['error']);
  assert.equal(s.displayState(), 'ERROR');
  assert.match(s.errorText, /boom/);
  assert.match(game.error, /boom/);
  assert.deepEqual(s.tick(250), []);
});

test('core: 終わった人生では end の理由が立つ', () => {
  const game = makeGame({ seed: 2 });
  runToEnd(game, ANSWER, { finish: false });
  const s = createSession(game);
  assert.deepEqual(s.activeReasons(), ['end']);
  assert.equal(s.displayState(), 'EPILOGUE');
  game.finishEpilogue();
  assert.equal(s.displayState(), 'RESULT');
});
