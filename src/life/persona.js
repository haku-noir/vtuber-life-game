// 名義の交代（ERA D8、D9。LIFE D13）。今の名義が替わったら、前の名義の休止の状態とペースの調整を終え、
// 暮らしの年表に1行を足す。期間の進行の始め（番号10）と、生活が転生を頼んだ直後に呼ぶ。

import { addHistory, lifeOf, mainPersona } from './state.js';

export function syncPersona(ctx) {
  const life = lifeOf(ctx);
  const current = mainPersona(ctx.state);
  if (current.id === life.personaId) return false;
  life.hiatus = null;
  life.modifiers = life.modifiers.filter((m) => m.kind !== 'pace');
  addHistory(life, ctx.date, 'persona', { origin: current.origin, label: current.label, debutDay: current.debutDay });
  life.personaId = current.id;
  return true;
}
