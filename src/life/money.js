// 月初の計画（LIFE D4）: 本業の収入、生活費、家賃の差額、育児費、通いの交通費を一度だけ台帳に記入する。
// 金額は月額×按分の係数（観察した日数÷暦月の日数）を円未満切り捨て。支出は義務の支払い（払えない分は生活上の不足）。

import { lifeOf } from './state.js';

// 月額×観察した日数÷暦月の日数（整数の掛け算の後で割るので、係数の小数の誤差で1円ずれない）。
function monthly(ctx, amount) {
  const m = ctx.ledger.month();
  return Math.floor(amount * (m.to - m.from) / m.monthDays);
}

// 期限を過ぎた期限付きの調整を消す（LIFE D3）。
export function tidyModifiers(ctx) {
  const life = lifeOf(ctx);
  life.modifiers = life.modifiers.filter((m) => m.untilDay > ctx.date);
}

export function jobIncome(ctx) {
  const life = lifeOf(ctx);
  tidyModifiers(ctx);
  const base = life.job.incomeYen + (life.job.extra ? life.job.extra.incomeYen : 0);
  const amountYen = monthly(ctx, base);
  if (amountYen > 0) ctx.ledger.receive({ txId: ctx.ledger.txId('job', ctx.ym), kind: 'jobIncome', category: 'job', amountYen });
}

// 世帯の分担（37.4「世帯収入とパートナーの収入区分を生活費の余裕に反映する」）。同居のパートナーがいる間、
// 生活費・家賃の差額・育児費のうち、本人の月収 ÷（本人の月収＋パートナーの月収の目安）の割合を本人が払う。
// パートナーの収入を本人の収入には足さない（P-18a）。分担がなければ1。
export function householdShare(life, params) {
  const hh = life.household;
  const partner = hh.partnerId ? life.people.find((x) => x.id === hh.partnerId && x.state === 'normal') : null;
  const table = params.money.partnerIncomeByBand;
  if (!table || !partner || !hh.cohabiting) return 1;
  const own = life.job.incomeYen + (life.job.extra ? life.job.extra.incomeYen : 0);
  const other = table[hh.incomeBand ?? 'mid'];
  return own + other > 0 ? own / (own + other) : 1;
}

export function livingCost(ctx) {
  const life = lifeOf(ctx);
  const base = Math.floor(ctx.state.setup.person.life.livingCostYen * life.household.livingCostFactor * householdShare(life, ctx.params));
  const amountYen = monthly(ctx, base);
  if (amountYen > 0) ctx.ledger.pay({ txId: ctx.ledger.txId('living', ctx.ym), kind: 'livingCost', category: 'living', amountYen });
}

// 家賃の差額: 今の住まいの家賃 − 開始の住まいの家賃（開始の家賃は生活費に入っている）。単身で移っている間は首都圏の家賃を足す。
export function rentDelta(life, params) {
  const rent = params.money.rentByRegion;
  return rent[life.home.region] - rent[life.home.startRegion] + (life.home.apart ? rent.metropolitan_area : 0);
}

export function rent(ctx) {
  const life = lifeOf(ctx);
  const delta = Math.floor(rentDelta(life, ctx.params) * householdShare(life, ctx.params));
  const amountYen = delta > 0 ? monthly(ctx, delta) : 0;
  if (amountYen > 0) ctx.ledger.pay({ txId: ctx.ledger.txId('rent', ctx.ym), kind: 'livingCost', category: 'rent', amountYen });
}

// 育児費: その月の会計を開く時点の子の数（P-22）。
export function childcare(ctx) {
  const life = lifeOf(ctx);
  const count = life.household.children.filter((c) => c.birthDay <= ctx.date).length;
  const amountYen = monthly(ctx, Math.floor(count * ctx.params.money.childcareMonthlyYen * householdShare(life, ctx.params)));
  if (amountYen > 0) ctx.ledger.pay({ txId: ctx.ledger.txId('childcare', ctx.ym), kind: 'livingCost', category: 'childcare', amountYen });
}

export function commute(ctx) {
  const life = lifeOf(ctx);
  if (!life.home.commute && !life.home.apart) return;
  const amountYen = monthly(ctx, ctx.params.money.commuteTripYen);
  if (amountYen > 0) ctx.ledger.pay({ txId: ctx.ledger.txId('commute', ctx.ym), kind: 'livingCost', category: 'commute', amountYen });
}
