// 夢の領域の状態 state.areas.dream（DREAM D14）。init が作り、validate が検査する。

import {
  CONDITIONS, DREAM_STATUSES, PERFORMANCE_ROLES, ROLE_INTENTS, VENUE_CLASSES, defOf, setupDreamProblems,
} from './defs.js';
import { CREDIT_KINDS, ID_PREFIX } from './common.js';
import { createDream } from './dreams.js';

export function emptySlice() {
  return {
    currentId: null,
    dreams: [],
    achievements: [],
    presentations: [],
    performances: [],
    credits: [],
    games: [],
    songIds: [],
    scan: { releases: 0, performances: 0, credits: 0, games: 0 },
    nextIds: { dream: 1, achievement: 1, presentation: 1, 'performance': 1, credit: 1, game: 1 },
  };
}

// 開始の状態。開始設定に初期の夢があれば、今の人生の対象に解いて最初の夢にする（D4）。
export function initSlice(ctx) {
  const d = emptySlice();
  const value = ctx.state.setup.runSetup.dream ?? null;
  const problems = setupDreamProblems(ctx.params, value);
  if (problems.length > 0) throw new RangeError(`dream: ${problems.join('; ')}`);
  if (value !== null) {
    createDream(ctx, d, {
      definitionId: value.definitionId,
      role: value.role ?? null,
      song: null,
      origin: 'initial',
      channelId: ctx.state.channels[0].id,
    });
  }
  return d;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDay = (v) => Number.isSafeInteger(v) && v >= 0;
const isCount = (v) => Number.isSafeInteger(v) && v >= 0;

function idsOk(out, list, prefix, name) {
  const seen = new Set();
  for (const x of list) {
    if (!isObj(x) || typeof x.id !== 'string' || !x.id.startsWith(prefix)) out.push(`${name} has an invalid id`);
    else if (seen.has(x.id)) out.push(`${name} id ${x.id} is duplicated`);
    else seen.add(x.id);
  }
  return seen;
}

// 状態の問題の一覧（空なら正しい）。読込みでも呼ばれる。
export function validateSlice(state, params) {
  const out = [];
  const d = state.areas.dream;
  if (!isObj(d)) return ['dream slice is missing'];
  for (const key of ['dreams', 'achievements', 'presentations', 'performances', 'credits', 'games', 'songIds']) {
    if (!Array.isArray(d[key])) return [`dream.${key} must be a list`];
  }
  if (!isObj(d.scan) || !isObj(d.nextIds)) return ['dream.scan and dream.nextIds must be objects'];
  out.push(...setupDreamProblems(params, state.setup.runSetup.dream ?? null));
  const lim = params.limits;
  for (const [key, max] of Object.entries(lim)) {
    if (Array.isArray(d[key]) && d[key].length > max) out.push(`dream.${key} exceeds ${max}`);
  }
  const dreamIds = idsOk(out, d.dreams, ID_PREFIX.dream, 'dream');
  const achIds = idsOk(out, d.achievements, ID_PREFIX.achievement, 'achievement');
  idsOk(out, d.presentations, ID_PREFIX.presentation, 'presentation');
  const perfIds = idsOk(out, d.performances, ID_PREFIX['performance'], 'performance');
  const creditIds = idsOk(out, d.credits, ID_PREFIX.credit, 'credit');
  const gameIds = idsOk(out, d.games, ID_PREFIX.game, 'game');
  const channelIds = new Set(state.channels.map((c) => c.id));
  const releaseIds = new Set(state.releases.map((r) => r.id));
  const eventIds = new Set(state.events.map((e) => e.id));
  const end = state.run.endDate;
  const dayOk = (v) => isDay(v) && v >= state.run.startDate && v <= end;

  let current = 0;
  for (const m of d.dreams) {
    const def = defOf(params, m.definitionId);
    if (!def || def.version !== m.definitionVersion) { out.push(`dream ${m.id} has an unknown definition`); continue; }
    if (!DREAM_STATUSES.includes(m.status)) out.push(`dream ${m.id} has an invalid status`);
    if (!['initial', 'set'].includes(m.origin)) out.push(`dream ${m.id} has an invalid origin`);
    if (!dayOk(m.setDay)) out.push(`dream ${m.id} setDay is out of range`);
    if (def.kind === 'performance' ? !ROLE_INTENTS.includes(m.role) : m.role !== null) out.push(`dream ${m.id} role is invalid`);
    const t = m.target;
    if (!isObj(t) || t.kind !== ({ subscribers: 'channel', song: 'song', 'performance': 'performance', credit: 'credit', game: 'game' })[def.kind]) {
      out.push(`dream ${m.id} target does not fit its kind`);
    } else if (t.kind === 'channel' && !channelIds.has(t.channelId)) out.push(`dream ${m.id} targets an unknown channel`);
    else if (t.kind === 'song' && !(t.releaseId === null || releaseIds.has(t.releaseId))) out.push(`dream ${m.id} targets an unknown release`);
    if (typeof m.followNext !== 'boolean' || typeof m.alreadyReached !== 'boolean') out.push(`dream ${m.id} flags are invalid`);
    if (!['private', 'public'].includes(m.visibility)) out.push(`dream ${m.id} visibility is invalid`);
    if (!(m.declaredDay === null || dayOk(m.declaredDay)) || !(m.laterReachedDay === null || dayOk(m.laterReachedDay))) out.push(`dream ${m.id} days are invalid`);
    if (m.status === 'ACHIEVED' ? !(dayOk(m.reachedDay) && m.achievementIds.length > 0) : m.reachedDay !== null) out.push(`dream ${m.id} reached fields do not fit its status`);
    for (const a of m.achievementIds) if (!achIds.has(a)) out.push(`dream ${m.id} refers to an unknown achievement`);
    if (!Array.isArray(m.history) || m.history.length === 0) out.push(`dream ${m.id} needs a history`);
    if (m.id === d.currentId) {
      current += 1;
      if (!['ACTIVE', 'ON_HOLD'].includes(m.status)) out.push('the current dream must be ACTIVE or ON_HOLD');
    } else if (['ACTIVE', 'ON_HOLD'].includes(m.status)) out.push(`dream ${m.id} is ${m.status} but not current`);
  }
  if (d.currentId !== null && current !== 1) out.push('currentId does not refer to a dream');

  const keys = new Set();
  for (const a of d.achievements) {
    if (!CONDITIONS.includes(a.conditionId) || a.conditionVersion !== 1) out.push(`achievement ${a.id} has an unknown condition`);
    if (typeof a.key !== 'string' || keys.has(a.key)) out.push(`achievement ${a.id} key is missing or duplicated`);
    keys.add(a.key);
    if (!dayOk(a.date) || !isCount(a.weekIndex)) out.push(`achievement ${a.id} date is invalid`);
    if (!(a.observedValue === null || isCount(a.observedValue))) out.push(`achievement ${a.id} observedValue is invalid`);
    const s = a.subjectId;
    const known = { subscribers: channelIds, original_views: releaseIds, 'performance': perfIds, anime_op: creditIds, official_game: gameIds }[a.conditionId];
    if (known && !known.has(s)) out.push(`achievement ${a.id} refers to an unknown subject`);
    for (const e of a.evidence.eventIds) if (!eventIds.has(e)) out.push(`achievement ${a.id} refers to an unknown event`);
    for (const m of a.dreamMatches) if (!dreamIds.has(m.dreamId)) out.push(`achievement ${a.id} refers to an unknown dream`);
  }
  for (const p of d.presentations) {
    if (!dreamIds.has(p.dreamId)) out.push(`presentation ${p.id} refers to an unknown dream`);
    for (const a of p.achievementIds) if (!achIds.has(a)) out.push(`presentation ${p.id} refers to an unknown achievement`);
    for (const a of p.alsoIds) if (!achIds.has(a)) out.push(`presentation ${p.id} refers to an unknown achievement`);
    for (const e of p.recallEventIds) if (!eventIds.has(e)) out.push(`presentation ${p.id} refers to an unknown event`);
    if (!dayOk(p.date)) out.push(`presentation ${p.id} date is invalid`);
  }
  for (const p of d.performances) {
    if (!VENUE_CLASSES.includes(p.venueClass) || !PERFORMANCE_ROLES.includes(p.role) || !dayOk(p.day) || !isCount(p.attendance)) out.push(`stage record ${p.id} is invalid`);
  }
  for (const c of d.credits) {
    if (!CREDIT_KINDS.includes(c.kind) || !dayOk(c.day)) out.push(`credit ${c.id} is invalid`);
  }
  for (const g of d.games) {
    if (!['official', 'central', 'complete'].every((k) => typeof g[k] === 'boolean') || !dayOk(g.day)) out.push(`game ${g.id} is invalid`);
  }
  for (const id of d.songIds) if (!releaseIds.has(id)) out.push(`songIds refers to an unknown release ${id}`);
  const scan = d.scan;
  if (!(isCount(scan.releases) && scan.releases <= state.releases.length)) out.push('scan.releases is out of range');
  for (const key of ['performances', 'credits', 'games']) {
    if (!(isCount(scan[key]) && scan[key] <= d[key].length)) out.push(`scan.${key} is out of range`);
  }
  for (const kind of Object.keys(ID_PREFIX)) {
    if (!(Number.isSafeInteger(d.nextIds[kind]) && d.nextIds[kind] >= 1)) out.push(`nextIds.${kind} is invalid`);
  }
  return out;
}
