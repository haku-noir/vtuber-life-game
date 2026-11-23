// 試験の補助（核）: ゲームを作り、回答の決まりで最後まで進める（ARCHITECTURE D12）。

import { startRun } from '../../src/core/engine.js';
import { keyedUniform } from '../../src/core/rng.js';
import { loadParamFiles } from './params.js';
import { STUB_AREAS, stubSetup } from './stubAreas.js';

// 実際の領域か仮の領域でゲームを作る。setup を省くと仮の開始設定を seed から作る。
export function makeGame({ seed = 1, areas = STUB_AREAS, setup, params = loadParamFiles(), options = { strict: true }, setupOptions = {} } = {}) {
  return startRun({ params, setup: setup ?? stubSetup({ seed, ...setupOptions }), areas, options });
}

// 回答の決まり: いつも最初の選択肢。
export const answerFirst = (pending) => pending.instance.options[0].id;

// 回答の決まり: 選択ごとに決まった乱数で選ぶ（同じ seed と同じ選択なら同じ答え）。
export function answerKeyed(seed) {
  return (pending) => {
    const options = pending.instance.options;
    return options[Math.floor(keyedUniform(seed, 'answer', pending.decisionId) * options.length)].id;
  };
}

// 回答の決まり: 選択の id ごとに選ぶ選択肢を決め、ないものは fallback に任せる。
export function answerWith(map, fallback = answerFirst) {
  return (pending) => {
    const pick = map[pending.choiceId];
    if (pick && pending.instance.options.some((o) => o.id === pick)) return pick;
    return fallback(pending);
  };
}

// RESULT まで進める。onStep(game, result) を毎回呼ぶ。
export function runToEnd(game, answer = answerFirst, { maxSteps = 5000, onStep, finish = true } = {}) {
  let steps = 0;
  let choices = 0;
  while (game.status === 'RUNNING' || game.status === 'CHOICE') {
    if (steps >= maxSteps) throw new Error(`run did not end within ${maxSteps} steps`);
    steps += 1;
    let result;
    if (game.status === 'CHOICE') {
      choices += 1;
      const pending = game.state.pending;
      result = game.choose(pending.decisionId, answer(pending, game));
    } else {
      result = game.advance();
    }
    if (onStep) onStep(game, result);
  }
  if (finish && game.status === 'EPILOGUE') game.finishEpilogue();
  return { steps, choices };
}

// 開始設定と操作の列（opLog）から人生をやり直す（AT14）。
export function replayOps({ setup, opLog, areas = STUB_AREAS, params = loadParamFiles(), options = { strict: true } }) {
  const game = startRun({ params, setup, areas, options });
  let i = 0;
  for (let guard = 0; guard < 20000; guard += 1) {
    const op = opLog[i];
    if (game.status === 'RUNNING' || game.status === 'CHOICE') {
      // 利用者の操作（act）は、同じ step の進行・回答の前に呼ぶ（DREAM の全体構成の変更2）。
      if (op && op.op === 'act' && op.step === game.state.run.stepCount) {
        game.act(op.id, op.args);
        i += 1;
      } else if (op && op.op === 'endObservation' && op.step === game.state.run.stepCount) {
        game.endObservation();
        i += 1;
      } else if (game.status === 'CHOICE') {
        if (!op || op.op !== 'choose' || op.decisionId !== game.state.pending.decisionId) throw new Error(`replay: expected an answer to ${game.state.pending.decisionId}`);
        game.choose(op.decisionId, op.optionId);
        i += 1;
      } else game.advance();
    } else if (game.status === 'EPILOGUE' && op && op.op === 'finishEpilogue') {
      game.finishEpilogue();
      i += 1;
    } else break;
  }
  return game;
}

// 受け渡し欄（D2）に値を入れる仮の領域。timeBudget は生活（period 10）、activityHours は活動（period 20）の番号で書く。
export function withPeriodSlot(slot, value) {
  const spec = slot === 'timeBudget' ? { id: 'life', order: 10 } : { id: 'activity', order: 20 };
  return {
    id: spec.id,
    version: 'slot-1',
    register(reg) {
      reg.processor({
        id: `slot-${slot}`,
        phase: 'period',
        order: spec.order,
        run: (ctx) => { ctx.period[slot] = typeof value === 'function' ? value(ctx) : value; },
      });
    },
  };
}
