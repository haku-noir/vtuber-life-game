// 画面が使う唯一の入口（ARCHITECTURE D9）。画面は src/ のほかのファイルを import しない。
// params は params/*.json の中身 { core, person, activity, life }（画面が読み込んで渡す）。
// 画面に渡すゲームは窓口（facade）で、状態そのもの（game.state）と次の境界の日は見せない（D7、D9、7.4）。

import { AREAS } from './areas.js';
import { RefusedError, loadGame as loadGameWith, startRun as startRunWith } from './core/engine.js';
import { createSessionFor, toFacade } from './core/facade.js';
import { describeSetupWith, quickStartWith } from './core/setup.js';

export { PARAM_FILES } from './core/params.js';
export { seedsFromMaster } from './core/rng.js';
export { LOAD_REASONS } from './core/save.js';
export { PAUSE_REASONS } from './core/session.js';
export { RefusedError };

// QS1の開始設定 { seeds, person, runSetup, provenance }（quickStart）。
export function quickStart({ params, seeds }) {
  return quickStartWith({ params, seeds, areas: AREAS });
}

// 確認カード・人物ダイジェスト用の表示。
export function describeSetup({ params, setup }) {
  return describeSetupWith({ params, setup, areas: AREAS });
}

// ゲームを作る（createRun）。
export function startRun({ params, setup }) {
  return toFacade(startRunWith({ params, setup, areas: AREAS }));
}

// 保存の文字列から作る（loadRun）。{ ok: true, game } か { ok: false, reason, detail }。例外は投げない。
export function loadGame({ params, text }) {
  const r = loadGameWith({ params, text, areas: AREAS });
  return r.ok ? { ok: true, game: toFacade(r.game) } : r;
}

// 停止の制御（D7）。startRun・loadGame が返したゲームだけを受け付ける。
export function createSession(game, options) {
  return createSessionFor(game, options);
}
