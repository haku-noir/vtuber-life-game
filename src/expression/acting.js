// 演じることの安定と負担（EXPRESSION D4）。月末（段階6、番号40）に、その暦月に公開の活動があったかで
// 演技の経験・安定・負担を進め、EV66（馴染む）と EV89（負担に気づく）を中の人の非公開の記録にする。
// 安定と負担は記録と表現の確率だけに使い、能力・疲労・休止・収支に入れない（AT74、AT84）。

import { monthStart, ym } from '../core/calendar.js';
import { AREA, clamp01, currentStyle, monthsBetween, personaOfChannel, personaOfRecord, round6, sliceOf } from './common.js';
import { isSceneRecord } from './scenes.js';
import { ensureEntries } from './state.js';
import { gapOf, isNatural, styleName } from './styles.js';

// その暦月に公開の活動（場面になる記録か、通常の配信のあった週）があった名義。月末に後ろから読む。
function publicThisMonth(ctx) {
  const state = ctx.state;
  const from = monthStart(ctx.date);
  const active = new Set();
  const evs = state.events;
  for (let i = evs.length - 1; i >= 0; i -= 1) {
    const e = evs[i];
    // 記録の日はほぼ順に並ぶ（同じ境界の中で前後しても1か月より短い）。
    if (e.date < from - 62) break;
    if (e.ym !== ctx.ym || !isSceneRecord(e)) continue;
    const pid = personaOfRecord(state, e);
    if (pid) active.add(pid);
  }
  for (let i = state.weeks.length - 1; i >= 0; i -= 1) {
    const w = state.weeks[i];
    if (w.endDate <= from - 14) break;
    if (!(w.regularStreamMinutes > 0)) continue;
    if (ym(w.startDate) !== ctx.ym && ym(w.endDate - 1) !== ctx.ym) continue;
    const pid = personaOfChannel(state, w.channelId);
    if (pid) active.add(pid);
  }
  return active;
}

function note(ctx, textKey, args) {
  ctx.events.record({ category: 'daily', track: 'life', visibility: 'private', textKey, args, date: ctx.date });
}

export function closeMonth(ctx) {
  const x = sliceOf(ctx.state);
  const P = ctx.params;
  ensureEntries(ctx, x);
  const active = publicThisMonth(ctx);
  const disposition = ctx.state.setup.person.coreDisposition;
  const talk = ctx.skills.get().talk;
  for (const persona of ctx.state.personas) {
    if (persona.status === 'ended') continue;
    const entry = x.personas[persona.id];
    const style = currentStyle(entry);
    const had = active.has(persona.id);
    if (had) entry.months += 1;
    if (isNatural(style)) continue;
    const gap = gapOf(style, disposition, P);
    if (had) {
      if (x.acting.lastYm !== ctx.ym) {
        x.acting.exp = round6(clamp01(x.acting.exp + 1 / P.acting.expMonths));
        x.acting.lastYm = ctx.ym;
      }
      const gain = P.stability.practiceRate * (1 - entry.s) * (P.stability.talkBase + P.stability.talkScale * talk);
      entry.s = round6(clamp01(entry.s + gain));
    }
    let strain = entry.strain;
    if (had && persona.status !== 'hiatus') strain += P.strain.rate * gap * (1 - entry.s);
    else strain *= P.strain.decayQuiet;
    if (entry.s >= P.strain.stableAt) strain *= P.strain.decayStable;
    entry.strain = round6(strain);
    // EV66: 安定が段階を初めて越えた（今の見せ方ごと）。
    P.stability.settledAt.forEach((at, level) => {
      if (entry.s >= at && !entry.settled.includes(level)) {
        entry.settled.push(level);
        note(ctx, `${AREA}.settled`, { personaId: persona.id, level, style: styleName(style, P) });
      }
    });
    // EV89: 負担が気づく値に届き、前の EV89 から cooldownMonths たった。見直しを勧める（D10）。
    const cooled = entry.strainDay === null || monthsBetween(entry.strainDay, ctx.date) >= P.strain.cooldownMonths;
    if (entry.strain >= P.strain.notice && cooled) {
      note(ctx, `${AREA}.strain`, { personaId: persona.id, style: styleName(style, P) });
      entry.strainDay = ctx.date;
      entry.strain = P.strain.after;
      if (x.suggestedSince === null) x.suggestedSince = ctx.date;
    }
  }
}
