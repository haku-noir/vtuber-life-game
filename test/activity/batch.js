// 活動の一括試行（ACTIVITY D16。仕様20.3、20.5）。合否には使わない調整の記録。
// node --test は test/ の下の js を全部読むので、環境変数 VTL_BATCH=1 のときだけ試験を登録する。
//   VTL_BATCH=1 node --test test/activity/batch.js        （形式ごとに VTL_BATCH_N 周、既定 20）

import test from 'node:test';
import { answerKeyed, runToEnd } from '../helpers/game.js';
import { activityEntries, activityGame } from './support.js';

const FORMATS = ['video', 'shorts', 'music', 'stream', 'mixed'];

function quantiles(values) {
  const v = values.slice().sort((x, y) => x - y);
  const at = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))];
  return { p10: at(0.1), p50: at(0.5), p90: at(0.9), max: v[v.length - 1] };
}

function oneLife(format, seed) {
  const setup = { seed, format, distance: seed % 2 === 0 ? 'balanced' : 'hobby', voiceTraining: seed % 3 === 0 };
  const life = { hoursPerDay: 2 + (seed % 7), incomeYen: 180000, livingYen: 120000 };
  const t0 = performance.now();
  const game = activityGame({ setup, life, options: { strict: false } });
  const r = runToEnd(game, answerKeyed(seed));
  const ms = performance.now() - t0;
  const s = game.state;
  const streamed = s.weeks.filter((w) => w.averageConcurrent !== null);
  const lastC = streamed.slice(-52);
  let receipts = 0;
  let costs = 0;
  for (const e of activityEntries(s)) {
    if (e.kind === 'receipt') receipts += e.amountYen;
    if (e.kind === 'activityCost') costs += e.paidYen;
  }
  return {
    ms,
    subscribers: s.channels[0].subscribers,
    views: s.weeks.reduce((x, w) => x + w.videoViews, 0),
    concurrent: lastC.length ? lastC.reduce((x, w) => x + w.averageConcurrent, 0) / lastC.length : 0,
    streamedWeeks: streamed.length,
    receipts,
    profit: receipts - costs,
    works: s.areas.activity.works.length,
    choices: r.choices,
    sizeKB: JSON.stringify(s).length / 1024,
    endFormat: `${s.personas[0].format}/${s.personas[0].liveMode}`,
  };
}

if (process.env.VTL_BATCH === '1') {
  test('activity: 一括試行（形式ごとの最後の登録者・同接・再生・受取の分布と1周の時間）', () => {
    const n = Number(process.env.VTL_BATCH_N ?? 20);
    const lines = [];
    const all = [];
    for (const format of FORMATS) {
      const rows = [];
      for (let seed = 1; seed <= n; seed += 1) rows.push(oneLife(format, seed));
      all.push(...rows);
      const q = (k) => quantiles(rows.map((r) => r[k]));
      const fmt = (o, d = 0) => `p10 ${o.p10.toFixed(d)} / p50 ${o.p50.toFixed(d)} / p90 ${o.p90.toFixed(d)} / max ${o.max.toFixed(d)}`;
      lines.push(`[${format}] ${n} lives`);
      lines.push(`  subscribers ${fmt(q('subscribers'))}`);
      lines.push(`  views       ${fmt(q('views'))}`);
      lines.push(`  concurrent (last 52 streamed weeks) ${fmt(q('concurrent'), 1)}; lives with streams ${rows.filter((r) => r.streamedWeeks > 0).length}`);
      lines.push(`  receipts    ${fmt(q('receipts'))} yen; profit ${fmt(q('profit'))} yen`);
      lines.push(`  works       ${fmt(q('works'))}; activity choices per life ${fmt(q('choices'), 1)}`);
      lines.push(`  ms per life ${fmt(q('ms'))}; state KB ${fmt(q('sizeKB'))}`);
      const ends = {};
      for (const r of rows) ends[r.endFormat] = (ends[r.endFormat] ?? 0) + 1;
      lines.push(`  end format/liveMode ${JSON.stringify(ends)}`);
    }
    const ms = quantiles(all.map((r) => r.ms));
    lines.push(`[all] ${all.length} lives, ms per life p50 ${ms.p50.toFixed(0)} p90 ${ms.p90.toFixed(0)} max ${ms.max.toFixed(0)}`);
    console.log(lines.join('\n'));
  });
}
