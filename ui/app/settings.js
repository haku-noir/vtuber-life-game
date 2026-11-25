// 画面の設定（UI D10、D11、D13）。ゲームの状態とは別に、ブラウザの localStorage に置く。
// 反応の表示の「なし」と、見せたいキャラの語の言い換え（styleAlias）は EXPRESSION D13。
// 保存先は引数で受け取る（getItem・setItem を持つもの。使えなければ null）。

export const SETTINGS_KEY = 'vtuber-life.ui.settings';

export const DENSITIES = Object.freeze(['normal', 'few', 'none']);
export const MOTIONS = Object.freeze(['system', 'reduce', 'full']);

export function defaultSettings(ui) {
  return { textScale: ui.text.scales[0], density: 'normal', motion: 'system', speed: 1, graphRange: ui.graph.defaultWeeks, lifePosition: true, styleAlias: false };
}

// 1つの設定を検査して入れた新しい組を返す。正しくなければ前のまま。
export function applySetting(settings, key, value, ui) {
  const ok = {
    textScale: () => ui.text.scales.includes(value),
    density: () => DENSITIES.includes(value),
    motion: () => MOTIONS.includes(value),
    speed: () => typeof value === 'number' && Number.isFinite(value) && value > 0,
    graphRange: () => ui.graph.ranges.includes(value),
    // 人生の位置を表示する（CHARACTER D11、36.10。初めは表示する）。
    lifePosition: () => typeof value === 'boolean',
    // 見せたいキャラの語を言い換える（初めは言い換えない）。
    styleAlias: () => typeof value === 'boolean',
  }[key];
  if (!ok || !ok()) return settings;
  return { ...settings, [key]: value };
}

export function loadSettings(storage, ui) {
  let saved = null;
  try {
    const text = storage ? storage.getItem(SETTINGS_KEY) : null;
    saved = text ? JSON.parse(text) : null;
  } catch {
    saved = null;
  }
  let s = defaultSettings(ui);
  if (saved && typeof saved === 'object') {
    for (const key of Object.keys(s)) {
      if (key in saved) s = applySetting(s, key, saved[key], ui);
    }
  }
  return s;
}

export function saveSettings(storage, settings) {
  try {
    if (storage) storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
