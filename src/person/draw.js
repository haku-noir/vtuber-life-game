// 人物の領域の抽選の小さな道具（PERSON D1）。乱数は核の bindRng が作る、鍵の付いた乱数だけを使う。

// 重み付きの候補 [{ weight, ... }] から1つ選ぶ。
export function pickRow(rng, rows, purpose, ...keys) {
  return rows[rng.weighted(rows.map((r) => r.weight), purpose, ...keys)];
}

// 順番の生成器 s で、min〜max（両端を含む）を step 刻みで一様に選ぶ。
export function steppedInt(s, range, step) {
  const n = Math.floor((range.max - range.min) / step);
  return range.min + s.range(0, n) * step;
}

// 0〜1 の値を小数 digits 桁に丸める（四則演算と Math.round だけ）。
export function roundTo(value, digits) {
  let scale = 1;
  for (let i = 0; i < digits; i += 1) scale *= 10;
  return Math.round(value * scale) / scale;
}

export function clamp(value, lo, hi) {
  return Math.min(hi, Math.max(lo, value));
}

// 年齢の行 [{ minAge, maxAge, ... }] から当てはまる行。
export function rowForAge(rows, age) {
  const row = rows.find((r) => age >= r.minAge && age <= r.maxAge);
  if (!row) throw new RangeError(`no row for age ${age}`);
  return row;
}
