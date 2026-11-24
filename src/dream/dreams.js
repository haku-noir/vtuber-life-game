// 夢の操作と状態の移り方（DREAM D3、D4、D5）。夢の操作は夢の領域の状態と出来事の記録（中の人、非公開）だけを変え、
// 登録者・技術・資金に触れない（AT43）。

import { ROLE_INTENTS, achievementMatches, defOf, isEligibleOriginal } from './defs.js';
import { nextDreamId, sliceOf } from './common.js';

export function dreamById(d, id) {
  return d.dreams.find((m) => m.id === id) ?? null;
}

export function currentDream(d) {
  return d.currentId === null ? null : dreamById(d, d.currentId);
}

// 今の名義（核と同じ決め方: 終わっていない最後の名義。全部終わっていれば最後の名義）。check は凍結した写ししか持たないので自分で求める。
export function currentPersonaOf(state) {
  for (let i = state.personas.length - 1; i >= 0; i -= 1) {
    if (state.personas[i].status !== 'ended') return state.personas[i];
  }
  return state.personas[state.personas.length - 1];
}

function openChannelOf(state, persona) {
  if (!persona || persona.channelId === null || persona.channelId === undefined) return null;
  const ch = state.channels.find((c) => c.id === persona.channelId);
  return ch && ch.closedDate === null ? ch : null;
}

// 出来事の記録（夢の領域の文）。既定は中の人の生活・非公開・日常。
export function note(ctx, textKey, args, opts = {}) {
  return ctx.events.record({
    category: opts.category ?? 'daily',
    track: opts.track ?? 'life',
    visibility: opts.visibility ?? 'private',
    textKey,
    args,
    targetIds: opts.targetIds ?? [],
    date: opts.date ?? ctx.date,
  });
}

function move(m, day, to, reason) {
  m.history.push({ day, from: m.status, to, reason });
  m.status = to;
}

// その夢の条件をもう満たしている到達の記録（AT57）。なければ null。
export function existingAchievement(params, d, def, dream) {
  return d.achievements.find((a) => achievementMatches(params, def, dream, a)) ?? null;
}

function targetFor(def, { song, channelId }) {
  switch (def.kind) {
    case 'subscribers': return { kind: 'channel', channelId };
    case 'song': return { kind: 'song', releaseId: song ?? null };
    default: return { kind: def.kind };
  }
}

// 夢を作って今の夢にする。もう届いている条件なら ACHIEVED（alreadyReached）にし、演出・予算・新しい到達を作らない。
export function createDream(ctx, d, { definitionId, role, song, origin, channelId, eventKey, eventArgs = {} }) {
  const def = defOf(ctx.params, definitionId);
  const day = ctx.date;
  const m = {
    id: nextDreamId(d, 'dream'),
    definitionId,
    definitionVersion: def.version,
    origin,
    setDay: day,
    status: 'ACTIVE',
    role: def.kind === 'performance' ? (role ?? 'solo') : null,
    target: targetFor(def, { song, channelId }),
    followNext: false,
    visibility: 'private',
    declaredDay: null,
    reachedDay: null,
    laterReachedDay: null,
    achievementIds: [],
    alreadyReached: false,
    history: [{ day, from: null, to: 'ACTIVE', reason: origin === 'initial' ? 'initial' : 'set' }],
  };
  d.dreams.push(m);
  d.currentId = m.id;
  note(ctx, eventKey ?? (origin === 'initial' ? 'dream.event.initial' : 'dream.event.set'), { title: def.label, ...eventArgs }, { targetIds: [m.id] });
  settleIfReached(ctx, d, m, def);
  return m;
}

// 決める・戻すときに、条件の到達がもうあれば ACHIEVED にする（AT57）。
function settleIfReached(ctx, d, m, def) {
  const a = existingAchievement(ctx.params, d, def, m);
  if (!a) return false;
  move(m, ctx.date, 'ACHIEVED', 'already_reached');
  m.alreadyReached = true;
  m.reachedDay = a.date;
  m.achievementIds = [a.id];
  d.currentId = null;
  note(ctx, 'dream.event.already', { title: def.label, reachedDay: a.date }, { targetIds: [m.id] });
  return true;
}

function refuseNoDream(d) {
  return currentDream(d) === null ? 'NO_DREAM' : null;
}

// 利用者の操作（D5）。check は凍結した写し { state, params, date } を受け取り、拒否の符号か null を返す。
export const OPERATIONS = Object.freeze([
  {
    id: 'dream.set',
    states: ['RUNNING', 'CHOICE'],
    check(c, args) {
      const d = sliceOf(c.state);
      if (!args || typeof args !== 'object') return 'BAD_ARGS';
      const def = defOf(c.params, args.definitionId);
      if (!def) return 'NO_SUCH_DREAM';
      if (d.dreams.length >= c.params.limits.dreams) return 'LIMIT';
      const role = args.role ?? null;
      if (def.kind === 'performance' ? !(role === null || ROLE_INTENTS.includes(role)) : role !== null) return 'BAD_ROLE';
      const song = args.song ?? null;
      if (def.kind === 'song') {
        if (song !== null) {
          const r = c.state.releases.find((x) => x.id === song);
          if (!r || !isEligibleOriginal(c.state, r)) return 'BAD_SONG';
        }
      } else if (song !== null) return 'BAD_SONG';
      let channelId = null;
      if (def.kind === 'subscribers') {
        const ch = openChannelOf(c.state, currentPersonaOf(c.state));
        if (!ch) return 'NO_CHANNEL';
        channelId = ch.id;
      }
      const cur = currentDream(d);
      if (cur && cur.status === 'ACTIVE' && cur.definitionId === def.id) {
        const same = def.kind === 'performance' ? cur.role === (role ?? 'solo')
          : def.kind === 'song' ? cur.target.releaseId === song
            : def.kind === 'subscribers' ? cur.target.channelId === channelId : true;
        if (same) return 'SAME_DREAM';
      }
      return null;
    },
    apply(ctx, args) {
      const d = sliceOf(ctx.state);
      const def = defOf(ctx.params, args.definitionId);
      const cur = currentDream(d);
      let eventKey = null;
      let eventArgs = {};
      if (cur) {
        move(cur, ctx.date, 'RETIRED', 'changed');
        eventKey = 'dream.event.changed';
        eventArgs = { from: defOf(ctx.params, cur.definitionId).label };
      }
      const channelId = def.kind === 'subscribers' ? openChannelOf(ctx.state, currentPersonaOf(ctx.state)).id : null;
      createDream(ctx, d, { definitionId: def.id, role: args.role ?? null, song: args.song ?? null, origin: 'set', channelId, eventKey, eventArgs });
    },
  },
  {
    id: 'dream.hold',
    states: ['RUNNING', 'CHOICE'],
    check(c) {
      const d = sliceOf(c.state);
      return refuseNoDream(d) ?? (currentDream(d).status === 'ACTIVE' ? null : 'NOT_ACTIVE');
    },
    apply(ctx) {
      const d = sliceOf(ctx.state);
      const m = currentDream(d);
      move(m, ctx.date, 'ON_HOLD', 'hold');
      note(ctx, 'dream.event.hold', { title: defOf(ctx.params, m.definitionId).label }, { targetIds: [m.id] });
    },
  },
  {
    id: 'dream.resume',
    states: ['RUNNING', 'CHOICE'],
    check(c) {
      const d = sliceOf(c.state);
      return refuseNoDream(d) ?? (currentDream(d).status === 'ON_HOLD' ? null : 'NOT_ON_HOLD');
    },
    apply(ctx) {
      const d = sliceOf(ctx.state);
      const m = currentDream(d);
      const def = defOf(ctx.params, m.definitionId);
      move(m, ctx.date, 'ACTIVE', 'resume');
      note(ctx, 'dream.event.resume', { title: def.label }, { targetIds: [m.id] });
      settleIfReached(ctx, d, m, def);
    },
  },
  {
    id: 'dream.clear',
    states: ['RUNNING', 'CHOICE'],
    check(c) {
      return refuseNoDream(sliceOf(c.state));
    },
    apply(ctx) {
      const d = sliceOf(ctx.state);
      const m = currentDream(d);
      move(m, ctx.date, 'RETIRED', 'cleared');
      d.currentId = null;
      note(ctx, 'dream.event.clear', { title: defOf(ctx.params, m.definitionId).label }, { targetIds: [m.id] });
    },
  },
  {
    id: 'dream.declare',
    states: ['RUNNING', 'CHOICE'],
    check(c) {
      const d = sliceOf(c.state);
      return refuseNoDream(d) ?? (currentDream(d).visibility === 'private' ? null : 'ALREADY_PUBLIC');
    },
    apply(ctx) {
      const d = sliceOf(ctx.state);
      const m = currentDream(d);
      m.visibility = 'public';
      m.declaredDay = ctx.date;
      m.history.push({ day: ctx.date, from: m.status, to: m.status, reason: 'declared' });
      note(ctx, 'dream.event.declare', { title: defOf(ctx.params, m.definitionId).label }, { track: 'v', visibility: 'public', targetIds: [m.id] });
    },
  },
  {
    id: 'dream.follow',
    states: ['RUNNING', 'CHOICE'],
    check(c) {
      const d = sliceOf(c.state);
      const m = currentDream(d);
      if (!m) return 'NO_DREAM';
      if (m.target.kind !== 'channel') return 'NOT_CHANNEL_DREAM';
      return m.followNext ? 'ALREADY_FOLLOWING' : null;
    },
    apply(ctx) {
      const d = sliceOf(ctx.state);
      const m = currentDream(d);
      m.followNext = true;
      m.history.push({ day: ctx.date, from: m.status, to: m.status, reason: 'follow' });
      note(ctx, 'dream.event.follow', { title: defOf(ctx.params, m.definitionId).label }, { targetIds: [m.id] });
    },
  },
]);

function descendsFrom(state, persona, ancestorId) {
  let p = persona;
  for (let guard = 0; p && guard < state.personas.length; guard += 1) {
    if (p.predecessorId === ancestorId) return true;
    p = state.personas.find((x) => x.id === p.predecessorId) ?? null;
  }
  return false;
}

// 対象のチャンネルが終わった今の夢（D4、AT60）: 付け替えの印があれば後継の名義の開いたチャンネルへ付け替え、なければ保留にする。
// 前のチャンネルの登録者は足さない。
export function followChannels(ctx, d, day) {
  const m = currentDream(d);
  if (!m || m.status !== 'ACTIVE' || m.target.kind !== 'channel') return;
  const ch = ctx.state.channels.find((c) => c.id === m.target.channelId);
  if (!ch || ch.closedDate === null) return;
  const title = defOf(ctx.params, m.definitionId).label;
  if (m.followNext) {
    const cur = currentPersonaOf(ctx.state);
    const next = openChannelOf(ctx.state, cur);
    if (next && cur.id !== ch.personaId && descendsFrom(ctx.state, cur, ch.personaId)) {
      m.target = { kind: 'channel', channelId: next.id };
      m.followNext = false;
      m.history.push({ day, from: m.status, to: m.status, reason: 'retargeted' });
      note(ctx, 'dream.event.retargeted', { title }, { targetIds: [m.id], date: day });
    }
    return;
  }
  move(m, day, 'ON_HOLD', 'target_ended');
  note(ctx, 'dream.event.targetEnded', { title }, { targetIds: [m.id], date: day });
}
