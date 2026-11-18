import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exp, log, pow } from '../../src/core/detmath.js';
import { stream } from '../../src/core/rng.js';

// 試験では Math.exp などを照合の基準にだけ使う。
function relErr(a, b) {
  if (a === b) return 0;
  return Math.abs(a - b) / Math.max(Math.abs(b), Number.MIN_VALUE);
}

test('core: 決定的な exp は Math.exp と相対誤差 1e-14 以内で一致する', () => {
  const s = stream(1, 'test', 'exp');
  let worst = 0;
  for (let i = 0; i < 20000; i += 1) {
    const x = (s.next() * 2 - 1) * 700;
    worst = Math.max(worst, relErr(exp(x), Math.exp(x)));
  }
  for (const x of [-1e-300, 1e-12, -0.5, 0.5, 1, Math.LN2, 10, -700, 709.7]) worst = Math.max(worst, relErr(exp(x), Math.exp(x)));
  assert.ok(worst < 1e-14, `worst ${worst}`);
  assert.equal(exp(0), 1);
  assert.equal(exp(-Infinity), 0);
  assert.equal(exp(Infinity), Infinity);
  assert.equal(exp(800), Infinity);
  assert.equal(exp(-800), 0);
  assert.ok(Number.isNaN(exp(NaN)));
});

test('core: 決定的な log は Math.log と相対誤差 1e-14 以内で一致する', () => {
  const s = stream(2, 'test', 'log');
  let worst = 0;
  for (let i = 0; i < 20000; i += 1) {
    const x = Math.exp((s.next() * 2 - 1) * 700);
    if (Math.abs(Math.log(x)) < 1e-3) continue;
    worst = Math.max(worst, relErr(log(x), Math.log(x)));
  }
  for (const x of [5e-324, 1e-310, 0.1, 2, 3, 10, 1e300, 1.7976931348623157e308]) worst = Math.max(worst, relErr(log(x), Math.log(x)));
  assert.ok(worst < 1e-14, `worst ${worst}`);
  assert.ok(Math.abs(log(1 + 1e-9) - Math.log(1 + 1e-9)) < 1e-22);
  assert.equal(log(1), 0);
  assert.equal(log(0), -Infinity);
  assert.ok(Number.isNaN(log(-1)));
});

test('core: 決定的な pow は整数の指数で掛け算に一致し、それ以外は Math.pow に近い', () => {
  assert.equal(pow(2, 10), 1024);
  assert.equal(pow(-3, 3), -27);
  assert.equal(pow(2, -2), 0.25);
  assert.equal(pow(1.1, 2), 1.1 * 1.1);
  assert.equal(pow(5, 0), 1);
  assert.ok(Number.isNaN(pow(-2, 0.5)));
  const s = stream(3, 'test', 'pow');
  let worst = 0;
  for (let i = 0; i < 5000; i += 1) {
    const x = s.next() * 100 + 1e-3;
    const y = (s.next() * 2 - 1) * 5;
    worst = Math.max(worst, relErr(pow(x, y), Math.pow(x, y)));
  }
  assert.ok(worst < 1e-12, `worst ${worst}`);
});
