// 画面が使う唯一の入口（ARCHITECTURE D9）。画面は src/ のほかのファイルを import しない。
// params は params/*.json の中身 { core, person, era, activity, life, dream }（画面が読み込んで渡す）。
// 画面に渡すゲームは窓口（facade）で、状態そのもの（game.state）と次の境界の日は見せない（D7、D9、7.4）。

import { AREAS } from './areas.js';
import { RefusedError, loadGame as loadGameWith, startRun as startRunWith } from './core/engine.js';
import { createSessionFor, toFacade } from './core/facade.js';
import {
  checkSetupWith, decodeSetupSeedWith, describeSetupWith, encodeSetupSeedWith, pickSetupItemWith,
  quickStartWith, rerollSetupWith, setupOptionsWith, setupViewWith,
} from './core/setup.js';

export { PARAM_FILES } from './core/params.js';
export { seedsFromMaster } from './core/rng.js';
export { LOAD_REASONS } from './core/save.js';
export { PAUSE_REASONS } from './core/session.js';
export { RefusedError };
// 人生の位置（computeLifePosition ほか。補助の表示の計算で、ゲームの状態を変えない。CHARACTER D9）。
export * as lifePosition from './lifepos/index.js';

// 開始設定 { seeds, person, runSetup, provenance, world }（quickStart）。choices を省けば QS1。
export function quickStart({ params, seeds, choices }) {
  return quickStartWith({ params, seeds, choices, areas: AREAS });
}

// 確認カード・人物ダイジェスト用の表示（年代の行は world）。
export function describeSetup({ params, setup }) {
  return describeSetupWith({ params, setup, areas: AREAS });
}

// ゲームを作る前の読取り（setupView）。名前は <領域>.<名前>。
export function setupView(name, { params }) {
  return setupViewWith({ params, name, areas: AREAS });
}

// 開始前の設定の項目、Vの設定のランダム変更（rerollSetup。ロックは locks）、項目ごとの変更（pickSetupItem）、
// 開始前の確認（checkSetup）、たねコード（encodeSetupSeed、decodeSetupSeed）。
export function setupOptions({ params, setup }) {
  return setupOptionsWith({ params, setup, areas: AREAS });
}

export function rerollSetup({ params, setup, locks }) {
  return rerollSetupWith({ params, setup, locks, areas: AREAS });
}

export function pickSetupItem({ params, setup, key, id, text, blank }) {
  return pickSetupItemWith({ params, setup, key, id, text, blank, areas: AREAS });
}

export function checkSetup({ params, setup }) {
  return checkSetupWith({ params, setup, areas: AREAS });
}

export function encodeSetupSeed({ params, setup }) {
  return encodeSetupSeedWith({ params, setup, areas: AREAS });
}

export function decodeSetupSeed({ params, code, nameStatus }) {
  return decodeSetupSeedWith({ params, code, nameStatus, areas: AREAS });
}

// ゲームを作る（createRun）。別年代の人生は、結果の状態のゲームの game.alternateEraSetup({ startYear }) が返す開始設定で作る。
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
