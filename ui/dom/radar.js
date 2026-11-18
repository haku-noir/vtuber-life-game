// 能力レーダーの描画（UI D5。8.1、AT32）。8軸を仕様の順に固定し、0〜100を20刻みで描き、
// 今を実線と塗り、デビュー時を破線で重ねる。値を変える操作は置かない。数と説明は折り畳みで開く。

import { h, fill } from './h.js';
import { s } from './svg.js';
import { buildRadarModel } from '../app/radar-model.js';

// 「ダンス・身体表現」のような長い名前は「・」の後で2行にする（狭い画面でも文字を小さくしない）。
function labelLines(label) {
  const k = label.indexOf('・');
  return k > 0 && label.length > 4 ? [label.slice(0, k + 1), label.slice(k + 1)] : [label];
}

// skills: 核の skills の読取り { current, debut }。notes: 活動の activity.skillNotes（なければ null）。
export function createRadar({ skills, notes = null, debutOnly = false, ui }) {
  const figure = h('figure', { class: 'radar' });
  const details = h('details', { class: 'fold radar-details' });

  function render() {
    const fontPx = parseFloat(getComputedStyle(document.body).fontSize) || 16;
    const avail = Math.max(260, Math.min(figure.clientWidth || 320, 440));
    const labelRoom = fontPx * 4.6;
    const r = Math.max(60, Math.min(150, avail / 2 - labelRoom));
    const W = Math.round(2 * (r + labelRoom));
    const H = Math.round(2 * (r + fontPx * 3.2));
    const cx = W / 2;
    const cy = H / 2;
    const model = buildRadarModel({ current: debutOnly ? null : skills.current, debut: skills.debut, max: ui.radar.max, step: ui.radar.step });
    const pts = (list) => list.map(([x, y]) => `${(cx + x * r).toFixed(1)},${(cy + y * r).toFixed(1)}`).join(' ');

    const label = debutOnly
      ? 'デビューのときの能力のレーダー。8軸、0から100。'
      : '能力のレーダー。8軸、0から100。実線と塗りが今、破線がデビューのとき。';
    const svgEl = s('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
    for (const ring of model.rings) svgEl.append(s('polygon', { points: pts(ring.points), class: ring.value === model.max ? 'ring outer' : 'ring' }));
    for (const a of model.axes) svgEl.append(s('line', { x1: cx, y1: cy, x2: cx + a.x * r, y2: cy + a.y * r, class: 'spoke' }));
    if (model.debut) svgEl.append(s('polygon', { points: pts(model.debut), class: debutOnly ? 'shape-now' : 'shape-debut' }));
    if (model.current) svgEl.append(s('polygon', { points: pts(model.current), class: 'shape-now' }));
    for (const a of model.axes) {
      const lx = cx + a.x * (r + fontPx * 0.6);
      const ly = cy + a.y * (r + fontPx * 0.6);
      const anchor = Math.abs(a.x) < 0.2 ? 'middle' : a.x > 0 ? 'start' : 'end';
      const lines = labelLines(a.label);
      const top = a.y < -0.2 ? ly - (lines.length - 1) * fontPx * 1.1 - 2 : a.y > 0.2 ? ly + fontPx * 0.9 : ly + fontPx * 0.35 - (lines.length - 1) * fontPx * 0.55;
      svgEl.append(s('text', { x: lx, y: top, 'text-anchor': anchor, class: 'radar-label' },
        lines.map((line, k) => s('tspan', { x: lx, dy: k === 0 ? 0 : fontPx * 1.1, text: line }))));
    }

    const byAxis = new Map(((notes && notes.axes) || []).map((n) => [n.axis, n]));
    fill(details,
      h('summary', null, '数と説明を見る'),
      h('table', { class: 'radar-table' },
        h('thead', null, h('tr', null, ['軸', debutOnly ? 'はじめ' : '今', debutOnly ? null : 'デビューのとき', notes ? '主に反映する経験' : null, notes ? 'この人生で積んだ時間' : null].filter(Boolean).map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', null, model.axes.map((a) => {
          const n = byAxis.get(a.id);
          return h('tr', null,
            h('th', { scope: 'row' }, a.label),
            h('td', null, String(debutOnly ? a.debut : a.current)),
            debutOnly ? null : h('td', null, String(a.debut)),
            notes ? h('td', null, n ? n.note : '') : null,
            notes ? h('td', null, n ? `${n.hours}時間` : '') : null);
        }))),
      h('p', { class: 'note' }, 'ゲームの中の技術の水準です。面積や合計に意味はありません。'));

    fill(figure,
      svgEl,
      h('figcaption', { class: 'note' }, debutOnly ? 'はじめの能力（0〜100）' : '実線と塗りが今、破線がデビューのとき（0〜100）'),
      details);
  }

  // 図をタップすると数と説明を開く（8.1「タップで丸めた整数と説明」）。
  figure.addEventListener('click', (event) => {
    if (event.target.closest('details')) return;
    details.open = !details.open;
  });

  const el = h('div', { class: 'radar-host' }, figure);
  if (typeof ResizeObserver === 'function') {
    let lastW = 0;
    new ResizeObserver(() => {
      const w = Math.floor(figure.clientWidth);
      if (w !== lastW) {
        lastW = w;
        requestAnimationFrame(() => {
          const open = details.open;
          render();
          details.open = open;
        });
      }
    }).observe(figure);
  }
  return {
    el,
    update(next) {
      if (next) {
        skills = next.skills ?? skills;
        notes = next.notes ?? notes;
      }
      const open = details.open;
      render();
      details.open = open;
    },
  };
}
