// 能力レーダーの形の計算（UI D5。8.1、AT32）。軸の順と尺度（0〜100、20刻み）は固定で、値を変える操作はない。
// 位置は中心を (0, 0)、外周を半径1とする単位の座標で返し、描画が大きさを掛ける。

import { SKILL_AXES } from './labels.js';

export const RADAR_AXES = SKILL_AXES;

function clamp(v, max) {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : 0;
}

function pointAt(k, n, r) {
  const angle = -Math.PI / 2 + (2 * Math.PI * k) / n;
  return [r * Math.cos(angle), r * Math.sin(angle)];
}

// skills は核の skills の読取り { current, debut }（核の軸のidをキーにした値）。debutOnly ならデビュー時だけを描く。
export function buildRadarModel({ current = null, debut = null, max = 100, step = 20 }) {
  const n = RADAR_AXES.length;
  const axes = RADAR_AXES.map(([id, label], k) => {
    const [x, y] = pointAt(k, n, 1);
    return {
      id,
      label,
      x,
      y,
      current: current ? Math.round(clamp(current[id], max)) : null,
      debut: debut ? Math.round(clamp(debut[id], max)) : null,
    };
  });
  const rings = [];
  for (let v = step; v <= max; v += step) rings.push({ value: v, points: RADAR_AXES.map((_, k) => pointAt(k, n, v / max)) });
  const polygon = (values) => (values ? RADAR_AXES.map(([id], k) => pointAt(k, n, clamp(values[id], max) / max)) : null);
  return { max, step, axes, rings, current: polygon(current), debut: polygon(debut) };
}
