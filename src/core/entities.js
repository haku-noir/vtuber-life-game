// 核の器（ARCHITECTURE D3）: 名義・チャンネル・公開物・能力。領域は ctx の関数だけで変える。

import {
  LIVE_MODES, PERSONA_STATUSES, SKILL_AXES,
  assertCount, assertDay, assertJson, assertToken, assertYen, nextId,
} from './state.js';

// 処理の窓の日付の範囲に入る日を返す（省略なら窓の既定の日）。
export function pickDate(win, date) {
  if (date === undefined) return win.date;
  assertDay(date, 'date');
  if (date < win.dateMin || date > win.dateMax) {
    throw new RangeError(`date ${date} is outside the allowed range [${win.dateMin}, ${win.dateMax}] of ${win.phase}`);
  }
  return date;
}

export function findPersona(state, id) {
  const persona = state.personas.find((p) => p.id === id);
  if (!persona) throw new RangeError(`no such persona: ${id}`);
  return persona;
}

export function findChannel(state, id) {
  const channel = state.channels.find((c) => c.id === id);
  if (!channel) throw new RangeError(`no such channel: ${id}`);
  return channel;
}

// 公開物の id は rl と連番（D3）なので、番号の位置を先に見る（公開物は消さない）。数千件でも一定の手間で引ける。
export function findRelease(state, id) {
  const n = typeof id === 'string' && /^rl\d+$/.test(id) ? Number(id.slice(2)) : 0;
  const guess = n > 0 ? state.releases[n - 1] : undefined;
  const release = guess && guess.id === id ? guess : state.releases.find((r) => r.id === id);
  if (!release) throw new RangeError(`no such release: ${id}`);
  return release;
}

// 名義の状態の移り方（15.1）。ended は終わり。
const STATUS_MOVES = Object.freeze({
  preparing: ['active', 'ended'],
  active: ['hiatus', 'ended'],
  hiatus: ['active', 'ended'],
  ended: [],
});

// 今の名義: 終わっていない最後の名義（準備中を含む）。全部終わっていれば最後の名義（ERA D8）。
export function currentPersona(state) {
  for (let i = state.personas.length - 1; i >= 0; i -= 1) {
    if (state.personas[i].status !== 'ended') return state.personas[i];
  }
  return state.personas[state.personas.length - 1];
}

// その日に今の名義だった名義（作られた日がその日以前の最後の名義）。
export function personaAt(state, day) {
  let found = state.personas[0];
  for (const p of state.personas) if (p.createdDay <= day) found = p;
  return found;
}

function reasonOf(reason) {
  if (typeof reason !== 'string' || reason.length === 0 || reason.length > 80) throw new TypeError('a change needs a reason (1..80 characters)');
  return reason;
}

// hooks.successor は核（engine）が渡す後継の名義の作り方（ERA D8）。
export function personaApi(state, win, hooks = {}) {
  const change = (id, field, value, reason, date) => {
    const persona = findPersona(state, id);
    const why = reasonOf(reason);
    const from = persona[field];
    if (from === value) return false;
    persona[field] = value;
    persona.history.push({ date, field, from, to: value, reason: why, area: win.area });
    return true;
  };
  return Object.freeze({
    get: (id) => findPersona(state, id),
    list: () => state.personas,
    current: () => currentPersona(state),
    // 今の名義を終え、後継の名義を準備中で作る（選択と予定の出来事の apply の中だけ）。新しい名義の id を返す。
    successor(request) {
      if (!win.allowEnd) throw new RangeError(`ctx.persona.successor is allowed only in a choice apply or a scheduled event apply (${win.phase})`);
      if (typeof hooks.successor !== 'function') throw new RangeError('successor personas are not available here');
      return hooks.successor(request, win);
    },
    setStatus(id, status, reason) {
      if (!PERSONA_STATUSES.includes(status)) throw new TypeError(`persona status must be ${PERSONA_STATUSES.join('/')}`);
      const persona = findPersona(state, id);
      if (persona.status !== status && !STATUS_MOVES[persona.status].includes(status)) {
        throw new RangeError(`persona ${id} cannot move from ${persona.status} to ${status}`);
      }
      const date = win.date;
      const changed = change(id, 'status', status, reason, date);
      if (changed && status === 'ended' && persona.channelId !== null) findChannel(state, persona.channelId).closedDate = date;
      return changed;
    },
    setLiveMode(id, mode, reason) {
      if (!LIVE_MODES.includes(mode)) throw new TypeError(`liveMode must be ${LIVE_MODES.join('/')}`);
      return change(id, 'liveMode', mode, reason, win.date);
    },
    setFormat(id, format, reason) {
      assertToken(format, 'format');
      return change(id, 'format', format, reason, win.date);
    },
  });
}

export function channelApi(state) {
  return Object.freeze({
    get: (id) => findChannel(state, id),
    list: () => state.channels,
  });
}

// 公開物。種類（kind）の値は活動の領域が決め、核は形だけを検査する（D3）。
export function releaseApi(state, win, limits) {
  return Object.freeze({
    get: (id) => findRelease(state, id),
    list: () => state.releases,
    create({ channelId, kind, status = 'in_production', costYen = 0, data = {} }) {
      const channel = findChannel(state, channelId);
      if (channel.closedDate !== null) throw new RangeError(`channel ${channelId} is closed`);
      assertToken(kind, 'release kind');
      if (!['planned', 'in_production'].includes(status)) throw new TypeError('a new release is planned or in_production');
      assertYen(costYen, 'costYen');
      assertJson(data, 'release data');
      if (state.releases.length >= limits.releases) throw new RangeError('too many releases');
      const release = {
        id: nextId(state, 'release'),
        channelId,
        kind,
        status,
        createdDate: win.date,
        publishDate: null,
        costYen,
        totals: { views: 0, workComments: 0, subscribersGained: 0 },
        data: JSON.parse(JSON.stringify(data)),
      };
      state.releases.push(release);
      return release.id;
    },
    setStatus(id, status) {
      const release = findRelease(state, id);
      if (!['planned', 'in_production', 'cancelled'].includes(status) || ['published', 'cancelled'].includes(release.status)) {
        throw new RangeError(`release ${id} cannot become ${status}`);
      }
      release.status = status;
    },
    publish(id, date) {
      const release = findRelease(state, id);
      if (release.status === 'published') throw new RangeError(`release ${id} is already published`);
      if (release.status === 'cancelled') throw new RangeError(`release ${id} was cancelled`);
      const day = pickDate(win, date);
      if (day < release.createdDate) throw new RangeError(`release ${id} cannot be published before it was created`);
      release.status = 'published';
      release.publishDate = day;
    },
    addTotals(id, { views = 0, workComments = 0, subscribersGained = 0 }) {
      const release = findRelease(state, id);
      if (release.status !== 'published') throw new RangeError(`release ${id} is not published`);
      assertCount(views, 'views');
      assertCount(workComments, 'workComments');
      assertCount(subscribersGained, 'subscribersGained');
      release.totals.views += views;
      release.totals.workComments += workComments;
      release.totals.subscribersGained += subscribersGained;
    },
    setData(id, data) {
      const release = findRelease(state, id);
      assertJson(data, 'release data');
      release.data = JSON.parse(JSON.stringify(data));
    },
  });
}

export function skillsApi(state) {
  return Object.freeze({
    get: () => state.skills.current,
    atDebut: () => state.skills.atDebut,
    add(axis, delta) {
      if (!SKILL_AXES.includes(axis)) throw new RangeError(`unknown skill axis: ${axis}`);
      if (!Number.isFinite(delta)) throw new RangeError(`skill delta must be finite: ${delta}`);
      const next = Math.min(100, Math.max(0, state.skills.current[axis] + delta));
      state.skills.current[axis] = next;
      return next;
    },
  });
}
