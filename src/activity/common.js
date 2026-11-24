// 活動の領域の共通の補助（ACTIVITY D1、D5）。並びに意味がある値は、オブジェクトのキーの順ではなく、ここの配列の順で扱う。

import { exp } from '../core/detmath.js';
import { SKILL_AXES } from '../core/state.js';

export { SKILL_AXES };

// 公開物の種類（ACTIVITY D1）と形式。
// short_video は Shorts のない日に短尺の志向で作る短い動画（ERA D3）。
// asmr（録音ASMR）・voice_product（有料の音声作品）・voice_trial（その試聴）は形式 audio の種類、
// music_original（オリジナル曲）は他の領域が作って公開し、活動が取り込む種類（DREAM D13）。
export const KIND_ORDER = Object.freeze(['video', 'shorts', 'music', 'stream_video', 'short_video', 'asmr', 'voice_product', 'voice_trial', 'music_original']);
export const FORMATS = Object.freeze(['video', 'shorts', 'music', 'stream', 'mixed', 'audio']);
// 再生を計算せず、販売本数を数える種類（DREAM D13、仕様5.5）。
export const SOLD_KINDS = Object.freeze(['voice_product']);

// 再生と登録の源（ACTIVITY D4、D5）。最大剰余法の同点はこの順。
export const VIEW_SOURCES = Object.freeze(['initial', 'tail', 'subscribers', 'buzz', 'rediscovery', 'spill']);
export const SUB_SOURCES = Object.freeze(['initial', 'tail', 'buzz', 'rediscovery', 'spill', 'stream']);

// 売上の収入源（ACTIVITY D9）。voice は有料の音声作品の販売（DREAM D13）。会員・案件は持たない。
export const SALES_SOURCES = Object.freeze(['ad', 'support', 'voice']);

export function emptySales() {
  return { ad: 0, support: 0, voice: 0 };
}

export function clamp(x, lo, hi) {
  return Math.min(hi, Math.max(lo, x));
}

export function slice(ctx) {
  return ctx.state.areas.activity;
}

// Σ_{i=0}^{m-1} e^(−(a0+i)/τ)（ACTIVITY D4。日ごとの和を閉じた式で求める）。
export function geomSum(a0, m, tau) {
  if (m <= 0) return 0;
  return (exp(-a0 / tau) * (1 - exp(-m / tau))) / (1 - exp(-1 / tau));
}

// 合計 total（整数）を重みに比例して整数で配る（最大剰余法）。同点は添字の小さい方。重みの和が0なら最初に全部。
export function largestRemainder(weights, total) {
  const out = new Array(weights.length).fill(0);
  if (total <= 0 || weights.length === 0) return out;
  let sum = 0;
  for (const w of weights) sum += w;
  if (!(sum > 0)) {
    out[0] = total;
    return out;
  }
  let given = 0;
  const frac = new Array(weights.length);
  for (let i = 0; i < weights.length; i += 1) {
    const exact = (total * weights[i]) / sum;
    const base = Math.floor(exact);
    out[i] = base;
    given += base;
    frac[i] = exact - base;
  }
  let left = total - given;
  if (left <= 0) return out;
  if (left <= 16) {
    // 残りが少ないときは、並べ替えずに大きい順に選ぶ（同点は添字の小さい方）。
    const taken = new Uint8Array(weights.length);
    for (; left > 0; left -= 1) {
      let best = -1;
      for (let i = 0; i < frac.length; i += 1) {
        if (!taken[i] && (best < 0 || frac[i] > frac[best])) best = i;
      }
      taken[best] = 1;
      out[best] += 1;
    }
    return out;
  }
  const order = frac.map((f, i) => i).sort((x, y) => (frac[y] - frac[x]) || (x - y));
  for (let k = 0; left > 0; k += 1, left -= 1) out[order[k % order.length]] += 1;
  return out;
}

// 保存する固定の値は有効数字6桁に丸める（保存の大きさを抑える。丸めた値を以後の計算に使うので再現性は変わらない）。
export function round6(x) {
  return x === 0 ? 0 : Number(x.toPrecision(6));
}

export function zeroAxes() {
  return Object.fromEntries(SKILL_AXES.map((axis) => [axis, 0]));
}
