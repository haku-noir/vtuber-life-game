// 画面のおまかせ（OMAKASE D2、D6、UI D3、D7、D8）: 上部の切替え「重大な選択もおまかせ」、出来事の一覧の印と理由、
// 選択の対話の注記、決めたときの読み上げ。実際の src/api.js と全部の領域を、偽の時計と記憶の中の置き場で動かす。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { readText, stripComments } from '../helpers/source.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { OMAKASE } from '../../ui/app/labels.js';

const ui = unwrapUiParams(readJson('params/ui.json'));

// 休むか（支援の案内を出す選択）と形式の見直しを毎月起こす調整値。おまかせの決定を短い時間で起こすために使う。
function busyParams() {
  const f = loadParamFiles();
  const set = (area, name, patch) => { f[area].entries[name] = { ...f[area].entries[name], value: { ...f[area].entries[name].value, ...patch } }; };
  set('life', 'choices.restConsider', { monthly: 1, afterMonths: 0, intervalMonths: 1, maxPerRun: 99 });
  set('activity', 'choices.formatReview', { monthlyChance: 1, minMonthsSinceDebut: 0, minMonthsSinceChange: 0, renotifyMonths: 1 });
  return f;
}

function make({ params = loadParamFiles(), backend = createMemoryBackend(), seed = 11 } = {}) {
  let n = seed;
  const ctrl = createController({
    api,
    params,
    ui,
    store: createSaveStore(backend),
    settings: { ...defaultSettings(ui), speed: 4 },
    random: () => n++,
    now: () => new Date(2026, 10, 25),
  });
  let t = 1000;
  ctrl.frame(t);
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  return { ctrl, backend, step };
}

async function toObserve(env) {
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
}

// 選択の対話に最初の選択肢で答えながら進める。onChoice は対話が出たときに呼ぶ。
function runFor(env, ms, { onChoice = () => {}, until = () => false } = {}) {
  const seen = new Set();
  for (let left = ms; left > 0 && env.ctrl.screen.name === 'observe' && !until(); left -= 250) {
    const c = env.ctrl.screen.choice;
    if (c && !seen.has(c.pending.decisionId)) {
      seen.add(c.pending.decisionId);
      onChoice(c);
    }
    if (c && c.armed && !c.collapsed) {
      env.ctrl.dispatch('selectOption', c.pending.options[0].id);
      env.ctrl.dispatch('confirmChoice');
    }
    env.step(250);
  }
}

const rowsOf = (ctrl) => [...ctrl.obs.events.v, ...ctrl.obs.events.life];

test('AT103（一部）: 観察の画面の切替えは初めは「切」で、入り切りは停止の理由を変えず、保存して続きから読み込んでも入ったまま', async () => {
  const backend = createMemoryBackend();
  const env = make({ backend });
  await toObserve(env);
  assert.deepEqual(env.ctrl.obs.omakase, { on: false, since: null, decided: 0 });
  assert.ok(env.ctrl.actions().includes('toggleOmakase'));
  // 走っている間に入れても止まらない。
  runFor(env, 2000);
  const running = env.ctrl.sessionInfo().reasons;
  env.ctrl.takeAnnouncements();
  await env.ctrl.dispatch('toggleOmakase');
  assert.equal(env.ctrl.obs.omakase.on, true);
  assert.equal(env.ctrl.obs.omakase.since, env.ctrl.obs.header.date);
  assert.deepEqual(env.ctrl.sessionInfo().reasons, running);
  assert.ok(env.ctrl.takeAnnouncements().includes(OMAKASE.turnedOn));
  // 手動で止めている間に切っても入れても、止まったまま。
  await env.ctrl.dispatch('togglePause');
  assert.ok(env.ctrl.sessionInfo().reasons.includes('manual'));
  await env.ctrl.dispatch('toggleOmakase');
  assert.equal(env.ctrl.obs.omakase.on, false);
  assert.ok(env.ctrl.sessionInfo().reasons.includes('manual'));
  assert.ok(env.ctrl.takeAnnouncements().includes(OMAKASE.turnedOff));
  await env.ctrl.dispatch('toggleOmakase');
  assert.ok(env.ctrl.sessionInfo().reasons.includes('manual'));
  await env.ctrl.dispatch('togglePause');
  runFor(env, 2000);
  env.ctrl.setVisible(false);
  await env.ctrl.idle();
  const second = make({ backend });
  await second.ctrl.init();
  await second.ctrl.dispatch('continue');
  assert.equal(second.ctrl.screen.name, 'observe');
  assert.equal(second.ctrl.obs.omakase.on, true);
});

test('AT103（一部）: おまかせが決めた選択は、出来事の行に決めた人と理由の文を持ち、読み上げで知らせ、休むかの行は支援の案内を持ち、観察を止めない', async () => {
  const env = make({ params: busyParams() });
  await toObserve(env);
  await env.ctrl.dispatch('toggleOmakase');
  const announced = [];
  const notes = new Set();
  const decided = () => rowsOf(env.ctrl).filter((r) => r.decidedBy === 'omakase');
  runFor(env, 400000, {
    // 来た対話は対象外の選択だけで、注記はその理由を言う。
    onChoice: (c) => notes.add(c.pending.omakaseNote),
    until: () => {
      announced.push(...env.ctrl.takeAnnouncements());
      const rows = decided();
      return rows.some((r) => r.defId === 'life.rest.consider') && rows.some((r) => r.track === 'v');
    },
  });
  const rows = decided();
  assert.ok(rows.some((r) => r.defId === 'life.rest.consider'), 'rest decided by omakase');
  assert.ok(rows.some((r) => r.track === 'v'), 'an activity choice decided by omakase');
  for (const r of rows) {
    assert.ok(typeof r.optionText === 'string' && r.optionText.length > 0);
    assert.ok(r.because.length >= 1 && r.because.every((t) => typeof t === 'string' && t.length > 0 && !t.includes('undefined')), JSON.stringify(r.because));
    assert.ok(announced.includes(`${OMAKASE.decided}: ${r.text}`), r.text);
  }
  for (const r of rows.filter((x) => x.defId === 'life.rest.consider')) assert.equal(r.supportCard, true);
  assert.ok(env.ctrl.tryView('life.supportCard'), 'the support card text the row shows');
  assert.ok(env.ctrl.obs.omakase.decided >= rows.length);
  for (const n of notes) assert.equal(n, 'この選択は、おまかせでも自分で決めます');
  // プレイヤーが答えた選択の行は、決めた人がプレイヤーで理由を持たない。
  for (const r of rowsOf(env.ctrl).filter((x) => x.decidedBy === 'player')) assert.deepEqual(r.because, []);
});

test('AT103（一部）: 選択の対話は、おまかせを切っていれば注記を出さず、待っている間に入れると「入れる前に来た選択」と出して、その選択は決めない', async () => {
  const env = make({ params: busyParams() });
  await toObserve(env);
  runFor(env, 400000, { until: () => Boolean(env.ctrl.screen.choice) });
  const c = env.ctrl.screen.choice;
  assert.ok(c, 'a choice came');
  assert.equal(c.pending.omakaseNote, null);
  // 対話が開いている間は切替えを受け付けない（グラフや出来事を見る、で閉じてから切り替える）。
  assert.ok(!env.ctrl.actions().includes('toggleOmakase'));
  await env.ctrl.dispatch('collapseChoice');
  assert.ok(env.ctrl.actions().includes('toggleOmakase'));
  await env.ctrl.dispatch('toggleOmakase');
  assert.equal(env.ctrl.obs.omakase.on, true);
  const now = env.ctrl.screen.choice;
  assert.equal(now.pending.decisionId, c.pending.decisionId);
  assert.equal(now.pending.omakaseNote, 'おまかせを入れる前に来た選択です');
  env.step(1000);
  assert.equal(env.ctrl.screen.choice.pending.decisionId, c.pending.decisionId, 'the waiting choice stays for the player');
  await env.ctrl.dispatch('expandChoice');
  for (let i = 0; i < 20 && !env.ctrl.screen.choice.armed; i += 1) env.step(250);
  await env.ctrl.dispatch('selectOption', c.pending.options[0].id);
  await env.ctrl.dispatch('confirmChoice');
  const row = rowsOf(env.ctrl).find((r) => r.optionId !== null && r.decidedBy === 'player');
  assert.ok(row, 'the answer is recorded as the player');
});

test('AT103（一部）: 画面の部品は、上部の切替え、行の「おまかせで決定」の印と理由、対話の注記を描く', () => {
  const observe = stripComments(readText('ui/dom/observe.js'));
  const parts = stripComments(readText('ui/dom/parts.js'));
  assert.ok(observe.includes("ctrl.dispatch('toggleOmakase')") && observe.includes('OMAKASE.toggle') && observe.includes("'aria-pressed'"));
  assert.ok(observe.includes('p.omakaseNote'));
  assert.ok(parts.includes('OMAKASE.badge') && parts.includes('OMAKASE.because') && parts.includes('OMAKASE.chose'));
  assert.equal(OMAKASE.toggle, '重大な選択もおまかせ');
  assert.equal(OMAKASE.badge, 'おまかせで決定');
});
