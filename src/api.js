// 画面が使う唯一の入口（ARCHITECTURE D9）。画面は src/ のほかのファイルを import しない。
// params は params/*.json の中身 { core, person, activity, life }（画面が読み込んで渡す）。

import { AREAS } from './areas.js';
import { RefusedError, loadGame as loadGameWith, startRun as startRunWith } from './core/engine.js';
import { loadParamSet } from './core/params.js';
import { buildRegistry } from './core/registry.js';
import { createSession } from './core/session.js';

export { PARAM_FILES } from './core/params.js';
export { seedsFromMaster } from './core/rng.js';
export { LOAD_REASONS } from './core/save.js';
export { PAUSE_REASONS } from './core/session.js';
export { RefusedError, createSession };

function setupEntry() {
  const setup = buildRegistry(AREAS).finalize().setup;
  if (!setup) throw new Error('the person area has not registered setup');
  return setup;
}

// QS1の開始設定 { seeds, person, runSetup, provenance }（quickStart）。
export function quickStart({ params, seeds }) {
  return setupEntry().quickStart({ params: loadParamSet(params).values.person, seeds });
}

// 確認カード・人物ダイジェスト用の表示。
export function describeSetup({ params, setup }) {
  return setupEntry().describe({ params: loadParamSet(params).values.person, setup });
}

// ゲームを作る（createRun）。
export function startRun({ params, setup }) {
  return startRunWith({ params, setup, areas: AREAS });
}

// 保存の文字列から作る（loadRun）。{ ok: true, game } か { ok: false, reason, detail }。
export function loadGame({ params, text }) {
  return loadGameWith({ params, text, areas: AREAS });
}
