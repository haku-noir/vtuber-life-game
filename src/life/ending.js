// 休止に入る・戻る、最終の活動終了（LIFE D8、D10）。名義の状態は核の関数だけで変える。
// 休止の始まりと終わり、活動を終える告知は公開の記録で、理由を書かない（LIFE D5）。

import { addHistory } from './state.js';
import { lifeOf, mainPersona } from './common.js';

function personaId(ctx) {
  return mainPersona(ctx.state).id;
}

export function startHiatus(ctx, { kind, returnDay, returnChoice }) {
  const life = lifeOf(ctx);
  ctx.persona.setStatus(personaId(ctx), 'hiatus', `life_${kind}`);
  life.hiatus = { kind, sinceDay: ctx.date, returnDay, extensions: 0 };
  addHistory(life, ctx.date, 'hiatus', { kind, start: true });
  ctx.events.record({ category: 'milestone', track: 'life', visibility: 'public', textKey: 'life.hiatus.start', args: {}, priority: 2 });
  if (returnChoice) ctx.schedule.choice(returnChoice, returnDay);
}

export function extendHiatus(ctx, returnDay, returnChoice) {
  const life = lifeOf(ctx);
  life.hiatus.returnDay = returnDay;
  life.hiatus.extensions += 1;
  ctx.schedule.choice(returnChoice, returnDay);
}

export function endHiatus(ctx) {
  const life = lifeOf(ctx);
  const kind = life.hiatus ? life.hiatus.kind : 'rest';
  ctx.persona.setStatus(personaId(ctx), 'active', 'life_return');
  life.hiatus = null;
  addHistory(life, ctx.date, 'hiatus', { kind, start: false });
  ctx.events.record({ category: 'milestone', track: 'life', visibility: 'public', textKey: 'life.hiatus.end', args: {}, priority: 2 });
}

// 最終の活動終了（15.1）。名義を終了にし、終わりの理由を残して、観察を後日談へ進める。
export function finalEnd(ctx, reason) {
  const life = lifeOf(ctx);
  ctx.events.record({ category: 'milestone', track: 'life', visibility: 'public', textKey: 'life.end.final', args: {}, priority: 2 });
  ctx.persona.setStatus(personaId(ctx), 'ended', `life_${reason}`);
  life.hiatus = null;
  life.ending = { day: ctx.date, reason };
  addHistory(life, ctx.date, 'end', { reason });
  ctx.end('final_end');
}
