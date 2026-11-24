// 架空の事務所の年表（ERA D5）。調整値の型から世界シードで作る（鍵 era|timeline|<型>|<項目>、
// 募集の月は era|audition|<型>|<年>）。開始設定の世界の部分に凍結し、別年代の人生でも同じものを写す。

import { bindRng } from '../core/rng.js';
import { dayOfMonth, monthOf } from './common.js';

const FIRST_YEAR = 2016;
const LAST_YEAR = 2041; // 2026年に始めた人生の観察の終わりまで

export function buildTimeline(params, worldSeed) {
  const rng = bindRng('era', worldSeed);
  const inRange = (range, ...key) => {
    const a = monthOf(range[0]);
    const b = monthOf(range[1]);
    return a + Math.floor(rng.uniform('timeline', ...key) * (b - a + 1));
  };
  const span = (range, ...key) => range[0] + Math.floor(rng.uniform('timeline', ...key) * (range[1] - range[0] + 1));
  const built = params.agencies.archetypes.map((t, order) => {
    const founded = inRange(t.founded, t.id, 'founded');
    const stages = [{ size: t.start, month: founded }];
    t.steps.forEach((step, i) => {
      const prev = stages[stages.length - 1].month;
      let m = step.afterMonths ? prev + span(step.afterMonths, t.id, 'step', i) : inRange(step.between, t.id, 'step', i);
      if (m <= prev) m = prev + 1;
      stages.push({ size: step.size, month: m });
    });
    let dissolved = null;
    const d = t.dissolve;
    if (d && (d.chance === undefined || rng.uniform('timeline', t.id, 'dissolveChance') < d.chance)) {
      if (d.between) dissolved = inRange(d.between, t.id, 'dissolve');
      else dissolved = (d.anchor === 'founded' ? founded : stages[stages.length - 1].month) + span(d.afterMonths, t.id, 'dissolve');
      const last = stages[stages.length - 1].month;
      if (dissolved <= last) dissolved = last + 1;
    }
    const auditionMonths = [];
    for (let y = FIRST_YEAR; y <= LAST_YEAR; y += 1) auditionMonths.push(y * 12 + Math.floor(rng.uniform('audition', t.id, y) * 12));
    return { archetype: t.id, order, strength: t.strength, founded, stages, dissolved, rights: t.rights, auditionMonths };
  });
  built.sort((a, b) => (a.founded - b.founded) || (a.order - b.order));
  return built.map((a, i) => {
    const name = params.agencies.labels[i];
    return {
      id: `ag${i + 1}`,
      nameId: name.id,
      label: name.value,
      archetype: a.archetype,
      strength: a.strength,
      foundedDay: dayOfMonth(a.founded),
      dissolvedDay: a.dissolved === null ? null : dayOfMonth(a.dissolved),
      rights: a.rights,
      stages: a.stages.map((s) => ({ size: s.size, fromDay: dayOfMonth(s.month) })),
      auditionMonths: a.auditionMonths,
    };
  });
}
