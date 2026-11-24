// 人生の位置（UI12）と出典と方法（UI13）の画面の論理（CHARACTER D11、仕様36.2、36.4、36.8〜36.10、UI D15）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { readText, stripComments } from '../helpers/source.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { CLASS_BADGES, NO_RUNS_TEXT, PERIOD_LABEL, REAL_UNAVAILABLE_TEXT, TOO_EARLY_TEXT } from '../../ui/app/lifepos-view.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));
const L = api.lifePosition;
const STATS = readJson('data/stats.json');
const VERSIONS = api.startRun({ params, setup: api.quickStart({ params, seeds: api.seedsFromMaster(1) }) }).view('meta').versions;

// 今の版に合う試験用の周回分布（区間の人数は架空。製品の data/ には置かない）。
function fakeRuns() {
  const counts = new Array(L.BIN_COUNT).fill(0);
  counts[5] = 300;
  counts[9] = 400;
  counts[13] = 250;
  counts[17] = 50;
  const years = {};
  for (const y of L.YEARS) years[String(y)] = { masters: [1, 1000], months: Array.from({ length: L.MAX_MONTHS }, () => L.packCounts(counts)) };
  return { schema: L.RUNS_SCHEMA, versions: VERSIONS, runsPerYear: 1000, edges: [...L.EDGES], seedRule: '試験', answerRule: '試験', metric: '試験', years };
}

function make({ seed = 5, lifepos = { runs: fakeRuns(), stats: STATS }, settings = {} } = {}) {
  const backend = createMemoryBackend();
  const ctrl = createController({ api, params, ui, store: createSaveStore(backend), settings: { ...defaultSettings(ui), speed: 4, ...settings }, random: () => seed, lifepos });
  let t = 0;
  ctrl.frame(t);
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  return { ctrl, step, backend };
}

async function toObserve(env) {
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
}

// 観察の画面で ms だけ進める（選択には最初の選択肢で答える）。
async function runFor(env, ms) {
  for (let left = ms; left > 0 && env.ctrl.screen.name === 'observe'; left -= 1000) {
    const c = env.ctrl.screen.choice;
    if (c && c.armed) {
      await env.ctrl.dispatch('selectOption', c.pending.options[0].id);
      await env.ctrl.dispatch('confirmChoice');
    }
    env.step(1000);
  }
}

test('AT121・AT122: 範囲外の指標を出さず、区分の印は文字と線の形でも分かり、読み上げは区分の語から始まる', async () => {
  const env = make();
  await toObserve(env);
  await runFor(env, 60000);
  await env.ctrl.dispatch('openLifePosition');
  const v = env.ctrl.lifePosition.view;
  const text = JSON.stringify(v);
  for (const id of L.OUT_OF_SCOPE_SERIES) assert.ok(!text.includes(`"${id}"`), id);
  assert.deepEqual(new Set(Object.values(CLASS_BADGES).map((b) => b.style)).size, 3);
  assert.deepEqual(Object.values(CLASS_BADGES).map((b) => b.label), ['統計', '推定', '仮置き']);
  assert.equal(v.inGame.badge.label, '仮置き');
  assert.equal(v.inGame.status, 'ok');
  assert.ok(v.inGame.spoken.startsWith('仮置き、'));
  assert.equal(v.inGame.bars.length, 10);
  assert.equal(v.inGame.bars.filter((b) => b.here).length, 1);
  const lp05 = v.real.items.find((i) => i.seriesId === 'LP05');
  assert.equal(lp05.badge.label, '推定');
  assert.equal(lp05.badge.style, 'dashed');
  assert.ok(lp05.text.startsWith('≈'));
  assert.ok(lp05.spoken.startsWith('推定、'));
  assert.deepEqual(lp05.sourceIds, ['M24']);
  // 同梱の数値の時点（StatsDataset の period）を、人生の位置の行と出典と方法の計算式の欄の両方に出す。
  const series = STATS.series.find((x) => x.seriesId === 'LP05');
  assert.equal(lp05.periodText, `${PERIOD_LABEL}: ${series.period}`);
  const dom = stripComments(readText('ui/dom/lifepos.js'));
  assert.ok(dom.includes('it.periodText') && dom.includes('text: f.period'));
});

test('AT123: 免責はどちらの面にも常に出て閉じる操作がなく、「下位」「負け」「失敗」と赤色を使わず、結果の画面では年表・後日談の後に入口がある', async () => {
  const env = make();
  await toObserve(env);
  await env.ctrl.dispatch('openLifePosition');
  const lp = env.ctrl.lifePosition;
  assert.equal(lp.view.disclaimer, L.DISCLAIMER);
  assert.deepEqual(env.ctrl.actions(), ['closeLifePosition', 'lifeposSources']);
  await env.ctrl.dispatch('lifeposSources');
  assert.deepEqual(env.ctrl.actions(), ['closeLifePosition', 'lifeposBack', 'askOpenUrl']);
  const all = JSON.stringify(env.ctrl.lifePosition.view) + stripComments(readText('ui/dom/lifepos.js')) + stripComments(readText('ui/app/lifepos-view.js'));
  for (const word of ['下位', '負け', '失敗', '⚠']) assert.ok(!all.includes(word), word);
  const css = readText('ui/style.css');
  const block = css.slice(css.indexOf('/* 人生の位置'));
  assert.ok(!/\bred\b|#f00\b|#ff0000/i.test(block));
  // 出典と方法は 36.9 の(1)〜(6)の順の中身を持つ。
  const s = env.ctrl.lifePosition.view.sources;
  assert.ok(s.notes.length >= 4 && s.classes.length === 3 && s.sources.length === STATS.sources.length && s.formulas.length >= 1 && s.method.length >= 5);
  assert.equal(s.statsVersion, STATS.statsVersion);
  for (const f of s.formulas) assert.equal(f.period, STATS.series.find((x) => x.seriesId === f.seriesId).period ?? null, f.seriesId);
  // 結果の画面の入口は、年表（節）と後日談の後、たねコードと操作の前。
  const ending = readText('ui/dom/ending.js');
  const at = (t) => ending.indexOf(t);
  assert.ok(at("s.epilogue.kind === 'afterword'") < at("'人生の位置を見る'") && at("'人生の位置を見る'") < at('seedBlock(ctrl.seedCode())'));
  assert.ok(at('sections.map((sec)') < at("'人生の位置を見る'"));
});

test('AT124: 統計の値は保存に入らず、画面の論理と描画は外から統計を取得しない', async () => {
  const env = make();
  await toObserve(env);
  await runFor(env, 20000);
  await env.ctrl.dispatch('openLifePosition');
  await env.ctrl.dispatch('closeLifePosition');
  await env.ctrl.idle();
  const saved = env.backend.slots.current.text;
  assert.ok(saved.length > 0);
  assert.ok(!saved.includes(STATS.statsVersion) && !saved.includes('"LP05"') && !saved.includes('lifepos'));
  for (const file of ['ui/app/lifepos-view.js', 'ui/dom/lifepos.js']) {
    const code = readText(file);
    assert.ok(!/\bfetch\b|XMLHttpRequest|import\(/.test(code), file);
  }
  // 同梱のデータを読むのは起動（ui/main.js）だけで、data/ の2つのファイルだけ。
  const main = readText('ui/main.js');
  assert.ok(main.includes("'../data/lifepos-runs.json'") && main.includes("'../data/stats.json'"));
});

test('AT125: 開いても閉じても停止の理由と人生は変わらず、データが読めなくても動き、表示しない設定では入口がない', async () => {
  // 同じシードの2つの人生。片方だけ、観察の途中で何度も人生の位置を開いて閉じる。
  const a = make({ seed: 9 });
  const b = make({ seed: 9 });
  await toObserve(a);
  await toObserve(b);
  for (let k = 0; k < 6; k += 1) {
    const reasons = a.ctrl.sessionInfo().reasons;
    await a.ctrl.dispatch('openLifePosition');
    assert.deepEqual(a.ctrl.sessionInfo().reasons, reasons);
    await runFor(a, 5000);
    await a.ctrl.dispatch('lifeposSources');
    await a.ctrl.dispatch('closeLifePosition');
    await runFor(b, 5000);
  }
  assert.deepEqual(a.ctrl.obs.weeks, b.ctrl.obs.weeks);
  assert.deepEqual(a.ctrl.obs.header, b.ctrl.obs.header);
  // データが読めないとき: 人生の位置だけが「未取得」と「まだありません」になる。
  const none = make({ lifepos: null });
  await toObserve(none);
  await none.ctrl.dispatch('openLifePosition');
  assert.equal(none.ctrl.lifePosition.view.inGame.text, NO_RUNS_TEXT);
  assert.equal(none.ctrl.lifePosition.view.real.empty, REAL_UNAVAILABLE_TEXT);
  // 置いてある分布が別の版のものなら比べない。
  const stale = make({ lifepos: { runs: { ...fakeRuns(), versions: { ...VERSIONS, paramsHash: 'other' } }, stats: STATS } });
  await toObserve(stale);
  await runFor(stale, 30000);
  await stale.ctrl.dispatch('openLifePosition');
  assert.equal(stale.ctrl.lifePosition.view.inGame.text, NO_RUNS_TEXT);
  // 表示しない設定: 入口がなく、押しても開かない。設定を切ると開いていた画面も閉じる。
  const off = make({ settings: { lifePosition: false } });
  await toObserve(off);
  assert.ok(!off.ctrl.actions().includes('openLifePosition'));
  await off.ctrl.dispatch('openLifePosition');
  assert.equal(off.ctrl.lifePosition, null);
  await a.ctrl.dispatch('openLifePosition');
  await a.ctrl.dispatch('setSetting', { key: 'lifePosition', value: false });
  assert.equal(a.ctrl.lifePosition, null);
});

test('画面: デビューの月は「1か月たつと比べられます」、外部のサイトは出典の表にあるものだけを確かめてから開く', async () => {
  const env = make();
  await toObserve(env);
  await env.ctrl.dispatch('openLifePosition');
  assert.equal(env.ctrl.lifePosition.view.inGame.text, TOO_EARLY_TEXT);
  await env.ctrl.dispatch('lifeposSources');
  const url = env.ctrl.lifePosition.view.sources.sources[0].url;
  await env.ctrl.dispatch('askOpenUrl', 'javascript:alert(1)');
  assert.equal(env.ctrl.lifePosition.confirmUrl, null);
  await env.ctrl.dispatch('askOpenUrl', url);
  assert.equal(env.ctrl.lifePosition.confirmUrl, url);
  assert.deepEqual(env.ctrl.actions(), ['confirmOpenUrl', 'cancelOpenUrl']);
  assert.equal(await env.ctrl.dispatch('confirmOpenUrl'), url);
  assert.equal(env.ctrl.lifePosition.confirmUrl, null);
});
