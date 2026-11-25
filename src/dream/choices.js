// 企画の重大選択（DREAM D8）: dream.live.offer、dream.song.offer、dream.anime.offer、dream.voice.offer、dream.game.offer。
// 条件は提案の時に固定してあり（offers.js）、build は今の資金で確保できる案だけを選択肢に出す。選択肢は2〜3つで、
// 「分かっていること」に費用・時間・日付・受取の条件を書き、成功・選考の確率や増加率を書かない（12.4）。
// apply は固定した値と回答の後の抽選（キー apply|<decisionId>|<optionId>|<用途>）だけを使う。

import { addMonths, toIso } from '../core/calendar.js';
import { sliceOf } from './common.js';
import { defOf } from './defs.js';
import { chosenVenue, ownCost } from './live.js';
import { moveProject, personaNow, planHours, projectById, receive, reserveFor } from './projects.js';

const KINDS = Object.freeze(['live', 'song', 'anime', 'voice', 'game']);

function projectOf(ctx, payload) {
  const p = payload && typeof payload.projectId === 'string' ? projectById(sliceOf(ctx.state), payload.projectId) : null;
  return p && p.status === 'proposed' ? p : null;
}

// 受けられる案（id と本人の費用）。確保できない案は出さない（D10）。
function acceptOptions(ctx, p) {
  const avail = ctx.ledger.available();
  const out = [];
  if (p.kind === 'live') {
    const main = ownCost(p.terms.host, p.terms.main);
    if (main <= avail) out.push({ id: 'accept', costYen: main });
    if (p.terms.smaller) {
      const small = ownCost(p.terms.host, p.terms.smaller);
      if (small <= avail) out.push({ id: 'smaller', costYen: small });
    }
  } else if (p.kind === 'song') {
    if (p.terms.costYen <= avail) out.push({ id: 'accept', costYen: p.terms.costYen });
    if (p.terms.cheaperCostYen <= avail) out.push({ id: 'cheaper', costYen: p.terms.cheaperCostYen });
  } else out.push({ id: 'accept', costYen: 0 });
  return out;
}

function eligible(ctx, payload) {
  const p = projectOf(ctx, payload);
  return p !== null && personaNow(ctx).active && acceptOptions(ctx, p).length > 0;
}

const fact = (textKey, args = {}) => ({ textKey, args });
const isoMonths = (day, n) => toIso(addMonths(day, n));

function liveFacts(ctx, p, v, costYen) {
  const t = p.terms;
  const facts = [
    fact('dream.fact.venue', { venue: v.venue, venueNameId: v.venueNameId, venueName: v.venueName, capacity: v.capacity }),
    fact('dream.fact.date', { date: isoMonths(ctx.date, v.prepMonths) }),
    fact('dream.fact.role', { role: t.role, host: t.host, organizerNameId: t.organizerNameId, organizerName: t.organizerName }),
    fact('dream.fact.weeklyHours', { hours: v.weeklyHours }),
  ];
  if (t.host === 'organizer') facts.push(fact('dream.fact.fee', { yen: v.feeYen }));
  else facts.push(fact('dream.fact.budget', { yen: costYen, shared: t.host === 'shared' }), fact('dream.fact.tickets', { yen: v.ticketYen, shared: t.host === 'shared', share: ctx.params.live.receiptShare }));
  return facts;
}

function build(ctx, payload) {
  const p = projectOf(ctx, payload);
  const kind = p.kind;
  const t = p.terms;
  const P = ctx.params;
  const base = `dream.${kind}.offer`;
  const choices = acceptOptions(ctx, p);
  const options = [];
  for (const c of choices) {
    let facts = [];
    if (kind === 'live') facts = liveFacts(ctx, p, c.id === 'smaller' ? t.smaller : t.main, c.costYen);
    else if (kind === 'song') {
      const cheaper = c.id === 'cheaper';
      facts = [
        fact('dream.fact.cost', { yen: c.costYen }),
        fact('dream.fact.hours', { hours: cheaper ? t.cheaperHours : t.hours }),
        fact('dream.fact.until', { date: isoMonths(ctx.date, t.months) }),
      ];
      if (cheaper) facts.push(fact('dream.fact.cheaper'));
    } else if (kind === 'anime') {
      facts = [
        fact('dream.fact.animeSlot', { slot: t.slot, workNameId: t.workNameId, workName: t.workName }),
        fact('dream.fact.route', { route: t.route }),
        fact('dream.fact.result', { date: isoMonths(ctx.date, P.anime.resultMonths) }),
        fact('dream.fact.hours', { hours: t.recordHours }),
        fact('dream.fact.fee', { yen: t.feeYen }),
      ];
    } else if (kind === 'voice') {
      facts = [
        fact('dream.fact.voiceWork', { workKind: t.workKind, roleSize: t.roleSize, workNameId: t.workNameId, workName: t.workName }),
        fact('dream.fact.hours', { hours: t.hours }),
        fact('dream.fact.until', { date: isoMonths(ctx.date, t.months) }),
        fact('dream.fact.fee', { yen: t.feeYen }),
      ];
    } else if (kind === 'game') {
      facts = [
        fact('dream.fact.gameWork', { nameId: t.nameId, name: t.name }),
        fact('dream.fact.license', { yen: t.licenseFeeYen }),
        fact('dream.fact.royalty', { share: t.royaltyShare, priceYen: t.priceYen }),
        fact('dream.fact.devUntil', { date: isoMonths(ctx.date, t.devMonths) }),
        fact('dream.fact.weeklyHours', { hours: P.game.weeklyHours }),
      ];
    }
    options.push({ id: c.id, textKey: `${base}.${c.id}`, args: { costYen: c.costYen }, facts });
  }
  options.push({ id: 'decline', textKey: `${base}.decline`, args: {}, facts: [fact('dream.fact.noPenalty')] });
  const args = { projectId: p.id };
  if (kind === 'live') Object.assign(args, { venue: t.main.venue, venueNameId: t.main.venueNameId, venueName: t.main.venueName, role: t.role, host: t.host, organizerNameId: t.organizerNameId, organizerName: t.organizerName });
  if (kind === 'anime') Object.assign(args, { slot: t.slot, workNameId: t.workNameId, workName: t.workName });
  if (kind === 'voice') Object.assign(args, { workKind: t.workKind, workNameId: t.workNameId, workName: t.workName });
  if (kind === 'game') Object.assign(args, { nameId: t.nameId, name: t.name });
  const { channel } = personaNow(ctx);
  return {
    textKey: base,
    args,
    situation: { textKey: `${base}.situation`, args },
    facts: [fact('dream.fact.subscribers', { subscribers: channel ? channel.subscribers : 0 }), fact('dream.fact.available', { yen: ctx.ledger.available() })],
    options,
  };
}

// 回答の後の抽選のキー。
const applyKey = (ctx, optionId, use) => ['apply', ctx.decision.decisionId, optionId, use];

function start(ctx, p, optionId) {
  const P = ctx.params;
  const day = ctx.date;
  p.option = optionId;
  p.decisionId = ctx.decision.decisionId;
  p.startDay = day;
  if (p.kind === 'live') {
    const v = chosenVenue(p);
    if (!reserveFor(ctx, p, ownCost(p.terms.host, v))) return false;
    moveProject(p, day, 'approved', optionId);
    p.dueDay = addMonths(day, v.prepMonths);
    p.announceDay = addMonths(p.dueDay, -P.live.announceMonths);
    planHours(p, v.weeklyHours, P.live.weights, day, p.dueDay);
    p.risk.postpone = ctx.rng.chance(P.live.risk.postponeChance, ...applyKey(ctx, optionId, 'postpone'));
    p.risk.cancel = ctx.rng.chance(P.live.risk.cancelChance, ...applyKey(ctx, optionId, 'cancel'));
  } else if (p.kind === 'song') {
    const cheaper = optionId === 'cheaper';
    if (!reserveFor(ctx, p, cheaper ? p.terms.cheaperCostYen : p.terms.costYen)) return false;
    moveProject(p, day, 'approved', optionId);
    p.dueDay = addMonths(day, p.terms.months);
    const hours = cheaper ? p.terms.cheaperHours : p.terms.hours;
    planHours(p, (hours * 7) / Math.max(7, p.dueDay - day), P.song.weights, day, p.dueDay);
    p.hoursNeeded = hours;
  } else if (p.kind === 'anime') {
    moveProject(p, day, 'approved', optionId);
    p.checkDay = addMonths(day, P.anime.resultMonths);
  } else if (p.kind === 'voice') {
    moveProject(p, day, 'approved', optionId);
    p.dueDay = addMonths(day, p.terms.months);
    // 収録は出演の公開の2週間前までに済ませる計画にする。
    const until = Math.max(day + 7, p.dueDay - 14);
    planHours(p, (p.terms.hours * 7) / (until - day), P.voice.weights, day, until);
    p.hoursNeeded = p.terms.hours;
  } else if (p.kind === 'game') {
    moveProject(p, day, 'approved', optionId);
    receive(ctx, p, 'gameLicense', p.terms.licenseFeeYen, day);
    p.announceDay = addMonths(day, P.game.announceMonths);
    p.dueDay = addMonths(day, p.terms.devMonths);
    planHours(p, P.game.weeklyHours, P.game.weights, day, p.dueDay);
    const R = P.game.risk;
    if (ctx.rng.chance(R.delay, ...applyKey(ctx, optionId, 'delay'))) {
      p.risk.delayMonths = R.delayMonths[0] + Math.floor(ctx.rng.uniform(...applyKey(ctx, optionId, 'delayMonths')) * (R.delayMonths[1] - R.delayMonths[0] + 1));
    }
    p.risk.cancel = ctx.rng.chance(R.cancel, ...applyKey(ctx, optionId, 'cancel'));
  }
  moveProject(p, day, 'in_progress', 'start');
  return true;
}

function apply(ctx, inst, optionId) {
  const p = projectById(sliceOf(ctx.state), inst.args.projectId);
  if (optionId === 'decline') moveProject(p, ctx.date, 'declined', 'declined');
  else if (!start(ctx, p, optionId)) moveProject(p, ctx.date, 'declined', 'not_affordable');
  return { args: { optionId, projectId: p.id, kind: p.kind }, visibility: 'private' };
}

// ---- おまかせ（OMAKASE D1、D3、D4） ----
// 選択肢ごとに調整値 omakase.offer の規則を核の score に渡す。今の夢がこの企画の種類に当たる（offers.dreamKinds）なら、
// 受ける選択肢の重みに omakase.dreamFactor を掛け、理由の先頭に「夢に近い話」を置く。払えない規模は build が出さないので
// 費用は見ない。使うのは選択待ちの選択肢、本人の今の夢、核が ctx.omakase に置く気質・距離感だけ。

function nearDream(ctx, kind) {
  const d = sliceOf(ctx.state);
  const cur = d.currentId === null ? null : d.dreams.find((m) => m.id === d.currentId);
  const def = cur && cur.status === 'ACTIVE' ? defOf(ctx.params, cur.definitionId) : null;
  return def !== null && (ctx.params.offers.dreamKinds[def.kind] ?? []).includes(kind);
}

function offerPick(ctx, inst, kind) {
  const rules = ctx.params.omakase.offer;
  const near = nearDream(ctx, kind);
  return {
    options: inst.options.map((o) => {
      if (!rules[o.id]) throw new RangeError(`dream params omakase.offer has no rule ${o.id}`);
      const { weight, because } = ctx.omakase.score(rules[o.id]);
      if (!near || o.id === 'decline') return { id: o.id, weight, because };
      return { id: o.id, weight: weight * ctx.params.omakase.dreamFactor, because: [{ textKey: 'dream.omakase.near', args: {} }, ...because] };
    }),
  };
}

export function registerChoices(reg) {
  for (const kind of KINDS) {
    const id = `dream.${kind}.offer`;
    reg.choice({ id, version: 1, track: 'v', textKey: id, visibility: 'private', eligible, build, apply, omakase: { pick: (ctx, inst) => offerPick(ctx, inst, kind) } });
  }
}
