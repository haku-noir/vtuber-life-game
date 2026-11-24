// 公演（DREAM D11、D8のゲスト出演）。需要は核の器と週の記録だけから求め、活動の常連の状態を読まない。
// 主催者の外部配信の視聴者は公演の記録にだけ持ち、名義の配信と週の同接は変えない（AT47）。
// 反応は記録の動画（種類 video）を開催の7日後に公開し、活動が取り込んで既存の再生と登録の式で起こす（6.7）。

import { addMonths } from '../core/calendar.js';
import { nextDreamId } from './common.js';
import {
  moveProject, payReserved, personaNow, postponeOrCancel, projectEvent, readiness, receive, settleCancel,
} from './projects.js';

// 収容の小さい順の段（象徴の会場はアリーナと同じ段の別の種類。D11、27.2）。
export const VENUE_LADDER = Object.freeze(['livehouse', 'hall', 'arena', 'dome']);

const between = (lo, hi, u) => lo + Math.floor(u * (hi - lo + 1));
const yenBetween = (lo, hi, u) => Math.floor((lo + u * (hi - lo)) / 10000) * 10000;

// 需要（D11、28.3）: 登録者 × subsRate ＋ 直近の週の平均同接（null は0）の平均 × liveRate ＋ 楽曲の累計再生 × musicRate。
export function liveDemand(ctx, persona, channel) {
  const D = ctx.params.live.demand;
  const state = ctx.state;
  const weeks = state.weeks.filter((w) => w.channelId === channel.id).slice(-D.recentWeeks);
  const avg = weeks.length > 0 ? weeks.reduce((x, w) => x + (w.averageConcurrent ?? 0), 0) / weeks.length : 0;
  let music = 0;
  for (const r of state.releases) {
    if (r.channelId === channel.id && r.status === 'published' && (r.kind === 'music' || r.kind === 'music_original')) music += r.totals.views;
  }
  return channel.subscribers * D.subsRate + avg * D.liveRate + music * D.musicRate;
}

// 会場の種類: 収容の最小が需要 × fit 以下の段のうち最も大きいもの（largestWeight）か一つ下。
// アリーナの段に入ったら、アリーナと象徴の会場から一様に選ぶ。どの段にも入らなければライブハウス。
export function pickVenue(ctx, id, demand) {
  const P = ctx.params;
  let top = 0;
  VENUE_LADDER.forEach((v, i) => { if (P.venues[v].capacity[0] <= demand * P.live.fit) top = i; });
  let index = top;
  if (top > 0 && !ctx.rng.chance(P.live.largestWeight, 'project', id, 'venueTop')) index = top - 1;
  let venue = VENUE_LADDER[index];
  if (venue === 'arena' && ctx.rng.chance(0.5, 'project', id, 'symbolic')) venue = 'symbolic';
  return venue;
}

// 一つ下の会場の種類（なければ null）。象徴の会場の下はホール。
export function smallerVenue(venue) {
  if (venue === 'symbolic') return 'hall';
  const i = VENUE_LADDER.indexOf(venue);
  return i > 0 ? VENUE_LADDER[i - 1] : null;
}

function venueTerms(ctx, id, venue, host, tag) {
  const V = ctx.params.venues[venue];
  const names = ctx.params.names.venues;
  const row = names[Math.floor(ctx.rng.uniform('project', id, `${tag}Name`) * names.length)];
  return {
    venue,
    venueNameId: row.id,
    venueName: row.value,
    capacity: between(V.capacity[0], V.capacity[1], ctx.rng.uniform('project', id, `${tag}Capacity`)),
    prepMonths: V.prepMonths,
    weeklyHours: V.weeklyHours,
    ticketYen: V.ticketYen,
    budgetYen: host === 'organizer' ? 0 : yenBetween(V.budgetYen[0], V.budgetYen[1], ctx.rng.uniform('project', id, `${tag}Budget`)),
    feeYen: host === 'organizer' ? yenBetween(V.feeYen[0], V.feeYen[1], ctx.rng.uniform('project', id, `${tag}Fee`)) : 0,
  };
}

// 主催者の仮の名前（主催者の公演のときだけ）。
function organizerOf(ctx, id, needed) {
  if (!needed) return { organizerNameId: null, organizerName: null };
  const list = ctx.params.names.organizers;
  const row = list[Math.floor(ctx.rng.uniform('project', id, 'organizer') * list.length)];
  return { organizerNameId: row.id, organizerName: row.value };
}

// 本人が負う費用（自主は全額、共同は半分、主催者は0）。
export function ownCost(host, terms) {
  if (host === 'self') return terms.budgetYen;
  if (host === 'shared') return Math.floor(terms.budgetYen / 2);
  return 0;
}

// 公演の提案の条件（提案の時に固定する。キー project|<id>|<用途>）。
export function liveTerms(ctx, id, day) {
  const { persona, channel } = personaNow(ctx);
  const P = ctx.params;
  const demand = liveDemand(ctx, persona, channel);
  const venue = pickVenue(ctx, id, demand);
  const hosts = ['self', 'shared', 'organizer'];
  const host = hosts[ctx.rng.weighted(hosts.map((h) => P.venues[venue].hostWeights[h]), 'project', id, 'host')];
  const agency = ctx.world.at(day, persona.id).persona.agency;
  const role = agency && ctx.rng.chance(P.live.unitWeight, 'project', id, 'role') ? 'unit_lead' : 'solo_headliner';
  const small = smallerVenue(venue);
  return {
    demand: Math.round(demand),
    host,
    role,
    ...organizerOf(ctx, id, host === 'organizer'),
    main: venueTerms(ctx, id, venue, host, 'main'),
    smaller: small ? venueTerms(ctx, id, small, host, 'small') : null,
  };
}

// ゲスト出演（自動で引き受ける。費用0、週2時間、謝礼あり。D8、28.6）。
export function guestTerms(ctx, id) {
  const P = ctx.params;
  const G = P.guest;
  const kinds = Object.keys(G.venueWeights);
  const venue = kinds[ctx.rng.weighted(kinds.map((k) => G.venueWeights[k]), 'project', id, 'guestVenue')];
  const t = venueTerms(ctx, id, venue, 'organizer', 'main');
  t.feeYen = yenBetween(G.feeYen[0], G.feeYen[1], ctx.rng.uniform('project', id, 'guestFee'));
  t.weeklyHours = G.weeklyHours;
  return {
    demand: null,
    host: 'organizer',
    role: 'guest',
    ...organizerOf(ctx, id, true),
    leadMonths: between(G.leadMonths[0], G.leadMonths[1], ctx.rng.uniform('project', id, 'guestLead')),
    main: t,
    smaller: null,
  };
}

// 選んだ案の会場の条件。
export function chosenVenue(p) {
  return p.option === 'smaller' ? p.terms.smaller : p.terms.main;
}

function args(p) {
  const v = chosenVenue(p);
  return { venue: v.venue, venueNameId: v.venueNameId, venueName: v.venueName, role: p.terms.role, host: p.terms.host, organizerNameId: p.terms.organizerNameId, organizerName: p.terms.organizerName, dueDay: p.dueDay };
}

function cancel(ctx, p, day, reason) {
  settleCancel(ctx, p, 'liveCost', day);
  const announced = p.eventIds.length > 0;
  projectEvent(ctx, p, 'dream.live.cancelled', { ...args(p), reason }, { day, visibility: announced ? 'public' : 'private', track: announced ? 'v' : 'life' });
  moveProject(p, day, 'cancelled', reason);
}

// 開催の日の判断と開催（D11）。
function holdOrPostpone(ctx, d, p, day) {
  const P = ctx.params;
  const now = personaNow(ctx);
  if (p.risk.cancel && !p.risk.used) {
    p.risk.used = true;
    cancel(ctx, p, day, 'external');
    return;
  }
  let reason = null;
  if (p.risk.postpone && !p.risk.used) {
    p.risk.used = true;
    reason = 'external';
  } else if (!now.active) reason = 'hiatus';
  else if (readiness(p) < P.live.minReadiness) reason = 'not_ready';
  if (reason !== null) {
    const was = p.dueDay;
    postponeOrCancel(ctx, p, day, reason, (why) => cancel(ctx, p, day, why));
    if (p.status === 'postponed') {
      const announced = p.eventIds.length > 0;
      projectEvent(ctx, p, 'dream.live.postponed', { ...args(p), reason, from: was }, { day, visibility: announced ? 'public' : 'private', track: announced ? 'v' : 'life' });
      // まだ告知していなければ、新しい日の約2か月前に告知する。
      if (!announced) p.announceDay = Math.max(day + 1, addMonths(p.dueDay, -P.live.announceMonths));
    }
    return;
  }
  perform(ctx, d, p, day, now);
}

function perform(ctx, d, p, day, now) {
  const P = ctx.params;
  const v = chosenVenue(p);
  const id = p.id;
  let attendance;
  if (p.guest) {
    const [lo, hi] = P.live.attendance;
    attendance = Math.min(v.capacity, Math.floor(v.capacity * (lo + (hi - lo) * ctx.rng.uniform('project', id, 'attendance'))));
  } else {
    const [lo, hi] = P.live.attendance;
    const demand = liveDemand(ctx, now.persona, now.channel);
    attendance = Math.min(v.capacity, Math.floor(demand * (lo + (hi - lo) * ctx.rng.uniform('project', id, 'attendance'))));
  }
  // 主催者の有料の外部配信（ホール以上、確率 live.external.chance）。視聴者は記録にだけ持つ。
  let externalViewers = null;
  if (p.terms.host === 'organizer' && v.venue !== 'livehouse' && ctx.rng.chance(P.live.external.chance, 'project', id, 'external')) {
    const [lo, hi] = P.live.external.ratio;
    externalViewers = Math.floor(attendance * (lo + (hi - lo) * ctx.rng.uniform('project', id, 'externalSize')));
  }
  const recId = nextDreamId(d, 'performance');
  const eventId = projectEvent(ctx, p, 'dream.live.performed', { ...args(p), attendance, externalViewers, guest: p.guest }, { day, category: 'milestone', targetIds: [recId] });
  d.performances.push({
    id: recId, projectId: id, personaId: now.persona.id, venueClass: v.venue, venueNameId: v.venueNameId, capacity: v.capacity,
    role: p.terms.role, host: p.terms.host, day, attendance, externalViewers, visibility: 'public', releaseId: null, eventId,
  });
  p.resultIds.push(recId);
  // お金（D10、D11）: 自主はチケットの売上と受取（×0.85）、共同はその半分、主催者・ゲストは出演料。予算は確保から払う。
  if (p.terms.host === 'organizer') receive(ctx, p, 'liveFee', v.feeYen, day);
  else {
    const share = p.terms.host === 'shared' ? 0.5 : 1;
    const sales = Math.floor(attendance * v.ticketYen * share);
    if (sales > 0) ctx.ledger.recordSales({ txId: ctx.ledger.txId('liveTickets', id), category: 'liveTickets', amountYen: sales, date: day });
    receive(ctx, p, 'liveReceipt', Math.floor(sales * P.live.receiptShare), day);
    payReserved(ctx, p, 'liveCost', day);
  }
  moveProject(p, day, 'completed', 'performed');
  // 自分の公演は7日後に記録の動画を公開する（ゲスト出演は主催者の記録なので作らない）。
  if (!p.guest) p.videoDay = day + P.live.digestDelayDays;
}

// 記録の動画（種類 video。活動が取り込む）。チャンネルが開いていなければ作らない。
function publishRecording(ctx, d, p, day) {
  const now = personaNow(ctx);
  p.videoDay = null;
  if (!now.channel) return;
  const rec = d.performances.find((x) => x.projectId === p.id);
  const releaseId = ctx.release.create({ channelId: now.channel.id, kind: 'video', data: { source: 'dream', projectId: p.id, eventId: rec.eventId, title: 'ライブの記録' } });
  ctx.release.publish(releaseId, day);
  rec.releaseId = releaseId;
  p.resultIds.push(releaseId);
}

// 1つの企画の次の節目を、期間 [from, to) に入っていれば処理する。処理したら true。
export function liveStep(ctx, d, p, from, to) {
  const inside = (day) => day !== null && day >= from && day < to;
  if (p.status === 'completed') {
    if (inside(p.videoDay)) {
      publishRecording(ctx, d, p, p.videoDay);
      return true;
    }
    return false;
  }
  if (!['in_progress', 'scheduled', 'postponed'].includes(p.status)) return false;
  if (p.announceDay !== null && ['in_progress', 'postponed'].includes(p.status) && inside(p.announceDay) && p.announceDay < p.dueDay) {
    projectEvent(ctx, p, 'dream.live.announced', args(p), { day: p.announceDay });
    moveProject(p, p.announceDay, 'scheduled', 'announced');
    return true;
  }
  if (inside(p.dueDay)) {
    holdOrPostpone(ctx, d, p, p.dueDay);
    return true;
  }
  return false;
}
