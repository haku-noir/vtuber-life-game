// 通しの一括測定（核の統合。ARCHITECTURE D12）。合否には使わない測定の記録。
// node --test は test/ の下の js を全部読むので、環境変数 VTL_BATCH=1 のときだけ試験を登録する。
//   VTL_BATCH=1 node --test --test-reporter=spec test/integration/batch.js   （VTL_BATCH_N 周、既定 100）

import test from 'node:test';
import { sizeAt } from '../../src/era/common.js';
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

  // 年代の測定（ERA D16 の (3)）: 重大選択の選択ごとの数、所属の出来事の重大選択の数、名義の交代、開始年ごとの所属・モデル・形式。
  test('年代: 選択ごとの重大選択の数、名義の交代、開始年ごとの所属・3D・形式の分布（answerKeyed）', (t) => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const byChoice = {};
    const origins = {};
    const byYear = {};
    let eraChoices = 0;
    for (let seed = 1; seed <= n; seed += 1) {
      const s = runLife(seed, 'keyed').game.state;
      for (const d of s.decisions) {
        if (d.status !== 'answered') continue;
        (byChoice[d.choiceId] ??= { count: 0, lives: new Set() }).count += 1;
        byChoice[d.choiceId].lives.add(seed);
        if (d.choiceId.startsWith('era.')) eraChoices += 1;
      }
      for (const p of s.personas.slice(1)) origins[p.origin] = (origins[p.origin] ?? 0) + 1;
      const w = s.setup.world;
      const aff = w.initial.affiliation;
      const agency = aff ? w.agencies.find((a) => a.id === aff.agencyId) : null;
      const size = agency ? sizeAt(agency, s.setup.person.startDate) : null;
      const y = (byYear[w.startYear] ??= { lives: 0, affiliation: {}, model: {}, format: {} });
      y.lives += 1;
      const key = size ? `${size}/${aff.contract}` : 'individual';
      y.affiliation[key] = (y.affiliation[key] ?? 0) + 1;
      y.model[w.avatar.mode] = (y.model[w.avatar.mode] ?? 0) + 1;
      const format = s.setup.runSetup.persona.format;
      y.format[format] = (y.format[format] ?? 0) + 1;
    }
    const per = (x) => (x / n).toFixed(2);
    t.diagnostic(`lives ${n}; major choices by choice id (per life, lives where it came at least once):`);
    for (const [id, v] of Object.entries(byChoice).sort((a, b) => b[1].count - a[1].count)) {
      t.diagnostic(`  ${id}: ${per(v.count)} (${v.lives.size} lives)`);
    }
    t.diagnostic(`era choices per life: ${per(eraChoices)}`);
    t.diagnostic(`persona changes: ${JSON.stringify(origins)}`);
    for (const [year, y] of Object.entries(byYear).sort()) {
      t.diagnostic(`  ${year} (${y.lives}): affiliation ${JSON.stringify(y.affiliation)} model ${JSON.stringify(y.model)} format ${JSON.stringify(y.format)}`);
    }
  });
}
