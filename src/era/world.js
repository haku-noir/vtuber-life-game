// 世界の値（ERA D1 の表の形）。差込口 world の at の中身。乱数を引かず、同じ日と名義なら同じ値。
// view は核が渡す読取り専用の見え方 { setup, run, personas, slice, params }（ARCHITECTURE D2）。

import { fromDay } from '../core/calendar.js';
import { agencyOf, defaultCareer, isFuture, periodAt, sizeAt, spreadAt, supportOf, unlockDay } from './common.js';

export function careerOf(params, setup, slice, persona) {
  return (slice && slice.careers && slice.careers[persona.id]) || defaultCareer(params, setup, persona);
}

export function worldAt(view, day, personaId) {
  const { setup, personas, slice, params } = view;
  const persona = personas.find((p) => p.id === personaId);
  const career = careerOf(params, setup, slice, persona);
  const agency = agencyOf(setup.world, career.agencyId);
  const size = agency ? sizeAt(agency, day) : null;
  const spread = spreadAt(params, day);
  const unlock = unlockDay(params, 'shorts');
  return {
    day,
    year: fromDay(day).y,
    period: periodAt(params, day).id,
    future: isFuture(params, day),
    unlocked: { shorts: unlock === null || day >= unlock },
    spread: {
      reach: spread.reach,
      model3dVideo: spread.model3dVideo,
      rediscovery: spread.rediscovery,
      spill: spread.spill,
      walkIn: spread.walkIn,
      liveStart: spread.liveStart,
    },
    persona: {
      id: personaId,
      model: { mode: career.model.mode, environment: career.model.environment },
      agency: size ? { id: agency.id, label: agency.label, size, strength: agency.strength, contract: career.contract } : null,
      support: supportOf(params, size ? agency : null, size, career.contract),
    },
  };
}
