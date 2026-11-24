// 人生の位置で比べる値（CHARACTER D9）: デビューから m か月までの最多の登録者。
// m はデビューの日から数えて満ちた月の数。週の記録の登録者 S のうち、デビューの日の m か月後より前に終わった週の最大。
// 名義が複数なら全部の名義のチャンネルの最多。画面と分布の道具が同じ関数を使う。

import { addMonths, parseIso } from '../core/calendar.js';

export const MAX_MONTHS = 180;

// デビューの日 start（YYYY-MM-DD）から日 date（YYYY-MM-DD）までに満ちた月の数（0以上）。
export function elapsedFullMonths(startIso, dateIso) {
  const start = parseIso(startIso);
  const date = parseIso(dateIso);
  if (date < start) return 0;
  let m = 0;
  while (m < 100000 && addMonths(start, m + 1) <= date) m += 1;
  return m;
}

// 週の記録の行（読取り weeks の rows。endDate は週の最後の日を含む YYYY-MM-DD、subscribers は S）を並べたもの。
function rowEnds(rows) {
  if (!Array.isArray(rows)) throw new TypeError('rows must be an array');
  return rows.map((r) => {
    if (!r || typeof r.endDate !== 'string' || !Number.isFinite(r.subscribers) || r.subscribers < 0) throw new TypeError('invalid week row');
    return { endExclusive: parseIso(r.endDate) + 1, subscribers: r.subscribers };
  });
}

// デビューの日 startIso から m か月後より前に終わった週の最多の登録者（なければ0）。
// rowsList は名義（チャンネル）ごとの行の配列の並び。
export function peakUpTo(startIso, rowsList, m) {
  if (!Number.isSafeInteger(m) || m < 0) throw new RangeError('m must be a non-negative integer');
  const until = addMonths(parseIso(startIso), m);
  let peak = 0;
  for (const rows of rowsList) {
    for (const r of rowEnds(rows)) {
      if (r.endExclusive <= until && r.subscribers > peak) peak = r.subscribers;
    }
  }
  return peak;
}

// 1〜maxMonths の各 m の最多の登録者（分布の道具が使う）。添字 i が m = i + 1。
export function monthlyPeaks(startIso, rowsList, maxMonths = MAX_MONTHS) {
  const start = parseIso(startIso);
  const bounds = [];
  for (let m = 1; m <= maxMonths; m += 1) bounds.push(addMonths(start, m));
  const ends = rowsList.flatMap((rows) => rowEnds(rows)).sort((a, b) => a.endExclusive - b.endExclusive || a.subscribers - b.subscribers);
  const peaks = [];
  let peak = 0;
  let j = 0;
  for (const until of bounds) {
    while (j < ends.length && ends[j].endExclusive <= until) {
      if (ends[j].subscribers > peak) peak = ends[j].subscribers;
      j += 1;
    }
    peaks.push(peak);
  }
  return peaks;
}

// 画面の値: { months, value }。months は今の日までに満ちた月の数（上限 maxMonths）、value はその月までの最多。
export function lifeValue({ startDate, date, rowsList, maxMonths = MAX_MONTHS }) {
  const months = Math.min(maxMonths, elapsedFullMonths(startDate, date));
  return { months, value: peakUpTo(startDate, rowsList, months) };
}
