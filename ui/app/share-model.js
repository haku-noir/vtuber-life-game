// 結果の共有の文（CONTENT D8、UI D18）。結果の状態のゲームの読取りの写し（compare-model の readLife）と、
// 結果の振り返り・後日談・たねコードから、写す・ファイルに保存するための短い文を作る。DOM を使わない。
// 画像・通信・アカウントを使わない（AT18（一部））。自由入力の名前は確認していない名前として添える（24章）。

import { formatInt, formatPeople, formatYmJa } from './format.js';

export const SHARE_TITLE = 'VTuberの一生';
export const SHARE_FOOTER = 'ゲームの中の架空の人生です';
export const FREE_NAME_NOTE = '（利用者が入力した名前。確認していません）';

const length = (text) => [...text].length;

function cut(text, max) {
  if (max <= 1) return '';
  return length(text) <= max ? text : `${[...text].slice(0, max - 1).join('')}…`;
}

// 名義ごとの行: 名前（自由入力なら注記）と区間（デビューの月から、終えた月か観察の最後の月まで）。
function personaLine(p, lastDate, freeNames) {
  const name = freeNames.includes(p.label) ? `${p.label}${FREE_NAME_NOTE}` : p.label;
  if (!p.debutDate) return `${name}（デビュー前）`;
  return `${name}（${formatYmJa(p.debutDate)}〜${formatYmJa(p.endedDate ?? lastDate)}）`;
}

// いちばん多かった登録者（名義のチャンネルの週の記録の最大。名義どうしを合算しない）。
function maxSubscribers(channels) {
  let max = null;
  for (const c of channels) for (const r of c.rows ?? []) if (typeof r.subscribers === 'number' && (max === null || r.subscribers > max)) max = r.subscribers;
  return max;
}

// 再生の多い作品（名義をまたいで再生の多い順、同じ再生なら公開の早い順）。
function topWorks(channels, n) {
  const all = channels.flatMap((c) => c.topWorks ?? []);
  all.sort((a, b) => b.views - a.views || String(a.publishDate).localeCompare(String(b.publishDate)));
  return all.slice(0, n);
}

// 結果の節「仲間との関係」の行の数（節がなければ null）。
export function peerCount(summary) {
  const sec = summary && Array.isArray(summary.sections) ? summary.sections.find((s) => s.id === 'activity.peers') : null;
  if (!sec) return null;
  return sec.blocks.filter((b) => b.type === 'rows').reduce((n, b) => n + b.rows.length, 0);
}

// 共有の文。life は readLife の写し、seedCode は { code, notice } か null、freeNames は利用者が入力した名前の一覧。
// 長さは maxChars（文字数）まで。収まらなければ、後日談の文を短くし、それでも収まらなければ作品の行を減らす。
export function buildShareText({ life, summary, epilogue, seedCode = null, freeNames = [], maxChars, works = 3 }) {
  const head = [SHARE_TITLE, ...life.personas.map((p) => personaLine(life.channels.find((c) => c.personaId === p.id) ?? p, life.lastDate, freeNames))];
  const premise = life.premise && Array.isArray(life.premise.rows) && life.premise.rows.length ? life.premise.rows[0].value : `${life.startYear}年`;
  const info = [`開始: ${premise}`];
  const subs = maxSubscribers(life.channels);
  if (subs !== null) info.push(`いちばん多かった登録者: ${formatPeople(subs)}`);
  let workLines = topWorks(life.channels, works).map((w) => `・${w.title}（${formatInt(w.views)}回）`);
  const peers = peerCount(summary);
  const peerLine = peers === null ? [] : [`繰り返し一緒に活動した仲間: ${peers}人`];
  const card = epilogue && Array.isArray(epilogue.cards) ? epilogue.cards.find((c) => c.text) : null;
  const cardLabel = epilogue && epilogue.kind === 'afterword' ? '後日談' : '観察の終わりの時点';
  const seed = seedCode && typeof seedCode.code === 'string' ? [`たねコード: ${seedCode.code}`, ...(seedCode.notice ? [seedCode.notice] : [])] : [];
  const tail = [...seed, SHARE_FOOTER];
  // 文がすでに「観察の終わりの時点で」などと始まるときは、見出しを重ねない。
  const cardLine = (cardText) => (cardText.startsWith(cardLabel) ? cardText : `${cardLabel}: ${cardText}`);
  const join = (cardText) => [...head, ...info, ...(workLines.length ? ['再生の多い作品:', ...workLines] : []), ...peerLine, ...(cardText ? [cardLine(cardText)] : []), ...tail].join('\n');
  let text = join(card ? card.text : null);
  while (length(text) > maxChars) {
    if (card) {
      const over = length(text) - maxChars;
      const room = length(card.text) - over;
      if (room >= 20) return join(cut(card.text, room));
    }
    if (workLines.length === 0) break;
    workLines = workLines.slice(0, -1);
    text = join(card ? card.text : null);
  }
  return length(text) <= maxChars ? text : cut(text, maxChars);
}

// 保存するファイルの名前（vtuber-life-<V名>-share.txt。名前に使える文字だけを残す）。
export function shareFileName(label) {
  const safe = String(label ?? 'life').replace(/[^A-Za-z0-9_-]/g, '') || 'life';
  return `vtuber-life-${safe}-share.txt`;
}
