// 有料の音声作品の販売本数（DREAM D13、仕様5.5、29.3）。再生とは別の値で、作品ごとに実数の累計から整数の本数を出す。
// 公開からの日数 a の日の期待本数は sb × (e^(−a/sales.decayDays) + sales.tailRatio)。期間の和は閉じた式で求める
// （日で切るので、期間の分け方に依存しない）。売上は月の集計 month.sales.voice に足し、月末に記入する（money.js）。

import { geomSum } from './common.js';
import { themeLabel } from './formats.js';

// 期間 [from, to) の販売。今のチャンネルの作品だけを数える（前の名義の作品は再生と同じく計算しない。ERA D8）。
export function runSales(ctx, a, from, to) {
  const S = ctx.params.sales;
  for (const w of a.works) {
    if (!w.sale || w.ch !== a.channelId || w.pub >= to) continue;
    const s = Math.max(from, w.pub);
    const m = to - s;
    const expected = w.sale.sb * (geomSum(s - w.pub, m, S.decayDays) + S.tailRatio * m);
    const before = w.sale.sold;
    w.sale.sx += expected;
    const total = Math.floor(w.sale.sx);
    if (total <= before) continue;
    // 最初に売れた有料の音声作品（このチャンネルで）の節目。公開の出来事で、代表の発言を付ける（ACTIVITY D11）。
    const first = before === 0 && !a.works.some((x) => x !== w && x.ch === w.ch && x.sale && x.sale.sold > 0);
    w.sale.sold = total;
    a.month.sales.voice += (total - before) * S.priceYen;
    if (first) {
      ctx.events.record({
        category: 'milestone', track: 'v', textKey: 'activity.sales.first', visibility: 'public',
        args: { kind: w.kind, theme: w.theme, themeLabel: themeLabel(ctx.params, w.kind, w.theme), no: w.no }, targetIds: [w.id], date: to - 1, line: true,
      });
    }
  }
}

// 今のチャンネルの販売本数の合計。
export function soldTotal(a, channelId = a.channelId) {
  let n = 0;
  for (const w of a.works) if (w.sale && w.ch === channelId) n += w.sale.sold;
  return n;
}
