// QS1の開始から最初の公開活動までの試験（PERSON「実装と確認」の2、goalの受入条件の3行目）。
// 画面と同じ入口 src/api.js を使い、実際の人物と活動の領域で動かす（生活は空の入口のまま）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { startRun as engineStartRun } from '../../src/core/engine.js';
import { hashJson } from '../../src/core/hash.js';
import { AREAS } from '../../src/areas.js';
import { loadParamFiles } from '../helpers/params.js';

const params = loadParamFiles();

// 形式ごとに、条件に合う最初の元の値を1から順に探す（固定のseed）。
function firstSeed(test) {
  for (let m = 1; m < 5000; m += 1) {
    const setup = api.quickStart({ params, seeds: api.seedsFromMaster(m) });
    if (test(setup)) return m;
  }
  throw new Error('no seed found');
}

const VIDEO_SEED = firstSeed((s) => s.runSetup.persona.format === 'video');
const STREAM_SEED = firstSeed((s) => s.runSetup.persona.format === 'stream');

function qs1(master) {
  const seeds = api.seedsFromMaster(master);
  const setup = api.quickStart({ params, seeds });
  const card = api.describeSetup({ params, setup });
  const game = api.startRun({ params, setup });
  return { seeds, setup, card, game };
}

test('受入条件3: 固定のseedでQS1の開始から最初の公開活動まで（動画の人生）', () => {
  const { seeds, setup, card, game } = qs1(VIDEO_SEED);
  assert.deepEqual(setup.seeds, seeds);
  assert.equal(card.card.title, 'この人の人生が始まります');
  assert.equal(game.status, 'RUNNING');
  const header = game.view('header');
  assert.equal(header.persona.label, setup.runSetup.persona.label);
  assert.equal(header.persona.format, 'video');
  assert.equal(header.persona.liveMode, 'off');
  const debut = game.view('events', { limit: 20 }).filter((e) => /デビュー/.test(e.text));
  assert.equal(debut.length, 1, 'the debut work is published at the start');
  assert.equal(debut[0].date, header.startDate);
  assert.equal(debut[0].releaseId, 'rl0001');
  // 状態を直に見て、最初の公開物がデビュー日に公開済みであることを確かめる。
  const raw = engineStartRun({ params, setup, areas: AREAS });
  const first = raw.state.releases[0];
  assert.equal(first.status, 'published');
  assert.equal(first.publishDate, setup.person.startDate);
  assert.equal(raw.state.run.startDate, setup.person.startDate);
});

test('受入条件3: 固定のseedでQS1の開始から最初の公開活動まで（配信の人生は最初の境界で初配信）', () => {
  const { setup, game } = qs1(STREAM_SEED);
  assert.equal(game.view('header').persona.liveMode, 'regular');
  game.advance();
  const debut = game.view('events', { limit: 50 }).filter((e) => /初配信/.test(e.text));
  assert.equal(debut.length, 1, 'the debut stream happens in the first period');
  assert.equal(debut[0].date, game.view('header').startDate);
  const raw = engineStartRun({ params, setup, areas: AREAS });
  raw.advance();
  const rec = raw.state.events.find((e) => e.textKey === 'activity.debut');
  assert.equal(rec.date, setup.person.startDate);
});

test('AT02: QS1は入力なしで全項目に有効な初期値が入り、編集なしでゲームを始めて進められる', () => {
  for (const master of [VIDEO_SEED, STREAM_SEED, 1, 2, 3]) {
    const { game } = qs1(master);
    for (let i = 0; i < 30 && game.status === 'RUNNING'; i += 1) game.advance();
    assert.ok(['RUNNING', 'CHOICE'].includes(game.status), game.status);
    assert.equal(game.error, null);
  }
});

test('AT72（一部）: 基本気質の値とハッシュは自動進行・保存・読込みの前後で一致する', () => {
  const { setup, game } = qs1(VIDEO_SEED);
  const hash = hashJson(setup.person.coreDisposition);
  for (let i = 0; i < 40 && game.status === 'RUNNING'; i += 1) game.advance();
  const loaded = api.loadGame({ params, text: game.save() });
  assert.ok(loaded.ok, loaded.reason);
  for (let i = 0; i < 40 && loaded.game.status === 'RUNNING'; i += 1) loaded.game.advance();
  for (const g of [game, loaded.game]) {
    const p = g.view('person.profile');
    assert.deepEqual(p.disposition, api.startRun({ params, setup }).view('person.profile').disposition);
  }
  const raw = engineStartRun({ params, setup, areas: AREAS });
  for (let i = 0; i < 40 && raw.status === 'RUNNING'; i += 1) raw.advance();
  assert.equal(hashJson(raw.state.setup.person.coreDisposition), hash);
  assert.equal(raw.state.setup.person.coreDispositionHash, hash);
});

test('person: 「この人について」はゲームの読取りでも同じ内容を返し、所属の表示名を持つ', () => {
  const { setup, card, game } = qs1(1);
  const p = game.view('person.profile');
  assert.deepEqual(p.card, card.card);
  assert.deepEqual(p.digest, card.digest);
  assert.ok(['個人で活動', '小さな事務所に所属', '大きな事務所に所属'].includes(p.affiliation.label));
  assert.equal(p.affiliation.value, setup.person.affiliation);
});
