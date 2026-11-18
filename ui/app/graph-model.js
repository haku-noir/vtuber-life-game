// 週グラフの形の計算（UI D4。AT21、AT24）。DOM と画素を使わず、週の枠ごとの値と目盛りを決める。
// 描画は枠の番号（左から0）を横の位置に、値を目盛りの割合に写すだけにする。

// 系列: 登録者は左の目盛りの線（実線）、同接は右の目盛りの線（破線）、新規登録は右の目盛りの棒（6.1、6.2）。
export const SERIES = Object.freeze({
  S: Object.freeze({ kind: 'line', axis: 'left', dash: 'solid', label: '登録者', unit: '人' }),
  C: Object.freeze({ kind: 'line', axis: 'right', dash: 'dashed', label: '同接', unit: '人' }),
  G: Object.freeze({ kind: 'bar', axis: 'right', dash: null, label: '新規登録', unit: '人/週' }),
});

const MARKER_CATEGORIES = new Set(['milestone', 'major']);

// 出来事のうち、グラフに印を置くもの（節目と重大選択。UI D4）。
export function isMarkerEvent(e) {
  return Boolean(e) && MARKER_CATEGORIES.has(e.category) && Number.isInteger(e.weekIndex);
}

export function toMarker(e) {
  return { id: e.id, weekIndex: e.weekIndex, track: e.track, category: e.category, date: e.date, text: e.text, releaseId: e.releaseId ?? null };
}

// 上端の切りのよい値（1・2・5×10のn乗）。0以下や数でないものは最小の値にする。
export function niceCeil(x, steps = [1, 2, 5], min = 10) {
  const v = typeof x === 'number' && Number.isFinite(x) ? Math.max(x, min) : min;
  let p = 1;
  while (p * 10 <= v) p *= 10;
  for (const s of steps) if (s * p >= v) return s * p;
  return steps[0] * p * 10;
}

// 0から上端までの5つの区切り（上端が 1・2・5×10のn乗 なら整数になる）。
export function ticksFor(max) {
  const step = max / 5;
  return [0, 1, 2, 3, 4, 5].map((k) => k * step);
}

// 表示の幅（週の数）。'all' は記録のある週の全部。
export function spanFor(range, lastIndex) {
  return range === 'all' ? Math.max(1, lastIndex) : range;
}

// 最後の週の番号（確定した週と進行中の週のうち大きいほう）。
export function lastIndexOf(weeks, current) {
  const last = weeks.length ? weeks[weeks.length - 1].weekIndex : 0;
  return current && current.weekIndex > last ? current.weekIndex : last;
}

// 右端の週の番号を決める。追従中は最後の週。過去を見ている間は与えた右端を、記録のある範囲に収める。
export function windowEnd({ range, following, end, lastIndex }) {
  if (following || end === null || end === undefined || range === 'all') return lastIndex;
  const span = spanFor(range, lastIndex);
  const minEnd = Math.min(lastIndex, span);
  return Math.max(minEnd, Math.min(lastIndex, end));
}

function segmentsOf(points) {
  const out = [];
  let cur = [];
  let prev = null;
  for (const p of points) {
    if (prev !== null && p.i !== prev + 1) {
      out.push(cur);
      cur = [];
    }
    cur.push(p);
    prev = p.i;
  }
  if (cur.length) out.push(cur);
  return out;
}

// 週グラフの形。
//   weeks      核の weeks の行（確定した週。古い順）
//   current    核の currentWeek（進行中の週の確定した分。なければ null）
//   markers    toMarker の列
//   range      13・26・52・104・'all'
//   following  追従中か。end は過去を見ているときの右端の週の番号
//   axis       前の目盛りの上端 { left, right }。追従中はこれより下げない（6.2「拡張時だけ更新」）。null なら見えている範囲で決め直す
//   closedDate 名義・チャンネルの終了の日（なければ null）
export function buildGraphModel({ weeks, current = null, markers = [], range = 52, following = true, end = null, axis = null, closedDate = null, niceSteps = [1, 2, 5] }) {
  const rows = weeks.slice();
  const last = rows.length ? rows[rows.length - 1].weekIndex : 0;
  if (current && current.weekIndex > last) rows.push({ ...current, partial: true, inProgress: true });
  const lastIndex = lastIndexOf(weeks, current);
  const span = spanFor(range, lastIndex);
  const endIdx = windowEnd({ range, following, end, lastIndex });
  const startIdx = endIdx - span + 1;
  const byIndex = new Map(rows.map((r) => [r.weekIndex, r]));

  const slots = [];
  const S = [];
  const Cpts = [];
  const G = [];
  const peaks = [];
  let leftNeed = 0;
  let rightNeed = 0;
  let anyRow = false;
  for (let i = 0; i < span; i += 1) {
    const weekIndex = startIdx + i;
    const row = weekIndex >= 1 ? byIndex.get(weekIndex) ?? null : null;
    slots.push({ i, weekIndex, row });
    if (!row) continue;
    anyRow = true;
    const partial = Boolean(row.partial || row.inProgress);
    S.push({ i, v: row.subscribers, partial });
    leftNeed = Math.max(leftNeed, row.subscribers ?? 0);
    G.push({ i, v: row.newSubscribers ?? 0, partial: Boolean(row.inProgress) });
    rightNeed = Math.max(rightNeed, row.newSubscribers ?? 0);
    if (row.averageConcurrent !== null && row.averageConcurrent !== undefined) {
      Cpts.push({ i, v: row.averageConcurrent, partial });
      rightNeed = Math.max(rightNeed, row.averageConcurrent);
    }
    if (row.specialPeakConcurrent !== null && row.specialPeakConcurrent !== undefined) {
      peaks.push({ i, v: row.specialPeakConcurrent });
      rightNeed = Math.max(rightNeed, row.specialPeakConcurrent);
    }
  }

  let leftMax = niceCeil(leftNeed, niceSteps);
  let rightMax = niceCeil(rightNeed, niceSteps);
  if (axis && following) {
    leftMax = Math.max(leftMax, axis.left);
    rightMax = Math.max(rightMax, axis.right);
  }

  const lanes = { v: new Map(), life: new Map() };
  for (const m of markers) {
    if (m.weekIndex < startIdx || m.weekIndex > endIdx) continue;
    const lane = lanes[m.track];
    if (!lane) continue;
    const g = lane.get(m.weekIndex) ?? { i: m.weekIndex - startIdx, weekIndex: m.weekIndex, track: m.track, count: 0, ids: [], major: false };
    g.count += 1;
    g.ids.push(m.id);
    g.major = g.major || m.category === 'major';
    lane.set(m.weekIndex, g);
  }
  const byI = (a, b) => a.i - b.i;

  const endLine = closedDate && lastIndex >= startIdx && lastIndex <= endIdx ? { i: lastIndex - startIdx + 1 } : null;

  return {
    range,
    span,
    startIdx,
    endIdx,
    lastIndex,
    atLatest: endIdx === lastIndex,
    slots,
    series: { S: segmentsOf(S), C: segmentsOf(Cpts), G, peaks },
    left: { max: leftMax, ticks: ticksFor(leftMax) },
    right: { max: rightMax, ticks: ticksFor(rightMax) },
    axis: { left: leftMax, right: rightMax },
    markers: { v: [...lanes.v.values()].sort(byI), life: [...lanes.life.values()].sort(byI) },
    endLine,
    noStreams: anyRow && Cpts.length === 0 && peaks.length === 0,
  };
}
