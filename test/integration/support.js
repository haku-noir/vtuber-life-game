// 通し試験の補助（核）: 実際の人物・活動・生活で、入力なしの開始（QS1）から結果まで動かす（ARCHITECTURE D12）。
// 回答は「いつも最初の選択肢」にしない。選択ごとに決まった乱数で選ぶ answerKeyed と、いくつかの固定の方針を使う。

import { AREAS } from '../../src/areas.js';
import { startRun } from '../../src/core/engine.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { answerKeyed, answerWith } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';

export { AREAS };

// 固定の方針（選択の id → 選ぶ選択肢）。書いていない選択は answerKeyed に任せる。
export const POLICIES = Object.freeze({
  keyed: {},
  // 活動を終えず、休止からは戻る。
  keepGoing: { 'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back' },
  // 一度も配信しない（配信を始めない、形式を変えない）。
  videoOnly: {
    'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back',
    'activity.video_to_live': 'keep', 'activity.format_review': 'keep',
  },
  // 休養の相談では休み、休止からは戻る。
  takeRest: { 'life.rest.consider': 'rest', 'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back' },
});

export function answerFor(policyName, seed) {
  return answerWith(POLICIES[policyName], answerKeyed(seed));
}

export function setupFor(seed, params = loadParamFiles()) {
  return quickStartWith({ params, seeds: seedsFromMaster(seed), areas: AREAS });
}

// 開始設定の条件に合う最初の seed（1から順に。開始設定だけを作るので速い）。
export function findSeed(test, { from = 1, to = 500 } = {}) {
  const params = loadParamFiles();
  for (let seed = from; seed <= to; seed += 1) {
    if (test(setupFor(seed, params))) return seed;
  }
  throw new Error('no seed matched');
}

const cache = new Map();

// 1つの人生を結果まで動かし、かかった時間、止まった回数、保存の大きさを返す（同じ seed と方針は使い回す）。
export function runLife(seed, policyName = 'keyed') {
  const key = `${seed}/${policyName}`;
  if (cache.has(key)) return cache.get(key);
  const params = loadParamFiles();
  const answer = answerFor(policyName, seed);
  const t0 = performance.now();
  const setup = setupFor(seed, params);
  const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
  const firstStatus = game.status;
  const stops = { choice: 0, other: [] };
  let inputs = 0;
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      game.choose(game.state.pending.decisionId, answer(game.state.pending));
      inputs += 1;
      continue;
    }
    const r = game.advance();
    if (r.status === 'CHOICE') stops.choice += 1;
    else if (r.status !== 'RUNNING' && r.status !== 'EPILOGUE') stops.other.push(r.status);
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  const runMs = performance.now() - t0;
  const t1 = performance.now();
  const text = game.save();
  const saveMs = performance.now() - t1;
  const life = { seed, policyName, setup, game, firstStatus, stops, inputs, runMs, saveMs, saveBytes: Buffer.byteLength(text, 'utf8'), text };
  cache.set(key, life);
  return life;
}

// 名義の状態の区間（[from, to) と状態）。
export function statusPeriods(state) {
  const persona = state.personas[0];
  const out = [];
  let since = state.run.startDate;
  let status = 'active';
  for (const h of persona.history) {
    if (h.field !== 'status') continue;
    out.push({ status, from: since, to: h.date });
    status = h.to;
    since = h.date;
  }
  out.push({ status, from: since, to: state.run.end ? state.run.end.date : state.run.date });
  return out.filter((p) => p.to > p.from);
}

export function majorChoices(state) {
  return state.decisions.filter((d) => d.status === 'answered').length;
}
