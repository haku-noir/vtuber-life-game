// 週グラフの描画（UI D4。6.1〜6.6、AT21、AT24）。1つの SVG の描画領域に、登録者を実線（左の目盛り）、
// 同接を破線と点（右の目盛り）、新規登録を棒（右の目盛り）で描く。形の計算は ui/app/graph-model.js。

import { h, button, fill } from './h.js';
import { s, pathOf, reducedMotion } from './svg.js';
import { formatDateJa, formatInt, formatPeople, formatShort } from '../app/format.js';

let uid = 0;

const RANGE_LABEL = (r) => (r === 'all' ? '全期間' : `${r}週`);

// ctrl: 画面の論理。getModel(): 週グラフの形。interactive: 表示の幅・過去への移動・「最新へ」を置くか。
// markersFor(weekIndex): その週の出来事の印（文つき）。weekLabel(週の番号): 週の呼び方（比較の画面は「デビューからn週目」）。
// 架空の将来（ERA D2）の週は網かけにして「架空の将来」と書く。
export function createGraph({ ctrl, getModel, interactive = true, ui, markersFor = () => [], weekLabel = (w) => `第${w}週`, label = '週グラフ' }) {
  uid += 1;
  const id = `g${uid}`;
  const visible = { S: true, C: true, G: true };
  let cursor = null; // 選んだ週の番号（null なら最新の週）
  let showTable = false;
  let showAttribution = false;
  let model = null;
  let prevLast = null;
  let prevAxis = null;
  let drag = null;
  let wheelAcc = 0;

  const toolbar = h('div', { class: 'graph-toolbar' });
  const legend = h('div', { class: 'graph-legend', role: 'group', 'aria-label': '系列の表示' });
  const axesRow = h('div', { class: 'graph-axes', 'aria-hidden': 'true' }, h('span', null, '登録者［人］'), h('span', null, '同接［人］／新規登録［人/週］'));
  const plot = h('div', { class: 'graph-plot', tabindex: '0', role: 'group', 'aria-label': '週グラフ。左右の矢印で週を選び、PageUp と PageDown で過去と新しい方へ動かします', dataset: { focusKey: `${id}-plot` } });
  const info = h('div', { class: 'graph-info', 'aria-live': 'polite' });
  const tableHost = h('div', { class: 'graph-table' });
  const el = h('div', { class: 'graph' }, interactive ? toolbar : null, legend, axesRow, plot, info, tableHost);

  function lastRow() {
    if (!model) return null;
    for (let k = model.slots.length - 1; k >= 0; k -= 1) if (model.slots[k].row) return model.slots[k];
    return null;
  }

  function selectedSlot() {
    if (!model) return null;
    if (cursor !== null) {
      const slot = model.slots.find((x) => x.weekIndex === cursor);
      if (slot && slot.row) return slot;
    }
    return lastRow();
  }

  function renderToolbar() {
    if (!interactive) return;
    const g = ctrl.graph;
    fill(toolbar,
      h('div', { class: 'ranges', role: 'group', 'aria-label': '表示の幅' },
        ui.graph.ranges.map((r) => button(RANGE_LABEL(r), () => ctrl.dispatch('graphRange', r), {
          class: r === g.range ? 'range on' : 'range', 'aria-pressed': r === g.range ? 'true' : 'false', dataset: { focusKey: `${id}-range-${r}` },
        }))),
      g.range === 'all' ? null : h('div', { class: 'nav', role: 'group', 'aria-label': '週の移動' },
        button('◀ 過去へ', () => ctrl.dispatch('graphScroll', -Math.max(1, Math.floor(model.span / 2))), { dataset: { focusKey: `${id}-back` } }),
        button('新しい方へ ▶', () => ctrl.dispatch('graphScroll', Math.max(1, Math.floor(model.span / 2))), { disabled: model.atLatest, dataset: { focusKey: `${id}-fwd` } }),
        model.atLatest ? null : button('最新へ', () => {
          cursor = null;
          ctrl.dispatch('graphLatest');
        }, { class: 'primary', dataset: { focusKey: `${id}-latest` } })),
      button(showTable ? 'グラフだけにする' : '表で見る', () => {
        showTable = !showTable;
        render();
      }, { 'aria-pressed': showTable ? 'true' : 'false', dataset: { focusKey: `${id}-table` } }));
  }

  function swatch(kind) {
    const svgEl = s('svg', { width: 28, height: 12, viewBox: '0 0 28 12', 'aria-hidden': 'true' });
    if (kind === 'S') svgEl.append(s('line', { x1: 1, y1: 6, x2: 27, y2: 6, class: 'line-s' }));
    if (kind === 'C') svgEl.append(s('line', { x1: 1, y1: 6, x2: 27, y2: 6, class: 'line-c' }), s('circle', { cx: 14, cy: 6, r: 2.5, class: 'dot-c' }));
    if (kind === 'G') svgEl.append(s('rect', { x: 8, y: 1, width: 12, height: 10, class: 'bar-g' }));
    return svgEl;
  }

  function renderLegend() {
    const items = [['S', '登録者［人］・実線・左'], ['C', '同接［人］・破線・右'], ['G', '新規登録［人/週］・棒・右']];
    fill(legend,
      items.map(([k, label]) => button([swatch(k), h('span', null, label)], () => {
        visible[k] = !visible[k];
        render();
      }, { class: `legend-item${visible[k] ? '' : ' off'}`, 'aria-pressed': visible[k] ? 'true' : 'false', dataset: { focusKey: `${id}-legend-${k}` } })),
      model && model.noStreams ? h('span', { class: 'note' }, 'この期間は配信なし') : null,
      model && model.future ? h('span', { class: 'note' }, `網かけ: 架空の将来（${formatDateJa(model.future.date)}から）`) : null);
  }

  function slotAt(clientX) {
    const rect = plot.querySelector('svg').getBoundingClientRect();
    const geo = plot.geo;
    if (!geo) return null;
    const x = clientX - rect.left;
    const i = Math.floor((x - geo.ml) / geo.slotW);
    return model.slots[Math.max(0, Math.min(model.slots.length - 1, i))];
  }

  function renderPlot() {
    const W = Math.max(220, Math.floor(plot.clientWidth || 640));
    const H = W < 480 ? 230 : 300;
    const ml = W < 360 ? 38 : 46;
    const mr = W < 360 ? 38 : 46;
    const mt = 24;
    const mb = 46;
    const plotW = W - ml - mr;
    const plotH = H - mt - mb;
    const slotW = plotW / model.span;
    const base = mt + plotH;
    const x = (i) => ml + (i + 0.5) * slotW;
    const yL = (v) => mt + plotH * (1 - v / model.left.max);
    const yR = (v) => mt + plotH * (1 - v / model.right.max);
    plot.geo = { ml, slotW };

    const svgEl = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': summaryText() });
    const defs = s('defs', null,
      s('pattern', { id: `${id}-hatch`, width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
        s('rect', { width: 6, height: 6, class: 'hatch-bg' }), s('line', { x1: 0, y1: 0, x2: 0, y2: 6, class: 'hatch-line' })),
      s('clipPath', { id: `${id}-clip` }, s('rect', { x: ml, y: 0, width: plotW, height: H })));
    svgEl.append(defs);

    // 目盛りと格子
    const grid = s('g', { class: 'grid' });
    model.left.ticks.forEach((v, k) => {
      const y = mt + plotH * (1 - k / 5);
      grid.append(s('line', { x1: ml, x2: W - mr, y1: y, y2: y, class: k === 0 ? 'axis-base' : 'grid-line' }));
      grid.append(s('text', { x: ml - 6, y: y + 4, class: 'tick tick-left', text: formatShort(v) }));
      grid.append(s('text', { x: W - mr + 6, y: y + 4, class: 'tick tick-right', text: formatShort(model.right.ticks[k]) }));
    });
    svgEl.append(grid);

    const g = s('g', { 'clip-path': `url(#${id}-clip)` });
    const layer = s('g', { class: 'layer' });
    const leftLayer = s('g', { class: 'axis-left-layer' });
    const rightLayer = s('g', { class: 'axis-right-layer' });
    layer.append(rightLayer, leftLayer);
    g.append(layer);

    // 新規登録の棒（0を基準）
    if (visible.G) {
      const bw = Math.max(1, slotW * 0.6);
      for (const b of model.series.G) {
        const y = yR(b.v);
        rightLayer.append(s('rect', { x: x(b.i) - bw / 2, y, width: bw, height: Math.max(0, base - y), class: b.partial ? 'bar-g partial' : 'bar-g', fill: b.partial ? `url(#${id}-hatch)` : null }));
      }
    }
    // 登録者の線（実線）
    if (visible.S) {
      for (const seg of model.series.S) {
        if (seg.length > 1) leftLayer.append(s('path', { d: pathOf(seg.map((p) => [x(p.i), yL(p.v)])), class: 'line-s', 'vector-effect': 'non-scaling-stroke' }));
        const lastP = seg[seg.length - 1];
        if (seg.length === 1 || lastP.partial) leftLayer.append(s('circle', { cx: x(lastP.i), cy: yL(lastP.v), r: 3, class: lastP.partial ? 'dot-s partial' : 'dot-s' }));
      }
    }
    // 同接の線（破線と点。null の週で切る）と特別配信の最高同接（ひし形）
    if (visible.C) {
      for (const seg of model.series.C) {
        if (seg.length > 1) rightLayer.append(s('path', { d: pathOf(seg.map((p) => [x(p.i), yR(p.v)])), class: 'line-c', 'vector-effect': 'non-scaling-stroke' }));
        if (slotW >= 4 || seg.length === 1) for (const p of seg) rightLayer.append(s('circle', { cx: x(p.i), cy: yR(p.v), r: 2.5, class: p.partial ? 'dot-c partial' : 'dot-c' }));
      }
      for (const p of model.series.peaks) {
        const cx = x(p.i);
        const cy = yR(p.v);
        rightLayer.append(s('path', { d: `M${cx} ${cy - 5} L${cx + 5} ${cy} L${cx} ${cy + 5} L${cx - 5} ${cy} Z`, class: 'peak' }));
      }
    }
    // 架空の将来（ERA D2）。線と棒の後ろに網かけを置く。
    if (model.future) {
      const fx = ml + model.future.i * slotW;
      const fw = Math.max(0, (model.future.endI - model.future.i) * slotW);
      g.insertBefore(s('rect', { x: fx, y: mt, width: fw, height: plotH, class: 'future-band' }), layer);
      layer.append(s('text', { x: Math.min(fx + 4, W - mr - 70), y: mt + 28, class: 'future-text', text: '架空の将来' }));
    }
    // 名義・チャンネルの終了（後ろを0で埋めない）
    if (model.endLine) {
      const ex = ml + model.endLine.i * slotW;
      layer.append(s('line', { x1: ex, x2: ex, y1: mt, y2: base, class: 'end-line' }));
      layer.append(s('text', { x: Math.min(ex + 4, W - mr - 50), y: mt + 14, class: 'end-text', text: '活動終了' }));
    }
    // 横軸の日付（週の番号で間引くので、流れても位置が跳ばない）と「途中」
    const every = Math.max(1, Math.ceil(64 / slotW));
    for (const slot of model.slots) {
      if (!slot.row) continue;
      if (slot.row.inProgress) {
        layer.append(s('text', { x: x(slot.i), y: base + 16, class: 'x-label partial-label', text: '途中' }));
        continue;
      }
      if (slot.weekIndex % every !== 0) continue;
      if (x(slot.i) < ml + 22 || x(slot.i) > W - mr - 22) continue; // 端で文字が切れる位置には書かない
      if (model.slots.some((o) => o.row && o.row.inProgress && Math.abs(o.i - slot.i) < every)) continue;
      const [yy, mm] = slot.row.startDate.split('-');
      layer.append(s('text', { x: x(slot.i), y: base + 16, class: 'x-label', text: `${yy}/${Number(mm)}` }));
    }
    // 出来事の印: 上の帯が VTuber としての出来事、下の帯が中の人としての出来事
    const laneY = { v: mt - 12, life: H - 12 };
    for (const track of ['v', 'life']) {
      for (const m of model.markers[track]) {
        const cx = x(m.i);
        const cy = laneY[track];
        // 夢の印は星形（出来事の印と形で区別する）。
        const shape = m.dream
          ? s('path', { d: `M${cx} ${cy - 6} L${cx + 2} ${cy - 2} L${cx + 6} ${cy - 1.5} L${cx + 3} ${cy + 1.5} L${cx + 4} ${cy + 6} L${cx} ${cy + 3.5} L${cx - 4} ${cy + 6} L${cx - 3} ${cy + 1.5} L${cx - 6} ${cy - 1.5} L${cx - 2} ${cy - 2} Z`, class: 'dream-mark' })
          : m.major
          ? s('rect', { x: cx - 4, y: cy - 4, width: 8, height: 8 })
          : track === 'v' ? s('path', { d: `M${cx - 5} ${cy - 4} L${cx + 5} ${cy - 4} L${cx} ${cy + 4} Z` }) : s('circle', { cx, cy, r: 4.5 });
        const mark = s('g', {
          class: `marker marker-${track}${cursor === m.weekIndex ? ' on' : ''}`,
          onclick: (event) => {
            event.stopPropagation();
            cursor = m.weekIndex;
            render();
          },
        }, s('title', { text: `${track === 'v' ? 'VTuberとしての出来事' : '中の人としての出来事'}${m.dream ? '（夢の印を含む）' : ''} ${m.count}件` }), shape,
        m.count > 1 ? s('text', { x: cx + 6, y: cy + 4, class: 'marker-count', text: String(m.count) }) : null);
        layer.append(mark);
      }
    }
    svgEl.append(g);

    // 選んだ週の縦線
    const sel = selectedSlot();
    if (sel && cursor !== null) svgEl.append(s('line', { x1: x(sel.i), x2: x(sel.i), y1: mt, y2: base, class: 'cursor-line' }));

    // ポインタを受ける面（ドラッグで過去へ、タップで週を選ぶ）
    svgEl.append(s('rect', { x: ml, y: mt, width: plotW, height: plotH, class: 'capture' }));

    fill(plot, svgEl);

    // 新しい週が確定したら、範囲を左へ流す（動き軽減なら瞬時。位置の補間は表示だけ）
    if (interactive && model.atLatest && prevLast !== null && model.lastIndex > prevLast && model.lastIndex - prevLast <= 3 && !reducedMotion()) {
      layer.style.transform = `translateX(${(model.lastIndex - prevLast) * slotW}px)`;
      layer.getBoundingClientRect();
      layer.style.transition = `transform ${ui.graph.shiftMs}ms ease-out`;
      layer.style.transform = 'translateX(0px)';
    }
    prevLast = model.lastIndex;
    // 目盛りの上端が上がったときは、前の目盛りの高さから新しい高さへ穏やかに縮める（6.2。動き軽減なら瞬時）
    if (interactive && model.atLatest && prevAxis && !reducedMotion()) {
      const grow = (el, from, to) => {
        if (!(to > from)) return;
        el.style.transformBox = 'view-box';
        el.style.transformOrigin = `0px ${base}px`;
        el.style.transform = `scale(1, ${to / from})`;
        el.getBoundingClientRect();
        el.style.transition = `transform ${ui.graph.shiftMs * 2}ms ease-out`;
        el.style.transform = 'scale(1, 1)';
      };
      grow(leftLayer, prevAxis.left, model.left.max);
      grow(rightLayer, prevAxis.right, model.right.max);
    }
    prevAxis = { left: model.left.max, right: model.right.max };
  }

  function summaryText() {
    const last = lastRow();
    if (!last) return `${label}。まだ記録した週はありません。`;
    const r = last.row;
    const c = r.averageConcurrent === null ? '配信なし' : formatPeople(r.averageConcurrent);
    return `${label}（${RANGE_LABEL(model.range)}）。最新の週: 登録者 ${formatPeople(r.subscribers)}、新規登録 ${formatPeople(r.newSubscribers)}、同接 ${c}。`;
  }

  function renderInfo() {
    const sel = selectedSlot();
    if (!sel) {
      fill(info, h('p', { class: 'empty' }, 'まだ記録した週はありません。'));
      return;
    }
    const r = sel.row;
    const period = `${formatDateJa(r.startDate)}〜${formatDateJa(r.endDate)}`;
    const marks = markersFor(r.weekIndex);
    const attribution = showAttribution ? ctrl.tryView('activity.attribution', { weekIndex: r.weekIndex }) : null;
    const pair = (label, value) => [h('dt', null, label), h('dd', null, value)];
    fill(info,
      h('h3', null, `${weekLabel(r.weekIndex)}（${period}${r.partial || r.inProgress ? '、途中' : ''}）`),
      h('dl', { class: 'pairs compact' },
        pair('登録者', formatPeople(r.subscribers)),
        pair('新規登録', formatPeople(r.newSubscribers)),
        pair('解除', formatPeople(r.unsubscribers)),
        pair('純増', formatPeople((r.newSubscribers ?? 0) - (r.unsubscribers ?? 0))),
        pair('同接', r.averageConcurrent === null ? '配信なし' : formatPeople(r.averageConcurrent)),
        r.specialPeakConcurrent !== null && r.specialPeakConcurrent !== undefined ? pair('特別配信の最高同接', formatPeople(r.specialPeakConcurrent)) : null,
        pair('動画の再生', formatInt(r.videoViews))),
      marks.length ? h('ul', { class: 'lines week-events' }, marks.map((m) => h('li', null, m.track === 'life' ? `中の人: ${m.text}` : m.text))) : null,
      ctrl.hasView('activity.attribution') ? button(showAttribution ? '新規登録の内訳を閉じる' : '新規登録の内訳（ゲーム内の推定寄与）', () => {
        showAttribution = !showAttribution;
        renderInfo();
      }, { class: 'quiet', 'aria-expanded': showAttribution ? 'true' : 'false', dataset: { focusKey: `${id}-attr` } }) : null,
      attribution ? h('div', { class: 'attribution' },
        h('p', { class: 'note' }, attribution.note ?? 'ゲーム内の推定寄与'),
        attribution.subscribers.length || attribution.otherSubscribers
          ? h('ul', { class: 'lines' },
            attribution.subscribers.map((a) => h('li', null, `${a.sourceLabel}${a.workTitle ? `（${a.workTitle}）` : ''} ${formatPeople(a.amount)}`)),
            attribution.otherSubscribers ? h('li', null, `その他 ${formatPeople(attribution.otherSubscribers)}`) : null)
          : h('p', { class: 'empty' }, 'この週の内訳はありません。')) : null);
  }

  function renderTable() {
    if (!showTable) {
      fill(tableHost);
      return;
    }
    const rows = model.slots.filter((x) => x.row).map((x) => x.row);
    fill(tableHost, h('table', null,
      h('caption', null, `週の記録（${RANGE_LABEL(model.range)}）`),
      h('thead', null, h('tr', null, ['週', '期間', '登録者', '新規登録', '解除', '同接', '特別配信の最高同接', '動画の再生'].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', null, rows.map((r) => h('tr', null,
        h('th', { scope: 'row' }, `${weekLabel(r.weekIndex)}${r.partial || r.inProgress ? '（途中）' : ''}`),
        h('td', null, `${formatDateJa(r.startDate)}〜${formatDateJa(r.endDate)}`),
        h('td', null, formatInt(r.subscribers)),
        h('td', null, formatInt(r.newSubscribers)),
        h('td', null, formatInt(r.unsubscribers)),
        h('td', null, r.averageConcurrent === null ? '配信なし' : formatInt(r.averageConcurrent)),
        h('td', null, r.specialPeakConcurrent === null || r.specialPeakConcurrent === undefined ? '—' : formatInt(r.specialPeakConcurrent)),
        h('td', null, formatInt(r.videoViews)))))));
  }

  function render() {
    model = getModel();
    if (!model) return;
    renderToolbar();
    renderLegend();
    renderPlot();
    renderInfo();
    renderTable();
  }

  // ---- ポインタ・ホイール・キー（UI D4、D10） ----
  plot.style.touchAction = 'pan-y';
  plot.addEventListener('pointerdown', (event) => {
    if (!event.target.classList || !event.target.classList.contains('capture')) return;
    drag = { x: event.clientX, moved: false, id: event.pointerId };
    try {
      plot.setPointerCapture(event.pointerId);
    } catch {
      // 捕まえられなくても続ける
    }
  });
  plot.addEventListener('pointermove', (event) => {
    if (!model || !plot.geo) return;
    if (drag && interactive) {
      const steps = Math.trunc((event.clientX - drag.x) / plot.geo.slotW);
      if (steps !== 0) {
        drag.moved = true;
        drag.x += steps * plot.geo.slotW;
        ctrl.dispatch('graphScroll', -steps);
      }
    }
  });
  plot.addEventListener('pointerup', (event) => {
    const d = drag;
    drag = null;
    if (!d || d.moved || !model) return;
    const slot = slotAt(event.clientX);
    if (slot && slot.row) {
      cursor = slot.weekIndex;
      render();
    }
  });
  plot.addEventListener('pointercancel', () => {
    drag = null;
  });
  plot.addEventListener('wheel', (event) => {
    if (!interactive || !plot.geo) return;
    const dx = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
    if (dx === 0) return;
    event.preventDefault();
    wheelAcc += dx;
    const steps = Math.trunc(wheelAcc / plot.geo.slotW);
    if (steps !== 0) {
      wheelAcc -= steps * plot.geo.slotW;
      ctrl.dispatch('graphScroll', steps);
    }
  }, { passive: false });
  plot.addEventListener('keydown', (event) => {
    if (!model) return;
    const sel = selectedSlot();
    const at = sel ? sel.weekIndex : model.endIdx;
    let handled = true;
    if (event.key === 'ArrowLeft') {
      cursor = Math.max(1, at - 1);
      if (cursor < model.startIdx && interactive) ctrl.dispatch('graphScroll', -1);
      else render();
    } else if (event.key === 'ArrowRight') {
      cursor = Math.min(model.lastIndex, at + 1);
      if (cursor > model.endIdx && interactive) ctrl.dispatch('graphScroll', 1);
      else render();
    } else if (event.key === 'PageUp' && interactive) ctrl.dispatch('graphScroll', -model.span);
    else if (event.key === 'PageDown' && interactive) ctrl.dispatch('graphScroll', model.span);
    else if (event.key === 'Home' && interactive) {
      cursor = 1;
      ctrl.dispatch('graphScroll', -model.lastIndex);
    } else if (event.key === 'End') {
      cursor = null;
      if (interactive) ctrl.dispatch('graphLatest');
      else render();
    } else handled = false;
    if (handled) event.preventDefault();
  });

  if (typeof ResizeObserver === 'function') {
    let lastW = 0;
    new ResizeObserver(() => {
      const w = Math.floor(plot.clientWidth);
      if (w !== lastW && model) {
        lastW = w;
        requestAnimationFrame(() => render()); // 大きさの通知の中で描き直さない（通知の繰り返しを避ける）
      }
    }).observe(plot);
  }

  return { el, update: render };
}
