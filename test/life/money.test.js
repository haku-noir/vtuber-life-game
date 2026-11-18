// 生活の台帳（LIFE D4）: 月初に一度だけ、按分して記入する。不足は核の「生活上の不足」になる。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadParams } from '../helpers/params.js';
import { rentDelta } from '../../src/life/money.js';
import { advanceMonths, familyHousehold, lifeGame, lifeSetup } from './fixtures.js';

const params = loadParams().values.life;

function lifeEntries(game) {
  const out = [];
  for (const month of Object.values(game.state.ledger.months)) {
    for (const e of month.entries) if (e.area === 'life') out.push({ ym: month.ym, ...e });
  }
  return out;
}

test('life: 月初に本業の収入・生活費・育児費を按分して一度だけ記入する（D4、AT06の生活の側）', () => {
  const setup = lifeSetup({ household: familyHousehold([24, 60]), openingBalanceYen: 500000 });
  const game = lifeGame({ setup });
  advanceMonths(game, 3);
  const entries = lifeEntries(game);
  const byTx = new Map(entries.map((e) => [e.txId, e]));
  assert.equal(byTx.size, entries.length, 'txIds are unique');
  // 開始 2020-04-10: 4月は観察21日 / 30日 = 0.7。
  assert.equal(byTx.get('life|job|2020-04').amountYen, 154000);
  assert.equal(byTx.get('life|living|2020-04').amountYen, 63000);
  assert.equal(byTx.get('life|childcare|2020-04').amountYen, 42000);
  assert.equal(byTx.get('life|job|2020-05').amountYen, 220000);
  assert.equal(byTx.get('life|living|2020-05').amountYen, 90000);
  assert.equal(byTx.get('life|childcare|2020-05').amountYen, 60000);
  assert.equal(byTx.get('life|job|2020-04').kind, 'jobIncome');
  assert.equal(byTx.get('life|living|2020-04').kind, 'livingCost');
  for (const ymName of ['2020-04', '2020-05', '2020-06']) {
    const month = entries.filter((e) => e.ym === ymName);
    assert.deepEqual(month.map((e) => e.category), ['job', 'living', 'childcare'], ymName);
  }
  // 家賃の差額は、開始の住まいのままなら記入しない。
  assert.equal(entries.filter((e) => e.category === 'rent').length, 0);
});

test('life: 払えない生活費は資金を負にせず、生活上の不足として記録する（9.3）', () => {
  const setup = lifeSetup({ profile: 'homemaker', incomeYen: 0, hoursPerWeek: 0, openingBalanceYen: 10000, livingCostYen: 120000 });
  const game = lifeGame({ setup });
  advanceMonths(game, 2);
  const april = game.state.ledger.months['2020-04'];
  const living = april.entries.find((e) => e.txId === 'life|living|2020-04');
  assert.equal(living.amountYen, 84000);
  assert.equal(living.paidYen, 10000);
  assert.deepEqual(april.shortfalls.map((s) => [s.area, s.category, s.amountYen]), [['life', 'living', 74000]]);
  assert.equal(game.state.ledger.cash, 0);
  assert.equal(april.entries.some((e) => e.txId === 'life|job|2020-04'), false, '収入0の月は記入しない');
});

test('life: 家賃の差額は開始の住まいとの差で、単身で移っている間は首都圏の家賃を足す（D4、D10）', () => {
  const game = lifeGame({ setup: lifeSetup({ region: 'regional_family_home' }) });
  const life = game.state.areas.life;
  assert.equal(rentDelta(life, params), 0);
  assert.equal(rentDelta({ ...life, home: { ...life.home, region: 'metropolitan_area' } }, params), 80000);
  assert.equal(rentDelta({ ...life, home: { ...life.home, apart: true } }, params), 80000);
  const city = lifeGame({ setup: lifeSetup({ region: 'regional_city' }) }).state.areas.life;
  assert.equal(rentDelta({ ...city, home: { ...city.home, region: 'metropolitan_area' } }, params), 30000);
});

test('life: 通っている月は交通費を記入する（D4）', () => {
  const game = lifeGame();
  game.state.areas.life.home.commute = true;
  advanceMonths(game, 1);
  const entries = lifeEntries(game);
  assert.deepEqual(entries.filter((e) => e.category === 'commute').map((e) => [e.txId, e.amountYen]), [['life|commute|2020-04', 17500], ['life|commute|2020-05', 25000]]);
});
