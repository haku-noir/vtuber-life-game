// 画面の起動（UI D14）。調整値を読み、ブラウザの時計・保存先・乱数を画面の論理に渡して描画をつなぐ。

import * as api from '../src/api.js';
import { createController } from './app/controller.js';
import { unwrapUiParams } from './app/uiparams.js';
import { createSaveStore } from './app/saves.js';
import { openIdbBackend } from './app/idb.js';
import { loadSettings, saveSettings } from './app/settings.js';
import { mountApp } from './dom/app.js';
import { nameStatusOf } from './app/setup-model.js';

// 読めなくてもゲームは動く同梱のデータ（人生の位置。CHARACTER D11、仕様18.6）。読めなければ null。
async function readOptionalJson(path) {
  try {
    return await readJson(path);
  } catch {
    return null;
  }
}

async function readJson(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function localStore() {
  try {
    const s = window.localStorage;
    s.getItem('vtuber-life.probe');
    return s;
  } catch {
    return null;
  }
}

async function boot() {
  const root = document.getElementById('app');
  try {
    const entries = await Promise.all(api.PARAM_FILES.map(async (name) => [name, await readJson(`../params/${name}.json`)]));
    const params = Object.fromEntries(entries);
    const ui = unwrapUiParams(await readJson('../params/ui.json'));
    // 名前の台帳（たねコードの名前の候補の状態。読めなければ状態を確かめない。CHARACTER D7）。
    const lifepos = { runs: await readOptionalJson('../data/lifepos-runs.json'), stats: await readOptionalJson('../data/stats.json') };
    let nameStatus = null;
    try {
      nameStatus = nameStatusOf(await readJson('../names/ledger.json'));
    } catch {
      nameStatus = null;
    }
    let backend = null;
    try {
      backend = await openIdbBackend(window.indexedDB);
    } catch {
      backend = null;
    }
    const storage = localStore();
    const controller = createController({
      api,
      params,
      ui,
      store: createSaveStore(backend),
      settings: loadSettings(storage, ui),
      persistSettings: (s) => saveSettings(storage, s),
      random: () => window.crypto.getRandomValues(new Uint32Array(1))[0],
      now: () => new Date(),
      nameStatus,
      lifepos,
    });
    mountApp({ root, overlay: document.getElementById('overlay'), announcer: document.getElementById('announcer'), controller, ui });
    await controller.init();
  } catch (error) {
    root.textContent = '';
    const p = document.createElement('p');
    p.className = 'boot';
    p.textContent = `起動できませんでした（${error && error.message ? error.message : error}）。サーバーから開いているか確かめてください。`;
    root.append(p);
  }
}

boot();
