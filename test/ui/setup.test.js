// 開始前のVの設定の画面とたねコード（CHARACTER D8、UI D15）。実際の src/api.js と全領域の画面の論理で確かめる。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { DETAIL_KEYS, MAIN_KEYS, nameStatusOf } from '../../ui/app/setup-model.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));

function make(master = 7, extra = {}, backend = createMemoryBackend()) {
  const ctrl = createController({ api, params, ui, store: createSaveStore(backend), settings: defaultSettings(ui), random: () => master, ...extra });
  let t = 0;
  ctrl.frame(t);
  return { ctrl, backend, step: (ms) => { t += ms; ctrl.frame(t); } };
}

const item = (ctrl, key) => [...ctrl.screen.main, ...ctrl.screen.details].find((i) => i.key === key);

test('AT92: 確認カードを止めると「Vの設定を少し変える」と「このまま始める」が出て、少し変えると同じ人で設定の画面へ行く', async () => {
  const { ctrl, step } = make(7);
  await ctrl.init();
  assert.ok(ctrl.actions().includes('pickStart') && ctrl.actions().includes('seedStart'));
  await ctrl.dispatch('born');
  assert.deepEqual(ctrl.actions(), ['hold']);
  step(500);
  await ctrl.dispatch('hold');
  assert.deepEqual(ctrl.actions(), ['startAsIs', 'adjust']);
  const person = ctrl.screen.card.person;
  await ctrl.dispatch('adjust');
  assert.equal(ctrl.screen.name, 'setup');
  assert.deepEqual(ctrl.screen.person, person);
  assert.ok(!ctrl.actions().includes('adjust'));
});

test('AT96・AT127: 設定の画面は人物の項目を変える操作を持たず、希少度・総合点・成功確率・予想登録者がなく、能力とこの人については閉じている', async () => {
  const { ctrl } = make(9);
  await ctrl.init();
  await ctrl.dispatch('pickStart');
  const s = ctrl.screen;
  assert.equal(s.name, 'setup');
  assert.deepEqual(s.main.map((i) => i.key), MAIN_KEYS.filter((k) => s.main.some((i) => i.key === k)));
  assert.ok([...s.main, ...s.details].every((i) => !i.key.startsWith('person.')));
  assert.equal(s.detailsOpen, false);
  assert.equal(s.profileOpen, false);
  assert.equal(s.radarOpen, false);
  const text = JSON.stringify({ main: s.main, details: s.details, groups: s.groups });
  for (const word of ['希少', '総合点', '確率', '予想', 'rarity', 'score', 'probability']) assert.ok(!text.includes(word), word);
  // 候補にはどれも表示の名前がある（記号のままの候補を出さない）。
  for (const i of [...s.main, ...s.details]) for (const c of i.candidates) assert.ok(c.text && c.text !== c.id, `${i.key} ${c.id}`);
  assert.deepEqual(s.details.map((i) => i.key), DETAIL_KEYS);
  assert.ok(ctrl.actions().every((a) => !/person/i.test(a)));
});

test('画面: ロックした組を残してランダムに変え、ひとつ前に戻ると元の開始設定に戻る', async () => {
  const { ctrl } = make(11);
  await ctrl.init();
  await ctrl.dispatch('pickStart');
  const first = ctrl.screen.setup;
  await ctrl.dispatch('toggleLock', 'character');
  assert.deepEqual(ctrl.screen.locks, ['character']);
  await ctrl.dispatch('reroll');
  const second = ctrl.screen.setup;
  // モチーフは「見た目」の組なので、ロックしていない組として変わってよい。
  const noMotif = (cp) => ({ ...cp, motif: null });
  assert.deepEqual(noMotif(second.runSetup.characterProfile), noMotif(first.runSetup.characterProfile));
  assert.deepEqual(second.runSetup.persona.label, first.runSetup.persona.label);
  assert.deepEqual(second.person, first.person);
  assert.equal(second.provenance.vChoices.roll, 1);
  assert.equal(ctrl.screen.history.length, 1);
  await ctrl.dispatch('undo');
  assert.deepEqual(ctrl.screen.setup, first);
  assert.deepEqual(ctrl.screen.locks, ['character']);
  // 3つともロックすると、ランダムに変える操作はない。
  await ctrl.dispatch('toggleLock', 'look');
  await ctrl.dispatch('toggleLock', 'policy');
  assert.ok(!ctrl.actions().includes('reroll'));
  // 履歴は直前の10件まで。
  await ctrl.dispatch('toggleLock', 'policy');
  for (let i = 0; i < 12; i += 1) await ctrl.dispatch('reroll');
  assert.equal(ctrl.screen.history.length, ui.setup.historySize);
});

test('AT97: 始められない組合せでは理由を示して始めず、値を黙って変えない', async () => {
  const { ctrl } = make(13);
  await ctrl.init();
  await ctrl.dispatch('pickStart');
  const before = item(ctrl, 'v.characterProfile.call').value;
  // ファンネームがないのに「ファンネームで呼ぶ」は、選んだ時点で理由を示して断り、値を変えない。
  await ctrl.dispatch('setupPick', { key: 'v.characterProfile.call', id: 'CS02_90' });
  assert.equal(ctrl.screen.name, 'setup');
  assert.ok(ctrl.screen.message.includes('ファンネーム'));
  assert.equal(item(ctrl, 'v.characterProfile.call').value, before);
  // 長すぎる自由入力は受け付けず、理由を出す。
  await ctrl.dispatch('setupFree', { key: 'v.characterProfile.fanName', text: 'あ'.repeat(20) });
  assert.ok(ctrl.screen.message.includes('長すぎます'));
  await ctrl.dispatch('setupFree', { key: 'v.characterProfile.fanName', text: 'ほしぞら組' });
  await ctrl.dispatch('setupPick', { key: 'v.characterProfile.call', id: 'CS02_90' });
  assert.equal(item(ctrl, 'v.characterProfile.call').value, 'CS02_90');
  assert.deepEqual(ctrl.screen.errors, []);
  await ctrl.dispatch('startSetup');
  assert.equal(ctrl.screen.name, 'digest');
});

test('AT133: 元○○で前の肩書きが空欄なら始める前に聞き、自動の候補を入れるか空欄のまま始める', async () => {
  for (const choice of ['auto', 'blank']) {
    const { ctrl } = make(15);
    await ctrl.init();
    await ctrl.dispatch('pickStart');
    await ctrl.dispatch('setupPick', { key: 'v.characterProfile.status', id: 'ST09' });
    await ctrl.dispatch('setupBlank', { key: 'v.characterProfile.formerTitle' });
    await ctrl.dispatch('startSetup');
    assert.equal(ctrl.dialog.kind, 'setupConfirm');
    assert.deepEqual(ctrl.actions(), ['chooseConfirm', 'cancelDialog']);
    await ctrl.dispatch('chooseConfirm', choice);
    assert.equal(ctrl.screen.name, 'digest');
    const profile = ctrl.profile;
    assert.ok(profile);
    const seed = ctrl.seedCode();
    const back = api.decodeSetupSeed({ params, code: seed.code });
    const former = back.setup.runSetup.characterProfile.formerTitle;
    assert.equal(choice === 'blank' ? former === null : former !== null, true, choice);
  }
});

test('AT98: たねコードから始めると同じ開始設定になり、確認カードは自動で閉じず、自由入力の知らせが出る', async () => {
  const a = make(17);
  await a.ctrl.init();
  await a.ctrl.dispatch('pickStart');
  await a.ctrl.dispatch('setupFree', { key: 'v.persona.label', text: '星のしずく' });
  await a.ctrl.dispatch('setupPick', { key: 'v.characterProfile.species', id: 'SP07' });
  await a.ctrl.dispatch('showSeed');
  const { code, notice } = a.ctrl.screen.seedCode;
  assert.ok(notice.includes('Vの名前'));
  await a.ctrl.dispatch('startSetup');
  assert.equal(a.ctrl.seedCode().code, code);

  const b = make(99);
  await b.ctrl.init();
  await b.ctrl.dispatch('seedStart');
  assert.equal(b.ctrl.screen.name, 'seed');
  await b.ctrl.dispatch('seedSubmit', 'VTL5-XXXX-Y');
  assert.equal(b.ctrl.screen.name, 'seed');
  assert.ok(b.ctrl.screen.message.includes('読み込めない'));
  await b.ctrl.dispatch('seedSubmit', code.toLowerCase());
  assert.equal(b.ctrl.screen.name, 'card');
  assert.equal(b.ctrl.screen.held, true);
  assert.ok(b.ctrl.screen.notices.some((t) => t.includes('自由入力の項目は共有されません')));
  b.step(60000);
  assert.equal(b.ctrl.screen.name, 'card');
  assert.deepEqual(b.ctrl.actions(), ['startAsIs', 'adjust']);
  const v = (ctrl) => Object.fromEntries(ctrl.screen.card.v.map((x) => [x.label, x.text]));
  assert.equal(v(b.ctrl)['種族'], '竜・龍');
  assert.notEqual(v(b.ctrl)['名前'], '星のしずく');
  // 名前の台帳の状態で、置き換える名前は置き換える（AT100 の画面の部分）。
  const status = nameStatusOf(readJson('names/ledger.json'));
  assert.equal(status.NM_T01, 'DRAFT');
});

test('画面: 名前の台帳で置き換える状態の名前は、たねコードの読込みで置き換えて知らせる', async () => {
  const setup = api.quickStart({ params, seeds: api.seedsFromMaster(21) });
  const { code } = api.encodeSetupSeed({ params, setup });
  const { ctrl } = make(1, { nameStatus: { [setup.runSetup.persona.nameId]: 'REJECTED_COLLISION' } });
  await ctrl.init();
  await ctrl.dispatch('seedStart');
  await ctrl.dispatch('seedSubmit', code);
  assert.ok(ctrl.screen.notices.some((t) => t.startsWith('名前の候補を置き換えました')));
});

test('画面: 保存があるときに「少し選んで始める」「たねコードから始める」を押すと、前の人生が消えることを確かめる', async () => {
  const { ctrl, step } = make(23);
  await ctrl.init();
  await ctrl.dispatch('born');
  step(ui.confirmCard.autoCloseMs + 10);
  await ctrl.idle();
  await ctrl.init();
  for (const [action, screenName] of [['pickStart', 'setup'], ['seedStart', 'seed']]) {
    await ctrl.dispatch('backToTitle');
    await ctrl.init();
    await ctrl.dispatch(action);
    assert.equal(ctrl.dialog.kind, 'confirmNew');
    await ctrl.dispatch('confirmDialog');
    assert.equal(ctrl.screen.name, screenName);
  }
});

test('画面: 確認カードの人生は始まるまで保存せず、「少し変える」で捨ててタイトルへ戻ると、前の保存がそのまま残る', async () => {
  // 前の人生を始めて保存する。
  const first = make(31);
  await first.ctrl.init();
  await first.ctrl.dispatch('born');
  first.step(ui.confirmCard.autoCloseMs + 10);
  await first.ctrl.idle();
  const saved = first.backend.slots.current.runId;
  assert.ok(saved);
  // 次の人生を「生まれる」で作り、カードを止めて「少し変える」、そのままタイトルへ戻る。
  const second = make(57, {}, first.backend);
  await second.ctrl.init();
  const before = second.ctrl.titleInfo;
  await second.ctrl.dispatch('born');
  await second.ctrl.dispatch('confirmDialog');
  await second.ctrl.idle();
  assert.equal(second.ctrl.screen.name, 'card');
  assert.equal(first.backend.slots.current.runId, saved);
  await second.ctrl.dispatch('hold');
  await second.ctrl.dispatch('adjust');
  assert.equal(second.ctrl.screen.name, 'setup');
  await second.ctrl.dispatch('backToTitle');
  await second.ctrl.idle();
  assert.equal(first.backend.slots.current.runId, saved);
  assert.deepEqual(second.ctrl.titleInfo, before);
  // 設定の画面から始めると、そこで初めて保存が置き換わる。
  await second.ctrl.dispatch('pickStart');
  await second.ctrl.dispatch('confirmDialog');
  await second.ctrl.dispatch('startSetup');
  await second.ctrl.idle();
  assert.notEqual(first.backend.slots.current.runId, saved);
  // たねコードの人生も、「このまま始める」で初めて保存する。
  const third = make(58, {}, createMemoryBackend());
  await third.ctrl.init();
  await third.ctrl.dispatch('seedStart');
  await third.ctrl.dispatch('seedSubmit', api.encodeSetupSeed({ params, setup: api.quickStart({ params, seeds: api.seedsFromMaster(5) }) }).code);
  await third.ctrl.idle();
  assert.equal(third.backend.slots.current, null);
  await third.ctrl.dispatch('startAsIs');
  await third.ctrl.idle();
  assert.ok(third.backend.slots.current && third.backend.slots.current.runId);
});

test('画面: 結果の画面にたねコードがあり、別年代の人生の確認カードは止めても「Vの設定を少し変える」を出さない', async () => {
  const { ctrl, step } = make(3, { settings: { ...defaultSettings(ui), speed: 4 } });
  await ctrl.init();
  await ctrl.dispatch('born');
  for (let i = 0; i < 40 && ctrl.screen.name !== 'observe'; i += 1) step(1000);
  for (let i = 0; i < 5; i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      await ctrl.dispatch('selectOption', c.pending.options[0].id);
      await ctrl.dispatch('confirmChoice');
    }
    step(1000);
  }
  if (ctrl.screen.choice && !ctrl.screen.choice.collapsed) await ctrl.dispatch('collapseChoice');
  await ctrl.dispatch('askEnd');
  await ctrl.dispatch('confirmDialog');
  while (ctrl.screen.name === 'epilogue') await ctrl.dispatch('skip');
  await ctrl.idle();
  assert.equal(ctrl.screen.name, 'result');
  const seed = ctrl.seedCode();
  assert.match(seed.code, /^VTL5-/);
  assert.equal(api.decodeSetupSeed({ params, code: seed.code }).ok, true);
  const year = ctrl.screen.meta.startYear >= 2020 ? 2017 : 2024;
  await ctrl.dispatch('anotherEra');
  await ctrl.dispatch('selectYear', year);
  await ctrl.dispatch('confirmDialog');
  await ctrl.idle();
  assert.equal(ctrl.screen.name, 'card');
  await ctrl.dispatch('hold');
  assert.deepEqual(ctrl.actions(), ['startAsIs']);
});
