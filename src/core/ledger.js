// 月次の台帳と資金（ARCHITECTURE D4。9.2、9.3、7.2、P-22）。
// 金額は整数の円。txId は人生全体で一意（2回目は例外）。資金は負にならない。

import { daysInMonthOf, monthStart, nextMonthStart, ym } from './calendar.js';
import { keyOf } from './rng.js';
import { assertToken, assertYen } from './state.js';
import { pickDate } from './entities.js';

// 記入の種類。sign: +1 は現金の入り、-1 は現金の出、0 は現金でない記録（活動売上）。
export const LEDGER_KINDS = Object.freeze({
  opening: 1,
  jobIncome: 1,
  receipt: 1,
  otherIncome: 1,
  sales: 0,
  activityCost: -1,
  livingCost: -1,
  otherCost: -1,
});
const INCOME_KINDS = ['jobIncome', 'receipt', 'otherIncome'];
const COST_KINDS = ['activityCost', 'livingCost', 'otherCost'];

const txIndexes = new WeakMap();

// 記入済みの txId の索引（保存しない。状態から作り直せる）。
function txIndex(state) {
  let index = txIndexes.get(state);
  if (!index) {
    index = new Set();
    for (const month of Object.values(state.ledger.months)) {
      for (const entry of month.entries) index.add(entry.txId);
    }
    txIndexes.set(state, index);
  }
  return index;
}

export function ensureMonth(state, day) {
  const name = ym(day);
  let month = state.ledger.months[name];
  if (!month) {
    const from = Math.max(state.run.startDate, monthStart(day));
    const to = Math.min(state.run.endDate, nextMonthStart(day));
    const monthDays = daysInMonthOf(day);
    month = {
      ym: name,
      monthDays,
      from,
      to,
      factor: (to - from) / monthDays,
      planned: false,
      closed: false,
      entries: [],
      shortfalls: [],
      totals: null,
    };
    state.ledger.months[name] = month;
  }
  return month;
}

function available(state) {
  let reserved = 0;
  for (const amount of Object.values(state.ledger.reserves)) reserved += amount;
  return state.ledger.cash - reserved;
}

function post(state, { txId, date, area, kind, category, amountYen, paidYen }) {
  const month = ensureMonth(state, date);
  if (month.closed) throw new RangeError(`month ${month.ym} is already closed`);
  const index = txIndex(state);
  if (index.has(txId)) throw new RangeError(`duplicate txId: ${txId}`);
  const sign = LEDGER_KINDS[kind];
  const entry = { txId, date, area, kind, category, amountYen, cash: sign !== 0 };
  if (paidYen !== undefined) entry.paidYen = paidYen;
  month.entries.push(entry);
  index.add(txId);
  if (sign > 0) state.ledger.cash += amountYen;
  if (sign < 0) state.ledger.cash -= paidYen ?? amountYen;
  if (state.ledger.cash < 0 || !Number.isSafeInteger(state.ledger.cash)) throw new RangeError('cash must stay a non-negative integer');
  return month;
}

export function depositOpening(state, amountYen) {
  assertYen(amountYen, 'opening funds');
  post(state, { txId: 'core|opening', date: state.run.startDate, area: 'core', kind: 'opening', category: 'opening', amountYen });
}

export function planMonth(state, day) {
  const month = ensureMonth(state, day);
  if (month.planned) throw new RangeError(`month ${month.ym} is already planned`);
  month.planned = true;
  return month;
}

export function isPlanned(state, day) {
  const month = state.ledger.months[ym(day)];
  return Boolean(month && month.planned);
}

// 観察が早く終わった月の観察した範囲と按分の係数を縮める（D4）。その月に払った額は戻さない。
export function shortenMonth(state, name, endDay) {
  const month = state.ledger.months[name];
  if (!month || month.closed) throw new RangeError(`month ${name} cannot be shortened`);
  const to = Math.min(month.to, Math.max(month.from, endDay));
  if (to !== month.to) {
    month.to = to;
    month.factor = (to - month.from) / month.monthDays;
  }
}

// その暦月の情報（読取り専用。記録は作らない）。
function monthInfo(state, day) {
  if (!Number.isSafeInteger(day) || day < state.run.startDate || day >= state.run.endDate) {
    throw new RangeError(`day ${day} is outside the observation`);
  }
  const existing = state.ledger.months[ym(day)];
  if (existing) {
    const { ym: name, monthDays, from, to, factor, planned, closed } = existing;
    return Object.freeze({ ym: name, monthDays, from, to, factor, planned, closed });
  }
  const from = Math.max(state.run.startDate, monthStart(day));
  const to = Math.min(state.run.endDate, nextMonthStart(day));
  const monthDays = daysInMonthOf(day);
  return Object.freeze({ ym: ym(day), monthDays, from, to, factor: (to - from) / monthDays, planned: false, closed: false });
}

export function closeMonth(state, name) {
  const month = state.ledger.months[name];
  if (!month || month.closed) throw new RangeError(`month ${name} cannot be closed`);
  const totals = { income: 0, costs: 0, sales: 0, shortfall: 0 };
  for (const entry of month.entries) {
    const sign = LEDGER_KINDS[entry.kind];
    if (sign > 0) totals.income += entry.amountYen;
    else if (sign < 0) totals.costs += entry.paidYen ?? entry.amountYen;
    else totals.sales += entry.amountYen;
  }
  for (const s of month.shortfalls) totals.shortfall += s.amountYen;
  month.totals = totals;
  month.closed = true;
}

function checkTx(area, txId) {
  if (typeof txId !== 'string' || !txId.startsWith(`${area}|`)) throw new TypeError(`txId must start with ${area}|: ${txId}`);
  keyOf(txId.split('|'));
}

function needKind(kind, allowed) {
  if (!allowed.includes(kind)) throw new TypeError(`kind must be ${allowed.join('/')}: ${kind}`);
}

// 領域に結び付いた台帳の関数（ctx.ledger）。
export function ledgerApi(state, win) {
  const area = win.area;
  const reserveKey = (key) => {
    assertToken(key, 'reserve key');
    return `${area}|${key}`;
  };
  const common = (spec, kinds) => {
    checkTx(area, spec.txId);
    needKind(spec.kind, kinds);
    assertToken(spec.category, 'category');
    assertYen(spec.amountYen, 'amountYen');
    return pickDate(win, spec.date);
  };
  return Object.freeze({
    // 取引idの形: <領域>|<区分>|<キー>…（'|' を含まない部分）。
    txId: (category, ...keys) => keyOf([area, category, ...keys]),
    cash: () => state.ledger.cash,
    available: () => available(state),
    reserved: (key) => state.ledger.reserves[reserveKey(key)] ?? 0,
    // その暦月の情報（ym、日数、観察した範囲、按分の係数、計画済み・閉じたの印）。読取りだけで記録を作らない。
    month: (day = win.date) => monthInfo(state, Math.min(day, state.run.endDate - 1)),
    receive(spec) {
      const date = common(spec, INCOME_KINDS);
      post(state, { ...spec, date, area });
    },
    // 義務の支払い: 確保分を除いた資金から払える分だけ払い、残りを生活上の不足として記録する（9.3）。
    pay(spec) {
      const date = common(spec, COST_KINDS);
      const paidYen = Math.min(spec.amountYen, Math.max(0, available(state)));
      const month = post(state, { ...spec, date, area, paidYen });
      const shortYen = spec.amountYen - paidYen;
      if (shortYen > 0) month.shortfalls.push({ txId: spec.txId, date, area, category: spec.category, amountYen: shortYen });
      return { paidYen, shortYen };
    },
    // 任意の支出: 全額払えるときだけ払う。不足を作らない。
    spendOptional(spec) {
      const date = common(spec, COST_KINDS);
      if (available(state) < spec.amountYen) return false;
      post(state, { ...spec, date, area, paidYen: spec.amountYen });
      return true;
    },
    // 確保: 確保分を除いた資金に全額あるときだけ確保する。
    reserve({ key, amountYen }) {
      const k = reserveKey(key);
      assertYen(amountYen, 'amountYen');
      if (k in state.ledger.reserves) throw new RangeError(`reserve ${k} already exists`);
      if (available(state) < amountYen) return false;
      state.ledger.reserves[k] = amountYen;
      return true;
    },
    // 確保をやめる（確保分は使える額に戻る）。
    release(key) {
      const k = reserveKey(key);
      const amount = state.ledger.reserves[k] ?? 0;
      delete state.ledger.reserves[k];
      return amount;
    },
    // 確保分からの支払い。額は確保分以下。残りは使える額に戻る。
    payFromReserve(spec) {
      const k = reserveKey(spec.key);
      if (!(k in state.ledger.reserves)) throw new RangeError(`no reserve ${k}`);
      const { key, ...rest } = spec;
      const date = common(rest, COST_KINDS);
      if (rest.amountYen > state.ledger.reserves[k]) throw new RangeError(`payment exceeds reserve ${k}`);
      delete state.ledger.reserves[k];
      post(state, { ...rest, date, area, paidYen: rest.amountYen });
    },
    // 現金でない売上の記録（活動売上。9.2）。
    recordSales(spec) {
      const date = common({ ...spec, kind: 'sales' }, ['sales']);
      post(state, { ...spec, kind: 'sales', date, area });
    },
  });
}
