// 決定的な指数・対数・べき乗（ARCHITECTURE D8）。
// Math.exp・Math.log・Math.pow は実行環境によって最後の桁が変わり得るので、計算では使わず、
// 四則演算と2の累乗だけで作ったこの版を使う。精度は相対誤差 1e-14 程度（試験で確かめる）。

const LN2_HI = 6.93147180369123816490e-01;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700e+00;
const SQRT2 = 1.41421356237309514547;
const TWO32 = 4294967296;

// 2^k（k は -1022 から 1023 の整数）。2の累乗どうしの積なので丸めは起きない。
function pow2(k) {
  let result = 1;
  let base = k >= 0 ? 2 : 0.5;
  let n = k >= 0 ? k : -k;
  while (n > 0) {
    if (n & 1) result *= base;
    base *= base;
    n >>= 1;
  }
  return result;
}

// x * 2^k。正規数の範囲を越える k は2回に分けて掛ける（丸めは最後の1回だけ）。
function scale(x, k) {
  if (k > 1023) return scale(x * pow2(1023), k - 1023);
  if (k < -1022) return scale(x * pow2(-1022), k + 1022);
  return x * pow2(k);
}

export function exp(x) {
  if (Number.isNaN(x)) return NaN;
  if (x === Infinity) return Infinity;
  if (x === -Infinity) return 0;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019412) return 0;
  if (x === 0) return 1;
  const k = Math.round(x * INV_LN2);
  const r = (x - k * LN2_HI) - k * LN2_LO;
  // |r| <= 0.35 のテイラー展開（第20項まで。打ち切り誤差は 1e-25 未満）。
  let term = 1;
  let sum = 1;
  for (let n = 1; n <= 20; n += 1) {
    term = (term * r) / n;
    sum += term;
  }
  return scale(sum, k);
}

export function log(x) {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  if (x === 1) return 0;
  // x = m * 2^e、m は [1/√2, √2)。2の累乗での割り算・掛け算は丸めない。
  let m = x;
  let e = 0;
  while (m >= TWO32) { m /= TWO32; e += 32; }
  while (m >= 2) { m /= 2; e += 1; }
  while (m < 1 / TWO32) { m *= TWO32; e -= 32; }
  while (m < 1) { m *= 2; e -= 1; }
  if (m > SQRT2) { m /= 2; e += 1; }
  // log(m) = 2 atanh(s)、s = (m-1)/(m+1)、|s| <= 0.1716。
  const s = (m - 1) / (m + 1);
  const s2 = s * s;
  let power = s;
  let series = 0;
  for (let n = 1; n <= 41; n += 2) {
    series += power / n;
    power *= s2;
  }
  return e * LN2_HI + (e * LN2_LO + 2 * series);
}

function isInteger(y) {
  return Number.isFinite(y) && Math.floor(y) === y;
}

function intPow(x, n) {
  let result = 1;
  let base = x;
  let k = n < 0 ? -n : n;
  while (k > 0) {
    if (k & 1) result *= base;
    base *= base;
    k = Math.floor(k / 2);
  }
  return n < 0 ? 1 / result : result;
}

export function pow(x, y) {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (y === 0) return 1;
  if (isInteger(y) && Math.abs(y) <= 64) return intPow(x, y);
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x < 0) {
    if (!isInteger(y)) return NaN;
    const magnitude = exp(y * log(-x));
    return Math.abs(y) % 2 === 1 ? -magnitude : magnitude;
  }
  return exp(y * log(x));
}
