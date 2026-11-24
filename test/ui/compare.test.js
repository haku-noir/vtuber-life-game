// 別年代の人生と比較の画面の試験（ERA D2、D8、D10、D12、D13）: AT13（一部: 置換の表示）、AT40（一部: 別の版とは比べない）、
// 比較のモデル（経過週・同じ軸の範囲・0で埋めない・年表の印・注意書き）、比較の元の置き場、名義の交代の画面の扱い。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { buildGraphModel } from '../../ui/app/graph-model.js';
import { buildCompare, isTimelineEvent, monthIndexOf, monthsBetween } from '../../ui/app/compare-model.js';
import { CHANCE_NOTE, COMPARE_NOTE, COMPARE_OTHER_VERSION } from '../../ui/app/labels.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));
const NO_SCORE = /score|rank|総合|勝ち|負け|順位|評価/;

function make({ seed = 11, speed = 4, withParams = params, backend = createMemoryBackend() } = {}) {
  let n = seed;
  const ctrl = createController({
    api, params: withParams, ui, store: createSaveStore(backend), settings: { ...defaultSettings(ui), speed }, random: () => n++, now: () => new Date(2026, 10, 24),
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
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
}

// 観察の画面で ms だけ進める。選択には answer(pending) が返す選択肢（なければ最初）で答える。
async function runFor(env, ms, answer = () => null) {
  let left = ms;
  while (left > 0 && env.ctrl.screen.name === 'observe') {
    const c = env.ctrl.screen.choice;
    if (c && c.armed) {
      await env.ctrl.dispatch('selectOption', answer(c.pending) ?? c.pending.options[0].id);
      await env.ctrl.dispatch('confirmChoice');
    }
    env.step(1000);
    left -= 1000;
  }
}

// 観察を終えて結果の画面まで進める。
async function endToResult(env) {
  if (env.ctrl.screen.name === 'observe') {
    if (env.ctrl.screen.choice && !env.ctrl.screen.choice.collapsed) await env.ctrl.dispatch('collapseChoice');
    await env.ctrl.dispatch('askEnd');
    await env.ctrl.dispatch('confirmDialog');
  }
  while (env.ctrl.screen.name === 'epilogue') await env.ctrl.dispatch('skip');
  await env.ctrl.idle();
  assert.equal(env.ctrl.screen.name, 'result');
}

// 別の時代の区分になる開始年（元が2020年以後なら2017年、前なら2024年）。
const otherYear = (year) => (year >= 2020 ? 2017 : 2024);

// 元の人生を少し進めて結果にし、「同じ人を別の年で」で別年代の人生を始める。
async function baseThenAlternate({ seed = 11, baseMs = 30000 } = {}) {
  const env = make({ seed });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  const baseCard = env.ctrl.screen;
  await toObserve(env);
  await runFor(env, baseMs);
  await endToResult(env);
  const baseMeta = env.ctrl.screen.meta;
  assert.ok(env.ctrl.actions().includes('anotherEra'));
  assert.equal(env.ctrl.actions().includes('compare'), false, 'the first life has nothing to compare with');
  await env.ctrl.dispatch('anotherEra');
  const dialog = env.ctrl.dialog;
  assert.equal(dialog.kind, 'anotherEra');
  assert.equal(dialog.years.includes(baseMeta.startYear), false, 'the original year is not offered');
  assert.deepEqual(env.ctrl.actions(), ['selectYear', 'cancelDialog']);
  const year = otherYear(baseMeta.startYear);
  await env.ctrl.dispatch('selectYear', year);
  assert.deepEqual(env.ctrl.actions(), ['selectYear', 'cancelDialog', 'confirmDialog']);
  await env.ctrl.dispatch('confirmDialog');
  await env.ctrl.idle();
  return { env, baseCard, baseMeta, year };
}

test('AT13（一部）: 別年代の人生の確認カードに「同じ人を○年に置きます」と置換の行が出て、Vの設定は元のまま', async () => {
  const { env, baseCard, baseMeta, year } = await baseThenAlternate({ baseMs: 5000 });
  const card = env.ctrl.screen;
  assert.equal(card.name, 'card');
  assert.ok(baseCard.world && Array.isArray(baseCard.world.rows) && baseCard.world.alternate === null);
  assert.equal(card.world.alternate.title, `同じ人を${year}年に置きます`);
  assert.equal(card.world.alternate.baseStartYear, baseMeta.startYear);
  assert.ok(card.world.replacements.some((t) => t.startsWith('時代:')), card.world.replacements.join(' / '));
  assert.deepEqual(card.card.v, baseCard.card.v, 'the V settings are copied');
  assert.match(JSON.stringify(card.world.rows), new RegExp(`${year}年`));
  assert.doesNotMatch(JSON.stringify(card), NO_SCORE);
});

test('画面: 別年代を始めると元の人生の結果が比較の元に残り、別年代の人生の結果にだけ「前の人生と比べる」が出る（ERA D13）', async () => {
  const { env, baseMeta } = await baseThenAlternate({ baseMs: 5000 });
  const kept = env.backend.slots.compare;
  assert.equal(kept.runId, baseMeta.runId);
  assert.equal(kept.status, 'RESULT');
  assert.equal(kept.startYear, baseMeta.startYear);
  assert.equal(env.backend.slots.previous.runId, baseMeta.runId, 'the original result also stays as the previous save');
  await toObserve(env);
  await runFor(env, 5000);
  await endToResult(env);
  assert.equal(env.ctrl.screen.meta.link.baseRunId, baseMeta.runId);
  assert.ok(env.ctrl.actions().includes('compare'));
  // 新しい人生（別年代でない）の結果には出ない。比較の元はそのまま。
  await env.ctrl.dispatch('nextLife');
  await env.ctrl.dispatch('confirmDialog');
  await toObserve(env);
  await endToResult(env);
  assert.equal(env.ctrl.actions().includes('compare'), false);
  assert.equal(env.backend.slots.compare.runId, baseMeta.runId);
});

test('画面: 比較の画面は2つの人生を経過週と同じ目盛りで並べ、前提・数・年表と注意書きを出し、総合点を出さない（ERA D12）', { timeout: 120000 }, async () => {
  const { env, baseMeta, year } = await baseThenAlternate({ baseMs: 40000 });
  await toObserve(env);
  await runFor(env, 20000);
  await endToResult(env);
  await env.ctrl.dispatch('compare');
  assert.equal(env.ctrl.screen.name, 'compare');
  const m = env.ctrl.compareModel();
  assert.equal(m.sides.base.startYear, baseMeta.startYear);
  assert.equal(m.sides.alt.startYear, year);
  const base = m.sides.base;
  const alt = m.sides.alt;
  assert.deepEqual(base.graph.axis, alt.graph.axis, 'the same axis ranges');
  assert.equal(base.graph.span, alt.graph.span);
  assert.equal(m.span, Math.max(base.rows.length, alt.rows.length));
  assert.equal(base.rows[0].weekIndex, 1);
  assert.equal(alt.rows[0].weekIndex, 1);
  // 短い方の人生の後ろの週は描かない（0で埋めない）。
  const shorter = base.rows.length < alt.rows.length ? base : alt;
  assert.equal(shorter.graph.series.S.flat().length, shorter.rows.length);
  assert.ok(shorter.graph.slots.slice(shorter.rows.length).every((slot) => slot.row === null));
  assert.ok(m.premise.rows.some((r) => r.label === '開始の年' && r.changed));
  assert.ok(m.premise.changed.length > 0);
  assert.deepEqual(m.notes, [COMPARE_NOTE, CHANCE_NOTE]);
  for (const side of ['base', 'alt']) {
    const f = m.sides[side].figures;
    assert.ok(Number.isInteger(f.lastSubscribers));
    assert.ok(Number.isInteger(f.works));
    assert.ok(f.topWorks.length <= ui.compare.topWorks);
  }
  assert.doesNotMatch(JSON.stringify({ premise: m.premise, timeline: m.timeline, figures: [base.figures, alt.figures], notes: m.notes }), NO_SCORE);
  assert.deepEqual(env.ctrl.actions().sort(), ['backToResult', 'compareShow', 'toTitle']);
  await env.ctrl.dispatch('compareShow', 'base');
  assert.equal(env.ctrl.screen.shown, 'base');
  await env.ctrl.dispatch('backToResult');
  assert.equal(env.ctrl.screen.name, 'result');
});

test('AT40（一部）: 比較の元が別の版の保存なら「別の版の人生とは比べられません」と示して比べず、保存を消さない', async () => {
  const { env } = await baseThenAlternate({ baseMs: 5000 });
  await toObserve(env);
  await endToResult(env);
  const envelope = JSON.parse(env.backend.slots.compare.text);
  envelope.paramsHash = 'another-build';
  const tampered = JSON.stringify(envelope);
  env.backend.slots.compare = { ...env.backend.slots.compare, text: tampered };
  await env.ctrl.dispatch('compare');
  assert.equal(env.ctrl.screen.name, 'result');
  assert.equal(env.ctrl.notice.text, COMPARE_OTHER_VERSION);
  assert.equal(env.backend.slots.compare.text, tampered);
});

test('画面: 比較の元の置き場は1件で、置き換えても今の保存と1つ前を変えず、書込みに失敗すれば前の比較の元が残る', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  const fake = (runId, text) => ({ save: () => text, view: (name) => (name === 'meta' ? { runId, startYear: 2019 } : { persona: { label: 'VT-01' }, ym: '2020-01', status: 'RESULT' }) });
  assert.equal(await store.peekCompareBase(), null);
  assert.deepEqual((await store.setCompareBase(fake('run-a', 'A'))).record, { runId: 'run-a', label: 'VT-01', ym: '2020-01', status: 'RESULT', startYear: 2019 });
  assert.equal((await store.setCompareBase(fake('run-b', 'B'))).ok, true);
  assert.equal(await store.compareBaseText(), 'B');
  assert.deepEqual([backend.slots.current, backend.slots.previous], [null, null]);
  backend.flags.failWrite = true;
  const r = await store.setCompareBase(fake('run-c', 'C'));
  assert.deepEqual([r.ok, r.reason], [false, 'write']);
  assert.equal((await store.peekCompareBase()).runId, 'run-b');
  assert.equal(await createSaveStore(null).peekCompareBase(), null);
});

// ---------------- 比較のモデル（純粋な関数） ----------------

function week(k, { S = 100 * k, C = null, start = '2020-01-06' } = {}) {
  return {
    weekIndex: k, startDate: start, endDate: start, partial: false, subscribers: S, subscribersStart: S, newSubscribers: 10, unsubscribers: 0,
    averageConcurrent: C, specialPeakConcurrent: null, videoViews: 5, liveChatCount: 0, workCommentCount: 0, eventIds: [],
  };
}

function life({ runId, startYear, startDate, channels, timeline = [], personas, link = null, premise = null }) {
  return {
    runId, link, startYear, startDate, lastDate: '2030-01-01', end: null, premise,
    personas: personas ?? channels.map((c, i) => ({ id: `pn${i + 1}`, label: c.label, originName: i === 0 ? '最初の名義' : '転生', channelId: c.channelId, debutDate: c.debutDate, plannedDebutDate: c.debutDate })),
    channels: channels.map((c) => ({ originName: null, status: 'ended', endedDate: null, openedDate: c.debutDate, closedDate: null, worksTotal: 2, topWorks: [], ...c })),
    timeline,
  };
}

const choice = (date, defId, optionId) => ({ id: `e-${date}-${defId}`, date, area: 'life', defId, track: 'life', text: `選択 ${defId}`, optionId, optionText: `選んだ ${optionId}` });

test('画面: 比較のモデルは後継のチャンネルも経過週に付け替え、登録者を合算せず、2つの目盛りの大きい方にそろえる', () => {
  const base = life({
    runId: 'run-a', startYear: 2017, startDate: '2017-04-01',
    channels: [{ channelId: 'ch1', label: 'VT-01', debutDate: '2017-04-01', rows: Array.from({ length: 10 }, (_, i) => week(i + 1, { S: 1000 * (i + 1) })) }],
  });
  const alt = life({
    runId: 'run-b', startYear: 2024, startDate: '2024-04-01', link: { kind: 'alternate_era', baseRunId: 'run-a', baseStartYear: 2017 },
    channels: [
      { channelId: 'ch1', label: 'VT-01', debutDate: '2024-04-01', rows: Array.from({ length: 4 }, (_, i) => week(i + 1, { S: 50 })) },
      { channelId: 'ch2', label: 'VT-05', debutDate: '2025-01-01', rows: Array.from({ length: 6 }, (_, i) => week(150 + i, { S: 30 * (i + 1), C: 12 })) },
    ],
  });
  const first = buildCompare({ base, alt });
  assert.equal(first.sides.alt.channelId, 'ch1', 'the first persona by default');
  assert.equal(first.span, 10);
  assert.equal(first.sides.alt.graph.series.S.flat().length, 4);
  const m = buildCompare({ base, alt, channel: { alt: 'ch2' } });
  assert.deepEqual(m.sides.alt.rows.map((r) => [r.weekIndex, r.runWeekIndex]), [[1, 150], [2, 151], [3, 152], [4, 153], [5, 154], [6, 155]]);
  assert.equal(m.sides.alt.figures.lastSubscribers, 180, 'not summed with the first channel');
  assert.equal(m.sides.alt.figures.peakConcurrent, 12);
  assert.equal(m.sides.base.figures.peakConcurrent, null);
  assert.deepEqual(m.sides.base.graph.axis, m.sides.alt.graph.axis);
  assert.equal(m.sides.alt.graph.left.max, m.sides.base.graph.left.max);
  assert.ok(m.sides.base.graph.left.max >= 10000);
  assert.deepEqual(m.sides.alt.channels.map((c) => c.channelId), ['ch1', 'ch2']);
});

test('画面: 比較の年表は経過月でそろえ、同じ選択の違う選択肢と片方だけの選択に印を付け、名義の交代の行を足す', () => {
  const base = life({
    runId: 'run-a', startYear: 2017, startDate: '2017-04-10',
    channels: [{ channelId: 'ch1', label: 'VT-01', debutDate: '2017-04-10', rows: [week(1)] }],
    timeline: [choice('2017-06-01', 'life.home.move', 'move'), choice('2018-01-05', 'activity.video_to_live', 'yes')],
  });
  const alt = life({
    runId: 'run-b', startYear: 2024, startDate: '2024-04-10', link: { kind: 'alternate_era', baseRunId: 'run-a', baseStartYear: 2017 },
    channels: [
      { channelId: 'ch1', label: 'VT-01', debutDate: '2024-04-10', rows: [week(1)] },
      { channelId: 'ch2', label: 'VT-05', debutDate: '2024-09-01', rows: [week(30)] },
    ],
    timeline: [choice('2024-06-20', 'life.home.move', 'stay'), choice('2024-07-01', 'life.job.first', 'part')],
  });
  const m = buildCompare({ base, alt });
  const months = m.timeline.map((r) => r.monthIndex);
  assert.deepEqual(months, [3, 4, 6, 10]);
  const row3 = m.timeline.find((r) => r.monthIndex === 3);
  assert.equal(row3.base[0].mark, 'differs');
  assert.equal(row3.alt[0].mark, 'differs');
  assert.equal(m.timeline.find((r) => r.monthIndex === 4).alt[0].mark, 'only');
  assert.equal(m.timeline.find((r) => r.monthIndex === 10).base[0].mark, 'only');
  const persona = m.timeline.find((r) => r.monthIndex === 6).alt[0];
  assert.equal(persona.kind, 'persona');
  assert.equal(persona.text, '新しい名義「VT-05」でデビュー（転生）');
  assert.equal(monthIndexOf('2017-04-10', '2017-04-30'), 1);
  assert.equal(monthsBetween('2017-04-10', '2018-04-09'), 11);
  assert.equal(monthsBetween('2017-04-10', '2018-04-10'), 12);
});

test('画面: 年表に入れる出来事は答えた重大選択、年代の節目、生活の名義の状態の変化だけ', () => {
  assert.equal(isTimelineEvent({ category: 'major', optionId: 'a', area: 'life' }), true);
  assert.equal(isTimelineEvent({ category: 'major', optionId: null, area: 'life' }), false);
  assert.equal(isTimelineEvent({ category: 'milestone', area: 'era', defId: 'era.agency.stage' }), true);
  assert.equal(isTimelineEvent({ category: 'milestone', area: 'life', defId: null }), true);
  assert.equal(isTimelineEvent({ category: 'milestone', area: 'life', defId: 'life.friend.new' }), false);
  assert.equal(isTimelineEvent({ category: 'milestone', area: 'activity', defId: null }), false);
  assert.equal(isTimelineEvent({ category: 'daily', area: 'era', defId: null }), false);
});

test('画面: 週グラフは後継のチャンネルを最初の週から描き、架空の将来の週を記録のある範囲だけ印にする（ERA D2、D8）', () => {
  const rows = Array.from({ length: 8 }, (_, i) => ({ ...week(200 + i), startDate: `2026-10-${String(1 + i * 7).padStart(2, '0')}`, endDate: `2026-10-${String(7 + i * 7).padStart(2, '0')}` }))
    .map((r, i) => (i >= 4 ? { ...r, startDate: '2026-11-01', endDate: '2026-11-07' } : r));
  const all = buildGraphModel({ weeks: rows, range: 'all', firstIndex: 200, futureFrom: '2026-10-18' });
  assert.equal(all.span, 8);
  assert.equal(all.startIdx, 200);
  assert.deepEqual(all.future, { i: 2, endI: 8, date: '2026-10-18' });
  const past = buildGraphModel({ weeks: rows, range: 13, following: false, end: 203, firstIndex: 200 });
  assert.equal(past.endIdx, 207, 'cannot scroll before the first week of the channel');
  assert.equal(buildGraphModel({ weeks: rows.slice(0, 2), range: 'all', firstIndex: 200, futureFrom: '2026-10-18' }).future, null);
  const fixed = buildGraphModel({ weeks: rows.slice(0, 3).map((r, i) => ({ ...r, weekIndex: i + 1 })), range: 10, window: { startIdx: 1, span: 10 }, fixedAxis: { left: 5000, right: 50 } });
  assert.deepEqual([fixed.startIdx, fixed.endIdx, fixed.left.max, fixed.right.max], [1, 10, 5000, 50]);
  assert.equal(fixed.slots.filter((s) => s.row).length, 3);
});

// ---------------- 名義の交代の画面の扱い ----------------

function paramsWithLife(patch) {
  const p = JSON.parse(JSON.stringify(params));
  for (const [name, value] of Object.entries(patch)) p.life.entries[name].value = { ...p.life.entries[name].value, ...value };
  return p;
}

test('画面: 転生すると観察は準備中の名義を見出しに出し、デビューの後は新しいチャンネルへ移り、チャンネルを切り替えられる（ERA D8）', { timeout: 120000 }, async () => {
  const env = make({ seed: 5, withParams: paramsWithLife({ 'choices.endConsider': { monthly: 1, afterMonths: 0 } }) });
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  await toObserve(env);
  let reborn = false;
  const answer = (p) => {
    if (p.choiceId === 'life.end.consider' && !reborn && p.options.some((o) => o.id === 'reborn')) {
      reborn = true;
      return 'reborn';
    }
    return p.options.find((o) => o.id === 'continue') ? 'continue' : null;
  };
  for (let i = 0; i < 120 && !reborn; i += 1) await runFor(env, 1000, answer);
  assert.equal(reborn, true);
  const obs = env.ctrl.obs;
  assert.equal(obs.header.persona.status, 'preparing');
  assert.equal(obs.weeksInfo.channelId, 'ch1', 'the old channel while the new persona prepares');
  for (let i = 0; i < 200 && env.ctrl.obs.channels.length < 2 && env.ctrl.screen.name === 'observe'; i += 1) await runFor(env, 1000, answer);
  assert.equal(env.ctrl.obs.channels.length, 2);
  assert.equal(env.ctrl.obs.weeksInfo.channelId, 'ch2');
  assert.ok(env.ctrl.actions().includes('graphChannel'));
  await runFor(env, 10000, answer);
  const model = env.ctrl.graphModel();
  assert.ok(model.firstIndex > 1 && model.startIdx >= model.firstIndex - 52);
  assert.ok(env.ctrl.obs.weeks.every((w) => w.weekIndex >= model.firstIndex));
  await env.ctrl.dispatch('graphChannel', 'ch1');
  assert.equal(env.ctrl.obs.weeksInfo.channelId, 'ch1');
  assert.equal(env.ctrl.obs.works.items.every((w) => w.channelId === 'ch1'), true);
  await env.ctrl.dispatch('graphChannel', 'ch2');
  assert.equal(env.ctrl.obs.channelId, null, 'choosing the current channel follows it again');
  await endToResult(env);
  assert.deepEqual(env.ctrl.screen.channels.map((c) => c.channelId), ['ch1', 'ch2']);
  assert.equal(env.ctrl.screen.channel.channelId, 'ch2');
  assert.ok(env.ctrl.actions().includes('resultChannel'));
  await env.ctrl.dispatch('resultChannel', 'ch1');
  assert.equal(env.ctrl.screen.channel.channelId, 'ch1');
  assert.equal(env.ctrl.resultGraphModel().firstIndex, 1);
});
