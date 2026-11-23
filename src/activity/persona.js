// 後継の名義（ERA D8）。今の名義が替わったら、作りかけの1件を取りやめて確保を戻し、視聴者の値を0から始める。
// 新しい名義のチャンネルが開いたら（デビューの日）、そのチャンネルでデビューの公開物を出す。
// 疲労・能力・合計の時間・方針は続ける。前の名義の作品は器に残し、再生を計算しない。

import { debut } from './production.js';

export function syncPersona(ctx, a) {
  const current = ctx.persona.current();
  if (current.id !== a.personaId) {
    const cur = a.production.current;
    if (cur) {
      ctx.release.setStatus(cur.releaseId, 'cancelled');
      ctx.ledger.release(cur.reserveKey);
      a.production.current = null;
    }
    a.production.waiting = false;
    a.history.push({ day: ctx.date, kind: 'persona', from: a.personaId, to: current.id, reason: current.origin });
    a.personaId = current.id;
    a.channelId = null;
    a.audience = { subscribers: 0, accG: 0, accU: 0, regulars: 0, recentSubViews: 0, streamHoursAcc: 0, nextSubMilestone: 0 };
    a.streams = { ...a.streams, recent: [], oneOff: null, debutPending: false, specialNext: false };
    a.week = { subs: [], views: [] };
  }
  if (a.channelId === null && current.channelId !== null && current.status === 'active') {
    a.channelId = current.channelId;
    a.policy.lastChangeDay = ctx.date;
    debut(ctx, a, current.format);
  }
}
