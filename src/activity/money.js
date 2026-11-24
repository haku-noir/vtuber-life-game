// 売上・受取・活動費（ACTIVITY D9）とボイトレ（ACTIVITY D8）。

import { SALES_SOURCES } from './common.js';
import { ownCost } from './era.js';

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
// 本人の受取の割合は、所属先の契約があればその割合、なければ活動の既定（ERA D6）。
// 有料の音声作品の販売（voice）は販売の割合 sales.receiptShare（DREAM D13）。
export function settleMonth(ctx, a) {
  const contract = ctx.world.at(ctx.date, a.personaId).persona.support.receiptShare;
  const share = contract === null ? ctx.params.money.receiptShare : contract;
  for (const src of SALES_SOURCES) {
    const amountYen = Math.floor(a.month.sales[src]);
    a.month.sales[src] = 0;
    if (amountYen <= 0) continue;
    ctx.ledger.recordSales({ txId: ctx.ledger.txId('sales', ctx.ym, src), category: src, amountYen });
    const receipt = Math.floor(amountYen * (src === 'voice' ? ctx.params.sales.receiptShare : share));
    if (receipt > 0) ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', ctx.ym, src), kind: 'receipt', category: src, amountYen: receipt });
  }
}

// 月初の計画（段階1、番号32）: 3Dを持つ費用（ERA D4、仕様9.5）。所属先の支援の分を除いた額を任意の支出にし、
// 払えない月は維持を見送ったと記録する（続けて見送る間は最初の月だけ）。
export function planModel(ctx, a) {
  const persona = ctx.persona.get(a.personaId);
  if (persona.status !== 'active') return;
  const w = ctx.world.at(ctx.date, a.personaId);
  if (w.persona.model.mode !== '3d') return;
  const info = ctx.ledger.month();
  const costYen = ownCost(Math.floor(ctx.params.model3d.maintenanceYen * info.factor), w.persona.support.costShare);
  if (costYen <= 0) return;
  if (ctx.ledger.spendOptional({ txId: ctx.ledger.txId('model3d', info.ym), kind: 'activityCost', category: 'model3d', amountYen: costYen })) {
    a.notes.model3dSkipping = false;
    return;
  }
  if (!a.notes.model3dSkipping) ctx.events.record({ category: 'daily', track: 'v', textKey: 'activity.model3d.skipped', visibility: 'private', args: { costYen } });
  a.notes.model3dSkipping = true;
}

// 公開物の器の累計（再生・作品コメント・登録の寄与）へ、器の今の値との差を足す（月末ごと。ACTIVITY D5、D7）。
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
