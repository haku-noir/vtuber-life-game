// 統括の点検（core work 2）で挙がった穴を埋める試験。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextMonthStart, toDay, ym } from '../../src/core/calendar.js';
import { RefusedError } from '../../src/core/engine.js';
import { makeGame, runToEnd } from '../helpers/game.js';
import { stateHash } from '../helpers/state.js';
import { stubActivity, stubPerson } from '../helpers/stubAreas.js';

function area(id, register) {
  return { id, version: 't1', register };
}

const choiceSpec = (id, extra = {}) => ({
  id, version: 1, track: 'life', textKey: `life.${id}`,
  eligible: () => true,
  build: () => ({ options: [{ id: 'a' }, { id: 'b' }] }),
  apply: () => ({}),
  ...extra,
});

// 生活の仮の領域: 家賃を月初に払い、決めた日に「終わる」選択を出す。
function endingLife(endDay, { monthCalls } = {}) {
  return area('life', (reg) => {
    reg.slice({ init: (ctx) => { ctx.schedule.choice('life.end', endDay); return {}; }, validate: () => [] });
    reg.planner({
      id: 'rent',
      order: 10,
      run: (ctx) => {
        if (monthCalls) monthCalls.push(['open', ctx.ym]);
        ctx.ledger.pay({ txId: ctx.ledger.txId('rent', ctx.ym), kind: 'livingCost', category: 'rent', amountYen: Math.floor(31000 * ctx.ledger.month().factor) });
      },
    });
    reg.processor({ id: 'close', phase: 'monthClose', order: 20, run: (ctx) => { if (monthCalls) monthCalls.push(['close', ctx.ym, ctx.ledger.month().factor]); } });
    reg.choice(choiceSpec('life.end', {
      urgent: true,
      apply: (ctx, inst, optionId) => {
        if (optionId === 'a') {
          ctx.persona.setStatus('pn1', 'ended', 'final');
          ctx.end('final_end');
        }
        return {};
      },
    }));
  });
}

test('core: 観察が早く終わった月は観察した日数で按分の係数を縮め、月の初日に終わった月は0になる', () => {
  const start = toDay(2021, 3, 10);
  const mid = toDay(2021, 5, 17);
  const g1 = makeGame({ areas: [stubPerson, endingLife(mid)], setupOptions: { startDate: start } });
  runToEnd(g1, () => 'a');
  const may = g1.state.ledger.months['2021-05'];
  assert.equal(g1.state.run.end.date, mid);
  assert.deepEqual([may.from, may.to], [toDay(2021, 5, 1), mid]);
  assert.ok(Math.abs(may.factor - 16 / 31) < 1e-12);
  assert.equal(may.closed, true);
  assert.equal(may.entries.find((e) => e.category === 'rent').amountYen, 31000, 'the month-start payment is not refunded');

  const first = toDay(2021, 6, 1);
  const calls = [];
  const g2 = makeGame({ areas: [stubPerson, endingLife(first, { monthCalls: calls })], setupOptions: { startDate: start } });
  runToEnd(g2, () => 'a');
  const june = g2.state.ledger.months['2021-06'];
  assert.deepEqual([june.from, june.to, june.factor, june.closed], [first, first, 0, true]);
  assert.deepEqual(calls.filter((c) => c[1] === '2021-06'), [['open', '2021-06'], ['close', '2021-06', 0]]);
  assert.deepEqual(Object.keys(g2.state.ledger.months), ['2021-03', '2021-04', '2021-05', '2021-06']);
});

test('core: 月の初日と週の境界が重なる日の選択で、週と月を二重に閉じず、飛ばさない', () => {
  const start = toDay(2021, 3, 25);
  const boundary = toDay(2021, 4, 1);
  assert.equal(boundary - start, 7);
  const calls = [];
  const life = area('life', (reg) => {
    reg.slice({ init: (ctx) => { ctx.schedule.choice('life.mid', boundary); return {}; }, validate: () => [] });
    reg.planner({ id: 'open', order: 10, run: (ctx) => calls.push(['open', ctx.ym]) });
    reg.processor({ id: 'close', phase: 'monthClose', order: 20, run: (ctx) => calls.push(['close', ctx.ym]) });
    reg.choice(choiceSpec('life.mid'));
  });
  const game = makeGame({ areas: [stubPerson, stubActivity, life], setupOptions: { startDate: start } });
  while (game.state.run.date < toDay(2021, 7, 1)) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (p.choiceId === 'life.mid') assert.equal(p.date, boundary);
      game.choose(p.decisionId, p.choiceId === 'life.mid' ? 'a' : p.instance.options[0].id);
    } else game.advance();
  }
  const weeks = game.state.weeks.map((w) => [w.weekIndex, w.startDate, w.endDate]);
  weeks.forEach(([index, from, to], i) => {
    assert.equal(index, i + 1);
    assert.equal(from, start + 7 * i);
    assert.equal(to - from <= 7 && to > from, true);
  });
  assert.ok(game.state.weeks.filter((w) => w.weekIndex === 2).length === 1);
  for (const name of ['2021-03', '2021-04', '2021-05', '2021-06']) {
    assert.equal(calls.filter((c) => c[0] === 'open' && c[1] === name).length, 1, `open ${name}`);
    assert.equal(calls.filter((c) => c[0] === 'close' && c[1] === name).length, 1, `close ${name}`);
  }
});

test('core: 観察の最後の月に延びた選択は、次の月がなければ取り消す（no_month_left）', () => {
  const start = toDay(2016, 1, 1);
  const lastMonth = toDay(2030, 12, 10);
  const life = area('life', (reg) => {
    reg.slice({
      init: (ctx) => {
        ctx.schedule.choice('life.one', lastMonth);
        ctx.schedule.choice('life.two', lastMonth + 1);
        return {};
      },
      validate: () => [],
    });
    reg.choice(choiceSpec('life.one'));
    reg.choice(choiceSpec('life.two'));
  });
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: start } });
  assert.equal(nextMonthStart(lastMonth), game.state.run.endDate);
  runToEnd(game, () => 'a');
  const two = game.state.decisions.find((d) => d.choiceId === 'life.two');
  assert.equal(two.status, 'canceled');
  assert.equal(two.reason, 'no_month_left');
});

test('core: strict でなくても、選択の出現・回答・月末の時点で領域の状態の誤りを見つけてゲームを止める', () => {
  const bad = (when) => area('life', (reg) => {
    reg.slice({ init: (ctx) => { ctx.schedule.choice('life.c', ctx.date + 10); return { bad: false }; }, validate: (state) => (state.areas.life.bad ? ['life is bad'] : []) });
    reg.processor({ id: 'p', phase: 'period', order: 10, run: (ctx) => { if (when === 'period') ctx.state.areas.life.bad = true; } });
    reg.choice(choiceSpec('life.c', { apply: (ctx) => { if (when === 'apply') ctx.state.areas.life.bad = true; return {}; } }));
  });
  const start = toDay(2022, 3, 3);
  const g1 = makeGame({ areas: [stubPerson, bad('period')], options: { strict: false }, setupOptions: { startDate: start } });
  assert.throws(() => { for (let i = 0; i < 10; i += 1) g1.advance(); }, /life is bad/);
  assert.ok(g1.error);
  const g2 = makeGame({ areas: [stubPerson, bad('apply')], options: { strict: false }, setupOptions: { startDate: start } });
  while (g2.status === 'RUNNING') g2.advance();
  assert.throws(() => g2.choose(g2.state.pending.decisionId, 'a'), /life is bad/);
  assert.throws(() => g2.advance(), (e) => e instanceof RefusedError && e.code === 'BROKEN');
});

test('core: ctx.end は予定の出来事と選択の apply でだけ使え、eligible・build では拒む', () => {
  const start = toDay(2022, 3, 3);
  const dueEnd = area('life', (reg) => {
    reg.slice({ init: (ctx) => { ctx.schedule.event('life.leave', start + 20); return {}; }, validate: () => [] });
    reg.eventDef({
      id: 'life.leave', version: 1, category: 'milestone', track: 'life', trigger: 'monthly', weight: 0, visibility: 'public', textKey: 'life.leave',
      eligible: () => true,
      apply: (ctx) => { ctx.persona.setStatus('pn1', 'ended', 'leave'); ctx.end('final_end'); return {}; },
    });
  });
  const g1 = makeGame({ areas: [stubPerson, dueEnd], setupOptions: { startDate: start } });
  runToEnd(g1);
  assert.deepEqual(g1.state.run.end, { reason: 'final_end', date: start + 20 });
  assert.equal(g1.state.epilogue.kind, 'afterword');
  const leave = g1.state.events.find((e) => e.defId === 'life.leave');
  assert.ok(g1.state.weeks.at(-1).eventIds.includes(leave.id), 'the record on the end day is in the last week');

  for (const where of ['eligible', 'build']) {
    const life = area('life', (reg) => {
      reg.slice({ init: (ctx) => { ctx.schedule.choice('life.x', start + 5); return {}; }, validate: () => [] });
      reg.choice(choiceSpec('life.x', {
        eligible: (ctx) => { if (where === 'eligible') ctx.end('final_end'); return true; },
        build: (ctx) => { if (where === 'build') ctx.end('final_end'); return { options: [{ id: 'a' }, { id: 'b' }] }; },
      }));
    });
    const g = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: start } });
    assert.throws(() => { while (g.status === 'RUNNING') g.advance(); }, /ctx.end is allowed only/, where);
    assert.ok(g.error);
  }
});

test('core: ctx.ledger.month は読取りだけで、先の日や観察の外の月の記録を作らない', () => {
  const start = toDay(2022, 3, 3);
  const seen = {};
  const life = area('life', (reg) => reg.slice({
    init: (ctx) => {
      const before = Object.keys(ctx.state.ledger.months).join(',');
      seen.future = ctx.ledger.month(start + 400);
      seen.last = ctx.ledger.month(ctx.state.run.endDate + 30);
      assert.throws(() => ctx.ledger.month(start - 1), /outside/);
      seen.unchanged = before === Object.keys(ctx.state.ledger.months).join(',');
      assert.throws(() => { seen.future.factor = 2; }, TypeError);
      return {};
    },
    validate: () => [],
  }));
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: start } });
  assert.equal(seen.unchanged, true);
  assert.equal(seen.future.ym, ym(start + 400));
  assert.equal(seen.future.planned, false);
  assert.equal(seen.last.ym, ym(game.state.run.endDate - 1));
  assert.deepEqual(Object.keys(game.state.ledger.months), ['2022-03']);
});

test('core: 境界の出来事は条件だけで暦の境界で判定し、予定の日で境界が増えても結果は変わらない', () => {
  const start = toDay(2020, 6, 9);
  // 予定の出来事を多くの日に置いて境界を増やす（apply は記録しない）。
  const splitter = area('life', (reg) => {
    reg.slice({ init: (ctx) => { for (let d = 3; d < 900; d += 11) ctx.schedule.event('life.noop', start + d); return {}; }, validate: () => [] });
    reg.eventDef({ id: 'life.noop', version: 1, category: 'daily', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'life.noop', eligible: () => true, apply: () => false });
  });
  const keep = (p) => (p.choiceId === 'activity.videoToLive' ? 'keep' : p.instance.options[0].id);
  const run = (areas) => {
    const game = makeGame({ seed: 5, areas, setupOptions: { startDate: start } });
    const boundaries = [];
    while (game.state.run.date < start + 900) {
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, keep(game.state.pending));
      else boundaries.push(game.advance().to);
    }
    return { game, boundaries };
  };
  const plain = run([stubPerson, stubActivity]);
  const split = run([stubPerson, stubActivity, splitter]);
  assert.ok(split.boundaries.length > plain.boundaries.length + 50, 'the splitter adds boundaries');
  const hundred = (g) => g.state.events.filter((e) => e.defId === 'activity.hundred').map((e) => [e.date, e.args.subscribers]);
  assert.equal(hundred(plain.game).length, 1);
  assert.deepEqual(hundred(split.game), hundred(plain.game));
  const weekly = (g) => g.state.weeks.map((w) => [w.weekIndex, w.newSubscribers, w.unsubscribers, w.subscribersEnd, w.videoViews]);
  assert.deepEqual(weekly(split.game), weekly(plain.game));
  assert.throws(() => makeGame({
    areas: [stubPerson, area('life', (reg) => reg.eventDef({ id: 'p', version: 1, category: 'daily', track: 'life', trigger: 'boundary', weight: 0.5, visibility: 'private', textKey: 'life.p', eligible: () => true, apply: () => ({}) }))],
  }), /boundary event has no weight/);
});

test('core: 段階の中の例外は、領域の RefusedError でも状態を変えた後ならゲームを止める', () => {
  for (const kind of ['refused', 'error']) {
    const life = area('life', (reg) => {
      reg.slice({ init: () => ({ n: 0 }), validate: () => [] });
      reg.processor({
        id: 'p',
        phase: 'period',
        order: 10,
        run: (ctx) => {
          ctx.state.areas.life.n += 1;
          if (ctx.state.areas.life.n === 3) throw kind === 'refused' ? new RefusedError('AREA', 'area refused') : new Error('area failed');
        },
      });
    });
    const game = makeGame({ areas: [stubPerson, life] });
    game.advance();
    game.advance();
    const before = stateHash(game.state);
    assert.throws(() => game.advance(), kind === 'refused' ? RefusedError : /area failed/);
    assert.ok(game.error, kind);
    assert.notEqual(stateHash(game.state), before, 'the state was half changed');
    assert.throws(() => game.advance(), (e) => e.code === 'BROKEN');
    assert.throws(() => game.endObservation(), (e) => e.code === 'BROKEN');
  }
});
