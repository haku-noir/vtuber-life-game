// 期間の進行（段階3、番号20）。時間と配分（レッスン → 企画 → 制作・配信・練習）→ 制作と公開 → 取り込み → 配信
// → 再生・登録・解除 → 販売本数 → 売上 → 能力と疲労 → activityHours（ACTIVITY D13、DREAM D10、D13）。

import { clamp, slice } from './common.js';
import { sessionHours, sharesFor } from './formats.js';
import { adoptReleases, advanceProduction } from './production.js';
import { runStreams } from './streams.js';
import { runAudience } from './audience.js';
import { runSales } from './sales.js';
import { applyGrowth, projectAxisHours } from './growth.js';
import { syncPersona } from './persona.js';
import { shortsAvailable } from './formats.js';

const ZERO_HOURS = Object.freeze({ total: 0, production: 0, stream: 0, practice: 0, lesson: 0, project: 0 });

// 夢の領域が書く企画の時間の求め（受け渡し欄 projectDemand。DREAM D10）。なければ null。
function projectDemandOf(ctx) {
  const d = ctx.period.projectDemand;
  if (d === null || d === undefined) return null;
  const ok = typeof d === 'object' && Number.isFinite(d.hours) && d.hours >= 0 && Array.isArray(d.items)
    && d.items.every((i) => i && Number.isFinite(i.hours) && i.hours >= 0 && i.weights && typeof i.weights === 'object');
  if (!ok) throw new RangeError('activity: projectDemand must be { hours, items: [{ projectId, hours, weights }] }');
  return d;
}

// 疲労の係数（ACTIVITY D2）。
export function fatigueFactor(params, fatigue) {
  const t = params.time;
  return 1 - (t.maxFatigueReduction * clamp(fatigue, 0, t.fatigueLimit)) / t.fatigueLimit;
}

function availableHours(ctx) {
  const tb = ctx.period.timeBudget;
  if (tb === null || tb === undefined) return 0;
  const h = tb.availableHours;
  if (!(Number.isFinite(h) && h >= 0)) throw new RangeError(`activity: timeBudget.availableHours must be a non-negative number: ${h}`);
  return h;
}

export function runPeriod(ctx) {
  const a = slice(ctx);
  const P = ctx.params;
  const from = ctx.from;
  const to = ctx.to;
  const n = to - from;
  syncPersona(ctx, a);
  // 後継の名義の準備中（まだチャンネルがない）は活動せず、疲れが休みで減る（ERA D8）。
  if (a.channelId === null) {
    a.fatigue = clamp(a.fatigue - P.time.recoveryPerDay * n, 0, P.time.fatigueLimit);
    ctx.period.activityHours = { ...ZERO_HOURS };
    return;
  }
  const channel = ctx.channel.get(a.channelId);
  if (channel.closedDate !== null) {
    ctx.period.activityHours = { ...ZERO_HOURS };
    return;
  }
  const persona = ctx.persona.get(a.personaId);
  const active = persona.status === 'active';
  const A = availableHours(ctx);

  // 時間（D2）。
  const distance = P.time.distanceShare[a.policy.distance];
  const pace = a.policy.pace === 'calm' ? P.time.calmPace : 1;
  let H = active ? A * distance * pace * fatigueFactor(P, a.fatigue) : 0;
  const st = a.streams;
  const trialDue = st.oneOff !== null && st.oneOff.day >= from && st.oneOff.day < to;
  let trialHours = 0;
  let trialMinutes = 0;
  if (trialDue && active) {
    const sh = sessionHours(P, persona.format);
    const prep = P.stream.preparationHours;
    const usable = Math.min(sh + prep, A);
    if (usable - prep > 0) {
      trialHours = usable;
      trialMinutes = Math.round((usable - prep) * 60);
      H = Math.min(H, A - trialHours);
    }
  }
  const lessonHours = active && a.month.lesson ? Math.min(H, a.month.lesson.perDay * n) : 0;
  // 企画の時間（DREAM D10）: レッスンの後、制作・配信・練習に分ける前に、求めた時間を残りの範囲で回す。
  const demand = active ? projectDemandOf(ctx) : null;
  const projectHours = demand ? Math.min(demand.hours, H - lessonHours) : 0;
  const rest = H - lessonHours - projectHours;
  const shares = sharesFor(P, persona.format, persona.liveMode);
  const prodHours = rest * shares.production;
  const streamHours = rest * shares.stream;
  let practiceHours = rest * shares.practice;

  // 制作と公開（D3）。
  let kindHours = {};
  if (active) {
    const r = advanceProduction(ctx, a, prodHours, from, to);
    kindHours = r.kindHours;
    practiceHours += r.idle;
  }

  // 他の領域が公開した公開物の取り込み（DREAM D13）。休止中も公開されたものは取り込む。
  adoptReleases(ctx, a, to);

  // 配信（D6）。
  const streams = runStreams(ctx, a, from, to, { active, streamHours, trialDue, trialMinutes });

  // 再生・登録・解除・作品コメント（D4、D5、D7）。
  const audience = runAudience(ctx, a, from, to, streams.walkIns);

  // 有料の音声作品の販売本数（DREAM D13）と売上の集計（D9）。
  runSales(ctx, a, from, to);
  a.month.sales.ad += audience.adYen;
  a.month.sales.support += streams.supportYen;

  // 能力（D8）。
  const producedHours = Object.values(kindHours).reduce((x, y) => x + y, 0);
  if (active) {
    applyGrowth(ctx, a, { kindHours, streamHours: streamHours + trialHours, practiceHours, lessonHours, projectAxis: projectAxisHours(projectHours, demand) }, persona.format, shortsAvailable(ctx, from));
  }

  // 疲労と使った時間（D2）。
  const used = active ? H + trialHours : 0;
  a.fatigue = clamp(a.fatigue + P.time.fatiguePerHour * used - P.time.recoveryPerDay * n, 0, P.time.fatigueLimit);
  a.month.hoursUsed += used;
  const t = a.totals;
  t.production += producedHours;
  t.stream += active ? streamHours + trialHours : 0;
  t.practice += active ? practiceHours : 0;
  t.lesson += lessonHours;
  t.project += projectHours;
  ctx.period.activityHours = active
    ? { total: used, production: producedHours, stream: streamHours + trialHours, practice: practiceHours, lesson: lessonHours, project: projectHours }
    : { ...ZERO_HOURS };
}
