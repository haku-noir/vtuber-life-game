// 画面の論理の試験（UI D1〜D11、D15）。偽の時計（frame に渡す時刻）と記憶の中の置き場で、
// 実際の src/api.js と今ある領域を動かす。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as realApi from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { LOAD_REASON } from '../../ui/app/labels.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));

// 人物の確認カードの文の形（PERSON D10）の見本。人物の文がまだ空の版でも、画面の扱いを確かめるために使う。
const SAMPLE_DESCRIBE = Object.freeze({
  card: { title: 'この人の人生が始まります', person: ['2019年4月に始まる', '24歳'], v: ['VT-07（テスト用のID）'] },
  digest: [{ age: 15, text: '歌の練習を始めた。' }, { age: 22, text: '会社に勤め始めた。' }, { age: 24, text: 'デビューした。' }],
  traits: ['歌は得意', '配信の経験はない'],
});

const withDescribe = { ...realApi, describeSetup: () => SAMPLE_DESCRIBE };

function make({ api = realApi, backend = createMemoryBackend(), speed = 1, seed = 11 } = {}) {
  let n = seed;
  const writes = [];
  const counted = {
    ...backend,
    async writeSwap(record) {
      writes.push(record);
      return backend.writeSwap(record);
    },
  };
  const ctrl = createController({
    api,
    params,
    ui,
    store: createSaveStore(counted),
    settings: { ...defaultSettings(ui), speed },
    random: () => n++,
    now: () => new Date(2026, 10, 18),
  });
  let t = 1000;
  ctrl.frame(t);
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  return { ctrl, backend, writes, step };
}

// 観察の画面まで進める（確認カードとダイジェストは時間で送る）。
async function toObserve(env) {
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
}

// 選択に最初の選択肢で答えながら、観察の画面で ms だけ進める（1フレームは maxTickMs の上限より長くてよい）。
function runFor(env, ms, frameMs = 250) {
  let left = ms;
  while (left > 0 && env.ctrl.screen.name === 'observe') {
    const c = env.ctrl.screen.choice;
    if (c && c.armed) {
      env.ctrl.dispatch('selectOption', c.pending.options[0].id);
      env.ctrl.dispatch('confirmChoice');
    }
    env.step(frameMs);
    left -= frameMs;
  }
}

const BANNED_ACTION = /reroll|random|lock|edit|redraw|rename|change(?:Person|V)/i;

test('AT92（一部）: 確認カードは約3秒で自動で閉じ、ランダム変更の操作を持たない', async () => {
  const env = make({ api: withDescribe });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  assert.equal(env.ctrl.screen.name, 'card');
  assert.deepEqual(env.ctrl.screen.card, SAMPLE_DESCRIBE.card);
  assert.deepEqual(env.ctrl.actions(), ['hold']);
  env.step(ui.confirmCard.autoCloseMs - 1);
  assert.equal(env.ctrl.screen.name, 'card');
  env.step(1);
  assert.equal(env.ctrl.screen.name, 'digest');
});

test('AT92（一部）: 確認カードを止めると閉じず、「このまま始める」と「Vの設定を少し変える」が出る', async () => {
  const env = make({ api: withDescribe });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  env.step(1000);
  await env.ctrl.dispatch('hold');
  // 止めた後は「このまま始める」と「Vの設定を少し変える」だけ（ランダム変更・人物の操作はない。CHARACTER D8）。
  assert.deepEqual(env.ctrl.actions(), ['startAsIs', 'adjust']);
  env.step(60000);
  assert.equal(env.ctrl.screen.name, 'card');
  await env.ctrl.dispatch('startAsIs');
  assert.equal(env.ctrl.screen.name, 'digest');
});

test('AT96: 開始前の画面は人物の文だけを出し、希少度・総合点・成功確率・予想登録者がなく、能力は閉じている', async () => {
  const env = make({ api: withDescribe });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  const card = env.ctrl.screen;
  assert.deepEqual(Object.keys(card).sort(), ['adjustable', 'card', 'elapsed', 'held', 'name', 'notices', 'seq', 'traits', 'world']);
  assert.deepEqual(card.traits, SAMPLE_DESCRIBE.traits);
  assert.equal(card.world, null);
  env.step(ui.confirmCard.autoCloseMs);
  const digest = env.ctrl.screen;
  assert.equal(digest.name, 'digest');
  assert.deepEqual(digest.scenes, SAMPLE_DESCRIBE.digest);
  assert.equal(digest.radarOpen, false);
  assert.deepEqual(Object.keys(digest).sort(), ['elapsed', 'held', 'index', 'name', 'radarOpen', 'scenes', 'seq', 'skills']);
  assert.deepEqual(Object.keys(digest.skills).sort(), ['axes', 'current', 'debut']);
  const text = JSON.stringify([card, digest]);
  assert.doesNotMatch(text, /rarity|score|probability|expected|希少|総合|成功確率|予想/);
  // 能力を開くと自動送りが止まり、「始める」が出る。
  await env.ctrl.dispatch('toggleRadar');
  assert.equal(env.ctrl.screen.radarOpen, true);
  assert.deepEqual(env.ctrl.actions(), ['next', 'start', 'toggleRadar']);
  env.step(60000);
  assert.equal(env.ctrl.screen.name, 'digest');
});

test('画面: ダイジェストは場面ごとに自動で送り、最後の後に観察の画面へ入る', async () => {
  const env = make({ api: withDescribe });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  env.step(ui.confirmCard.autoCloseMs);
  assert.equal(env.ctrl.screen.index, 0);
  env.step(ui.digest.sceneMs);
  assert.equal(env.ctrl.screen.index, 1);
  await env.ctrl.dispatch('next');
  assert.equal(env.ctrl.screen.index, 2);
  env.step(ui.digest.sceneMs);
  assert.equal(env.ctrl.screen.name, 'observe');
  assert.deepEqual(env.ctrl.sessionInfo().reasons, []);
});

test('画面: 人物の文が空の版では、確認カードの後にダイジェストを飛ばして観察に入り、デビューの帯を出す', async () => {
  const env = make();
  await toObserve(env);
  const s = env.ctrl.screen;
  assert.equal(typeof s.banner === 'string' || s.banner === null, true);
  assert.equal(env.ctrl.obs.header.persona.status, 'active');
  assert.ok(env.ctrl.obs.events.v.length >= 1);
});

test('AT127: どの画面の操作にも、人物の引き直し・ランダム変更・ロック・編集がない', async () => {
  const env = make({ api: withDescribe, speed: 4 });
  const seen = new Set();
  const record = () => {
    for (const a of env.ctrl.actions()) seen.add(a);
  };
  await env.ctrl.init();
  record();
  await env.ctrl.dispatch('born');
  record();
  await env.ctrl.dispatch('hold');
  record();
  await env.ctrl.dispatch('startAsIs');
  record();
  await env.ctrl.dispatch('skip');
  record();
  for (let i = 0; i < 400 && env.ctrl.screen.name === 'observe'; i += 1) {
    record();
    runFor(env, 2000, 1000);
  }
  await env.ctrl.dispatch('askEnd');
  record();
  await env.ctrl.dispatch('confirmDialog');
  record();
  await env.ctrl.dispatch('hold');
  record();
  await env.ctrl.dispatch('toResult');
  record();
  assert.equal(env.ctrl.screen.name, 'result');
  assert.ok(seen.size > 10);
  assert.deepEqual([...seen].filter((a) => BANNED_ACTION.test(a)), []);
});

test('AT24（一部）: 停止／再開は手動の理由だけを変え、閲覧の操作は停止の理由を変えない', async () => {
  const env = make();
  await toObserve(env);
  await env.ctrl.dispatch('togglePause');
  assert.deepEqual(env.ctrl.sessionInfo().reasons, ['manual']);
  const date = env.ctrl.obs.header.date;
  env.step(250);
  env.step(250);
  assert.equal(env.ctrl.obs.header.date, date);
  for (const [type, payload] of [['toggleProfile'], ['toggleProfile'], ['loadOlderEvents', 'v'], ['openSettings'], ['closeSettings'], ['setSetting', { key: 'density', value: 'few' }]]) {
    await env.ctrl.dispatch(type, payload);
    assert.deepEqual(env.ctrl.sessionInfo().reasons, ['manual'], type);
  }
  await env.ctrl.dispatch('togglePause');
  assert.deepEqual(env.ctrl.sessionInfo().reasons, []);
  await env.ctrl.dispatch('toggleProfile');
  assert.deepEqual(env.ctrl.sessionInfo().reasons, []);
});

test('AT24（一部）: 隠れると非表示の理由で止まり、戻ると自動で再開し、離れていた分を追いつかない', async () => {
  const env = make({ speed: 4 });
  await toObserve(env);
  runFor(env, 5000);
  const before = env.ctrl.obs.header.date;
  env.ctrl.setVisible(false);
  assert.deepEqual(env.ctrl.sessionInfo().reasons, ['hidden']);
  env.step(250);
  env.step(10 * 60 * 1000);
  assert.equal(env.ctrl.obs.header.date, before);
  env.ctrl.setVisible(true);
  assert.deepEqual(env.ctrl.sessionInfo().reasons, []);
  const progress = env.ctrl.sessionInfo().monthProgress;
  env.step(10 * 60 * 1000); // 戻った最初のフレームの経過は0
  assert.equal(env.ctrl.obs.header.date, before);
  assert.equal(env.ctrl.sessionInfo().monthProgress, progress);
  env.step(250);
  assert.ok(env.ctrl.sessionInfo().monthProgress > progress || env.ctrl.obs.header.date !== before);
});

test('AT24（一部）: 手動で止めたまま隠れて戻っても、止まったまま', async () => {
  const env = make();
  await toObserve(env);
  await env.ctrl.dispatch('togglePause');
  env.ctrl.setVisible(false);
  env.ctrl.setVisible(true);
  assert.deepEqual(env.ctrl.sessionInfo().reasons, ['manual']);
});

test('画面: 速度は停止の制御の速度だけを変え、設定に覚える', async () => {
  const env = make();
  await toObserve(env);
  await env.ctrl.dispatch('setSpeed', 4);
  assert.equal(env.ctrl.sessionInfo().speed, 4);
  assert.equal(env.ctrl.settings.speed, 4);
  await env.ctrl.dispatch('speedDown');
  assert.equal(env.ctrl.sessionInfo().speed, 2);
  await env.ctrl.dispatch('setSpeed', 3);
  assert.equal(env.ctrl.sessionInfo().speed, 2);
  assert.deepEqual(env.ctrl.sessionInfo().reasons, []);
});

test('画面: 保存は開始の直後、境界の目安（月末など）、隠れるときに行う', async () => {
  const env = make({ speed: 4 });
  await toObserve(env);
  await env.ctrl.idle();
  assert.equal(env.writes.length, 1, '開始の直後');
  // 1か月より少し長く進めると、月末の目安で保存する。
  runFor(env, 26000);
  await env.ctrl.idle();
  assert.ok(env.writes.length >= 2, '月末');
  // 保存の目安のない境界まで進める（月末でない週の境界）。
  let n = env.writes.length;
  for (let i = 0; i < 200; i += 1) {
    const date = env.ctrl.obs.header.date;
    env.step(250);
    await env.ctrl.idle();
    if (env.ctrl.obs.header.date !== date && env.writes.length === n) break;
    n = env.writes.length;
  }
  env.ctrl.setVisible(false);
  await env.ctrl.idle();
  assert.equal(env.writes.length, n + 1, '隠れるとき');
  env.ctrl.setVisible(false);
  await env.ctrl.idle();
  assert.equal(env.writes.length, n + 1, '進んでいなければ保存しない');
  assert.equal(env.backend.slots.current.runId, env.writes[0].runId);
});

test('画面: 選択は出た直後は選べず、選んでから「これで決める」で確定し、回答の後に保存する', async () => {
  const env = make({ speed: 4 });
  await toObserve(env);
  for (let i = 0; i < 4000 && !env.ctrl.screen.choice && env.ctrl.screen.name === 'observe'; i += 1) env.step(250);
  const c = env.ctrl.screen.choice;
  assert.ok(c, 'この seed の人生は最初の数年で選択に出会う');
  assert.equal(c.armed, false);
  assert.deepEqual(env.ctrl.actions(), ['collapseChoice']);
  await env.ctrl.dispatch('selectOption', c.pending.options[0].id);
  assert.equal(env.ctrl.screen.choice.selected, null);
  env.step(ui.choice.armDelayMs);
  assert.equal(env.ctrl.screen.choice.armed, true);
  await env.ctrl.dispatch('confirmChoice');
  assert.ok(env.ctrl.screen.choice, '選ばずに確定はできない');
  await env.ctrl.dispatch('collapseChoice');
  assert.ok(env.ctrl.actions().includes('expandChoice'));
  assert.deepEqual(env.ctrl.sessionInfo().reasons, ['choice']);
  await env.ctrl.dispatch('expandChoice');
  await env.ctrl.dispatch('selectOption', c.pending.options[0].id);
  await env.ctrl.idle();
  const n = env.writes.length;
  await env.ctrl.dispatch('confirmChoice');
  await env.ctrl.idle();
  assert.equal(env.ctrl.screen.choice, null);
  assert.ok(env.writes.length > n);
});

test('画面: 続きからは保存した日から同じ人生を続ける', async () => {
  const backend = createMemoryBackend();
  const first = make({ backend, speed: 4 });
  await toObserve(first);
  runFor(first, 30000);
  first.ctrl.setVisible(false);
  await first.ctrl.idle();
  const date = first.ctrl.obs.header.date;
  const runId = backend.slots.current.runId;

  const second = make({ backend });
  await second.ctrl.init();
  assert.ok(second.ctrl.actions().includes('continue'));
  await second.ctrl.dispatch('continue');
  assert.equal(second.ctrl.screen.name, 'observe');
  assert.equal(second.ctrl.obs.header.date, date);
  assert.equal(backend.slots.current.runId, runId);
});

test('画面: 保存があるときに「生まれる」を押すと確かめ、やめれば何も変えない', async () => {
  const backend = createMemoryBackend();
  const first = make({ backend });
  await toObserve(first);
  await first.ctrl.idle();
  const second = make({ backend, seed: 99 });
  await second.ctrl.init();
  await second.ctrl.dispatch('born');
  assert.equal(second.ctrl.dialog.kind, 'confirmNew');
  assert.deepEqual(second.ctrl.actions(), ['confirmDialog', 'cancelDialog', 'exportSave']);
  await second.ctrl.dispatch('cancelDialog');
  assert.equal(second.ctrl.screen.name, 'title');
  const runId = backend.slots.current.runId;
  await second.ctrl.dispatch('born');
  await second.ctrl.dispatch('confirmDialog');
  await second.ctrl.idle();
  assert.equal(second.ctrl.screen.name, 'card');
  // 確認カードの間は保存しない（「少し変える」で捨てられる。CHARACTER D8）。カードを閉じて始まったら置き換わる。
  assert.equal(backend.slots.current.runId, runId);
  second.step(ui.confirmCard.autoCloseMs + 10);
  await second.ctrl.idle();
  assert.notEqual(backend.slots.current.runId, runId);
});

test('画面: ファイルの読込みは拒否の理由を示して今の保存を残し、正しい保存なら始める', async () => {
  const backend = createMemoryBackend();
  const first = make({ backend, speed: 4 });
  await toObserve(first);
  runFor(first, 8000);
  const exported = await first.ctrl.dispatch('exportSave');
  assert.match(exported.name, /^vtuber-life-[A-Za-z0-9_-]+-20261118\.json$/);
  await first.ctrl.idle();
  const keep = backend.slots.current.text;

  const other = make({ backend });
  await other.ctrl.init();
  await other.ctrl.dispatch('importText', { text: 'hello', size: 5 });
  assert.ok(Object.values(LOAD_REASON).includes(other.ctrl.titleMessage));
  await other.ctrl.dispatch('importText', { text: exported.text.slice(0, -10), size: 10 });
  assert.ok(Object.values(LOAD_REASON).includes(other.ctrl.titleMessage));
  await other.ctrl.dispatch('importText', { text: '', size: ui.import.maxBytes + 1 });
  assert.equal(other.ctrl.titleMessage, LOAD_REASON.too_large);
  assert.equal(backend.slots.current.text, keep);

  const fresh = make();
  await fresh.ctrl.init();
  await fresh.ctrl.dispatch('importText', { text: exported.text, size: exported.text.length });
  await fresh.ctrl.idle();
  assert.equal(fresh.ctrl.screen.name, 'observe');
  assert.equal(fresh.backend.slots.current.text.length > 0, true);
});

test('画面: 観察を終えると確かめた後に観察の終わりの時点を出し、送り終えると結果へ進んで保存する', async () => {
  const env = make({ speed: 4 });
  await toObserve(env);
  runFor(env, 10000);
  await env.ctrl.dispatch('askEnd');
  assert.equal(env.ctrl.dialog.kind, 'confirmEnd');
  await env.ctrl.dispatch('confirmDialog');
  assert.equal(env.ctrl.screen.name, 'epilogue');
  assert.equal(env.ctrl.screen.epilogue.reason, 'observer_end');
  const cards = Math.max(1, env.ctrl.screen.epilogue.cards.length);
  for (let i = 0; i < cards; i += 1) env.step(ui.epilogue.cardMs);
  assert.equal(env.ctrl.screen.name, 'result');
  await env.ctrl.idle();
  assert.equal(env.backend.slots.current.status, 'RESULT');
  assert.ok(Array.isArray(env.ctrl.screen.summary.sections));
  assert.deepEqual(env.ctrl.actions(), ['nextLife', 'anotherEra', 'openLifePosition', 'share', 'exportSave', 'toTitle']);
});

test('画面: 生まれるから操作なしで観察の上限まで進み、選択に答えると結果に届く', { timeout: 120000 }, async () => {
  const env = make({ speed: 4, seed: 3 });
  await toObserve(env);
  let frames = 0;
  while (env.ctrl.screen.name === 'observe' && frames < 20000) {
    runFor(env, 1000, 1000);
    frames += 1;
  }
  assert.equal(env.ctrl.screen.name, 'epilogue');
  for (let i = 0; i < 10 && env.ctrl.screen.name === 'epilogue'; i += 1) env.step(ui.epilogue.cardMs);
  assert.equal(env.ctrl.screen.name, 'result');
  await env.ctrl.idle();
  assert.equal(env.backend.slots.current.status, 'RESULT');
  const weeks = env.ctrl.screen.channel.weeks;
  assert.ok(weeks.length > 700);
  assert.equal(weeks[weeks.length - 1].partial, true);
});
