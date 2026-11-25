// 画面の数と日付の書き方、画面の調整値と設定の試験（UI D4、D7、D11、D13、D14）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportFileName, formatDateJa, formatElapsed, formatInt, formatMonthDay, formatPeople, formatShort, formatYen, formatYmJa } from '../../ui/app/format.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { applySetting, defaultSettings, loadSettings, saveSettings, SETTINGS_KEY } from '../../ui/app/settings.js';
import { readJson } from '../helpers/params.js';

const ui = unwrapUiParams(readJson('params/ui.json'));

test('画面: 数と日付の書き方（全桁、短い書き方、年月日）', () => {
  assert.equal(formatInt(0), '0');
  assert.equal(formatInt(12345), '12,345');
  assert.equal(formatInt(-1234567), '-1,234,567');
  assert.equal(formatInt(null), '—');
  assert.equal(formatInt(Number.NaN), '—');
  assert.equal(formatPeople(210), '210人');
  assert.equal(formatYen(1500000), '1,500,000円');
  assert.equal(formatShort(5000), '5,000');
  assert.equal(formatShort(12000), '1.2万');
  assert.equal(formatShort(10000), '1万');
  assert.equal(formatShort(120000), '12万');
  assert.equal(formatShort(123456789), '1.2億');
  assert.equal(formatDateJa('2019-04-03'), '2019年4月3日');
  assert.equal(formatYmJa('2019-04'), '2019年4月');
  assert.equal(formatYmJa('2019-11-30'), '2019年11月');
  assert.equal(formatMonthDay('2019-04-03'), '4/3');
  assert.equal(formatDateJa('bad'), '');
});

test('画面: 経過の月の書き方（デビューの月を1とする）', () => {
  assert.equal(formatElapsed(1), 'デビューの月');
  assert.equal(formatElapsed(4), 'デビューから3か月');
  assert.equal(formatElapsed(13), 'デビューから1年');
  assert.equal(formatElapsed(16), 'デビューから1年3か月');
  assert.equal(formatElapsed(0), '');
});

test('画面: 書き出すファイルの名前は名前に使える文字だけにする', () => {
  assert.equal(exportFileName('VT-07', new Date(2026, 10, 18)), 'vtuber-life-VT-07-20261118.json');
  assert.equal(exportFileName('../../x', new Date(2026, 0, 2)), 'vtuber-life-x-20260102.json');
  assert.equal(exportFileName(null, new Date(2026, 0, 2)), 'vtuber-life-life-20260102.json');
});

test('画面: 画面の調整値が入れ子の値になり、設計の値を持つ', () => {
  assert.equal(ui.confirmCard.autoCloseMs, 3000);
  assert.equal(ui.digest.sceneMs, 3500);
  assert.equal(ui.epilogue.cardMs, 5000);
  assert.equal(ui.choice.armDelayMs, 600);
  assert.equal(ui.graph.defaultWeeks, 52);
  assert.deepEqual(ui.graph.ranges, [13, 26, 52, 104, 'all']);
  assert.equal(ui.radar.max, 100);
  assert.equal(ui.radar.step, 20);
  assert.deepEqual(ui.text.scales, [1, 1.2, 1.4]);
  assert.throws(() => unwrapUiParams({ schema: 'x', area: 'ui', entries: {} }), TypeError);
});

test('画面: 設定は検査して入れ、壊れた保存や知らない値は既定に戻す', () => {
  const s0 = defaultSettings(ui);
  assert.deepEqual(s0, { textScale: 1, density: 'normal', motion: 'system', speed: 1, graphRange: 52, lifePosition: true, styleAlias: false });
  // 反応の表示の「なし」と、見せたいキャラの語の言い換え（EXPRESSION D13）。
  assert.equal(applySetting(s0, 'density', 'none', ui).density, 'none');
  assert.equal(applySetting(s0, 'styleAlias', true, ui).styleAlias, true);
  assert.equal(applySetting(s0, 'styleAlias', 'yes', ui).styleAlias, false);
  assert.equal(applySetting(s0, 'lifePosition', false, ui).lifePosition, false);
  assert.equal(applySetting(s0, 'lifePosition', 'no', ui).lifePosition, true);
  assert.equal(applySetting(s0, 'textScale', 1.4, ui).textScale, 1.4);
  assert.equal(applySetting(s0, 'textScale', 3, ui).textScale, 1);
  assert.equal(applySetting(s0, 'density', 'few', ui).density, 'few');
  assert.equal(applySetting(s0, 'motion', 'fast', ui).motion, 'system');
  assert.equal(applySetting(s0, 'unknown', 1, ui), s0);
  const mem = new Map();
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, v) };
  assert.ok(saveSettings(storage, { ...s0, density: 'few', speed: 4 }));
  assert.deepEqual(loadSettings(storage, ui), { ...s0, density: 'few', speed: 4 });
  mem.set(SETTINGS_KEY, '{broken');
  assert.deepEqual(loadSettings(storage, ui), s0);
  mem.set(SETTINGS_KEY, JSON.stringify({ textScale: 9, motion: 'reduce' }));
  assert.deepEqual(loadSettings(storage, ui), { ...s0, motion: 'reduce' });
  assert.deepEqual(loadSettings(null, ui), s0);
  const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.deepEqual(loadSettings(throwing, ui), s0);
  assert.equal(saveSettings(throwing, s0), false);
});
