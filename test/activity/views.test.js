// 活動の読取り（ACTIVITY D14）、選択の形、結果の振り返りの節（ACTIVITY D13）の試験。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { stateHash } from '../helpers/state.js';
import { SKILL_AXES } from '../../src/core/state.js';
import { activityGame, answerBy, choicesWith, paramsWith } from './support.js';

const JA = /[ぁ-んァ-ヶ一-龠]/;

function lifeOf({ format = 'video', liveMode, months = 24, answer = {}, changes = {}, finish = true }) {
  const params = paramsWith({ ...choicesWith(), ...changes }, { months });
  const game = activityGame({ setup: { seed: 21, format, liveMode, voiceTraining: true }, params });
  runToEnd(game, answerBy(answer), { finish });
  return game;
}

test('activity: 作品カードは新しい順（制作中の1件が先頭）と再生の多い順で読め、ページを分けられる', () => {
  const game = lifeOf({ format: 'video', finish: false, months: 24 });
  // 観察の終わりの前で止めた状態を作るため、途中までのゲームも作る。
  const params = paramsWith(choicesWith(), { months: 24 });
  const running = activityGame({ setup: { seed: 21, format: 'video', voiceTraining: true }, params });
  for (let i = 0; i < 60; i += 1) running.advance();
  const recent = running.view('activity.works', { sort: 'recent', limit: 5 });
  assert.equal(recent.items.length, 5);
  assert.equal(recent.items[0].status, 'in_production');
  assert.ok(recent.items[0].progress >= 0 && recent.items[0].progress <= 1);
  assert.ok(recent.items.slice(1).every((c) => c.status === 'published' && JA.test(c.title)));
  const top = game.view('activity.works', { sort: 'top', limit: 50 });
  for (let i = 1; i < top.items.length; i += 1) assert.ok(top.items[i - 1].views >= top.items[i].views);
  const page2 = game.view('activity.works', { sort: 'top', limit: 3, offset: 3 });
  assert.deepEqual(page2.items.map((c) => c.id), top.items.slice(3, 6).map((c) => c.id));
  const one = game.view('activity.work', { id: top.items[0].id });
  assert.equal(one.views, top.items[0].views);
  assert.ok(Number.isSafeInteger(one.costYen));
  assert.throws(() => game.view('activity.works', { sort: 'old' }), RangeError);
  assert.throws(() => game.view('activity.works', { limit: 0 }), RangeError);
  assert.throws(() => game.view('activity.work', { id: 'rl9999' }), RangeError);
});

test('AT30（一部）: 配信のない人生では配信コメントの文面を返さず、配信の欄は「配信なし」になる', () => {
  const game = lifeOf({ format: 'video' });
  const streams = game.view('activity.streams');
  assert.equal(streams.count, 0);
  assert.deepEqual(streams.items, []);
  assert.equal(streams.note, '配信なし');
  const c = game.view('activity.comments', { target: 'stream', index: 0 });
  assert.deepEqual(c, { label: '配信コメント', total: 0, shown: [], more: 0 });
});

test('AT30（一部）、AT31: 配信コメントと作品コメントは別の見出しと総数で、代表の文は総数と上限を超えない', () => {
  const game = lifeOf({ format: 'video', liveMode: 'regular' });
  const streams = game.view('activity.streams');
  assert.ok(streams.count > 0 && streams.items[0].index === 0);
  for (let index = 0; index < Math.min(5, streams.items.length); index += 1) {
    const c = game.view('activity.comments', { target: 'stream', index });
    assert.equal(c.label, '配信コメント');
    assert.equal(c.total, streams.items[index].chat);
    assert.equal(c.shown.length, Math.min(c.total, 5));
    assert.equal(c.more, c.total - c.shown.length);
    assert.ok(c.shown.every((t) => typeof t === 'string' && t.length > 0));
  }
  const top = game.view('activity.works', { sort: 'top', limit: 3 }).items[0];
  const w = game.view('activity.comments', { target: 'release', id: top.id });
  assert.equal(w.label, '作品コメント');
  assert.equal(w.total, top.comments);
  assert.ok(w.total > 0 && w.shown.length === Math.min(w.total, 3));
  // 同じ状態なら同じ文（表示用の乱数のキーで決まる）。読取りは計算の状態を変えない（AT05 の一部）。
  const before = stateHash(game.state);
  assert.deepEqual(game.view('activity.comments', { target: 'release', id: top.id }), w);
  assert.equal(stateHash(game.state), before);
  assert.throws(() => game.view('activity.comments', { target: 'chat' }), RangeError);
});

test('activity: 負荷・収支・寄与・方針・能力の説明の読取り', () => {
  const game = lifeOf({ format: 'video', liveMode: 'regular' });
  const load = game.view('activity.load');
  assert.ok(['余裕あり', '疲れ気味', '限界に近い'].includes(load.stage));
  assert.ok(load.fatigue >= 0 && load.fatigue <= load.max);
  const money = game.view('activity.money');
  assert.ok(money.months.length > 10);
  for (const m of money.months) {
    const receipts = m.receipts.ad + m.receipts.support;
    const costs = Object.values(m.costs).reduce((x, y) => x + y, 0);
    assert.equal(m.profit, receipts - costs);
  }
  assert.equal(money.totals.profit, money.totals.receipts - money.totals.costs);
  assert.ok(money.totals.sales > money.totals.receipts);
  const one = game.view('activity.money', { ym: money.months[3].ym });
  assert.deepEqual(one.months, [money.months[3]]);
  const week = game.state.weeks[20];
  const at = game.view('activity.attribution', { weekIndex: week.weekIndex });
  assert.equal(at.note, 'ゲーム内の推定寄与');
  assert.equal(at.subscribers.reduce((x, e) => x + e.amount, 0) + at.otherSubscribers, week.newSubscribers);
  assert.ok(at.views.every((e) => JA.test(e.sourceLabel)));
  assert.throws(() => game.view('activity.attribution', { weekIndex: 99999 }), RangeError);
  const policy = game.view('activity.policy');
  assert.equal(policy.liveModeLabel, '定期配信あり');
  assert.equal(policy.distanceLabel, '本業と両立');
  const notes = game.view('activity.skillNotes');
  assert.deepEqual(notes.axes.map((x) => x.axis), SKILL_AXES);
  assert.ok(notes.axes.every((x) => JA.test(x.label) && JA.test(x.note) && x.hours >= 0));
});

test('activity: 選択待ちの読取りに、題・状況・分かっていること・選択肢ごとの分かっていることが日本語で出る', () => {
  const params = paramsWith(choicesWith({ videoToLive: { monthlyChance: 1, minMonthsSinceDebut: 1 } }), { months: 12 });
  const game = activityGame({ setup: { seed: 22, format: 'video' }, params });
  while (game.status === 'RUNNING') game.advance();
  assert.equal(game.status, 'CHOICE');
  const p = game.view('pending');
  assert.equal(p.choiceId, 'activity.video_to_live');
  assert.ok(JA.test(p.title) && JA.test(p.situation));
  assert.ok(p.facts.length >= 2 && p.facts.every((t) => JA.test(t)));
  assert.deepEqual(p.options.map((o) => o.id), ['trial', 'regular', 'keep']);
  assert.ok(p.options.every((o) => JA.test(o.label) && o.facts.length >= 1 && o.facts.every((t) => JA.test(t))));
  game.choose(p.decisionId, 'trial');
  const events = game.view('events', { track: 'v' });
  assert.ok(events.some((e) => e.text === '配信を一度だけ試すことにした'));
});

test('activity: 結果の振り返りに「VTuberとしての活動」の節が入り、配信のない人生ではそのことを書く', () => {
  const game = lifeOf({ format: 'music', months: 36 });
  const summary = game.view('summary');
  const section = summary.sections.find((s) => s.area === 'activity');
  assert.equal(section.title, 'VTuberとしての活動');
  const pairs = section.blocks.find((b) => b.type === 'pairs');
  assert.ok(pairs.items.length >= 8 && pairs.items.every((it) => JA.test(it.label)));
  assert.ok(section.blocks.some((b) => b.type === 'text' && b.text.includes('生配信はせず')));
  const releases = section.blocks.find((b) => b.type === 'releases');
  assert.ok(releases.ids.length >= 1 && releases.ids.every((id) => game.state.releases.some((r) => r.id === id)));
  const rows = section.blocks.find((b) => b.type === 'rows');
  assert.ok(rows.rows.length >= 1 && rows.rows.every((r) => JA.test(r.text) && /^\d{4}-\d{2}-\d{2}$/.test(r.date)));
});
