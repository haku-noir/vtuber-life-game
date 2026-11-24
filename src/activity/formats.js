// 形式と公開物の種類（ACTIVITY D1）。

import { FORMATS, KIND_ORDER, SKILL_AXES } from './common.js';

export function checkFormat(params, format) {
  if (!FORMATS.includes(format) || !params.formats[format]) throw new RangeError(`activity: unknown format ${format}`);
}

// その日に Shorts を使えるか（年代の機能の台帳。ERA D3）。
export function shortsAvailable(ctx, day) {
  return ctx.world.at(day).unlocked.shorts;
}

// 形式と liveMode から、制作・配信・練習の割合。
export function sharesFor(params, format, liveMode) {
  checkFormat(params, format);
  const f = params.formats[format];
  if (format === 'stream') return { production: f.production, stream: f.stream, practice: f.practice };
  if (liveMode === 'regular') {
    const s = params.live.regularStreamShare;
    return { production: f.production * (1 - s), stream: s, practice: f.practice * (1 - s) };
  }
  return { production: f.production, stream: 0, practice: f.practice };
}

// 形式が作る種類の重み（KIND_ORDER の順）。Shorts の解禁の前は、Shorts の重みを短い動画 short_video に移す
// （短尺の志向は変えず、通常の公開先に出す。ERA D3）。
export function kindWeights(params, format, shortsOk) {
  checkFormat(params, format);
  const kinds = params.formats[format].kinds;
  const ws = KIND_ORDER.map((kind) => {
    if (kind === 'shorts') return shortsOk ? kinds.shorts ?? 0 : 0;
    if (kind === 'short_video') return shortsOk ? 0 : kinds.shorts ?? 0;
    return kinds[kind] ?? 0;
  });
  if (!ws.some((w) => w > 0)) ws[0] = 1;
  return ws;
}

// 次に作る種類。重みが1つだけならそれ、複数なら活動の乱数で選ぶ（キーは作る順の番号）。
export function nextKind(ctx, format, seq, day) {
  const ws = kindWeights(ctx.params, format, shortsAvailable(ctx, day));
  const nonzero = ws.filter((w) => w > 0).length;
  if (nonzero === 1) return KIND_ORDER[ws.findIndex((w) => w > 0)];
  return KIND_ORDER[ctx.rng.weighted(ws, 'nextKind', seq)];
}

// 形式の主な種類（重みの最も大きいもの。同じなら KIND_ORDER の早いもの）。
export function mainKind(params, format, shortsOk) {
  const ws = kindWeights(params, format, shortsOk);
  let best = 0;
  for (let i = 1; i < ws.length; i += 1) if (ws[i] > ws[best]) best = i;
  return KIND_ORDER[best];
}

export function sessionHours(params, format) {
  return format === 'stream' ? params.stream.sessionHours.stream : params.stream.sessionHours.other;
}

export function pickTheme(ctx, kind, key) {
  const list = ctx.params.themes[kind];
  return list[Math.floor(ctx.rng.uniform('theme', key) * list.length)][0];
}

export function themeLabel(params, kind, theme) {
  const hit = (params.themes[kind] ?? []).find((t) => t[0] === theme);
  return hit ? hit[1] : theme;
}

export function weightVector(weights) {
  return SKILL_AXES.map((axis) => weights[axis] ?? 0);
}
