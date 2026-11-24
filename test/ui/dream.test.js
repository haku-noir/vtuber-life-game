// 夢の画面の論理の試験（DREAM D5、D7、D15、UI D14、D15）: 夢の画面の操作と拒否の文、演出の帯（まとめる・選択の後に出す・
// 保存しない）、選択の中の夢の見直し、週グラフの夢の印、作品・企画の表示の値、開始前の設定の夢の欄。
// AT42（一部: 入口と任意の欄）、AT51（一部: 演出を連打しない）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as realApi from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import {
  DREAM_REFUSED, bandText, dreamMarkers, dreamOps, mergeBand, normalizePick, refusedText, setArgs,
} from '../../ui/app/dream-model.js';
import { buildSetupScreen } from '../../ui/app/setup-model.js';
import { buildGraphModel } from '../../ui/app/graph-model.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));

function make({ api = realApi, seed = 11 } = {}) {
  let n = seed;
  const ctrl = createController({
    api, params, ui, store: createSaveStore(createMemoryBackend()), settings: { ...defaultSettings(ui), speed: 1 },
    random: () => n++, now: () => new Date(2026, 10, 18),
  });
  let t = 1000;
  ctrl.frame(t);
  return { ctrl, step: (ms) => { t += ms; ctrl.frame(t); } };
}

async function toObserve(env) {
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
}

const CATALOG = {
  items: [
    { id: 'D01', title: 'オフラインライブを開く', kind: 'performance', roles: [{ id: 'solo' }, { id: 'unit' }, { id: 'appear' }], targets: null, available: true },
    { id: 'D06', title: '登録者10万人', kind: 'subscribers', roles: null, targets: null, available: true },
    { id: 'D09', title: 'オリジナル曲100万再生', kind: 'song', roles: null, targets: [{ id: null }, { id: 'rl0005' }], available: true },
  ],
};

test('dream-model: 決める操作の引数、使える操作、拒否の文、選びかけの直し', () => {
  assert.equal(setArgs(CATALOG, { id: null }), null);
  assert.deepEqual(setArgs(CATALOG, { id: 'D01', role: null }), { definitionId: 'D01', role: 'solo' });
  assert.deepEqual(setArgs(CATALOG, { id: 'D01', role: 'appear' }), { definitionId: 'D01', role: 'appear' });
  assert.deepEqual(setArgs(CATALOG, { id: 'D06', role: 'solo' }), { definitionId: 'D06' });
  assert.deepEqual(setArgs(CATALOG, { id: 'D09', song: 'rl0005' }), { definitionId: 'D09', song: 'rl0005' });
  assert.deepEqual(normalizePick(CATALOG, { id: 'D01', role: 'bad' }), { id: 'D01', role: 'solo', song: null });
  assert.deepEqual(normalizePick(CATALOG, { id: 'D09', role: 'unit', song: 'rl0005' }), { id: 'D09', role: null, song: 'rl0005' });
  assert.deepEqual(normalizePick(CATALOG, { id: 'D99' }), { id: null, role: null, song: null });
  assert.deepEqual(dreamOps({ state: 'unset' }), []);
  assert.deepEqual(dreamOps({ state: 'active', declared: false }).map((o) => o.op), ['dream.hold', 'dream.clear', 'dream.declare']);
  assert.deepEqual(dreamOps({ state: 'active', declared: true }).map((o) => o.op), ['dream.hold', 'dream.clear']);
  assert.deepEqual(dreamOps({ state: 'on_hold' }).map((o) => o.op), ['dream.resume', 'dream.clear']);
  assert.deepEqual(dreamOps({ state: 'reached' }), []);
  assert.equal(refusedText({ code: 'SAME_DREAM' }), DREAM_REFUSED.SAME_DREAM);
  assert.equal(refusedText(new Error('x')), 'この操作はできませんでした。');
  for (const text of Object.values(DREAM_REFUSED)) assert.ok(!/%|確率|順位/.test(text));
});

test('AT51（一部）: 演出の帯は新しく来た分を1つにまとめ、見出しに題を並べ、回想の文を添える', () => {
  const item = (id, title) => ({ id, title, setText: '2024年5月に決めた', reachedText: '2026年1月10日に届いた', recall: [{ date: '2025-01-01', text: 'デビューした' }], also: [] });
  let band = mergeBand(null, [item('dq0001', '登録者10万人')]);
  assert.equal(band.items.length, 1);
  band = { ...band, elapsed: 1500 };
  band = mergeBand(band, [item('dq0002', 'オフラインライブを開く')]);
  assert.equal(band.items.length, 2);
  assert.equal(band.elapsed, 0);
  assert.equal(mergeBand(band, []), band);
  const t = bandText(band);
  assert.equal(t.title, '夢に届きました: 「登録者10万人」、「オフラインライブを開く」');
  assert.equal(t.lines[0], '2024年5月に決めた夢に、2026年1月10日に届いた');
  assert.ok(t.lines.includes('デビューした'));
  assert.ok(t.lines.length <= 5);
});

test('dream: 夢の印は週グラフの出来事の帯に、形の違う印として載る', () => {
  const marks = dreamMarkers({ marks: [{ weekIndex: 3, kind: 'set', title: '登録者10万人', date: '2020-01-01' }, { weekIndex: 9, kind: 'reached', title: '登録者10万人', date: '2020-03-01' }] });
  assert.deepEqual(marks.map((m) => [m.weekIndex, m.category, m.track]), [[3, 'dream', 'v'], [9, 'dream', 'v']]);
  assert.equal(marks[1].text, '夢に届いた: 「登録者10万人」');
  assert.deepEqual(dreamMarkers(null), []);
  const weeks = Array.from({ length: 10 }, (_, i) => ({ weekIndex: i + 1, startDate: '2020-01-01', endDate: '2020-01-07', subscribers: i, newSubscribers: 1, unsubscribers: 0, averageConcurrent: null, specialPeakConcurrent: null, videoViews: 0 }));
  const m = buildGraphModel({ weeks, markers: [{ id: 'e1', weekIndex: 3, track: 'v', category: 'milestone' }, ...marks], range: 52 });
  const w3 = m.markers.v.find((x) => x.weekIndex === 3);
  assert.equal(w3.count, 2);
  assert.equal(w3.dream, true);
  assert.equal(m.markers.v.find((x) => x.weekIndex === 9).dream, true);
});

test('AT42（一部）: 観察の画面から夢の画面を止めずに開き、夢を決める・保留する・戻す・伝える。断られた理由を文で出す', async () => {
  const env = make({ seed: 21 });
  await toObserve(env);
  const ctrl = env.ctrl;
  assert.ok(ctrl.obs.dream && ctrl.obs.dream.card.state === 'unset');
  assert.ok(ctrl.actions().includes('openDream'));
  const reasons = () => ctrl.sessionInfo().reasons;
  await ctrl.dispatch('openDream');
  assert.ok(ctrl.dreamScreen);
  assert.equal(ctrl.dreamScreen.tab, 'pick');
  assert.ok(!reasons().includes('manual'), 'opening the dream screen does not pause');
  assert.deepEqual(ctrl.actions().slice(0, 4), ['closeDream', 'dreamTab', 'dreamPick', 'dreamSet']);
  // 選ばずに決めると、断りの文を出して何も変えない。
  await ctrl.dispatch('dreamSet');
  assert.equal(ctrl.dreamScreen.message, '夢を選んでください。');
  assert.equal(ctrl.obs.dream.card.state, 'unset');
  await ctrl.dispatch('dreamPick', { id: 'D01' });
  assert.equal(ctrl.dreamScreen.pick.role, 'solo');
  await ctrl.dispatch('dreamPick', { role: 'appear' });
  const before = { subs: ctrl.obs.header.persona.subscribers, cash: ctrl.obs.money.cash };
  await ctrl.dispatch('dreamSet');
  assert.equal(ctrl.dreamScreen.tab, 'now');
  assert.equal(ctrl.obs.dream.card.state, 'active');
  assert.equal(ctrl.obs.dream.card.title, 'オフラインライブを開く');
  assert.equal(ctrl.obs.money.cash, before.cash);
  // 同じ夢をもう一度決めると、拒否の文。
  await ctrl.dispatch('dreamTab', 'pick');
  await ctrl.dispatch('dreamPick', { id: 'D01' });
  await ctrl.dispatch('dreamPick', { role: 'appear' });
  await ctrl.dispatch('dreamSet');
  assert.equal(ctrl.dreamScreen.message, DREAM_REFUSED.SAME_DREAM);
  await ctrl.dispatch('dreamTab', 'now');
  await ctrl.dispatch('dreamOp', 'dream.hold');
  assert.equal(ctrl.obs.dream.card.state, 'on_hold');
  await ctrl.dispatch('dreamOp', 'dream.resume');
  await ctrl.dispatch('dreamOp', 'dream.declare');
  assert.equal(ctrl.obs.dream.card.declared, true);
  // 使えない操作は送らない（伝えた後の「伝える」）。
  assert.ok(!dreamOps(ctrl.dreamScreen.view.card).some((o) => o.op === 'dream.declare'));
  await ctrl.dispatch('dreamTab', 'history');
  assert.ok(ctrl.dreamScreen.view.overview.dreams.length === 1);
  await ctrl.dispatch('closeDream');
  assert.equal(ctrl.dreamScreen, null);
  assert.ok(!reasons().includes('manual'));
  // 夢の操作は中の人の非公開の出来事として残り、週グラフに夢の印が載る。
  assert.ok(ctrl.obs.dreamMarks.some((m) => m.kind === 'set'));
  assert.ok(ctrl.markersAt(ctrl.obs.dreamMarks[0].weekIndex).some((m) => m.category === 'dream'));
});

// 本物のゲームの読取りのうち dream.presentations だけを差し替える包み（演出を決まった時に起こすため）。
function injecting(inject) {
  const real = new WeakMap();
  return {
    ...realApi,
    createSession: (w, options) => realApi.createSession(real.get(w) ?? w, options),
    startRun(o) {
      const g = realApi.startRun(o);
      const w = {};
      for (const k of Object.keys(g).filter((x) => x !== 'view')) Object.defineProperty(w, k, { enumerable: true, get: () => (typeof g[k] === 'function' ? g[k].bind(g) : g[k]) });
      Object.defineProperty(w, 'view', { value: (name, args) => (name === 'dream.presentations' ? { items: inject.filter((x) => !(args && args.afterId) || x.id > args.afterId) } : g.view(name, args)) });
      real.set(w, g);
      return w;
    },
  };
}

test('AT51（一部）: 演出の帯は新しく来た分だけを出して約3秒で消え、止めない。「次の夢を考える」は止めて夢の画面を開く', async () => {
  const inject = [];
  const env = make({ seed: 21, api: injecting(inject) });
  await toObserve(env);
  const ctrl = env.ctrl;
  assert.equal(ctrl.dreamBand, null);
  inject.push({ id: 'dq9999', title: '登録者10万人', setText: '2024年5月に決めた', reachedText: '2026年1月10日に届いた', recall: [{ date: '2024-01-01', text: 'デビューした' }], also: [] });
  for (let i = 0; i < 200 && !ctrl.dreamBand; i += 1) env.step(250);
  assert.ok(ctrl.dreamBand, 'the band appears after the next refresh');
  assert.ok(ctrl.actions().includes('dismissBand'));
  assert.ok(!ctrl.sessionInfo().reasons.includes('manual'), 'the band does not pause');
  for (let t = 0; t < ui.dream.presentationMs + 500 && ctrl.dreamBand; t += 250) env.step(250);
  assert.equal(ctrl.dreamBand, null);
  // 同じ演出をもう一度出さない（見せた位置を覚える）。
  for (let i = 0; i < 80; i += 1) env.step(250);
  assert.equal(ctrl.dreamBand, null);
  await ctrl.dispatch('thinkNextDream');
  assert.ok(ctrl.dreamScreen && ctrl.dreamScreen.tab === 'pick');
  assert.ok(ctrl.sessionInfo().reasons.includes('manual'));
  await ctrl.dispatch('closeDream');
  await ctrl.dispatch('togglePause');
  assert.ok(!ctrl.sessionInfo().reasons.includes('manual'));
});

test('AT42（一部）: 転換期の選択では「夢を見直す（任意）」が畳んで出て、既定は「変えない」。見直すを選ぶと答える前に夢の操作を送る', async () => {
  // この seed の人生は、早いうちに見直しの対象の選択（オーディション）が来る。
  const env = make({ seed: 13 });
  await toObserve(env);
  const ctrl = env.ctrl;
  const speeds = ctrl.sessionInfo().speeds;
  await ctrl.dispatch('setSpeed', speeds[speeds.length - 1]);
  let found = null;
  for (let i = 0; i < 3000 && ctrl.screen.name === 'observe' && !found; i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      if (c.review) {
        found = c;
        break;
      }
      await ctrl.dispatch('selectOption', c.pending.options[0].id);
      await ctrl.dispatch('confirmChoice');
    }
    env.step(250);
  }
  assert.ok(found, 'a review choice comes');
  assert.equal(found.review.open, false);
  assert.equal(found.review.selected, 'keep');
  assert.ok(ctrl.actions().includes('reviewToggle'));
  await ctrl.dispatch('reviewToggle');
  await ctrl.dispatch('reviewSelect', 'set');
  assert.ok(ctrl.screen.choice.review.catalog);
  // 夢を選ばずに決めると、答えずに理由を出す。
  await ctrl.dispatch('selectOption', found.pending.options[0].id);
  await ctrl.dispatch('confirmChoice');
  assert.ok(ctrl.screen.choice && ctrl.screen.choice.review.message);
  await ctrl.dispatch('reviewPick', { id: 'D06' });
  await ctrl.dispatch('confirmChoice');
  assert.equal(ctrl.screen.choice, null);
  assert.equal(ctrl.obs.dream.card.title, '登録者10万人');
});

test('AT42（一部）: 開始前の設定の「詳しい設定」に夢の欄があり、未設定から選べ、未設定に戻せる。候補を順に回す操作はない', () => {
  const seeds = realApi.seedsFromMaster(5);
  const setup = realApi.quickStart({ params, seeds });
  const described = realApi.describeSetup({ params, setup });
  const s = buildSetupScreen({ api: realApi, params, setup, described });
  const item = s.details.find((i) => i.key === 'v.dream');
  assert.ok(item);
  assert.equal(item.valueText, '未設定');
  assert.equal(item.blank, false);
  assert.equal(item.canNext, false);
  assert.ok(item.hint.includes('決めなくても始められ'));
  assert.equal(item.candidates.length, 20);
  const picked = realApi.pickSetupItem({ params, setup, key: 'v.dream', id: 'D06' });
  const t = buildSetupScreen({ api: realApi, params, setup: picked, described });
  const it2 = t.details.find((i) => i.key === 'v.dream');
  assert.equal(it2.value, 'D06');
  assert.equal(it2.blank, true);
  assert.equal(it2.blankLabel, '未設定に戻す');
  assert.ok(!s.main.some((i) => i.key === 'v.dream'));
});
