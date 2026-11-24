// 能力の伸び（ACTIVITY D8）。制作・配信・練習の時間を種類の重みで8軸に配り、上限に近いほど伸びにくくする。

import { KIND_ORDER, SKILL_AXES, zeroAxes } from './common.js';
import { mainKind } from './formats.js';

function aptitudeFactor(params, setup, axis) {
  const apt = setup.person.aptitude;
  if (!apt || typeof apt !== 'object' || !Number.isFinite(apt[axis])) return 1;
  return params.ability.aptitudeBase + apt[axis];
}

// 企画に回した時間の軸ごとの時間（DREAM D10）。求めた時間の比で、企画ごとの能力の重みに配る。
export function projectAxisHours(projectHours, demand) {
  const out = zeroAxes();
  if (!(projectHours > 0) || !demand) return out;
  let sum = 0;
  for (const item of demand.items) sum += item.hours;
  if (!(sum > 0)) return out;
  for (const item of demand.items) {
    const h = (projectHours * item.hours) / sum;
    for (const axis of SKILL_AXES) out[axis] += h * (item.weights[axis] ?? 0);
  }
  return out;
}

// hours: { kindHours: {種類: 時間}, streamHours, practiceHours, lessonHours, projectAxis（軸ごとの企画の時間） }
export function applyGrowth(ctx, a, hours, format, shortsOk) {
  const P = ctx.params;
  const max = P.ability.max;
  const axisHours = zeroAxes();
  let workTotal = 0;
  for (const kind of KIND_ORDER) {
    const h = hours.kindHours[kind] ?? 0;
    if (h <= 0) continue;
    const w = P.kinds[kind].abilityWeights;
    for (const axis of SKILL_AXES) axisHours[axis] += h * (w[axis] ?? 0);
    workTotal += h;
  }
  if (hours.streamHours > 0) {
    for (const axis of SKILL_AXES) axisHours[axis] += hours.streamHours * (P.stream.abilityWeights[axis] ?? 0);
    workTotal += hours.streamHours;
  }
  if (hours.practiceHours > 0) {
    // 練習はその期間にしたことの重み（時間加重平均）に配る。何もしていなければ形式の主な種類の重み。
    const basis = workTotal > 0 ? SKILL_AXES.map((axis) => axisHours[axis] / workTotal) : SKILL_AXES.map((axis) => P.kinds[mainKind(P, format, shortsOk)].abilityWeights[axis] ?? 0);
    SKILL_AXES.forEach((axis, i) => { axisHours[axis] += hours.practiceHours * basis[i]; });
  }
  if (hours.projectAxis) for (const axis of SKILL_AXES) axisHours[axis] += hours.projectAxis[axis];
  const setup = ctx.state.setup;
  const skills = ctx.skills.get();
  for (const axis of SKILL_AXES) {
    const h = axisHours[axis];
    if (h <= 0) continue;
    a.totals.axisHours[axis] += h;
    const gain = (P.ability.practiceGainPerHour * h * (max - skills[axis])) / max * aptitudeFactor(P, setup, axis);
    if (gain > 0) ctx.skills.add(axis, gain);
  }
  if (hours.lessonHours > 0) {
    const axis = P.lesson.axis;
    const s = ctx.skills.get()[axis];
    const gain = (P.ability.lessonGainPerHour * hours.lessonHours * (max - s)) / max * aptitudeFactor(P, setup, axis);
    if (gain > 0) ctx.skills.add(axis, gain);
  }
}
