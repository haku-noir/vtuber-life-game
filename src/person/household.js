// 婚姻・家族の初期状態（HouseholdTemplate。PERSON D5、仕様37.2〜37.3、P-20）。
// 開始時に固定する。時間とともに変わる育児の負荷や関係の変化は生活の領域が計算する。

import { pickRow, rowForAge, steppedInt } from './draw.js';

export const HOUSEHOLD_STATUSES = Object.freeze(['single', 'dating', 'married', 'partnered']);
export const PARTNER_ID = 'np1';

// rng は人物シードの bindRng('person', …)。ageMonths は開始時の月齢。
// 返り値の provenance は、この人に使った年齢帯の区分と職業の補正から決まる根拠区分（PERSON D9）。
export function generateHousehold(params, rng, { ageAtStart, ageMonthsAtStart, backgroundId, adultAge }) {
  const h = params.household;
  const s = rng.stream('household');
  const band = rowForAge(h.marriedBase, ageAtStart);
  const occ = h.occupation[backgroundId] ?? null;

  let probability = band.value * h.starterAdjustment;
  if (occ && occ.replace !== undefined) probability = occ.replace;
  if (occ && occ.multiply !== undefined) probability *= occ.multiply;
  const childrenRequired = Boolean(occ && occ.childrenRequired);
  const union = s.chance(childrenRequired ? occ.unionProbability : Math.min(1, Math.max(0, probability)));

  let status;
  let singleParent = false;
  if (union) {
    status = s.chance(h.marriedLegalShare) ? 'married' : 'partnered';
  } else {
    singleParent = childrenRequired || (ageAtStart >= h.singleParent.minAge && s.chance(h.singleParent.probability));
    status = s.chance(h.datingIfUnmarried) ? 'dating' : 'single';
  }

  const hasChildren = union ? (childrenRequired || s.chance(rowForAge(h.childrenIfUnion, ageAtStart).value)) : singleParent;
  const children = [];
  if (hasChildren) {
    const count = h.childCount[s.weighted(h.childCount.map((r) => r.weight))].count;
    const maxYears = Math.max(0, Math.min(ageAtStart - h.childAge.parentGapYears, h.childAge.maxYears));
    // 子が生まれたときに本人が adultAge 歳以上であること（不成立の組合せを作らない。37.3）。
    const maxMonths = Math.max(0, Math.min(maxYears * 12 + 11, ageMonthsAtStart - adultAge * 12));
    const ages = [];
    for (let i = 0; i < count; i += 1) ages.push(s.range(0, maxMonths));
    ages.sort((a, b) => b - a);
    ages.forEach((ageMonths, i) => children.push({ id: `nc${i + 1}`, ageMonthsAtStart: ageMonths }));
  }

  let partner = null;
  let birthRole = h.birthRoleNone;
  if (status !== 'single') {
    const goodness = s.range(h.goodness.min, h.goodness.max);
    partner = {
      id: PARTNER_ID,
      cohabiting: union,
      incomeBand: union ? h.partnerIncomeBands[s.weighted(h.partnerIncomeBands.map((r) => r.weight))].value : null,
      careShare: union ? steppedInt(s, h.careSharePercent, 1) / 100 : null,
      goodness,
    };
    birthRole = pickRow(rng, h.birthRoles, 'birthRole').value;
  }

  const adjusted = occ !== null;
  return {
    household: { status, singleParent, partner, children, birthRole },
    provenance: {
      class: adjusted ? '仮置き' : band.class,
      stats: adjusted ? [...occ.stats] : [...band.stats],
    },
  };
}
