// 期間の進行（段階3、番号20）。時間と配分 → 制作と公開 → 配信 → 再生・登録・解除 → 売上 → 能力と疲労 → activityHours（ACTIVITY D13）。

import { clamp, slice } from './common.js';
import { sessionHours, sharesFor } from './formats.js';
import { advanceProduction } from './production.js';
import { runStreams } from './streams.js';
import { runAudience } from './audience.js';
import { applyGrowth } from './growth.js';
import { syncPersona } from './persona.js';
import { shortsAvailable } from './formats.js';

const ZERO_HOURS = Object.freeze({ total: 0, production: 0, stream: 0, practice: 0, lesson: 0 });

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
  const rest = H - lessonHours;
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

  // 配信（D6）。
  const streams = runStreams(ctx, a, from, to, { active, streamHours, trialDue, trialMinutes });

  // 再生・登録・解除・作品コメント（D4、D5、D7）。
  const audience = runAudience(ctx, a, from, to, streams.walkIns);

  // 売上の集計（D9）。
  a.month.sales.ad += audience.adYen;
  a.month.sales.support += streams.supportYen;

  // 能力（D8）。
  const producedHours = Object.values(kindHours).reduce((x, y) => x + y, 0);
  if (active) applyGrowth(ctx, a, { kindHours, streamHours: streamHours + trialHours, practiceHours, lessonHours }, persona.format, shortsAvailable(ctx, from));

  // 疲労と使った時間（D2）。
  const used = active ? H + trialHours : 0;
  a.fatigue = clamp(a.fatigue + P.time.fatiguePerHour * used - P.time.recoveryPerDay * n, 0, P.time.fatigueLimit);
  a.month.hoursUsed += used;
  const t = a.totals;
  t.production += producedHours;
  t.stream += active ? streamHours + trialHours : 0;
  t.practice += active ? practiceHours : 0;
  t.lesson += lessonHours;
  ctx.period.activityHours = active
    ? { total: used, production: producedHours, stream: streamHours + trialHours, practice: practiceHours, lesson: lessonHours }
    : { ...ZERO_HOURS };
}
