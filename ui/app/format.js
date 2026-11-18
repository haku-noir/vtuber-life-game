// 数と日付の書き方（UI D4、D7）。画面の論理なので DOM と時計を使わない。

function groupDigits(n) {
  const s = String(Math.abs(Math.trunc(n)));
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    if (i > 0 && (s.length - i) % 3 === 0) out += ',';
    out += s[i];
  }
  return (n < 0 ? '-' : '') + out;
}

// 全桁（例 12,345）。数でなければ「—」。
export function formatInt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  return groupDigits(Math.round(n));
}

function oneDecimal(x) {
  const r = Math.round(x * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

// 短い書き方（目盛り用。例 5,000、1.2万、12万、1.2億）。
export function formatShort(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e8) return `${sign}${oneDecimal(a / 1e8)}億`;
  if (a >= 1e4) return a >= 1e5 ? `${sign}${groupDigits(Math.round(a / 1e4))}万` : `${sign}${oneDecimal(a / 1e4)}万`;
  return formatInt(n);
}

export const formatPeople = (n) => (typeof n === 'number' && Number.isFinite(n) ? `${formatInt(n)}人` : '—');
export const formatYen = (n) => (typeof n === 'number' && Number.isFinite(n) ? `${formatInt(n)}円` : '—');

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM = /^(\d{4})-(\d{2})$/;

// 2019-04-03 → 2019年4月3日
export function formatDateJa(iso) {
  const m = ISO.exec(iso ?? '');
  return m ? `${Number(m[1])}年${Number(m[2])}月${Number(m[3])}日` : '';
}

// 2019-04 または 2019-04-03 → 2019年4月
export function formatYmJa(value) {
  const m = YM.exec(value ?? '') ?? ISO.exec(value ?? '');
  return m ? `${Number(m[1])}年${Number(m[2])}月` : '';
}

// 2019-04-03 → 4/3
export function formatMonthDay(iso) {
  const m = ISO.exec(iso ?? '');
  return m ? `${Number(m[2])}/${Number(m[3])}` : '';
}

// 経過の月の番号（デビューの月を1とする）→「デビューの月」「デビューから1年3か月」
export function formatElapsed(monthIndex) {
  if (!Number.isInteger(monthIndex) || monthIndex < 1) return '';
  const months = monthIndex - 1;
  if (months === 0) return 'デビューの月';
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `デビューから${m}か月`;
  return m === 0 ? `デビューから${y}年` : `デビューから${y}年${m}か月`;
}

// 書き出すファイルの名前。名前に使える文字だけを残す。
export function exportFileName(label, date) {
  const safe = String(label ?? 'life').replace(/[^A-Za-z0-9_-]/g, '') || 'life';
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  return `vtuber-life-${safe}-${stamp}.json`;
}
