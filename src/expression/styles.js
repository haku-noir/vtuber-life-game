// 見せたいキャラの候補表と、見せ方と気質の差・場面で使う要素・関係（EXPRESSION D3、D4、D6）。
// どれも調整値と引数だけから決まる純粋な関数で、状態を読まない。組合せから人気・採用・能力の倍率を作らない（30.5）。

export const NATURAL = 'natural';

export function styleRow(params, id) {
  return params.styles.find((r) => r.id === id) ?? null;
}

export function isNatural(style) {
  return style.primary === NATURAL;
}

// 候補1つの差: 目安の軸ごとの |目安 − 気質の値| の平均（0〜1）。
export function elementGap(row, disposition) {
  const axes = Object.keys(row.profile);
  if (axes.length === 0) return 0;
  let sum = 0;
  for (const axis of axes) sum += Math.abs(row.profile[axis] - disposition[axis]);
  return sum / axes.length;
}

// 見せ方の差 gap（D4）: 主の差 ×（1 − 副の重み）＋ 副の差 × 副の重み（副がなければ主の差）。少し素を混ぜた見せ方は × blendFactor。自然体は0。
export function gapOf(style, disposition, params) {
  if (isNatural(style)) return 0;
  const primary = elementGap(styleRow(params, style.primary), disposition);
  let gap = primary;
  if (style.secondary) {
    const w = params.gap.secondaryWeight;
    gap = primary * (1 - w) + elementGap(styleRow(params, style.secondary), disposition) * w;
  }
  return style.blend ? gap * params.gap.blendFactor : gap;
}

// 見せ方を始めたときの安定（D4）: 1 − gap ×（1 − expCarry × 演技の経験）。
export function startStability(gap, exp, params) {
  return 1 - gap * (1 - params.acting.expCarry * exp);
}

// 場面で使う要素（D6）: 種類を affinity か staged に持つ要素（両方なら主）。どちらも持たなければ主。
export function elementFor(style, kind, params) {
  if (isNatural(style)) return null;
  const rows = [styleRow(params, style.primary), style.secondary ? styleRow(params, style.secondary) : null].filter(Boolean);
  const has = (r) => r.affinity.includes(kind) || r.staged.includes(kind);
  return rows.find(has) ?? rows[0];
}

// 自然体の人の型（D7）: expressiveness が high 以上は bright、low 以下は calm、ほかは gentle。
export function naturalFamily(disposition, params) {
  const e = disposition.expressiveness;
  if (e >= params.natural.familyBy.high) return 'bright';
  if (e <= params.natural.familyBy.low) return 'calm';
  return 'gentle';
}

// 関係（D6）: 自然体は natural。要素が種類を staged か affinity に持つか、目安のその軸が0.6以上なら consistent、
// 0.4以下なら contrast。目安にその軸がなければ、要素の型が scene.contrastFamilies に入っていれば contrast、ほかは neutral。
export function relationOf(row, kind, facet, params) {
  if (!row) return 'natural';
  if (row.staged.includes(kind) || row.affinity.includes(kind)) return 'consistent';
  const v = facet ? row.profile[facet] : undefined;
  if (v !== undefined) {
    if (v >= 0.6) return 'consistent';
    if (v <= 0.4) return 'contrast';
    return 'neutral';
  }
  const families = params.scene.contrastFamilies[kind] ?? [];
  return families.includes(row.family) ? 'contrast' : 'neutral';
}

// 見せ方の表示名（「クール＋PON」、少し素を混ぜたら「素も見せるクール＋PON」、自然体は「自然体」）。
export function styleName(style, params) {
  if (isNatural(style)) return '自然体';
  const name = (id) => (styleRow(params, id) ?? { label: id }).label;
  const base = style.secondary ? `${name(style.primary)}＋${name(style.secondary)}` : name(style.primary);
  return style.blend ? `素も見せる${base}` : base;
}

// 開始の見せ方の形の検査（主は自然体か候補、副は null か主と違う候補で、主が自然体なら null）。
export function validStyle(style, params) {
  if (!style || typeof style !== 'object') return false;
  const known = (id) => styleRow(params, id) !== null;
  if (style.primary === NATURAL) return style.secondary === null;
  if (!known(style.primary)) return false;
  return style.secondary === null || (known(style.secondary) && style.secondary !== style.primary);
}
