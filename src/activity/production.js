// 制作と公開（ACTIVITY D3）と、公開の日に決める公開物の固定の値（ACTIVITY D4）。

import { log, pow } from '../core/detmath.js';
import { SKILL_AXES, SOLD_KINDS, round6 } from './common.js';
import { eraReach, productionSpec } from './era.js';
import { nextKind, pickTheme, publishedCount, themeLabel } from './formats.js';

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

// 種類の能力の重みと今の能力から決める品質（ACTIVITY D4）。
export function qualityOf(ctx, kind) {
  const P = ctx.params;
  const skills = ctx.skills.get();
  const w = P.kinds[kind].abilityWeights;
  let dot = 0;
  for (const axis of SKILL_AXES) dot += (w[axis] ?? 0) * skills[axis];
  return round6(P.discovery.qualityFloor + ((1 - P.discovery.qualityFloor) * dot) / P.ability.max);
}

// 公開の日に、品質・偶然の幅・支持・バズ・再発見の予定を決めて活動の状態に足す。
// q を渡せばその品質（試聴は作品と同じ品質。DREAM D13）、eventId を渡せば公開の出来事を新しく記録しない
// （試聴は作品の公開の出来事、取り込んだ公開物は作った領域の出来事に結び付ける）。src は取り込んだ公開物を作った領域、
// title はその公開物の題（なければ null）。販売本数を数える種類（voice_product）は再生を計算しない（sale を持つ）。
export function publishWork(ctx, a, { id, kind, theme, no, day, debut = false, q: given, eventId: linked, src = null, title = null }) {
  const P = ctx.params;
  const D = P.discovery;
  if (!P.kinds[kind]) throw new RangeError(`activity: unknown release kind ${kind}`);
  const q = given ?? qualityOf(ctx, kind);
  const vr = round6(logUniform(D.variationMin, D.variationMax, ctx.rng.uniform('variation', id)));
  const S = a.audience.subscribers;
  const support = 1 + P.audience.supportBoost * log(1 + S / P.audience.supportScale);
  const sold = SOLD_KINDS.includes(kind);
  // 年代の普及・3Dの表現・所属の宣伝の倍率（公開の日の値で固定する。ERA D2、D4、D6）。
  const era = eraReach(ctx.world.at(day, a.personaId), kind, P);
  const b = sold ? 0 : round6(D.dailyReach * P.kinds[kind].reachMultiplier * q * vr * support * era);
  const sb = sold ? 0 : round6((S * P.audience.subscriberViewShare) / D.decayDays);
  let buzz = null;
  if (!sold && ctx.rng.chance(P.buzz.chance, 'buzz', id)) {
    const span = P.buzz.delayMaxDays - P.buzz.delayMinDays + 1;
    buzz = {
      start: day + P.buzz.delayMinDays + Math.floor(ctx.rng.uniform('buzzDay', id) * span),
      m: round6(logUniform(P.buzz.multiplierMin, P.buzz.multiplierMax, ctx.rng.uniform('buzzSize', id))),
      eventId: null,
      spillTo: null,
    };
  }
  const eventId = linked !== undefined ? linked : ctx.events.record({
    category: debut ? 'milestone' : 'daily',
    track: 'v',
    textKey: debut ? 'activity.debut' : 'activity.release',
    visibility: 'public',
    args: { kind, theme, themeLabel: themeLabel(P, kind, theme), no },
    targetIds: [id],
    date: day,
    ...(debut ? { line: true } : {}),
  });
  const work = {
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
    rd: { next: sold ? null : nextRediscovery(ctx, id, 0, day + D.rediscoveryAfterDays), n: 0, start: null, eventId: null },
    vm: 0,
    src,
    title,
  };
  // 販売本数（DREAM D13）: sb は日ごとの基準（品質・偶然の幅・支持）、sx は実数の累計、sold は整数の本数。
  if (sold) work.sale = { sb: round6(P.sales.dailyBase * q * vr * support), sx: 0, sold: 0 };
  // コラボ（CONTENT D3）: 生配信をしない人の次に公開する作品を、仲間とのコラボ作品にする（デビューと取り込みの作品は除く）。
  const c = a.occasions ? a.occasions.collabNext : null;
  if (c && c.mode === 'work' && !debut && src === null) {
    work.with = c.peerId;
    a.occasions.collabNext = null;
  }
  a.works.push(work);
  return eventId;
}

// 制作中の1件がなければ、次の1件の制作費を確保して始める。確保できなければ false（ACTIVITY D3）。
export function ensureCurrent(ctx, a, day) {
  if (a.production.current) return true;
  const persona = ctx.persona.get(a.personaId);
  const seq = a.production.seq + 1;
  const kind = nextKind(ctx, persona.format, seq, day, a);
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
  a.production.current = { releaseId, kind, theme, no: seq, hoursNeeded: spec.hours + retakeHours(ctx, a, kind, seq, day), hoursDone: 0, reserveKey: key, costYen: spec.costYen };
  return true;
}

// 録音ASMRの録り直し（DREAM D13、仕様29.2）: 今のチャンネルの最初の audio.retake.works 件の asmr の制作で、
// 確率 chance で部屋の雑音に気づいて録り直す（中の人の小さな出来事。制作時間 + extraHours）。
function retakeHours(ctx, a, kind, seq, day) {
  const r = ctx.params.audio.retake;
  if (kind !== 'asmr' || publishedCount(a, 'asmr') >= r.works) return 0;
  if (!ctx.rng.chance(r.chance, 'retake', seq)) return 0;
  ctx.events.record({ category: 'daily', track: 'life', textKey: 'activity.asmr.retake', visibility: 'private', args: { hours: r.extraHours }, date: day });
  return r.extraHours;
}

function publishCurrent(ctx, a, day) {
  const cur = a.production.current;
  ctx.release.publish(cur.releaseId, day);
  ctx.ledger.payFromReserve({ key: cur.reserveKey, txId: ctx.ledger.txId('production', cur.releaseId), kind: 'activityCost', category: 'production', amountYen: cur.costYen, date: day });
  const eventId = publishWork(ctx, a, { id: cur.releaseId, kind: cur.kind, theme: cur.theme, no: cur.no, day });
  if (cur.kind === 'voice_product') {
    // 有料の音声作品を公開した日に、試聴を同じ日に公開する（制作の時間と費用は作品に含む。品質も作品と同じ。DREAM D13）。
    const product = a.works[a.works.length - 1];
    const trialId = ctx.release.create({ channelId: a.channelId, kind: 'voice_trial', status: 'in_production', costYen: 0, data: { theme: cur.theme, no: cur.no, productId: cur.releaseId } });
    ctx.release.publish(trialId, day);
    publishWork(ctx, a, { id: trialId, kind: 'voice_trial', theme: cur.theme, no: cur.no, day, q: product.q, eventId });
  }
  a.production.current = null;
}

// 他の領域が作って公開した公開物か（data.source にその領域の id がある。DREAM の全体構成の変更5）。
export function adoptable(r) {
  return r.data !== null && typeof r.data === 'object' && typeof r.data.source === 'string' && r.data.source !== 'activity';
}

// 取り込み（DREAM D13）: 今のチャンネルで他の領域が公開した公開物を作品に加え、以後は同じ式で再生と登録を計算する。
// 公開の出来事は作った領域のもの（data.eventId）に結び付け、活動は新しく記録しない。名義の配信・同接は変えない（AT47）。
// 他の領域は期間の進行の番号20より前（夢は15〜19）に、その期間の日で公開する。後の段階で公開した分は次の期間に取り込み、
// 取り込む前の日の再生は数えない。a.adoptFrom は、それより前の公開物がすべて片付いた
// （取り込んだ・取り消された・活動の公開物・別のチャンネル）位置。
export function adoptReleases(ctx, a, to) {
  const list = ctx.state.releases;
  const known = new Set();
  for (const w of a.works) if (w.src !== null) known.add(w.id);
  const settled = (r) => r.status === 'cancelled' || !adoptable(r) || r.channelId !== a.channelId || known.has(r.id);
  while (a.adoptFrom < list.length && settled(list[a.adoptFrom])) a.adoptFrom += 1;
  for (let i = a.adoptFrom; i < list.length; i += 1) {
    const r = list[i];
    if (settled(r) || r.status !== 'published' || r.publishDate >= to) continue;
    publishWork(ctx, a, {
      id: r.id, kind: r.kind, theme: null, no: null, day: r.publishDate,
      eventId: typeof r.data.eventId === 'string' ? r.data.eventId : null,
      src: r.data.source, title: typeof r.data.title === 'string' ? r.data.title : null,
    });
    known.add(r.id);
  }
  while (a.adoptFrom < list.length && settled(list[a.adoptFrom])) a.adoptFrom += 1;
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
  const kind = nextKind(ctx, format, seq, day, a);
  const theme = pickTheme(ctx, kind, seq);
  const id = ctx.release.create({ channelId: a.channelId, kind, status: 'in_production', costYen: 0, data: { theme, no: seq } });
  ctx.release.publish(id, day);
  a.production.seq = seq;
  publishWork(ctx, a, { id, kind, theme, no: seq, day, debut: true });
}
