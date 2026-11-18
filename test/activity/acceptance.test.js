// 人気と能力を直結させない・収入と利益を分ける（goalの受入条件3行目）、期間の分け方、状態の検査（ACTIVITY D16）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { loadParamSet } from '../../src/core/params.js';
import { validateSlice } from '../../src/activity/state.js';
import { activityEntries, activityGame, answerBy, choicesWith, paramsWith } from './support.js';

test('activity: 人気と能力を直結させない（品質は0.4〜1.0に収まり、能力の高い人生が能力の低い人生より小さく終わることが起きる）', () => {
  const params = paramsWith(choicesWith(), { months: 36 });
  const end = (seed, skills) => {
    const game = activityGame({ setup: { seed, format: 'video', skills }, params, options: { strict: false } });
    runToEnd(game, answerBy({}));
    return game.state;
  };
  const high = [1, 2, 3, 4, 5, 6].map((seed) => end(seed, 90));
  const low = [1, 2, 3, 4, 5, 6].map((seed) => end(seed, 10));
  for (const s of [...high, ...low]) {
    assert.ok(s.areas.activity.works.every((w) => w.q >= 0.4 && w.q <= 1 && w.vr >= 0.1 && w.vr <= 2));
  }
  const subs = (s) => s.channels[0].subscribers;
  // 同じ seed なら偶然の幅が同じなので能力の高い方が大きいが、seed が違えば能力の低い人生の方が大きいことがある。
  for (let i = 0; i < high.length; i += 1) assert.ok(subs(high[i]) >= subs(low[i]));
  let reversed = 0;
  for (const h of high) for (const l of low) if (subs(l) > subs(h)) reversed += 1;
  assert.ok(reversed > 0, `no low-skill life ended larger: ${high.map(subs)} / ${low.map(subs)}`);
  // 品質の差は2.5倍まで、偶然の幅とバズはそれより大きい。
  const q = high[0].areas.activity.works[3].q / low[0].areas.activity.works[3].q;
  assert.ok(q <= 2.5);
});

test('activity: 売上（収入源別・現金でない記録）、本人受取（現金）、活動費を分けて記入し、利益は受取から活動費を引いた値になる（受入条件3行目）', () => {
  const params = paramsWith(choicesWith({ videoToLive: { monthlyChance: 1, minMonthsSinceDebut: 1 } }), { months: 24 });
  const game = activityGame({ setup: { seed: 13, format: 'video', voiceTraining: true }, params });
  runToEnd(game, answerBy({ 'activity.video_to_live': 'regular' }));
  const s = game.state;
  const entries = activityEntries(s);
  const months = [...new Set(entries.map((e) => e.ym))];
  let receipts = 0;
  let costs = 0;
  let sawSupport = false;
  for (const ym of months) {
    const inMonth = entries.filter((e) => e.ym === ym);
    for (const sale of inMonth.filter((e) => e.kind === 'sales')) {
      assert.equal(sale.cash, false);
      const receipt = inMonth.find((e) => e.kind === 'receipt' && e.category === sale.category);
      const expected = Math.floor(sale.amountYen * 0.8);
      if (expected > 0) assert.equal(receipt.amountYen, expected);
      if (sale.category === 'support') sawSupport = true;
    }
    for (const e of inMonth) {
      if (e.kind === 'receipt') receipts += e.amountYen;
      if (e.kind === 'activityCost') costs += e.paidYen;
    }
  }
  assert.ok(sawSupport);
  assert.ok(entries.some((e) => e.kind === 'sales' && e.category === 'ad'));
  assert.ok(entries.some((e) => e.kind === 'activityCost' && e.category === 'production'));
  assert.ok(entries.some((e) => e.kind === 'activityCost' && e.category === 'lesson'));
  assert.ok(entries.some((e) => e.kind === 'activityCost' && e.category === 'equipment'));
  // 制作費は公開した作品ごとに1回だけ（デビューの作品は0円で記入しない）。
  const production = entries.filter((e) => e.category === 'production');
  const published = s.releases.filter((r) => r.status === 'published');
  assert.equal(production.length, published.length - 1);
  const profit = receipts - costs;
  assert.ok(Number.isSafeInteger(profit));
  // 売上の記録は資金を増やさない（現金は受取だけ）。
  const sales = entries.filter((e) => e.kind === 'sales').reduce((x, e) => x + e.amountYen, 0);
  assert.ok(sales > receipts);
});

test('activity: 公開済みの作品の再生と再発見・バズの日は、期間の分け方で変わらない（ACTIVITY D4）', () => {
  // 能力の伸びと既存の支持は期間の始めの値で計算するので止め、公開物の固定の値を同じにして、再生の式だけを比べる。
  const changes = { ...choicesWith(), 'ability.practiceGainPerHour': 0, 'audience.supportBoost': 0, 'audience.subscriberViewShare': 0, 'buzz.chance': 0.2, 'discovery.rediscoveryDailyChance': 0.003 };
  const params = paramsWith(changes, { months: 24 });
  const setup = { seed: 14, format: 'video' };
  const plain = activityGame({ setup, life: { hoursPerDay: 4 }, params });
  runToEnd(plain, answerBy({}));
  const split = activityGame({ setup, life: { hoursPerDay: 4, splitEvery: 3 }, params });
  runToEnd(split, answerBy({}));
  assert.ok(split.state.run.stepCount > plain.state.run.stepCount * 2);
  const a = plain.state.areas.activity.works;
  const b = split.state.areas.activity.works;
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i += 1) {
    assert.equal(a[i].id, b[i].id);
    assert.equal(a[i].pub, b[i].pub);
    assert.ok(Math.abs(a[i].vx - b[i].vx) <= 1e-6 * Math.max(1, a[i].vx), `${a[i].id} ${a[i].vx} ${b[i].vx}`);
    assert.deepEqual(a[i].buzz && a[i].buzz.start, b[i].buzz && b[i].buzz.start);
    assert.deepEqual([a[i].rd.next, a[i].rd.n], [b[i].rd.next, b[i].rd.n]);
  }
  const dates = (g, key) => g.state.events.filter((e) => e.textKey === key).map((e) => `${e.date}:${e.targetIds[0]}`).sort();
  for (const key of ['activity.buzz', 'activity.rediscovery', 'activity.release']) assert.deepEqual(dates(split, key), dates(plain, key));
});

test('activity: 状態の検査は負の数・器にない公開物・上限を超えた直近の配信を拒む', () => {
  const params = paramsWith(choicesWith(), { months: 3 });
  const game = activityGame({ setup: { seed: 15, format: 'stream' }, params });
  runToEnd(game, answerBy({}));
  const values = loadParamSet(params).values.activity;
  const clean = JSON.parse(JSON.stringify(game.state));
  assert.deepEqual(validateSlice(clean, values), []);
  const bad1 = JSON.parse(JSON.stringify(clean));
  bad1.areas.activity.audience.regulars = -1;
  assert.ok(validateSlice(bad1, values).length > 0);
  const bad2 = JSON.parse(JSON.stringify(clean));
  bad2.areas.activity.works.push({ ...bad2.areas.activity.works[0], id: 'rl9999' });
  assert.ok(validateSlice(bad2, values).some((p) => p.includes('rl9999')));
  const bad3 = JSON.parse(JSON.stringify(clean));
  bad3.areas.activity.streams.recent = Array.from({ length: 31 }, () => bad3.areas.activity.streams.recent[0]);
  assert.ok(validateSlice(bad3, values).some((p) => p.includes('recent')));
  const bad4 = JSON.parse(JSON.stringify(clean));
  bad4.areas.activity.audience.subscribers += 1;
  assert.ok(validateSlice(bad4, values).some((p) => p.includes('subscribers')));
});
