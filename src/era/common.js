// 年代の領域の共通の関数（ERA D2〜D6）。時代の区分、解禁、普及の倍率、事務所の規模、契約と支援。

import { addMonths, fromDay, parseIso, toDay } from '../core/calendar.js';
import { bindRng } from '../core/rng.js';

export const SIZES = Object.freeze(['small', 'mid', 'large']);
export const MODES = Object.freeze(['illustration', '2d', '3d']);
export const CONTRACTS = Object.freeze(['support', 'talent']);

// 'YYYY-MM' と月の番号（y*12 + m - 1）。
export function monthOf(text) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(text));
  if (!m) throw new RangeError(`not a YYYY-MM month: ${text}`);
  return Number(m[1]) * 12 + Number(m[2]) - 1;
}

export function dayOfMonth(month) {
  return toDay(Math.floor(month / 12), (month % 12) + 1, 1);
}

export function monthOfDay(day) {
  const d = fromDay(day);
  return d.y * 12 + d.m - 1;
}

// 満ちた月の数（from から day まで）。
export function monthsSince(from, day) {
  let n = 0;
  while (addMonths(from, n + 1) <= day) n += 1;
  return n;
}

// その日の時代の区分（ERA D2）。最初の区分より前は最初の区分。
export function periodAt(params, day) {
  let found = params.periods[0];
  for (const p of params.periods) if (parseIso(p.from) <= day) found = p;
  return found;
}

export function isFuture(params, day) {
  return day >= parseIso(params.futureFrom);
}

export function unlockDay(params, id) {
  const f = params.features.find((x) => x.id === id);
  return f ? parseIso(f.unlockDate) : null;
}

// その日の普及の倍率（区分の値と、年の上書き）。
export function spreadAt(params, day) {
  const period = periodAt(params, day);
  const base = JSON.parse(JSON.stringify(params.spread.periods[period.id]));
  const over = params.spread.years[String(fromDay(day).y)];
  if (over) {
    for (const [path, value] of Object.entries(over)) {
      const parts = path.split('.');
      let node = base;
      for (const part of parts.slice(0, -1)) node = node[part];
      node[parts[parts.length - 1]] = value;
    }
  }
  return base;
}

// 事務所のその日の規模。設立の前と解散の日以後は null（AT11）。
export function sizeAt(agency, day) {
  if (day < agency.foundedDay) return null;
  if (agency.dissolvedDay !== null && day >= agency.dissolvedDay) return null;
  let size = null;
  for (const s of agency.stages) if (s.fromDay <= day) size = s.size;
  return size;
}

export function agencyOf(world, id) {
  return id ? world.agencies.find((a) => a.id === id) ?? null : null;
}

// その月に募集している（mid・large の間、毎年の窓の中）。
export function auditionOpen(params, agency, day) {
  const size = sizeAt(agency, day);
  if (size !== 'mid' && size !== 'large') return false;
  const m = monthOfDay(day);
  const w = params.agencies.auditionWindowMonths;
  return agency.auditionMonths.some((s) => m >= s && m < s + w);
}

// 得意形式が名義の形式に合うか（mixed はどれにも合う）。
export function fits(params, agency, format) {
  const strength = params.initial.formatStrength[format] ?? 'mixed';
  return agency.strength === 'mixed' || agency.strength === strength;
}

// 所属の支援（ERA D6）。個人なら costShare 0、promotion 1、receiptShare null。
export function supportOf(params, agency, size, contract) {
  if (!agency || !size) return { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null };
  const s = params.contract.sizes[size];
  return {
    costShare: s.costShare,
    promotion: s.promotion,
    offKindPromotion: 1 + (s.promotion - 1) * params.contract.offKindPromotion,
    promotionKinds: [...params.contract.strengthKinds[agency.strength]],
    receiptShare: s.receiptShare,
    contract,
  };
}

// 年代の重みでモデルの方式を引く（ERA D4）。
export function drawModel(params, seed, day, key, agencyEnv) {
  const rng = bindRng('era', seed);
  const period = periodAt(params, day);
  const w = params.avatar.weights[period.id];
  const mode = MODES[rng.weighted(MODES.map((m) => w[m]), ...key)];
  let environment = null;
  if (mode === '3d') {
    if (agencyEnv) environment = 'agency';
    else {
      const ew = params.avatar.environment3d[period.id];
      const envs = ['self_made', 'team'];
      environment = envs[rng.weighted(envs.map((x) => ew[x]), ...key, 'env')];
    }
  }
  return { mode, environment };
}

// 名義の所属（年代の状態にまだ無いとき）: 最初の名義は開始設定の世界の部分、後継の名義は個人で、
// モデルは作った日の区分の重み（鍵 era|model|<名義id>、世界シード）。
export function defaultCareer(params, setup, persona) {
  const world = setup.world;
  if (persona.origin === 'initial') {
    const aff = world.initial.affiliation;
    const agency = aff ? agencyOf(world, aff.agencyId) : null;
    return {
      agencyId: aff ? aff.agencyId : null,
      contract: aff ? aff.contract : null,
      joinedDay: aff ? persona.createdDay : null,
      model: { mode: world.avatar.mode, environment: world.avatar.environment, since: persona.createdDay, origin: 'start' },
      lastStage: agency ? sizeAt(agency, persona.createdDay) : null,
    };
  }
  const m = drawModel(params, setup.seeds.world, persona.createdDay, ['model', persona.id], false);
  return { agencyId: null, contract: null, joinedDay: null, model: { ...m, since: persona.createdDay, origin: 'successor' }, lastStage: null };
}

export const sizeLabel = (params, size) => params.agencies.sizeLabels[size] ?? size;
export const strengthLabel = (params, s) => params.agencies.strengthLabels[s] ?? s;
export const agencyText = (params, agency, size) => `${agency.label}（${sizeLabel(params, size)}・${strengthLabel(params, agency.strength)}）`;
export function modelText(params, model) {
  const l = params.avatar.labels;
  return model.environment ? `${l[model.mode]}（${l[model.environment]}）` : l[model.mode];
}
