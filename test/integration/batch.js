// 通しの一括測定（核の統合。ARCHITECTURE D12）。合否には使わない測定の記録。
// node --test は test/ の下の js を全部読むので、環境変数 VTL_BATCH=1 のときだけ試験を登録する。
//   VTL_BATCH=1 node --test --test-reporter=spec test/integration/batch.js   （VTL_BATCH_N 周、既定 100）

import test from 'node:test';
import { majorChoices, runLife } from './support.js';

function quantiles(values) {
  const v = values.slice().sort((x, y) => x - y);
  const at = (p) => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1) + 0.5))];
  return { min: v[0], p50: at(0.5), p90: at(0.9), max: v[v.length - 1] };
}

if (process.env.VTL_BATCH === '1') {
  test('核の統合: 実際の領域の人生の時間・保存の大きさ・一周の重大選択の数（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const rows = [];
    for (let seed = 1; seed <= n; seed += 1) {
      const life = runLife(seed, 'keyed');
      const s = life.game.state;
      rows.push({
        ms: life.runMs,
        saveMs: life.saveMs,
        mb: life.saveBytes / 1e6,
        choices: majorChoices(s),
        format: s.setup.runSetup.persona.format,
        end: s.run.end.reason,
      });
    }
    const fmt = (q, d = 0) => `min ${q.min.toFixed(d)} / p50 ${q.p50.toFixed(d)} / p90 ${q.p90.toFixed(d)} / max ${q.max.toFixed(d)}`;
    t.diagnostic(`lives ${n}`);
    t.diagnostic(`run ms: ${fmt(quantiles(rows.map((r) => r.ms)))}`);
    t.diagnostic(`save ms: ${fmt(quantiles(rows.map((r) => r.saveMs)))}`);
    t.diagnostic(`save MB: ${fmt(quantiles(rows.map((r) => r.mb)), 2)}`);
    const choices = rows.map((r) => r.choices);
    t.diagnostic(`major choices per life: mean ${(choices.reduce((a, b) => a + b, 0) / n).toFixed(2)}, ${fmt(quantiles(choices))}`);
    const byFormat = {};
    for (const r of rows) (byFormat[r.format] ??= []).push(r.choices);
    for (const [format, list] of Object.entries(byFormat)) t.diagnostic(`  ${format}: ${list.length} lives, mean ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(2)}`);
    const ends = {};
    for (const r of rows) ends[r.end] = (ends[r.end] ?? 0) + 1;
    t.diagnostic(`ends: ${JSON.stringify(ends)}`);
  });
}
