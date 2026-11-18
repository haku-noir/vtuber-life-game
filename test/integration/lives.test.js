// 実際の人物・活動・生活で人生を画面なしで最後まで動かす通し試験（ARCHITECTURE D12、仕様21.2）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { weekCount } from '../../src/core/calendar.js';
import { loadGame, startRun as startRunEngine } from '../../src/core/engine.js';
import { hashJson } from '../../src/core/hash.js';
import { keyedUniform } from '../../src/core/rng.js';
import { buildRegistry } from '../../src/core/registry.js';
import { replayOps } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { AREAS, answerFor, findSeed, majorChoices, runLife, setupFor, statusPeriods } from './support.js';

const LIFE_LIMIT_MS = 10000; // 1つの人生の上限（目標2秒。D12）
const VIDEO_SEED = findSeed((s) => s.runSetup.persona.format === 'video' && s.runSetup.persona.liveMode === 'off');
const STREAM_SEED = findSeed((s) => s.runSetup.persona.format === 'stream' && s.runSetup.persona.liveMode === 'regular');

function report(t, life) {
  t.diagnostic(`seed ${life.seed} ${life.policyName}: ${life.runMs.toFixed(0)} ms, save ${(life.saveBytes / 1e6).toFixed(2)} MB (${life.saveMs.toFixed(0)} ms), major choices ${majorChoices(life.game.state)}, end ${life.game.state.run.end.reason}`);
}

test('AT26: 一度も配信しない動画の人生が、入力なしの開始から結果まで成立する', (t) => {
  const life = runLife(VIDEO_SEED, 'videoOnly');
  report(t, life);
  const s = life.game.state;
  assert.equal(life.game.status, 'RESULT');
  assert.equal(s.run.end.reason, 'period_limit');
  assert.equal(s.weeks.length, weekCount(s.run.startDate, s.run.end.date));
  assert.ok(s.weeks.every((w) => w.averageConcurrent === null && w.regularStreamMinutes === 0 && w.specialPeakConcurrent === null && w.liveChatCount === 0));
  assert.ok(!s.personas[0].history.some((h) => h.field === 'liveMode'), 'liveMode stays off');
  assert.equal(s.personas[0].liveMode, 'off');
  assert.ok(s.releases.filter((r) => r.status === 'published').length >= 24, 'works keep coming');
  assert.ok(s.weeks.some((w) => w.workCommentCount > 0), 'work comments without live chat');
  assert.equal(s.epilogue.kind, 'snapshot');
  assert.equal(s.summary.sections[0].id, 'persona');
  assert.ok(life.runMs < LIFE_LIMIT_MS, `${life.runMs} ms`);
});

test('core: 配信の人生も結果まで動き、配信した週にだけ同接が出る', (t) => {
  const life = runLife(STREAM_SEED, 'keepGoing');
  report(t, life);
  const s = life.game.state;
  assert.equal(life.game.status, 'RESULT');
  const streamed = s.weeks.filter((w) => w.regularStreamMinutes > 0);
  assert.ok(streamed.length > s.weeks.length / 2, `${streamed.length} of ${s.weeks.length} weeks streamed`);
  assert.ok(streamed.every((w) => w.averageConcurrent !== null));
  assert.ok(s.weeks.filter((w) => w.regularStreamMinutes === 0).every((w) => w.averageConcurrent === null));
  assert.ok(life.runMs < LIFE_LIMIT_MS, `${life.runMs} ms`);
});

test('AT03（実際の領域）: 重大選択への回答だけで最後まで進み、毎月・毎週の入力待ちがない', () => {
  for (const life of [runLife(VIDEO_SEED, 'videoOnly'), runLife(STREAM_SEED, 'keepGoing'), runLife(2, 'keyed')]) {
    assert.equal(life.firstStatus, 'RUNNING', 'no input before the run starts');
    assert.deepEqual(life.stops.other, []);
    assert.equal(life.inputs, majorChoices(life.game.state), 'every input answered a major choice');
    assert.ok(life.stops.choice <= life.inputs);
  }
});

test('AT91: 入力なしの開始（QS1）から、画面の入口と停止の制御だけで結果まで進む', () => {
  const seed = 2;
  const params = loadParamFiles();
  const setup = api.quickStart({ params, seeds: api.seedsFromMaster(seed) });
  const game = api.startRun({ params, setup });
  assert.equal(game.status, 'RUNNING');
  const session = api.createSession(game, { speed: 4 });
  let inputs = 0;
  for (let i = 0; i < 100000 && game.status !== 'RESULT'; i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.view('pending');
      const option = p.options[Math.floor(keyedUniform(seed, 'answer', p.decisionId) * p.options.length)];
      game.choose(p.decisionId, option.id);
      inputs += 1;
    } else if (game.status === 'EPILOGUE') game.finishEpilogue();
    else session.tick(250);
  }
  assert.equal(game.status, 'RESULT');
  const reference = runLife(seed, 'keyed');
  assert.equal(inputs, reference.inputs, 'only the major choices were answered');
  assert.equal(game.save(), reference.text, 'the session and the plain loop give the same life');
});

test('AT75: 自然体の初期値のまま、性格の入力や毎週のRP操作なしに一周を終えられる', () => {
  const life = runLife(2, 'keyed');
  assert.deepEqual(life.setup.runSetup.personaStyle, { primary: 'natural', secondary: null });
  assert.equal(life.game.status, 'RESULT');
  const choices = [...buildRegistry(AREAS).finalize().choices.keys()];
  assert.ok(!choices.some((id) => /style|persona|rp\b/i.test(id)), 'no choice asks for a personality');
  assert.deepEqual(life.game.state.setup.runSetup.personaStyle, life.setup.runSetup.personaStyle);
});

test('AT14（実際の領域）: 同じ開始設定と操作の列から同じ人生になり、途中で保存して読み込んでも続きが同じ', () => {
  const life = runLife(STREAM_SEED, 'keyed');
  const params = loadParamFiles();
  const again = replayOps({ setup: life.setup, opLog: life.game.state.opLog, areas: AREAS, params, options: { strict: false } });
  assert.equal(stateHash(again.state), stateHash(life.game.state));
  assert.deepEqual(again.state.weeks, life.game.state.weeks);
  assert.deepEqual(again.state.ledger, life.game.state.ledger);
  assert.deepEqual(again.state.events, life.game.state.events);
  assert.deepEqual(again.state.epilogue, life.game.state.epilogue);

  const answer = answerFor('keyed', STREAM_SEED);
  const game = startRunEngine({ params, setup: life.setup, areas: AREAS, options: { strict: false } });
  const savedAt = [];
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    const s = game.state;
    const midweek = game.status === 'RUNNING' && s.week && s.run.date > s.week.startDate;
    if ((game.status === 'CHOICE' && !savedAt.includes('choice')) || (midweek && s.run.stepCount > 300 && !savedAt.includes('midweek'))) {
      const kind = game.status === 'CHOICE' ? 'choice' : 'midweek';
      savedAt.push(kind);
      const loaded = loadGame({ params, text: game.save(), areas: AREAS });
      assert.equal(loaded.ok, true, loaded.detail);
      const g = loaded.game;
      for (let k = 0; k < 20000 && (g.status === 'RUNNING' || g.status === 'CHOICE'); k += 1) {
        if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answer(g.state.pending));
        else g.advance();
      }
      g.finishEpilogue();
      assert.equal(stateHash(g.state), stateHash(life.game.state), kind);
    }
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.deepEqual(savedAt.sort(), ['choice', 'midweek']);
});

test('AT20: 低い知名度でも長く続く人生、兼業の人生、休止で縮む人生を固定シードで確かめる', (t) => {
  // 低い知名度: 観察の上限まで続き、登録者が3,000人未満で、作品を出し続けた人生。
  let low = null;
  for (let seed = 1; seed <= 40 && !low; seed += 1) {
    const life = runLife(seed, 'keyed');
    const s = life.game.state;
    if (s.run.end.reason === 'period_limit' && s.channels[0].subscribers < 3000 && s.releases.length >= 24) low = life;
  }
  assert.ok(low, 'a long low-profile life exists among the fixed seeds');
  t.diagnostic(`low profile: seed ${low.seed}, ${low.game.state.channels[0].subscribers} subscribers, ${low.game.state.releases.length} works`);

  // 兼業: 会社員・交代勤務のまま、全期間で本業の収入があり、作品を出し続けた人生。
  const jobSeed = findSeed((s) => ['salary', 'shift'].includes(s.person.work.profile));
  const job = runLife(jobSeed, 'keepGoing');
  const months = Object.values(job.game.state.ledger.months).filter((m) => m.closed && m.to - m.from >= 28);
  assert.ok(months.every((m) => m.entries.some((e) => e.kind === 'jobIncome' && e.amountYen > 0)), 'job income every full month');
  assert.ok(job.game.state.releases.filter((r) => r.status === 'published').length >= 12);

  // 休止で縮む: 休止の間は新しい作品を出さず、新規登録が休止の前より減る。
  let rest = null;
  for (let seed = 1; seed <= 60 && !rest; seed += 1) {
    const life = runLife(seed, 'takeRest');
    const hiatus = statusPeriods(life.game.state).find((p) => p.status === 'hiatus' && p.to - p.from >= 28 && p.from - life.game.state.run.startDate >= 26 * 7);
    if (hiatus) rest = { life, hiatus };
  }
  assert.ok(rest, 'a life with a hiatus of 4 weeks or more exists among the fixed seeds');
  const s = rest.life.game.state;
  const { from, to } = rest.hiatus;
  assert.ok(!s.releases.some((r) => r.publishDate !== null && r.publishDate >= from && r.publishDate < to), 'no new works during the hiatus');
  const during = s.weeks.filter((w) => w.startDate >= from && w.endDate <= to);
  const before = s.weeks.filter((w) => w.endDate <= from).slice(-13);
  const mean = (ws) => ws.reduce((n, w) => n + w.newSubscribers, 0) / ws.length;
  assert.ok(during.length >= 3);
  assert.ok(mean(during) < mean(before), `new subscribers ${mean(before).toFixed(1)} -> ${mean(during).toFixed(1)} per week`);
  t.diagnostic(`hiatus: seed ${rest.life.seed}, ${during.length} weeks, new subscribers ${mean(before).toFixed(1)} -> ${mean(during).toFixed(1)} per week`);
});

test('AT72（一部）: 休止と仕事の変更の前後で、基本気質の値とハッシュが変わらない', () => {
  let found = null;
  for (let seed = 1; seed <= 60 && !found; seed += 1) {
    const life = runLife(seed, 'takeRest');
    const kinds = new Set(life.game.state.areas.life.history.map((h) => h.kind));
    if (kinds.has('hiatus') && kinds.has('job')) found = life;
  }
  assert.ok(found, 'a life with both a hiatus and a job change exists among the fixed seeds');
  const person = found.game.state.setup.person;
  const fresh = setupFor(found.seed).person;
  assert.deepEqual(person.coreDisposition, fresh.coreDisposition);
  assert.equal(person.coreDispositionHash, fresh.coreDispositionHash);
  assert.equal(hashJson(person.coreDisposition), person.coreDispositionHash);
  const loaded = loadGame({ params: loadParamFiles(), text: found.text, areas: AREAS });
  assert.equal(loaded.ok, true, loaded.detail);
  assert.equal(loaded.game.state.setup.person.coreDispositionHash, person.coreDispositionHash);
});

test('core: 実際の領域での一周の時間・保存の大きさ・重大選択の数（測定）', (t) => {
  const lives = [];
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) lives.push(runLife(seed, 'keyed'));
  const ms = lives.map((l) => l.runMs);
  const bytes = lives.map((l) => l.saveBytes);
  const choices = lives.map((l) => majorChoices(l.game.state));
  t.diagnostic(`8 lives (answerKeyed): run ${Math.min(...ms).toFixed(0)}-${Math.max(...ms).toFixed(0)} ms, save ${(Math.min(...bytes) / 1e6).toFixed(2)}-${(Math.max(...bytes) / 1e6).toFixed(2)} MB, major choices mean ${(choices.reduce((a, b) => a + b, 0) / choices.length).toFixed(2)}`);
  assert.ok(ms.every((x) => x < LIFE_LIMIT_MS));
  assert.ok(bytes.every((b) => b < 20000000), 'saves fit the UI import limit (import.maxBytes)');
  const biggest = lives.reduce((a, b) => (a.saveBytes > b.saveBytes ? a : b));
  const t0 = performance.now();
  const loaded = loadGame({ params: loadParamFiles(), text: biggest.text, areas: AREAS });
  const loadMs = performance.now() - t0;
  assert.equal(loaded.ok, true, loaded.detail);
  t.diagnostic(`load of the biggest save (${(biggest.saveBytes / 1e6).toFixed(2)} MB): ${loadMs.toFixed(0)} ms`);
  assert.ok(loadMs < 5000);
});
