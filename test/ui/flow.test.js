// 全部の領域をつないだ画面の論理の通しの試験（UI D15。受入条件1・2の画面の論理の部分）。
// 「生まれる」1回から、選択に決まった規則で答えるだけで結果まで進む。動画の人と配信の人の両方で確かめる。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));

// 元の値を1から順に調べ、条件に合う最初の人生を使う。
function findMaster(pred) {
  for (let master = 1; master < 400; master += 1) {
    const setup = api.quickStart({ params, seeds: api.seedsFromMaster(master) });
    if (pred(setup)) return master;
  }
  throw new Error('no matching master seed');
}

function make(master) {
  const backend = createMemoryBackend();
  const ctrl = createController({
    api, params, ui, store: createSaveStore(backend), settings: { ...defaultSettings(ui), speed: 4 }, random: () => master,
  });
  let t = 0;
  ctrl.frame(t);
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  return { ctrl, backend, step };
}

// 選択には最後の選択肢以外から、選択ごとに決まった1つを選ぶ（いつも同じ答えで休止や上京ばかりにならないように）。
function answer(ctrl) {
  const c = ctrl.screen.choice;
  const options = c.pending.options;
  const n = options.length > 1 ? options.length - 1 : 1;
  let h = 0;
  for (const ch of c.pending.decisionId) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return options[h % n].id;
}

async function runLife(master) {
  const env = make(master);
  const { ctrl, step } = env;
  await ctrl.init();
  await ctrl.dispatch('born');
  const seen = { choices: 0, worksMax: 0, streamsMax: 0, lifeRows: 0, markers: 0, screens: new Set() };
  for (let i = 0; i < 60000 && !['result', 'error'].includes(ctrl.screen.name); i += 1) {
    seen.screens.add(ctrl.screen.name);
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      seen.choices += 1;
      await ctrl.dispatch('selectOption', answer(ctrl));
      await ctrl.dispatch('confirmChoice');
    }
    const obs = ctrl.obs;
    if (obs && ctrl.screen.name === 'observe') {
      seen.worksMax = Math.max(seen.worksMax, obs.works.total);
      seen.streamsMax = Math.max(seen.streamsMax, obs.streams ? obs.streams.count : 0);
      seen.lifeRows = Math.max(seen.lifeRows, obs.lifeStatus && obs.lifeStatus.rows ? obs.lifeStatus.rows.length : 0);
      seen.markers = Math.max(seen.markers, obs.markers.length);
    }
    step(ctrl.screen.name === 'epilogue' ? ui.epilogue.cardMs : 1000);
  }
  await ctrl.idle();
  return { ...env, seen };
}

function checkResult({ ctrl, backend, seen }) {
  assert.equal(ctrl.screen.name, 'result');
  assert.ok(seen.screens.has('card') && seen.screens.has('observe') && seen.screens.has('epilogue'));
  assert.equal(backend.slots.current.status, 'RESULT');
  const ids = ctrl.screen.summary.sections.map((s) => s.id);
  for (const id of ['persona', 'activity']) assert.ok(ids.some((x) => x.includes(id)), `summary section ${id}: ${ids.join(',')}`);
  assert.ok(ids.some((x) => x.startsWith('life.') || x === 'ending' || x === 'chronicle' || x === 'people'), `life sections: ${ids.join(',')}`);
  const cards = ctrl.screen.epilogue.cards;
  assert.ok(cards.length >= 1 && cards.every((c) => typeof c.text === 'string' && c.text.length > 0));
  assert.ok(seen.lifeRows > 0, '今の暮らしの行が読める');
  assert.ok(seen.markers > 0, '週グラフに出来事の印がある');
  const text = JSON.stringify(ctrl.screen.summary);
  assert.doesNotMatch(text, /総合点|勝敗|順位|ランク/, '結果に総合点や勝敗を出さない（15.5）');
}

test('画面: 生配信をしない人は、1タップから操作なしで結果まで進み、作品カードが読める', { timeout: 180000 }, async () => {
  const master = findMaster((s) => s.runSetup.persona.liveMode === 'off');
  const env = make(master);
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 60 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.obs.header.persona.liveMode, 'off');
  const life = await runLife(master);
  checkResult(life);
  assert.ok(life.seen.worksMax > 0, '作品カードがある');
});

test('画面: 配信の人は、1タップから結果まで進み、配信と配信コメントが読める', { timeout: 180000 }, async () => {
  const master = findMaster((s) => s.runSetup.persona.liveMode === 'regular');
  const life = await runLife(master);
  checkResult(life);
  assert.ok(life.seen.streamsMax > 0, '配信の記録がある');
});

test('画面: 作品の欄は並びを変え、続きを読み、開いた作品の詳細と作品コメントを読む', { timeout: 120000 }, async () => {
  const master = findMaster((s) => s.runSetup.persona.liveMode === 'off');
  const { ctrl, step } = make(master);
  await ctrl.init();
  await ctrl.dispatch('born');
  for (let i = 0; i < 6000 && (ctrl.screen.name !== 'observe' || ctrl.obs.works.total <= ui.works.pageSize); i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      await ctrl.dispatch('selectOption', answer(ctrl));
      await ctrl.dispatch('confirmChoice');
    }
    step(1000);
  }
  const w = ctrl.obs.works;
  assert.ok(w.total > ui.works.pageSize, `作品が1ページより多い: ${w.total}`);
  assert.equal(w.items.length, ui.works.pageSize);
  assert.ok(ctrl.actions().includes('worksMore'));
  await ctrl.dispatch('worksMore');
  assert.equal(ctrl.obs.works.items.length, Math.min(w.total, ui.works.pageSize * 2));
  await ctrl.dispatch('worksSort', 'top');
  const top = ctrl.obs.works.items.filter((x) => x.status === 'published');
  for (let k = 1; k < top.length; k += 1) assert.ok(top[k - 1].views >= top[k].views);
  const id = top[0].id;
  await ctrl.dispatch('openWork', id);
  assert.equal(ctrl.obs.workOpen, id);
  assert.equal(ctrl.obs.workDetail.work.id, id);
  assert.equal(ctrl.obs.workDetail.comments.label, '作品コメント');
  assert.deepEqual(ctrl.sessionInfo().reasons.filter((r) => r !== 'choice'), [], '作品を見ても止まらない');
  await ctrl.dispatch('closeWork');
  assert.equal(ctrl.obs.workDetail, null);
});
