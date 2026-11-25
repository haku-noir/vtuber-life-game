// 通し試験の補助（核）: 実際の人物・年代・活動・生活・夢で、入力なしの開始（QS1）から結果まで動かす（ARCHITECTURE D12）。
// 回答は「いつも最初の選択肢」にしない。選択ごとに決まった乱数で選ぶ answerKeyed と、いくつかの固定の方針を使う。
// 別年代の人生（ERA D10）と、名義の交代（転生・合格・独立・解散。ERA D8）の人生もここで作る。

import { AREAS } from '../../src/areas.js';
import { startRun } from '../../src/core/engine.js';
import { keyedUniform, seedsFromMaster } from '../../src/core/rng.js';
import { pickSetupItemWith, quickStartWith, rerollSetupWith } from '../../src/core/setup.js';
import { answerKeyed } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';

export { AREAS };

// 固定の方針（選択の id → 選ぶ選択肢。配列なら出ている最初のもの）。書いていない選択は answerKeyed に任せる。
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
  // 所属の機会をいつも取る: 事務所に入り、オーディションに応募し、独立し、解散の後は別の名義で始め直す（ERA D7、D8）。
  careers: {
    'era.agency.offer': 'join', 'era.audition': 'apply', 'era.independence': 'leave', 'era.agency.dissolve': ['reborn', 'prep_quick'],
    'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back',
  },
  // 活動の区切りでは別の名義で始め直す（転生。ERA D9）。
  reborn: { 'life.end.consider': 'reborn', 'life.rest.return': 'back', 'life.family.return': 'back' },
  // 形式の見直しで録音の音声作品（audio）が出たら移り、配信を始めず、名義を替えない（DREAM D13、受入条件3行目）。
  toAudio: {
    'activity.format_review': ['to_audio', 'keep'], 'activity.video_to_live': 'keep',
    'era.agency.offer': 'keep', 'era.audition': 'keep', 'era.independence': 'stay',
    'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back',
  },
  // 企画の話をいつも引き受ける（費用を確保できないときは小さい案）。活動を終えない（DREAM D8）。
  dreamer: {
    'dream.live.offer': ['accept', 'smaller'], 'dream.song.offer': ['accept', 'cheaper'], 'dream.anime.offer': 'accept',
    'dream.voice.offer': 'accept', 'dream.game.offer': 'accept',
    'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back',
  },
});

export function answerFor(policyName, seed) {
  const map = POLICIES[policyName];
  const keyed = answerKeyed(seed);
  return (pending) => {
    const ids = pending.instance.options.map((o) => o.id);
    for (const pick of [].concat(map[pending.choiceId] ?? [])) if (ids.includes(pick)) return pick;
    return keyed(pending);
  };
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

// 開始設定から結果まで動かす（別年代の人生のように、seed から作らない開始設定に使う）。
export function runSetup(setup, answer, params = loadParamFiles()) {
  const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  return game;
}

// seed の人生を結果まで動かし、その結果から開始年だけを変えた別年代の人生を、同じ方針で結果まで動かす（ERA D10）。
export function alternateLife(seed, startYear, policyName = 'keyed') {
  const base = runLife(seed, policyName);
  const setup = base.game.alternateEraSetup({ startYear });
  return { base, setup, game: runSetup(setup, answerFor(policyName, seed)) };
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

// おまかせの人生（OMAKASE D9、D10）: 開始の直後（最初の advance の前）に入れるか（on）、切ったまま、seed の開始設定から
// 結果まで動かす。止まった選択だけを方針 policyName の回答で答え、止まった選択の id・対話の注記・決めきれない印を残す。
const omakaseCache = new Map();
export function runOmakaseLife(seed, { on = true, policyName = 'keyed' } = {}) {
  const key = `${seed}/${policyName}/${on}`;
  if (omakaseCache.has(key)) return omakaseCache.get(key);
  const params = loadParamFiles();
  const answer = answerFor(policyName, seed);
  const setup = setupFor(seed, params);
  const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
  if (on) game.act('core.omakase', { on: true });
  const stops = [];
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      stops.push({ choiceId: p.choiceId, note: game.view('pending').omakaseNote, undecided: p.undecided === true });
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  const life = { seed, policyName, on, setup, game, stops };
  omakaseCache.set(key, life);
  return life;
}

export function majorChoices(state) {
  return state.decisions.filter((d) => d.status === 'answered').length;
}

// 開始前の設定で夢を選んだ開始設定（DREAM D4、PERSON D13）。dream は夢の項目の候補の id（例: 'D06'、'D01.appear'）。
export function setupWithDream(seed, dream, params = loadParamFiles()) {
  const setup = setupFor(seed, params);
  return dream ? pickSetupItemWith({ params, setup, key: 'v.dream', id: dream, areas: AREAS }) : setup;
}

// 夢を選んで始めた人生を結果まで動かす（runLife と同じ形を返す。同じ seed・方針・夢は使い回す）。
export function runDreamLife(seed, policyName = 'keyed', dream = null) {
  if (!dream) return runLife(seed, policyName);
  const key = `${seed}/${policyName}/${dream}`;
  if (cache.has(key)) return cache.get(key);
  const params = loadParamFiles();
  const t0 = performance.now();
  const setup = setupWithDream(seed, dream, params);
  const game = runSetup(setup, answerFor(policyName, seed), params);
  const runMs = performance.now() - t0;
  const t1 = performance.now();
  const text = game.save();
  const life = { seed, policyName, dream, setup, game, runMs, saveMs: performance.now() - t1, saveBytes: Buffer.byteLength(text, 'utf8'), text };
  cache.set(key, life);
  return life;
}

// 方針で動かしたときに、years 年以内に選択 choiceId で optionId を選ぶ最初の seed（そこで止めるので速い）。
export function findChoiceSeed(policyName, choiceId, optionId, { from = 1, to = 80, years = 5 } = {}) {
  const params = loadParamFiles();
  for (let seed = from; seed <= to; seed += 1) {
    const answer = answerFor(policyName, seed);
    const game = startRun({ params, setup: setupFor(seed, params), areas: AREAS, options: { strict: false } });
    const limit = game.state.run.startDate + Math.round(365.25 * years);
    for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE') && game.state.run.date < limit; i += 1) {
      if (game.status !== 'CHOICE') {
        game.advance();
        continue;
      }
      const p = game.state.pending;
      const pick = answer(p);
      if (p.choiceId === choiceId && pick === optionId) return seed;
      game.choose(p.decisionId, pick);
    }
  }
  throw new Error(`no seed chose ${choiceId} ${optionId}`);
}

// 公開表現の測定（EXPRESSION D15）の見直しの答え方: 転換期の選択の「キャラの続け方を見直す（任意）」に、選択ごとに決まった
// 乱数で答える。勧めているときは選べる見直しから一様に、勧めていないときは1割だけ既定でない見直しを選ぶ（ほかは送らない）。
// 別の見せ方は候補から一様に引く（副はなし）。送った見直しを tally に数える。
export function reviewKeyed(seed, tally) {
  return (game, pending) => {
    const v = game.view('expression.review');
    if (!v.offered) return;
    tally.offered += 1;
    if (v.suggested) tally.suggested += 1;
    const u = keyedUniform(seed, 'review', pending.decisionId);
    const modes = v.modes.map((m) => m.id);
    let mode = null;
    if (v.suggested) mode = modes[Math.floor(u * modes.length)];
    else if (u < 0.1) {
      const others = modes.filter((m) => m !== 'keep');
      mode = others[Math.floor((u / 0.1) * others.length)];
    }
    if (!mode) return;
    const args = { decisionId: pending.decisionId, mode };
    if (mode === 'restyle') {
      const list = v.candidates.filter((c) => !(v.current && c.id === v.current.primary));
      args.primary = list[Math.floor(keyedUniform(seed, 'restyle', pending.decisionId) * list.length)].id;
      args.secondary = null;
    }
    game.act('expression.style.review', args);
    tally.sent[mode] = (tally.sent[mode] ?? 0) + 1;
  };
}

// 公開表現の測定の人生: QS1（自然体）か、見せたいキャラをランダム変更（見た目と活動方針を残して1回引き直し）で引いた開始設定で、
// おまかせを切ったまま・開始の直後に入れて結果まで動かす。止まった選択は answerKeyed で答え、見直しは reviewKeyed で答える。
export function runExpressionLife(seed, { drawn = false, on = false } = {}) {
  const params = loadParamFiles();
  let setup = setupFor(seed, params);
  if (drawn) setup = rerollSetupWith({ params, setup, locks: ['look', 'policy'], areas: AREAS });
  const answer = answerKeyed(seed);
  const tally = { offered: 0, suggested: 0, sent: {} };
  const review = reviewKeyed(seed, tally);
  const t0 = performance.now();
  const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
  if (on) game.act('core.omakase', { on: true });
  const stops = [];
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      stops.push(p.choiceId);
      review(game, p);
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  const runMs = performance.now() - t0;
  const text = game.save();
  return { seed, drawn, on, setup, game, stops, review: tally, runMs, saveBytes: Buffer.byteLength(text, 'utf8') };
}
