// 結果の共有の試験（CONTENT D8、UI D18）: AT18（一部: 共有の文は画像を使わない）、共有の文の中身と長さ、自由入力の名前の注記、
// 結果の画面の「結果を共有する」の対話（写す・ファイルに保存する・知らせ・閉じる）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { FREE_NAME_NOTE, SHARE_FOOTER, SHARE_TITLE, buildShareText, peerCount, shareFileName } from '../../ui/app/share-model.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));
const NO_SCORE = /score|rank|総合|勝ち|負け|順位|評価/;
const chars = (t) => [...t].length;

// 結果の読取りの写し（readLife の形）を手で作る。
function lifeOf({ label = 'VT-07', debutDate = '2019-04-03', endedDate = null, lastDate = '2034-04-01', works = 4 } = {}) {
  return {
    startYear: 2019,
    lastDate,
    premise: { rows: [{ label: '開始の年', value: '2019年（形式拡張期）' }] },
    personas: [{ id: 'pn1', label, channelId: 'ch1', debutDate }],
    channels: [{
      channelId: 'ch1', personaId: 'pn1', label, debutDate, endedDate,
      rows: [{ subscribers: 120 }, { subscribers: 3456 }, { subscribers: 3000 }],
      topWorks: Array.from({ length: works }, (_, i) => ({ id: `rl${i}`, title: `歌ってみた「曲${i}」（${i + 1}作目）`, views: 1000 * (i + 1), publishDate: `2020-0${i + 1}-01` })),
    }],
  };
}
const summary = { sections: [{ id: 'activity.peers', blocks: [{ type: 'rows', rows: [{ text: 'a' }, { text: 'b' }] }, { type: 'text', text: 'x' }] }] };
const epilogue = { kind: 'afterword', cards: [{ id: 'e1', text: '数か月後、中の人は地元で暮らしている。' }, { id: 'e2', text: '二枚目' }] };
const seedCode = { code: 'VTL5-ABCD-EFGH-2', notice: '自由入力の項目は共有されません（名前）' };

test('content: 共有の文は題・名義と区間・開始年と時代・いちばん多かった登録者・再生の多い作品3件・仲間の数・後日談の最初の文・たねコードと、末尾の断り書きを持つ（CONTENT D8）', () => {
  const text = buildShareText({ life: lifeOf(), summary, epilogue, seedCode, maxChars: ui.share.maxChars, works: ui.share.works });
  const lines = text.split('\n');
  assert.equal(lines[0], SHARE_TITLE);
  assert.equal(lines[1], 'VT-07（2019年4月〜2034年4月）');
  assert.ok(lines.includes('開始: 2019年（形式拡張期）'));
  assert.ok(lines.includes('いちばん多かった登録者: 3,456人'));
  const works = lines.filter((l) => l.startsWith('・'));
  assert.deepEqual(works, ['・歌ってみた「曲3」（4作目）（4,000回）', '・歌ってみた「曲2」（3作目）（3,000回）', '・歌ってみた「曲1」（2作目）（2,000回）']);
  assert.ok(lines.includes('繰り返し一緒に活動した仲間: 2人'));
  assert.ok(lines.includes('後日談: 数か月後、中の人は地元で暮らしている。'));
  assert.ok(!text.includes('二枚目'), 'only the first card');
  assert.ok(lines.includes('たねコード: VTL5-ABCD-EFGH-2'));
  assert.ok(lines.includes('自由入力の項目は共有されません（名前）'));
  assert.equal(lines[lines.length - 1], SHARE_FOOTER);
  assert.ok(!NO_SCORE.test(text));
  // 観察の終わりの時点の文、たねコードと仲間の節がないとき。
  const snap = buildShareText({ life: lifeOf({ endedDate: '2030-02-01' }), summary: { sections: [] }, epilogue: { kind: 'snapshot', cards: [{ text: 'まだ活動中。' }] }, seedCode: null, maxChars: ui.share.maxChars });
  assert.ok(snap.includes('VT-07（2019年4月〜2030年2月）'));
  assert.ok(snap.includes('観察の終わりの時点: まだ活動中。'));
  assert.ok(!snap.includes('たねコード') && !snap.includes('仲間'));
  // 文が見出しの語で始まるときは、見出しを重ねない。
  const own = buildShareText({ life: lifeOf(), summary, epilogue: { kind: 'snapshot', cards: [{ text: '観察の終わりの時点で、まだ活動中。' }] }, maxChars: ui.share.maxChars });
  assert.ok(own.includes('\n観察の終わりの時点で、まだ活動中。\n'));
  assert.equal(peerCount({ sections: [] }), null);
});

test('content: 自由入力の名前には確認していない名前の注記を添え、文は上限の文字数までで、題と末尾を残す（CONTENT D8、24章）', () => {
  const free = buildShareText({ life: lifeOf({ label: 'ほしのしずく' }), summary, epilogue, seedCode, freeNames: ['ほしのしずく'], maxChars: ui.share.maxChars });
  assert.ok(free.split('\n')[1].startsWith(`ほしのしずく${FREE_NAME_NOTE}`));
  const long = { kind: 'afterword', cards: [{ text: 'あ'.repeat(3000) }] };
  for (const max of [ui.share.maxChars, 300, 200]) {
    const t = buildShareText({ life: lifeOf(), summary, epilogue: long, seedCode, maxChars: max });
    assert.ok(chars(t) <= max, `${chars(t)} <= ${max}`);
    assert.ok(t.startsWith(SHARE_TITLE) && t.endsWith(SHARE_FOOTER));
    assert.ok(t.includes('後日談: あ') && t.includes('…'));
  }
  assert.equal(shareFileName('VT-07'), 'vtuber-life-VT-07-share.txt');
  assert.equal(shareFileName('ほしのしずく'), 'vtuber-life-life-share.txt');
});

function make({ seed = 11, speed = 4 } = {}) {
  let n = seed;
  const ctrl = createController({
    api, params, ui, store: createSaveStore(createMemoryBackend()), settings: { ...defaultSettings(ui), speed }, random: () => n++, now: () => new Date(2026, 10, 24),
  });
  let t = 1000;
  ctrl.frame(t);
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  return { ctrl, step };
}

async function toResult(env, ms) {
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  let left = ms;
  while (left > 0 && env.ctrl.screen.name === 'observe') {
    const c = env.ctrl.screen.choice;
    if (c && c.armed) {
      await env.ctrl.dispatch('selectOption', c.pending.options[0].id);
      await env.ctrl.dispatch('confirmChoice');
    }
    env.step(1000);
    left -= 1000;
  }
  if (env.ctrl.screen.name === 'observe') {
    if (env.ctrl.screen.choice && !env.ctrl.screen.choice.collapsed) await env.ctrl.dispatch('collapseChoice');
    await env.ctrl.dispatch('askEnd');
    await env.ctrl.dispatch('confirmDialog');
  }
  while (env.ctrl.screen.name === 'epilogue') await env.ctrl.dispatch('skip');
  await env.ctrl.idle();
  assert.equal(env.ctrl.screen.name, 'result');
}

test('AT18（一部）・content: 結果の画面の「結果を共有する」は共有の文の対話を出し、写す・ファイルに保存するの文が同じで、画像や通信を使わない', async () => {
  const env = make();
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  await toResult(env, 60000);
  assert.ok(env.ctrl.actions().includes('share'));
  await env.ctrl.dispatch('share');
  const d = env.ctrl.dialog;
  assert.equal(d.kind, 'share');
  assert.deepEqual(env.ctrl.actions(), ['copyShare', 'saveShare', 'shareStatus', 'cancelDialog']);
  const label = env.ctrl.screen.header.persona.label;
  assert.ok(d.text.startsWith(`${SHARE_TITLE}\n${label}（`));
  assert.ok(d.text.endsWith(SHARE_FOOTER));
  assert.ok(chars(d.text) <= ui.share.maxChars);
  assert.ok(d.text.includes(`たねコード: ${env.ctrl.seedCode().code}`));
  // 仲間の数は結果の節「仲間との関係」の行の数。
  assert.ok(d.text.includes(`繰り返し一緒に活動した仲間: ${peerCount(env.ctrl.screen.summary)}人`));
  // 画像・URL を含まない（AT18 の共有結果は文だけ）。
  assert.ok(!/data:|https?:|<img|\.png|\.jpg/i.test(d.text));
  assert.equal(await env.ctrl.dispatch('copyShare'), d.text);
  const file = await env.ctrl.dispatch('saveShare');
  assert.equal(file.text, d.text);
  assert.match(file.name, /^vtuber-life-[A-Za-z0-9_-]+-share\.txt$/);
  await env.ctrl.dispatch('shareStatus', 'saved');
  assert.equal(env.ctrl.dialog.message, 'ファイルに保存しました。');
  await env.ctrl.dispatch('shareStatus', 'unknown');
  assert.equal(env.ctrl.dialog.message, 'ファイルに保存しました。', 'an unknown status changes nothing');
  await env.ctrl.dispatch('cancelDialog');
  assert.equal(env.ctrl.dialog, null);
  assert.equal(env.ctrl.screen.name, 'result');
});
