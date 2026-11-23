// 年代の領域の状態 state.areas.era（ERA D15）: 名義ごとの所属とモデル、応募中のオーディション、
// 次の所属先を探している間、所属の年表、続けて出さない印。

import { CONTRACTS, MODES, agencyOf, defaultCareer, sizeAt } from './common.js';

export function eraOf(ctx) {
  return ctx.state.areas.era;
}

export function addHistory(ctx, kind, personaId, agencyId, args = {}) {
  const s = eraOf(ctx);
  const limit = ctx.params.limits.history;
  if (s.history.length >= limit) s.history.shift();
  s.nextHistory += 1;
  s.history.push({ id: `e${String(s.nextHistory).padStart(4, '0')}`, day: ctx.date, kind, personaId, agencyId, args });
}

// 所属先の解散の日に、解散の選択を予定する（観察の中で、その日より後のときだけ）。
export function scheduleDissolution(ctx, personaId, agencyId) {
  const agency = agencyOf(ctx.state.setup.world, agencyId);
  if (!agency || agency.dissolvedDay === null || agency.dissolvedDay <= ctx.date) return;
  ctx.schedule.choice('era.agency.dissolve', agency.dissolvedDay, { personaId, agencyId });
}

// slice.init: 最初の名義の所属とモデルを開始設定から作る。所属して始めた名義は公開の節目を記録し、解散を予定する。
export function initEra(ctx) {
  const setup = ctx.state.setup;
  if (!setup.world || typeof setup.world !== 'object') throw new TypeError('the era area needs setup.world (make the setup with quickStart)');
  const persona = ctx.persona.current();
  const career = defaultCareer(ctx.params, setup, persona);
  const slice = { careers: { [persona.id]: career }, audition: null, seekingUntil: null, history: [], nextHistory: 0, notes: { lastModelUpdate: null } };
  ctx.state.areas.era = slice;
  if (career.agencyId) {
    const agency = agencyOf(setup.world, career.agencyId);
    ctx.events.record({ category: 'milestone', track: 'v', visibility: 'public', textKey: 'era.start.agency', args: { agency: agency.label, size: sizeAt(agency, ctx.date) }, targetIds: [persona.id] });
    addHistory(ctx, 'start_agency', persona.id, agency.id, { contract: career.contract });
    scheduleDissolution(ctx, persona.id, agency.id);
  } else addHistory(ctx, 'start_independent', persona.id, null, {});
  return slice;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDay = (v) => Number.isSafeInteger(v);

export function validateEra(state, params) {
  const s = state.areas.era;
  const p = [];
  if (!isObj(s)) return ['era slice must be an object'];
  const world = state.setup.world;
  if (!isObj(world) || !Array.isArray(world.agencies)) return ['setup.world must have agencies'];
  if (!isObj(s.careers)) return ['careers must be an object'];
  const personaIds = new Set(state.personas.map((x) => x.id));
  for (const [pid, c] of Object.entries(s.careers)) {
    if (!personaIds.has(pid)) p.push(`career of unknown persona ${pid}`);
    if (!isObj(c) || !isObj(c.model)) {
      p.push(`career ${pid} shape`);
      continue;
    }
    if (c.agencyId !== null && !agencyOf(world, c.agencyId)) p.push(`career ${pid} agency ${c.agencyId}`);
    if (!(c.contract === null || CONTRACTS.includes(c.contract))) p.push(`career ${pid} contract`);
    if ((c.agencyId === null) !== (c.contract === null)) p.push(`career ${pid} agency and contract`);
    if (!MODES.includes(c.model.mode)) p.push(`career ${pid} model mode`);
    if (!(c.model.environment === null || ['self_made', 'team', 'agency'].includes(c.model.environment))) p.push(`career ${pid} model environment`);
  }
  if (s.audition !== null) {
    const a = s.audition;
    if (!isObj(a) || !agencyOf(world, a.agencyId) || !isDay(a.appliedDay) || !isDay(a.resultDay) || !(a.resultDay > a.appliedDay) || !Number.isSafeInteger(a.prepMonths)) p.push('audition shape');
  }
  if (!(s.seekingUntil === null || isDay(s.seekingUntil))) p.push('seekingUntil');
  if (!Array.isArray(s.history) || s.history.length > params.limits.history) p.push('history');
  else for (const h of s.history) if (!isObj(h) || !isDay(h.day) || typeof h.kind !== 'string') p.push('history row');
  if (!Number.isSafeInteger(s.nextHistory) || s.nextHistory < s.history.length) p.push('nextHistory');
  return p;
}
