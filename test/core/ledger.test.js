import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDay } from '../../src/core/calendar.js';
import { makeGame } from '../helpers/game.js';
import { stubPerson } from '../helpers/stubAreas.js';

function area(id, register) {
  return { id, version: 't1', register };
}

// slice.init の中で台帳を操作し、結果を記録する。
function runInInit(fn, setupOptions = {}) {
  const out = {};
  const life = area('life', (reg) => reg.slice({ init: (ctx) => { fn(ctx, out); return {}; }, validate: () => [] }));
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: toDay(2020, 5, 10), ...setupOptions } });
  return { game, out };
}

test('core: 初期の資金はどの領域の slice.init よりも前に台帳に入る', () => {
  const { game, out } = runInInit((ctx, o) => { o.cash = ctx.ledger.cash(); }, { openingBalanceYen: 123456 });
  assert.equal(out.cash, 123456);
  const month = game.state.ledger.months['2020-05'];
  assert.deepEqual(month.entries.map((e) => [e.txId, e.kind, e.amountYen]), [['core|opening', 'opening', 123456]]);
});

test('core: 確保は全額か0で、使える額は確保分を除き、確保分から払うと残りは戻る', () => {
  const { game, out } = runInInit((ctx, o) => {
    o.reserveTooMuch = ctx.ledger.reserve({ key: 'big', amountYen: 200001 });
    o.reserveOk = ctx.ledger.reserve({ key: 'prod', amountYen: 50000 });
    o.available = ctx.ledger.available();
    assert.throws(() => ctx.ledger.reserve({ key: 'prod', amountYen: 1 }), /already exists/);
    assert.throws(() => ctx.ledger.payFromReserve({ key: 'prod', txId: ctx.ledger.txId('p', 1), kind: 'activityCost', category: 'p', amountYen: 50001 }), /exceeds/);
    ctx.ledger.payFromReserve({ key: 'prod', txId: ctx.ledger.txId('p', 1), kind: 'activityCost', category: 'p', amountYen: 30000 });
    o.afterPay = { cash: ctx.ledger.cash(), available: ctx.ledger.available(), reserved: ctx.ledger.reserved('prod') };
    assert.throws(() => ctx.ledger.payFromReserve({ key: 'prod', txId: ctx.ledger.txId('p', 2), kind: 'activityCost', category: 'p', amountYen: 1 }), /no reserve/);
    ctx.ledger.reserve({ key: 'again', amountYen: 1000 });
    o.released = ctx.ledger.release('again');
  }, { openingBalanceYen: 200000 });
  assert.equal(out.reserveTooMuch, false);
  assert.equal(out.reserveOk, true);
  assert.equal(out.available, 150000);
  assert.deepEqual(out.afterPay, { cash: 170000, available: 170000, reserved: 0 });
  assert.equal(out.released, 1000);
  assert.equal(game.state.ledger.cash, 170000);
});

test('core: 任意の支出は全額払えるときだけ払い、義務の支払いは払える分だけ払って不足を記録する（9.3、AT09）', () => {
  const { game, out } = runInInit((ctx, o) => {
    ctx.ledger.reserve({ key: 'prod', amountYen: 4000 });
    o.optionalNo = ctx.ledger.spendOptional({ txId: ctx.ledger.txId('lesson', 1), kind: 'activityCost', category: 'lesson', amountYen: 6001 });
    o.optionalYes = ctx.ledger.spendOptional({ txId: ctx.ledger.txId('lesson', 2), kind: 'activityCost', category: 'lesson', amountYen: 1000 });
    o.pay = ctx.ledger.pay({ txId: ctx.ledger.txId('rent', 1), kind: 'livingCost', category: 'rent', amountYen: 8000 });
    o.cash = ctx.ledger.cash();
  }, { openingBalanceYen: 10000 });
  assert.equal(out.optionalNo, false);
  assert.equal(out.optionalYes, true);
  assert.deepEqual(out.pay, { paidYen: 5000, shortYen: 3000 }, 'the reserve is not used for obligations');
  assert.equal(out.cash, 4000);
  const month = game.state.ledger.months['2020-05'];
  assert.deepEqual(month.shortfalls.map((s) => [s.txId, s.amountYen]), [['life|rent|1', 3000]]);
  assert.equal(month.entries.filter((e) => e.txId === 'life|lesson|1').length, 0, 'a refused optional spend leaves no entry');
});

test('core: 売上は現金でない記録、受取は現金。txId は領域で始まり、二度目は拒む', () => {
  const { game } = runInInit((ctx) => {
    ctx.ledger.recordSales({ txId: ctx.ledger.txId('sales', '2020-05', 'ad'), category: 'ad', amountYen: 1000 });
    ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', '2020-05', 'ad'), kind: 'receipt', category: 'ad', amountYen: 800 });
    assert.throws(() => ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', '2020-05', 'ad'), kind: 'receipt', category: 'ad', amountYen: 800 }), /duplicate txId/);
    assert.throws(() => ctx.ledger.receive({ txId: 'activity|receipt|x', kind: 'receipt', category: 'ad', amountYen: 1 }), /must start with life/);
    assert.throws(() => ctx.ledger.receive({ txId: ctx.ledger.txId('x', 1), kind: 'livingCost', category: 'x', amountYen: 1 }), /kind/);
    assert.throws(() => ctx.ledger.pay({ txId: ctx.ledger.txId('x', 2), kind: 'livingCost', category: 'x', amountYen: 1.5 }), /integer/);
    assert.equal(ctx.ledger.txId('rent', '2020-05'), 'life|rent|2020-05');
    assert.throws(() => ctx.ledger.txId('a|b'), TypeError);
  }, { openingBalanceYen: 0 });
  const entries = game.state.ledger.months['2020-05'].entries;
  assert.equal(game.state.ledger.cash, 800);
  assert.deepEqual(entries.map((e) => [e.kind, e.cash]), [['opening', true], ['sales', false], ['receipt', true]]);
});

test('core: 月の計画と精算は月に一度だけで、閉じた月には記入できない', () => {
  let monthOpenCalls = 0;
  const posted = [];
  const life = area('life', (reg) => {
    reg.planner({ id: 'count', order: 10, run: (ctx) => { monthOpenCalls += 1; posted.push(ctx.ym); } });
    reg.processor({
      id: 'late',
      phase: 'period',
      order: 10,
      run: (ctx) => {
        if (ctx.ym === '2020-06') assert.throws(() => ctx.ledger.receive({ txId: ctx.ledger.txId('x', ctx.from), kind: 'otherIncome', category: 'x', amountYen: 1, date: ctx.from - 30 }), /outside/);
      },
    });
  });
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: toDay(2020, 5, 20) } });
  for (let i = 0; i < 20; i += 1) game.advance();
  assert.deepEqual(posted, ['2020-05', '2020-06', '2020-07', '2020-08', '2020-09'].slice(0, monthOpenCalls));
  assert.equal(new Set(posted).size, posted.length);
  const may = game.state.ledger.months['2020-05'];
  assert.equal(may.closed, true);
  assert.equal(may.to - may.from, 12);
  assert.ok(Math.abs(may.factor - 12 / 31) < 1e-12);
});
