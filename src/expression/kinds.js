// 素がにじむ出来事の種類（EXPRESSION D6）。場面ごとに起こり得る種類と確率、演出か自然な反応か、現れた気質の面を決める。
// 確率 = 種類の基本の値 × 種類の係数 × 場面の驚き（素の言い回しだけ）× scene.rate。どれも止まらない。
// 要素の staged にその種類があれば、見せ方として意図した演出（係数1、origin staged）にする。

import { elementFor, isNatural, relationOf } from './styles.js';

export const PUBLIC_KINDS = Object.freeze(['slip', 'competitive', 'favorite', 'care', 'pon', 'backstage', 'peers', 'gap']);

const FACETS = Object.freeze({
  slip: 'expressiveness',
  competitive: 'competitiveness',
  favorite: 'curiosity',
  care: 'careOrientation',
  pon: 'caution',
  backstage: 'planning',
  peers: 'sociability',
  gap: null,
});

const pos = (v) => Math.max(0, v);

// 本人の趣味・経験の軸（setup.person.career.experience の axes）。
export function experienceAxes(setup) {
  const axes = new Set();
  for (const x of setup.person.career.experience ?? []) for (const a of x.axes ?? []) axes.add(a);
  return axes;
}

// 場面 scene（scenes.js が作る）で起こり得る公開の種類。{ kind, p, origin, facet, element, relation } の並び。
// look = { style, disposition, gap, L, tagCount, familiar, axes }
export function candidatesFor(scene, look, params) {
  const B = params.scene.base;
  const d = look.disposition;
  const out = [];
  const add = (kind, coef, { staged = false, surprise = 1 } = {}) => {
    const row = elementFor(look.style, kind, params);
    const isStaged = staged || (row ? row.staged.includes(kind) : false);
    const c = isStaged && kind !== 'backstage' && kind !== 'pon' ? 1 : coef;
    const base = kind === 'pon' ? (isStaged ? B.ponStaged : B.ponSpontaneous) : B[kind];
    const p = base * c * surprise * params.scene.rate;
    if (!(p > 0)) return;
    const facet = FACETS[kind];
    const relation = kind === 'gap' ? 'neutral' : relationOf(row, kind, facet, params);
    out.push({ kind, p: Math.min(1, p), origin: isStaged ? 'staged' : 'spontaneous', facet, element: row ? row.id : 'natural', family: row ? row.family : null, relation });
  };
  const natural = isNatural(look.style);
  // 素の言い回し（EV56、EV69）: 自然体でない人の、驚き・疲労・親しい相手の場面だけ。いつも自然な反応。
  const surprise = scene.surprise === null ? 0 : params.scene.surprise[scene.surprise] ?? 0;
  if (!natural && surprise > 0 && look.L > 0) add('slip', look.L, { surprise });
  if (scene.competitive) add('competitive', pos(2 * d.competitiveness - 1));
  if (scene.theme && look.axes.has(params.scene.themeAxes[scene.theme])) add('favorite', (0.5 + d.curiosity) / 1.5);
  if (scene.peerScene) add('care', pos(2 * d.careOrientation - 1));
  if (scene.live) {
    const row = elementFor(look.style, 'pon', params);
    if (row && row.staged.includes('pon')) add('pon', 1, { staged: true });
    else add('pon', (1 - d.caution) * (1 - d.planning));
  }
  if (scene.produced) add('backstage', 0.5 + d.planning, { staged: true });
  if (scene.familiar && !natural && look.gap >= params.scene.peerGapMin) add('peers', 1);
  if (scene.gapScene && look.tagCount >= 2) add('gap', 1);
  // 印象差（EV63）は視聴者の側の出来事で、演出でも自然な反応でもない。
  return out.map((c) => (c.kind === 'gap' ? { ...c, origin: null } : c));
}

// 何か起こる確率（1 − Π(1 − p)）。
export function anyChance(cands) {
  let none = 1;
  for (const c of cands) none *= 1 - c.p;
  return 1 - none;
}
