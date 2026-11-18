// 生活の一括試行（LIFE「実装と確認」の選択の回数の測定）。合否には使わない調整の記録。
// node --test は test/ の下の js を全部読むので、環境変数 VTL_BATCH=1 のときだけ試験を登録する。
//   VTL_BATCH=1 node --test test/life/batch.js        （実際の人物・活動・生活で VTL_BATCH_N 周、既定 100）

import test from 'node:test';
import { startRun } from '../../src/core/engine.js';
import { quickStartWith } from '../../src/core/setup.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { AREAS } from '../../src/areas.js';
import { answerKeyed, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';

export function realLife(seed, params = loadParamFiles(), answer = answerKeyed(seed)) {
  const setup = quickStartWith({ params, seeds: seedsFromMaster(seed), areas: AREAS });
  const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
  const r = runToEnd(game, answer);
  return { game, setup, ...r };
}

export function summarize(game) {
  const s = game.state;
  const answered = s.decisions.filter((d) => d.status === 'answered');
  const byChoice = {};
  for (const d of answered) byChoice[d.choiceId] = (byChoice[d.choiceId] ?? 0) + 1;
  const life = answered.filter((d) => d.choiceId.startsWith('life.')).length;
  let shortfallMonths = 0;
  for (const m of Object.values(s.ledger.months)) if (m.shortfalls.some((x) => x.area === 'life')) shortfallMonths += 1;
  return {
    total: answered.length,
    life,
    byChoice,
    shortfallMonths,
    lifeEvents: s.events.filter((e) => e.track === 'life').length,
    hints: s.events.filter((e) => e.defId === 'life.rel.hint').length,
    children: s.areas.life.household.children.filter((c) => c.birthDay >= s.run.startDate).length,
    breakup: s.areas.life.people.some((x) => x.kind === 'partner' && x.state === 'ended'),
    epilogueChars: game.view('epilogue') ? game.view('epilogue').cards.reduce((n, c) => n + c.text.length, 0) : 0,
    epilogueKind: game.view('epilogue') ? game.view('epilogue').kind : null,
    end: s.run.end.reason,
    profile: s.setup.person.work.profile,
    region: s.setup.person.life.region,
    releases: s.releases.filter((r) => r.status === 'published').length,
  };
}

if (process.env.VTL_BATCH === '1') {
  test('life: 一括試行（実際の人物・活動・生活で、選択の回数と暮らしの出来事）', () => {
    const n = Number(process.env.VTL_BATCH_N ?? 100);
    const params = loadParamFiles();
    const rows = [];
    const t0 = performance.now();
    for (let seed = 1; seed <= n; seed += 1) rows.push(summarize(realLife(seed, params).game));
    const ms = performance.now() - t0;
    const avg = (f) => rows.reduce((a, r) => a + f(r), 0) / rows.length;
    const max = (f) => Math.max(...rows.map(f));
    const choiceIds = [...new Set(rows.flatMap((r) => Object.keys(r.byChoice)))].sort();
    const lines = [
      `${n} lives, ${(ms / n).toFixed(0)} ms/life`,
      `major choices per life: all ${avg((r) => r.total).toFixed(2)} (max ${max((r) => r.total)}), life ${avg((r) => r.life).toFixed(2)} (max ${max((r) => r.life)})`,
      `life events per life ${avg((r) => r.lifeEvents).toFixed(1)}; shortfall months per life ${avg((r) => r.shortfallMonths).toFixed(1)}; lives with shortfall ${rows.filter((r) => r.shortfallMonths > 0).length}`,
      `EV94 hints per life ${avg((r) => r.hints).toFixed(2)} (lives with hints ${rows.filter((r) => r.hints > 0).length}); EV95 in ${rows.filter((r) => r.byChoice['life.rel.crisis']).length} lives; breakups ${rows.filter((r) => r.breakup).length}; children born per life ${avg((r) => r.children).toFixed(2)}`,
      `epilogue chars: afterword ${JSON.stringify(rows.filter((r) => r.epilogueKind === 'afterword').map((r) => r.epilogueChars))}, snapshot max ${Math.max(0, ...rows.filter((r) => r.epilogueKind === 'snapshot').map((r) => r.epilogueChars))}`,
      `published works per life ${avg((r) => r.releases).toFixed(1)}; ends: ${JSON.stringify(rows.reduce((a, r) => ({ ...a, [r.end]: (a[r.end] ?? 0) + 1 }), {}))}`,
      ...choiceIds.map((id) => `  ${id}: ${avg((r) => r.byChoice[id] ?? 0).toFixed(2)} per life, in ${rows.filter((r) => r.byChoice[id]).length} lives`),
    ];
    const byProfile = {};
    for (const r of rows) {
      const b = byProfile[r.profile] ?? { n: 0, short: 0, works: 0 };
      b.n += 1; b.short += r.shortfallMonths; b.works += r.releases;
      byProfile[r.profile] = b;
    }
    for (const [k, b] of Object.entries(byProfile)) lines.push(`  profile ${k}: ${b.n} lives, shortfall months ${(b.short / b.n).toFixed(1)}, works ${(b.works / b.n).toFixed(1)}`);
    console.log(lines.join('\n'));
  });
}
