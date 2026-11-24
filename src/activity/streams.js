// 配信と同接（ACTIVITY D6）と配信コメントの総数（ACTIVITY D7）、支援の売上（ACTIVITY D9）。

import { pow } from '../core/detmath.js';
import { sessionHours } from './formats.js';

// 形式ごとの配信コメントの参加率（ない形式は chat.participation。ASMRの配信は低い。DREAM D13、AT64）。
export function participationOf(params, format) {
  const by = params.chat.participationByFormat;
  return by && Number.isFinite(by[format]) ? by[format] : params.chat.participation;
}

// 配信コメントの期待量（19.5の概念式）。同じ形式・条件なら同接に比例する（AT30、AT64）。
export function expectedChat(params, concurrent, minutes, format = null) {
  return concurrent * minutes * participationOf(params, format) * params.chat.postsPerMinute;
}

function pushRecent(ctx, a, entry) {
  const recent = a.streams.recent;
  recent.push(entry);
  while (recent.length > ctx.params.stream.recentLimit) recent.shift();
  a.streams.count += 1;
  a.streams.minutes += entry.minutes;
}

// 1回の配信。kind は regular（通常）、trial（単発）、debut（初配信）、milestone（記念配信）、
// occasion（衣装のお披露目・耐久配信の特別配信。計算は記念配信と同じで、記録は出来事の側にある。CONTENT D4）。
function runSession(ctx, a, s, perDay) {
  const P = ctx.params;
  const A = P.audience;
  const au = a.audience;
  const idx = perDay.get(s.day) ?? 0;
  perDay.set(s.day, idx + 1);
  const special = s.kind === 'debut' || s.kind === 'milestone' || s.kind === 'occasion';
  const sp = P.stream.special;
  const att = special ? A.attendanceMax : A.attendanceMin + (A.attendanceMax - A.attendanceMin) * ctx.rng.uniform('streamAtt', s.day, idx);
  // 配信の通りすがりに年代の倍率を掛ける（ライブ型の入口。ERA D2）。
  let walkIn = Math.floor(ctx.rng.uniform('streamWalk', s.day, idx) * (A.walkInMax + 1) * ctx.world.at(s.day, a.personaId).spread.walkIn);
  let pull = P.stream.viewerPull * au.recentSubViews;
  if (special) {
    walkIn *= sp.walkInMultiplier;
    pull *= sp.pullMultiplier;
  }
  const concurrent = au.regulars * att + pull + walkIn;
  const viewerMinutes = Math.round(concurrent * s.minutes);
  const chat = Math.floor(expectedChat(P, concurrent, s.minutes, ctx.persona.get(a.personaId).format) + ctx.rng.uniform('chat', s.day, idx));
  const ch = a.channelId;
  let peak = null;
  if (special) {
    peak = Math.round(concurrent * sp.peakRatio);
    ctx.metrics.max(ch, 'specialPeakConcurrent', peak);
  } else {
    ctx.metrics.add(ch, 'regularStreamMinutes', s.minutes);
    ctx.metrics.add(ch, 'regularViewerMinutes', viewerMinutes);
  }
  if (chat > 0) ctx.metrics.add(ch, 'liveChatCount', chat);
  au.regulars += (pull + walkIn) * A.regularConversion;
  pushRecent(ctx, a, { day: s.day, kind: s.kind, minutes: s.minutes, viewerMinutes, average: s.minutes > 0 ? viewerMinutes / s.minutes : 0, peak, chat, ...(s.with ? { with: s.with } : {}) });
  return { walkIn, supportYen: (viewerMinutes / 60) * P.money.supportYenPerViewerHour };
}

// 期間の配信。plan は { active, streamHours, trialMinutes, trialDue }。
export function runStreams(ctx, a, from, to, plan) {
  const P = ctx.params;
  const persona = ctx.persona.get(a.personaId);
  const n = to - from;
  a.audience.regulars *= pow(P.audience.regularRetention, n);
  const out = { walkIns: 0, supportYen: 0 };
  const st = a.streams;
  const sh = sessionHours(P, persona.format);
  const sessions = [];
  if (plan.trialDue) {
    const day = st.oneOff.day;
    if (plan.active && plan.trialMinutes > 0) {
      sessions.push({ day, kind: 'trial', minutes: plan.trialMinutes });
    } else {
      ctx.events.record({ category: 'milestone', track: 'v', textKey: 'activity.stream.trial', visibility: 'private', args: { done: false }, date: day });
    }
  }
  if (plan.active) {
    if (st.debutPending) sessions.push({ day: from, kind: 'debut', minutes: sh * 60 });
    if (persona.liveMode === 'regular') {
      const total = sh + P.stream.preparationHours;
      a.audience.streamHoursAcc += plan.streamHours;
      const k = Math.floor(a.audience.streamHoursAcc / total + 1e-9);
      a.audience.streamHoursAcc = Math.max(0, a.audience.streamHoursAcc - k * total);
      for (let i = 0; i < k; i += 1) {
        let kind = 'regular';
        if (st.specialNext) kind = 'milestone';
        else if (st.occasionSpecial > 0) {
          kind = 'occasion';
          st.occasionSpecial -= 1;
        }
        st.specialNext = false;
        const session = { day: from + Math.floor(((i + 0.5) * n) / k), kind, minutes: sh * 60 };
        // コラボ（CONTENT D3）: 生配信をする人の次の定期の配信を、仲間とのコラボ配信にする。
        const c = a.occasions.collabNext;
        if (c && c.mode === 'stream') {
          session.with = c.peerId;
          a.occasions.collabNext = null;
        }
        sessions.push(session);
      }
    }
  }
  sessions.sort((x, y) => x.day - y.day);
  const perDay = new Map();
  for (const s of sessions) {
    const r = runSession(ctx, a, s, perDay);
    out.walkIns += r.walkIn;
    out.supportYen += r.supportYen;
    if (s.kind === 'debut') {
      st.debutPending = false;
      ctx.events.record({ category: 'milestone', track: 'v', textKey: 'activity.debut', visibility: 'public', args: { kind: 'stream' }, targetIds: [a.channelId], date: s.day, line: true });
    } else if (s.kind === 'trial') {
      // この名義の試しの配信（単発の配信にした回数）の何回目か。発言の「はじめて」に使う（CHARACTER D3）。
      const trials = persona.history.filter((h) => h.field === 'liveMode' && h.to === 'one_off').length;
      ctx.events.record({ category: 'milestone', track: 'v', textKey: 'activity.stream.trial', visibility: 'public', args: { done: true, first: trials <= 1 }, targetIds: [a.channelId], date: s.day, line: true });
    } else if (s.kind === 'milestone') {
      ctx.events.record({ category: 'milestone', track: 'v', textKey: 'activity.stream.special', visibility: 'public', args: {}, targetIds: [a.channelId], date: s.day, line: true });
    }
  }
  if (plan.trialDue) {
    st.oneOff = null;
    if (persona.liveMode === 'one_off') ctx.persona.setLiveMode(a.personaId, 'off', plan.active && plan.trialMinutes > 0 ? 'one_off_done' : 'one_off_skipped');
  }
  return out;
}
