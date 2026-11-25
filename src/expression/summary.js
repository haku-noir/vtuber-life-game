// 結果の振り返りの節「キャラと印象の歩み」（EXPRESSION D12。公開表現の番号80）。
// 名義ごとに、始めの見せ方、見直し（おまかせなら添える）、呼び名、馴染んだ・負担に気づいた年月、
// 公開の表現の数（演出と自然な反応に分けて）と非公開の撮り直しの数を書く。昔の見せ方を今の見せ方で書き換えない。

import { AREA, sliceOf } from './common.js';
import { styleName } from './styles.js';

const SCENE_KINDS = Object.freeze(['slip', 'competitive', 'favorite', 'care', 'pon', 'backstage', 'peers', 'gap']);

export function summarySection(ctx) {
  const state = ctx.state;
  const x = sliceOf(state);
  const P = ctx.params;
  const blocks = [];
  for (const persona of state.personas) {
    const entry = x.personas[persona.id];
    if (!entry) continue;
    const rows = [];
    let seq = 0;
    const push = (date, textKey, args) => rows.push({ date, textKey, args, seq: seq++ });
    entry.styles.forEach((st, i) => {
      if (i === 0) {
        push(st.day, st.origin === 'successor' ? `${AREA}.summary.successor` : `${AREA}.summary.start`, { style: styleName(st, P) });
        return;
      }
      const text = st.mode === 'blend' ? `少し素を混ぜる（${styleName(st, P)}）` : st.mode === 'natural' ? '自然な見せ方へ' : `${styleName(st, P)}へ`;
      push(st.day, `${AREA}.summary.review`, { text, decidedBy: st.decidedBy });
    });
    let staged = 0;
    let spontaneous = 0;
    let takes = 0;
    for (const e of state.events) {
      if (e.area !== AREA || !e.args || e.args.personaId !== persona.id) continue;
      const kind = e.textKey.slice(AREA.length + 1);
      if (SCENE_KINDS.includes(kind) && e.visibility === 'public') {
        if (e.args.origin === 'staged') staged += 1;
        else spontaneous += 1;
      } else if (kind === 'take') takes += 1;
      else if (kind === 'nickname') push(e.date, `${AREA}.summary.nickname`, { word: e.args.word });
      else if (kind === 'settled') push(e.date, `${AREA}.summary.settled`, { level: e.args.level });
      else if (kind === 'strain') push(e.date, `${AREA}.summary.strain`, {});
      else if (kind === 'style.kept') push(e.date, `${AREA}.summary.kept`, { decidedBy: e.args.decidedBy });
    }
    rows.sort((a, b) => a.date - b.date || a.seq - b.seq);
    blocks.push({ type: 'text', textKey: `${AREA}.summary.persona`, args: { label: persona.label } });
    blocks.push({ type: 'rows', rows: rows.map(({ date, textKey, args }) => ({ date, textKey, args })) });
    const total = staged + spontaneous;
    blocks.push(total + takes > 0
      ? { type: 'text', textKey: `${AREA}.summary.counts`, args: { total, staged, spontaneous, takes } }
      : { type: 'text', textKey: `${AREA}.summary.none`, args: {} });
  }
  return { titleKey: `${AREA}.summary.title`, args: {}, blocks };
}
