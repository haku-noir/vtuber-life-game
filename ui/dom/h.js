// 描画の小さな道具（UI D14）。要素を組み立てる。
// 文の置き換え（見せたいキャラの語の言い換え。EXPRESSION D13）は setTextFilter で入れ、要素の文と子の文の全部に効く。

let textFilter = null;

export function setTextFilter(fn) {
  textFilter = typeof fn === 'function' ? fn : null;
}

export function shown(text) {
  return textFilter ? textFilter(text) : text;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === '') continue;
    el.append(c instanceof Node ? c : document.createTextNode(shown(String(c))));
  }
  return el;
}

// h('button', { class: 'x', onclick: f, 'aria-label': '…' }, '文字', 子要素…)
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = shown(String(v));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = Boolean(v);
    else if (k === 'disabled') el.disabled = Boolean(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  return append(el, children);
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// 中身を入れ替える（null・undefined・false・空の文字は飛ばす）。
export function fill(el, ...children) {
  return append(clear(el), children);
}

export function button(label, onclick, props = {}) {
  return h('button', { type: 'button', ...props, onclick }, label);
}

// 領域の読取りが返した文の組を、形に合わせて出す（文、文の列、{ label, value } の列、入れ子）。
export function textBlock(value, depth = 0) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' || typeof value === 'number') return h('p', null, String(value));
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    if (value.every((x) => typeof x === 'string' || typeof x === 'number')) return h('ul', { class: 'lines' }, value.map((x) => h('li', null, String(x))));
    if (value.every((x) => x && typeof x === 'object' && 'label' in x && ('value' in x || 'text' in x))) {
      return h('dl', { class: 'pairs' }, value.map((x) => {
        const v = 'text' in x ? x.text : x.value;
        return [h('dt', null, String(x.label)), h('dd', null, v === null || v === undefined ? '—' : String(v))];
      }));
    }
    return h('div', null, value.map((x) => textBlock(x, depth + 1)));
  }
  if (typeof value === 'object' && depth < 4) {
    const parts = [];
    if (typeof value.title === 'string') parts.push(h(depth === 0 ? 'h2' : 'h3', null, value.title));
    for (const [k, v] of Object.entries(value)) {
      if (k === 'title' || k === 'id') continue;
      parts.push(textBlock(v, depth + 1));
    }
    return h('div', { class: 'block' }, parts);
  }
  return null;
}
