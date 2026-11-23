// 結果の振り返りの節「夢と到達」（DREAM D16、15.6）。夢がなければ夢の行を出さず、空欄の警告をしない（AT41）。
// 最終の活動終了の後に ACTIVE のまま残った夢は「活動の区切りの時点では届かなかった」、観察の上限・終了では「引き続き目指している」（D3）。

import { sliceOf } from './common.js';
import { defOf } from './defs.js';
import { achievementText } from './text.js';

export function dreamsSection(ctx) {
  const state = ctx.state;
  const d = sliceOf(state);
  const blocks = [];
  if (d.dreams.length > 0) {
    const rows = [];
    let seq = 0;
    const push = (date, textKey, args) => rows.push({ date, textKey, args, seq: seq++ });
    const first = d.dreams[0];
    if (first.origin === 'initial') push(first.setDay, 'dream.summary.initial', { title: defOf(ctx.params, first.definitionId).label });
    else push(state.run.startDate, 'dream.summary.startedWithout', {});
    for (const m of d.dreams) {
      const title = defOf(ctx.params, m.definitionId).label;
      for (const h of m.history) {
        if (h.reason === 'initial') continue;
        push(h.day, 'dream.summary.dreamRow', { title, reason: h.reason });
      }
    }
    const cur = d.currentId === null ? null : d.dreams.find((m) => m.id === d.currentId);
    const end = state.run.end;
    if (cur && cur.status === 'ACTIVE' && end) {
      const title = defOf(ctx.params, cur.definitionId).label;
      push(end.date, end.reason === 'final_end' ? 'dream.summary.endFinal' : 'dream.summary.endOngoing', { title });
    }
    rows.sort((a, b) => a.date - b.date || a.seq - b.seq);
    blocks.push({ type: 'rows', rows: rows.map(({ date, textKey, args }) => ({ date, textKey, args })) });
  }
  if (d.achievements.length > 0) {
    blocks.push({ type: 'text', textKey: 'dream.summary.achievementsTitle', args: {} });
    blocks.push({
      type: 'rows',
      rows: d.achievements.map((a) => ({ date: a.date, textKey: 'dream.summary.achievement', args: { text: achievementText(a) } })),
    });
  }
  if (blocks.length === 0) blocks.push({ type: 'text', textKey: 'dream.summary.none', args: {} });
  return { titleKey: 'dream.summary.dreams', args: {}, blocks };
}
