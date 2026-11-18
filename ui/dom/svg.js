// SVG の要素を作る道具。名前空間は HTML の解析から受け取る（名前空間の文字列を書かない）。

let ns = null;

function svgNamespace() {
  if (!ns) {
    const t = document.createElement('template');
    t.innerHTML = '<svg></svg>';
    ns = t.content.firstChild.namespaceURI;
  }
  return ns;
}

export function s(tag, attrs, ...children) {
  const el = document.createElementNS(svgNamespace(), tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, String(v));
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function pathOf(points) {
  return points.map(([x, y], k) => `${k === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
}

// 動きを減らすか（設定と端末の設定）。
export function reducedMotion() {
  const m = document.documentElement.dataset.motion;
  if (m === 'reduce') return true;
  if (m === 'full') return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
