// 制作と公開（ACTIVITY D3）と、公開の日に決める公開物の固定の値（ACTIVITY D4）。

import { log, pow } from '../core/detmath.js';
import { SKILL_AXES, round6 } from './common.js';
import { eraReach, productionSpec } from './era.js';
import { nextKind, pickTheme, themeLabel } from './formats.js';

// 次の再発見の日（幾何分布。キーは公開物idと回数）。起こらないなら null。
export function nextRediscovery(ctx, id, k, origin) {
  // 旧作の再発見の日ごとの確率に、その日の年代の倍率を掛ける（ERA D2）。
  const p = Math.min(1, ctx.params.discovery.rediscoveryDailyChance * ctx.world.at().spread.rediscovery);
  if (!(p > 0)) return null;
  if (p >= 1) return origin;
  const u = 1 - ctx.rng.uniform('rediscover', id, k);
  return origin + Math.floor(log(u) / log(1 - p));
}

function logUniform(lo, hi, u) {
  return lo * pow(hi / lo, u);
}

// 公開の日に、品質・偶然の幅・支持・バズ・再発見の予定を決めて活動の状態に足す。
export function publishWork(ctx, a, { id, kind, theme, no, day, debut = false }) {
  const P = ctx.params;
  const D = P.discovery;
  const skills = ctx.skills.get();
  const w = P.kinds[kind].abilityWeights;
  let dot = 0;
  for (const axis of SKILL_AXES) dot += (w[axis] ?? 0) * skills[axis];
  const q = round6(D.qualityFloor + ((1 - D.qualityFloor) * dot) / P.ability.max);
  const vr = round6(logUniform(D.variationMin, D.variationMax, ctx.rng.uniform('variation', id)));
  const S = a.audience.subscribers;
  const support = 1 + P.audience.supportBoost * log(1 + S / P.audience.supportScale);
  // 年代の普及・3Dの表現・所属の宣伝の倍率（公開の日の値で固定する。ERA D2、D4、D6）。
  const era = eraReach(ctx.world.at(day, a.personaId), kind, P);
  const b = round6(D.dailyReach * P.kinds[kind].reachMultiplier * q * vr * support * era);
  const sb = round6((S * P.audience.subscriberViewShare) / D.decayDays);
  let buzz = null;
  if (ctx.rng.chance(P.buzz.chance, 'buzz', id)) {
    const span = P.buzz.delayMaxDays - P.buzz.delayMinDays + 1;
    buzz = {
      start: day + P.buzz.delayMinDays + Math.floor(ctx.rng.uniform('buzzDay', id) * span),
      m: round6(logUniform(P.buzz.multiplierMin, P.buzz.multiplierMax, ctx.rng.uniform('buzzSize', id))),
      eventId: null,
      spillTo: null,
    };
  }
  const eventId = ctx.events.record({
    category: debut ? 'milestone' : 'daily',
    track: 'v',
    textKey: debut ? 'activity.debut' : 'activity.release',
    visibility: 'public',
    args: { kind, theme, themeLabel: themeLabel(P, kind, theme), no },
    targetIds: [id],
    date: day,
    ...(debut ? { line: true } : {}),
  });
  a.works.push({
    id,
    ch: a.channelId,
    kind,
    theme,
    no,
    pub: day,
    q,
    vr,
    b,
    sb,
    vx: 0,
    wk: 0,
    lw: 0,
    subs: 0,
    eventId,
    buzz,
    rd: { next: nextRediscovery(ctx, id, 0, day + D.rediscoveryAfterDays), n: 0, start: null, eventId: null },
    vm: 0,
  });
  return eventId;
}

// 制作中の1件がなければ、次の1件の制作費を確保して始める。確保できなければ false（ACTIVITY D3）。
export function ensureCurrent(ctx, a, day) {
  if (a.production.current) return true;
  const persona = ctx.persona.get(a.personaId);
  const seq = a.production.seq + 1;
  const kind = nextKind(ctx, persona.format, seq, day);
  // 3Dの制作時間と使う費用、所属先の制作費の支援（ERA D4、D6）。本人が払う額だけを確保する。
  const spec = productionSpec(ctx.params, ctx.world.at(day, a.personaId), kind);
  const key = `production.${seq}`;
  if (!ctx.ledger.reserve({ key, amountYen: spec.costYen })) {
    if (!a.production.waiting) {
      ctx.events.record({ category: 'daily', track: 'v', textKey: 'activity.production.waiting', visibility: 'private', args: { kind, costYen: spec.costYen }, date: day });
    }
    a.production.waiting = true;
    return false;
  }
  const theme = pickTheme(ctx, kind, seq);
  const releaseId = ctx.release.create({ channelId: a.channelId, kind, status: 'in_production', costYen: spec.costYen, data: { theme, no: seq } });
  a.production.seq = seq;
  a.production.waiting = false;
  a.production.current = { releaseId, kind, theme, no: seq, hoursNeeded: spec.hours, hoursDone: 0, reserveKey: key, costYen: spec.costYen };
  return true;
}

function publishCurrent(ctx, a, day) {
  const cur = a.production.current;
  ctx.release.publish(cur.releaseId, day);
  ctx.ledger.payFromReserve({ key: cur.reserveKey, txId: ctx.ledger.txId('production', cur.releaseId), kind: 'activityCost', category: 'production', amountYen: cur.costYen, date: day });
  publishWork(ctx, a, { id: cur.releaseId, kind: cur.kind, theme: cur.theme, no: cur.no, day });
  a.production.current = null;
}

// 期間の制作の時間を積み、作り終えた日に公開する。使えなかった時間（費用待ち）は idle で返す。
export function advanceProduction(ctx, a, hours, from, to) {
  const kindHours = {};
  let remaining = hours;
  let consumed = 0;
  const rate = hours / (to - from);
  while (remaining > 1e-9) {
    if (!ensureCurrent(ctx, a, from)) break;
    const cur = a.production.current;
    const need = cur.hoursNeeded - cur.hoursDone;
    if (remaining + 1e-9 >= need) {
      consumed += need;
      remaining -= need;
      kindHours[cur.kind] = (kindHours[cur.kind] ?? 0) + need;
      const day = Math.min(to - 1, from + Math.max(0, Math.ceil(consumed / rate - 1e-9) - 1));
      publishCurrent(ctx, a, day);
    } else {
      cur.hoursDone += remaining;
      kindHours[cur.kind] = (kindHours[cur.kind] ?? 0) + remaining;
      consumed += remaining;
      remaining = 0;
    }
  }
  return { kindHours, idle: Math.max(0, remaining) };
}

// デビュー（ACTIVITY D3）。形式が配信なら初配信を最初の期間の処理に任せる。
// 後継の名義のデビューでも同じ（その名義のチャンネルで、制作の番号は続ける。ERA D8）。
export function debut(ctx, a, format) {
  if (format === 'stream') {
    a.streams.debutPending = true;
    return;
  }
  const day = ctx.date;
  const seq = a.production.seq + 1;
  const kind = nextKind(ctx, format, seq, day);
  const theme = pickTheme(ctx, kind, seq);
  const id = ctx.release.create({ channelId: a.channelId, kind, status: 'in_production', costYen: 0, data: { theme, no: seq } });
  ctx.release.publish(id, day);
  a.production.seq = seq;
  publishWork(ctx, a, { id, kind, theme, no: seq, day, debut: true });
}
