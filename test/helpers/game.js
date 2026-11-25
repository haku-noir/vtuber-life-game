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

// 回答の決まり（AT104。OMAKASE D10）: おまかせの人生が決めた選択（decisionId → optionId）は同じ選択肢を答え、
// ほかは fallback に任せる。reviews（decisionId → 見直しの引数）があれば、その選択に答える前に、おまかせの人生で公開表現が
// 決めた見直し（転換期の選択に畳んだ欄。EXPRESSION D10）と同じものを操作 expression.style.review で送る。
export function answerLike(decided, fallback = answerFirst, reviews = null) {
  return (pending, game) => {
    if (reviews && reviews.has(pending.decisionId)) game.act('expression.style.review', { decisionId: pending.decisionId, ...reviews.get(pending.decisionId) });
    return decided.has(pending.decisionId) ? decided.get(pending.decisionId) : fallback(pending, game);
  };
}

// おまかせの人生で公開表現が決めた見直し（decisionId → { mode }）。記録の決めた人が omakase のもの。
export function omakaseReviews(state) {
  const out = new Map();
  for (const e of state.events) {
    if (e.area !== 'expression' || !['expression.style.kept', 'expression.style.changed'].includes(e.textKey) || !e.args || e.args.decidedBy !== 'omakase') continue;
    out.set(e.args.decisionId, { mode: e.args.mode ?? 'keep' });
  }
  return out;
}

// おまかせで決めた回答（decisionId → optionId）。
export function omakaseDecisions(state) {
  return new Map(state.decisions.filter((d) => d.status === 'answered' && d.by === 'omakase').map((d) => [d.decisionId, d.optionId]));
}

// 比べるための写し（AT104）: 決めた人と理由（選択の記録、公開表現の見直しの記録と見せ方の履歴、結果の振り返り）、おまかせの状態、
// 操作の列を除く。ほかの状態はすべて残す。
export function withoutDecider(state) {
  const s = JSON.parse(JSON.stringify(state));
  delete s.omakase;
  delete s.opLog;
  for (const d of s.decisions) delete d.by;
  for (const e of s.events) {
    if (e.choice) {
      delete e.choice.by;
      delete e.choice.because;
    }
    // 公開表現の見直しの記録の決めた人と理由（EXPRESSION D10）。
    if (e.area === 'expression' && e.args) {
      delete e.args.decidedBy;
      delete e.args.because;
    }
  }
  // 結果の振り返りの行の決めた人（公開表現の見直しの行の「（おまかせ）」）。
  const strip = (v) => {
    if (Array.isArray(v)) v.forEach(strip);
    else if (v && typeof v === 'object') {
      delete v.decidedBy;
      delete v.because;
      Object.values(v).forEach(strip);
    }
  };
  if (s.summary) strip(s.summary);
  const x = s.areas && s.areas.expression;
  if (x && x.personas) {
    for (const entry of Object.values(x.personas)) {
      for (const st of entry.styles ?? []) {
        delete st.decidedBy;
        delete st.because;
      }
    }
  }
  return s;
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
