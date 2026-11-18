// 週グラフの形の計算の試験（UI D4。6.1〜6.6、AT21、AT24）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { buildGraphModel, isMarkerEvent, niceCeil, SERIES, ticksFor, toMarker, windowEnd } from '../../ui/app/graph-model.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';

const ui = unwrapUiParams(readJson('params/ui.json'));

function week(k, { S = 100 * k, G = 10, U = 2, C = null, peak = null, partial = false } = {}) {
  const day = (n) => `2020-01-${String(n).padStart(2, '0')}`;
  return {
    weekIndex: k, startDate: day(1), endDate: day(7), partial, subscribers: S, subscribersStart: S - G + U, newSubscribers: G, unsubscribers: U,
    averageConcurrent: C, specialPeakConcurrent: peak, videoViews: 5, liveChatCount: 0, workCommentCount: 0, eventIds: [],
  };
}

function weeks(n, f = () => ({})) {
  return Array.from({ length: n }, (_, i) => week(i + 1, f(i + 1)));
}

test('AT21: 登録者と同接は線、新規登録は棒として、同じ描画領域（同じ横軸の枠）の系列になる', () => {
  assert.equal(SERIES.S.kind, 'line');
  assert.equal(SERIES.C.kind, 'line');
  assert.equal(SERIES.G.kind, 'bar');
  assert.equal(SERIES.S.axis, 'left');
  assert.equal(SERIES.C.axis, 'right');
  assert.equal(SERIES.G.axis, 'right');
  assert.notEqual(SERIES.S.dash, SERIES.C.dash, '線の種類でも分ける（5.4）');
  const m = buildGraphModel({ weeks: weeks(10, (k) => ({ C: 20 + k })), range: 13 });
  assert.equal(m.slots.length, 13);
  const iS = m.series.S.flat().map((p) => p.i);
  const iC = m.series.C.flat().map((p) => p.i);
  const iG = m.series.G.map((b) => b.i);
  assert.deepEqual(iS, iG);
  assert.deepEqual(iC, iG);
  for (const i of iG) assert.equal(m.slots[i].row.weekIndex, m.slots[i].weekIndex);
  assert.equal(m.series.G[0].v, 10, '棒は新規登録（解除を引く前の数）');
  assert.equal(m.series.S.flat().at(-1).v, 1000, '線は週末の登録者総数');
});

test('AT21: 同接 null の週で線を切り、配信して0人の週は0に描き、特別配信は別の印にする', () => {
  const m = buildGraphModel({
    weeks: weeks(6, (k) => (k === 3 ? { C: null } : k === 4 ? { C: 0 } : k === 6 ? { C: null, peak: 80 } : { C: 10 })),
    range: 13,
  });
  const segs = m.series.C.map((seg) => seg.map((p) => p.v));
  assert.deepEqual(segs, [[10, 10], [0, 10]]);
  assert.equal(m.series.peaks.length, 1);
  assert.equal(m.series.peaks[0].v, 80);
  assert.equal(m.noStreams, false);
  const none = buildGraphModel({ weeks: weeks(5), range: 13 });
  assert.deepEqual(none.series.C, []);
  assert.equal(none.noStreams, true, '配信のない範囲は「配信なし」と書く（色で失敗にしない）');
  assert.equal(none.series.S.length, 1, '配信がなくても登録者の線は描く');
});

test('AT21: 進行中の週は「途中」として確定した分の値で描く', () => {
  const current = { ...week(6, { G: 4 }), partial: true };
  const m = buildGraphModel({ weeks: weeks(5), current, range: 13 });
  const last = m.slots[m.slots.length - 1];
  assert.equal(last.weekIndex, 6);
  assert.equal(last.row.inProgress, true);
  assert.equal(m.series.G.at(-1).partial, true);
  assert.equal(m.series.G.at(-1).v, 4);
  assert.equal(m.lastIndex, 6);
});

test('画面: 目盛りの上端は 1・2・5×10のn乗 で、0から5つに区切る', () => {
  assert.equal(niceCeil(0), 10);
  assert.equal(niceCeil(7), 10);
  assert.equal(niceCeil(11), 20);
  assert.equal(niceCeil(21), 50);
  assert.equal(niceCeil(51), 100);
  assert.equal(niceCeil(1234), 2000);
  assert.equal(niceCeil(5000), 5000);
  assert.deepEqual(ticksFor(50), [0, 10, 20, 30, 40, 50]);
  assert.deepEqual(ticksFor(2000), [0, 400, 800, 1200, 1600, 2000]);
});

test('画面: 追従中は目盛りの上端を下げず、表示の幅を変えたら見えている範囲で決め直す', () => {
  const big = weeks(60, (k) => ({ S: k <= 5 ? 5000 : 300, G: 10 }));
  const first = buildGraphModel({ weeks: big.slice(0, 10), range: 13 });
  assert.equal(first.left.max, 5000);
  const later = buildGraphModel({ weeks: big, range: 13, axis: first.axis });
  assert.equal(later.left.max, 5000, '過去の高い値が範囲から出ても下げない');
  const fresh = buildGraphModel({ weeks: big, range: 13, axis: null });
  assert.equal(fresh.left.max, 500);
});

test('AT24（一部）: 既定は直近52週に追従し、最新の週を右端に置き、記録より先の枠を作らない', () => {
  const m = buildGraphModel({ weeks: weeks(80), range: ui.graph.defaultWeeks });
  assert.equal(ui.graph.defaultWeeks, 52);
  assert.equal(m.span, 52);
  assert.equal(m.endIdx, 80);
  assert.equal(m.startIdx, 29);
  assert.equal(m.atLatest, true);
  assert.equal(m.slots.at(-1).weekIndex, 80);
  const young = buildGraphModel({ weeks: weeks(3), range: 52 });
  assert.equal(young.slots.at(-1).weekIndex, 3, '最新の週が右端');
  assert.equal(young.slots.filter((x) => x.row).length, 3);
  assert.ok(young.slots.every((x) => x.weekIndex <= 3));
  const all = buildGraphModel({ weeks: weeks(80), range: 'all' });
  assert.equal(all.span, 80);
  assert.equal(all.startIdx, 1);
});

test('AT24（一部）: 過去を見ている間は、新しい週が増えても表示の範囲を保つ', () => {
  assert.equal(windowEnd({ range: 26, following: false, end: 40, lastIndex: 80 }), 40);
  assert.equal(windowEnd({ range: 26, following: false, end: 40, lastIndex: 95 }), 40);
  assert.equal(windowEnd({ range: 26, following: false, end: 10, lastIndex: 95 }), 26, '最初の幅より左へは行かない');
  assert.equal(windowEnd({ range: 26, following: true, end: 40, lastIndex: 95 }), 95);
  const a = buildGraphModel({ weeks: weeks(80), range: 26, following: false, end: 50 });
  const b = buildGraphModel({ weeks: weeks(90), range: 26, following: false, end: 50 });
  assert.equal(a.startIdx, b.startIdx);
  assert.equal(a.endIdx, b.endIdx);
  assert.equal(b.atLatest, false);
});

test('画面: 出来事の印は節目と重大選択だけを、週ごとに VTuber と中の人の帯へまとめる', () => {
  const events = [
    { id: 'ev1', weekIndex: 3, track: 'v', category: 'milestone', text: 'a' },
    { id: 'ev2', weekIndex: 3, track: 'v', category: 'major', text: 'b' },
    { id: 'ev3', weekIndex: 4, track: 'v', category: 'daily', text: 'c' },
    { id: 'ev4', weekIndex: 5, track: 'life', category: 'milestone', text: 'd' },
  ];
  const markers = events.filter(isMarkerEvent).map(toMarker);
  assert.deepEqual(markers.map((m) => m.id), ['ev1', 'ev2', 'ev4']);
  const m = buildGraphModel({ weeks: weeks(6), markers, range: 13 });
  assert.equal(m.markers.v.length, 1);
  assert.equal(m.markers.v[0].count, 2);
  assert.equal(m.markers.v[0].major, true);
  assert.equal(m.markers.life.length, 1);
  assert.equal(m.markers.life[0].weekIndex, 5);
  const past = buildGraphModel({ weeks: weeks(80), markers, range: 13 });
  assert.equal(past.markers.v.length, 0, '見えていない週の印は描かない');
});

test('画面: 名義・チャンネルの終了の後ろを0で埋めず、区切りの位置を返す', () => {
  const m = buildGraphModel({ weeks: weeks(10), range: 13, closedDate: '2020-03-01' });
  assert.equal(m.endLine.i, 13);
  assert.equal(m.slots.filter((x) => x.row).length, 10);
  assert.equal(buildGraphModel({ weeks: weeks(10), range: 13 }).endLine, null);
});

// ---- 画面の論理での追従と「最新へ」（実際の src/api.js で） ----

async function observing() {
  let n = 11;
  const ctrl = createController({
    api, params: loadParamFiles(), ui, store: createSaveStore(createMemoryBackend()),
    settings: { ...defaultSettings(ui), speed: 4 }, random: () => n++,
  });
  let t = 0;
  ctrl.frame(t);
  await ctrl.init();
  await ctrl.dispatch('born');
  const step = (ms) => {
    t += ms;
    ctrl.frame(t);
  };
  for (let i = 0; i < 40 && ctrl.screen.name !== 'observe'; i += 1) step(1000);
  const runWeeks = (k) => {
    const target = ctrl.graphModel().lastIndex + k;
    for (let i = 0; i < 20000 && ctrl.screen.name === 'observe' && ctrl.graphModel().lastIndex < target; i += 1) {
      const c = ctrl.screen.choice;
      if (c && c.armed) {
        ctrl.dispatch('selectOption', c.pending.options[0].id);
        ctrl.dispatch('confirmChoice');
      }
      step(250);
    }
  };
  return { ctrl, step, runWeeks };
}

test('AT24（一部）: 過去へ動かしても観察は進み、範囲を保ち、「最新へ」は追従だけを戻して停止の理由を変えない', async () => {
  const { ctrl, runWeeks } = await observing();
  runWeeks(70);
  const before = ctrl.graphModel();
  assert.equal(before.atLatest, true);
  assert.equal(before.span, 52);
  await ctrl.dispatch('graphScroll', -10);
  assert.deepEqual(ctrl.sessionInfo().reasons, [], '閲覧で止めない');
  const back = ctrl.graphModel();
  assert.equal(back.endIdx, before.lastIndex - 10);
  assert.equal(ctrl.graph.following, false);
  assert.ok(ctrl.actions().includes('graphLatest'));
  runWeeks(3);
  const still = ctrl.graphModel();
  assert.ok(still.lastIndex > back.lastIndex, '過去を見ている間も進む');
  assert.equal(still.startIdx, back.startIdx);
  assert.equal(still.endIdx, back.endIdx);
  await ctrl.dispatch('togglePause');
  assert.equal(ctrl.graph.following, false, '停止は追従を変えない');
  await ctrl.dispatch('graphLatest');
  assert.deepEqual(ctrl.sessionInfo().reasons, ['manual'], '「最新へ」は再開しない');
  const latest = ctrl.graphModel();
  assert.equal(latest.atLatest, true);
  assert.equal(latest.endIdx, latest.lastIndex);
  await ctrl.dispatch('togglePause');
  await ctrl.dispatch('graphScroll', -5);
  await ctrl.dispatch('graphScroll', 50);
  assert.equal(ctrl.graph.following, true, '最後の週まで戻すと追従に戻る');
});

test('画面: 表示の幅を変えると設定に覚え、範囲を決め直す', async () => {
  const { ctrl, runWeeks } = await observing();
  runWeeks(30);
  await ctrl.dispatch('graphRange', 13);
  assert.equal(ctrl.graphModel().span, 13);
  assert.equal(ctrl.settings.graphRange, 13);
  await ctrl.dispatch('graphRange', 7);
  assert.equal(ctrl.graph.range, 13, '決まった幅のほかは受け付けない');
  await ctrl.dispatch('graphRange', 'all');
  const all = ctrl.graphModel();
  assert.equal(all.startIdx, 1);
  assert.equal(all.span, all.lastIndex);
});
