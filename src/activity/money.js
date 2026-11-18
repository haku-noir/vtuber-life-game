// 売上・受取・活動費（ACTIVITY D9）とボイトレ（ACTIVITY D8）。

import { SALES_SOURCES } from './common.js';

// 月初の計画（段階1、番号31）: ボイトレを行うか決め、費用を払う。払えない・時間がない月は見送り、方針は残す。
export function planLesson(ctx, a) {
  const P = ctx.params;
  const m = a.month;
  m.lesson = null;
  if (!a.policy.voiceTraining) return;
  const persona = ctx.persona.get(a.personaId);
  if (persona.status !== 'active') return;
  const info = ctx.ledger.month();
  const days = info.to - info.from;
  if (days <= 0) return;
  const costYen = Math.floor(P.lesson.monthlyCostYen * info.factor);
  const hours = P.lesson.monthlyHours * info.factor;
  const timeOk = m.prevHoursUsed === null || m.prevHoursUsed >= P.lesson.monthlyHours;
  let paid = false;
  if (timeOk && costYen > 0) {
    paid = ctx.ledger.spendOptional({ txId: ctx.ledger.txId('lesson', info.ym), kind: 'activityCost', category: 'lesson', amountYen: costYen });
  }
  if (paid) {
    m.lesson = { hours, perDay: hours / days };
    a.notes.lessonSkipping = false;
    return;
  }
  if (!a.notes.lessonSkipping) {
    ctx.events.record({ category: 'daily', track: 'v', textKey: 'activity.lesson.skipped', visibility: 'private', args: { reason: timeOk ? 'money' : 'time' } });
  }
  a.notes.lessonSkipping = true;
}

// 月末（段階6、番号10）: 収入源ごとに売上を切り捨てて記録し、受取を切り捨てて現金で受け取る。
export function settleMonth(ctx, a) {
  const share = ctx.params.money.receiptShare;
  for (const src of SALES_SOURCES) {
    const amountYen = Math.floor(a.month.sales[src]);
    a.month.sales[src] = 0;
    if (amountYen <= 0) continue;
    ctx.ledger.recordSales({ txId: ctx.ledger.txId('sales', ctx.ym, src), category: src, amountYen });
    const receipt = Math.floor(amountYen * share);
    if (receipt > 0) ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', ctx.ym, src), kind: 'receipt', category: src, amountYen: receipt });
  }
}

// 公開物の器の累計（再生・作品コメント・登録の寄与）へ、器の今の値との差を足す（月末にまとめて。ACTIVITY D5、D7）。
export function pushTotals(ctx, a) {
  const rate = ctx.params.audience.commentRate;
  const releases = new Map(ctx.state.releases.map((r) => [r.id, r]));
  for (const w of a.works) {
    const t = releases.get(w.id).totals;
    const d = { views: Math.floor(w.vx) - t.views, workComments: Math.floor(w.vx * rate) - t.workComments, subscribersGained: w.subs - t.subscribersGained };
    if (d.views === 0 && d.workComments === 0 && d.subscribersGained === 0) continue;
    ctx.release.addTotals(w.id, d);
  }
}
