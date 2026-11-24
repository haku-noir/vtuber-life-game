// 活動の状態 state.areas.activity の初期化と検査（ACTIVITY D12）。

import { SALES_SOURCES, SKILL_AXES, VIEW_SOURCES, SUB_SOURCES, emptySales, zeroAxes } from './common.js';
import { checkFormat } from './formats.js';
import { debut } from './production.js';
import { initOccasions } from './occasions.js';
import { CLIPPER, CREATOR, PEER_ORIGINS, PEER_STATES } from './peers.js';

// slice.init: 開始設定を読み、活動の状態を作り、デビューの公開物をデビュー日に公開する（ACTIVITY D3）。
export function initSlice(ctx) {
  const P = ctx.params;
  const setup = ctx.state.setup;
  const policy = setup.runSetup.policy;
  if (!policy || typeof policy !== 'object') throw new TypeError('activity: setup.runSetup.policy is missing');
  if (!Object.hasOwn(P.time.distanceShare, policy.distance)) throw new RangeError(`activity: policy.distance must be one of ${Object.keys(P.time.distanceShare).join('/')}`);
  if (typeof policy.voiceTraining !== 'boolean') throw new TypeError('activity: policy.voiceTraining must be true or false');
  const persona = ctx.persona.current();
  checkFormat(P, persona.format);
  if (persona.liveMode === 'one_off') throw new RangeError('activity: the initial liveMode is off or regular');
  if (persona.format === 'stream' && persona.liveMode !== 'regular') throw new RangeError('activity: the stream format needs liveMode regular');
  const skills = ctx.skills.get();
  const a = {
    v: 1,
    personaId: persona.id,
    channelId: persona.channelId,
    policy: { distance: policy.distance, voiceTraining: policy.voiceTraining, pace: 'normal', lastChangeDay: ctx.state.run.startDate },
    production: { seq: 0, current: null, waiting: false },
    fatigue: 0,
    audience: { subscribers: 0, accG: 0, accU: 0, regulars: 0, recentSubViews: 0, streamHoursAcc: 0, nextSubMilestone: 0 },
    works: [],
    streams: { recent: [], count: 0, minutes: 0, oneOff: null, debutPending: false, specialNext: false, occasionSpecial: 0 },
    month: { ym: null, sales: emptySales(), lesson: null, hoursUsed: 0, prevHoursUsed: null },
    week: { subs: [], views: [] },
    totals: { production: 0, stream: 0, practice: 0, lesson: 0, project: 0, axisHours: zeroAxes() },
    adoptFrom: 0,
    notes: { fatigueDay: null, lessonSkipping: false, model3dSkipping: false, skillLevels: SKILL_AXES.map((axis) => Math.floor(skills[axis] / P.skills.milestoneStep)) },
    history: [],
    // 仲間と機会の出来事（CONTENT D3、D4。ACTIVITY D19、D20）。
    peers: [],
    peerSeq: 0,
    occasions: initOccasions(),
  };
  debut(ctx, a, persona.format);
  return a;
}

// 仲間と機会の状態の検査（ACTIVITY D19、D20）。
function checkPeers(state, a) {
  const out = [];
  if (!Array.isArray(a.peers) || !count(a.peerSeq)) return ['peers must be a list with a counter'];
  const ids = new Set();
  const personas = new Set(state.personas.map((p) => p.id));
  for (const p of a.peers) {
    if (typeof p.id !== 'string' || ids.has(p.id)) out.push(`peer ${p.id} id`);
    ids.add(p.id);
    if (!personas.has(p.personaId)) out.push(`peer ${p.id} persona`);
    if (![CREATOR, CLIPPER].includes(p.kind) || !PEER_ORIGINS.includes(p.origin) || !PEER_STATES.includes(p.state)) out.push(`peer ${p.id} kind, origin or state`);
    if (!(nonNeg(p.closeness) && p.closeness <= 100) || typeof p.label !== 'string' || typeof p.nameId !== 'string') out.push(`peer ${p.id} values`);
    for (const k of ['sinceDay', 'stateSinceDay', 'lastDay']) if (!Number.isSafeInteger(p[k])) out.push(`peer ${p.id}.${k}`);
  }
  const o = a.occasions;
  if (!o || typeof o !== 'object' || !Array.isArray(o.anniversaries)) return out.concat('occasions has another shape');
  for (const k of ['dohkiChecked', 'costumeDone', 'birthdayDone', 'selfIntroDone', 'fanArtDone', 'enduranceDone']) if (typeof o[k] !== 'boolean') out.push(`occasions.${k}`);
  for (const k of ['lastCostumeDay', 'lastBirthdayDay']) if (!(o[k] === null || Number.isSafeInteger(o[k]))) out.push(`occasions.${k}`);
  if (!(o.collabNext === null || (o.collabNext && ids.has(o.collabNext.peerId) && ['stream', 'work'].includes(o.collabNext.mode)))) out.push('occasions.collabNext');
  for (const w of a.works) if (w.with !== undefined && !ids.has(w.with)) out.push(`work ${w.id} collab peer`);
  return out;
}

function nonNeg(v) {
  return Number.isFinite(v) && v >= 0;
}

function count(v) {
  return Number.isSafeInteger(v) && v >= 0;
}

// slice.validate(state, params): 問題の一覧（空なら正しい）。
export function validateSlice(state, params) {
  const a = state.areas.activity;
  const out = [];
  if (!a || a.v !== 1) return ['activity slice is missing or has another shape'];
  if (!Object.hasOwn(params.time.distanceShare, a.policy.distance)) out.push('policy.distance is unknown');
  if (!['normal', 'calm'].includes(a.policy.pace)) out.push('policy.pace is unknown');
  if (!(nonNeg(a.fatigue) && a.fatigue <= params.time.fatigueLimit)) out.push('fatigue out of range');
  const au = a.audience;
  for (const k of ['subscribers', 'regulars', 'recentSubViews', 'streamHoursAcc', 'nextSubMilestone']) if (!nonNeg(au[k])) out.push(`audience.${k} must be non-negative`);
  for (const k of ['accG', 'accU']) if (!(nonNeg(au[k]) && au[k] < 1)) out.push(`audience.${k} must be in [0, 1)`);
  // 後継の名義の準備中はチャンネルがない（ERA D8）。
  if (a.channelId !== null) {
    const channel = state.channels.find((c) => c.id === a.channelId);
    if (!channel) out.push('channel is missing');
    else if (channel.subscribers !== au.subscribers) out.push(`subscribers ${au.subscribers} differ from the channel ${channel.subscribers}`);
  }
  if (!state.personas.some((p) => p.id === a.personaId)) out.push('persona is missing');
  const channelIds = new Set(state.channels.map((c) => c.id));
  const releases = new Map(state.releases.map((r) => [r.id, r]));
  const seen = new Set();
  for (const w of a.works) {
    const r = releases.get(w.id);
    if (!r) out.push(`work ${w.id} is not a release`);
    else if (r.status !== 'published' || r.kind !== w.kind || r.publishDate !== w.pub) out.push(`work ${w.id} does not match its release`);
    if (seen.has(w.id)) out.push(`work ${w.id} is duplicated`);
    if (!channelIds.has(w.ch) || (r && r.channelId !== w.ch)) out.push(`work ${w.id} channel`);
    seen.add(w.id);
    for (const k of ['q', 'vr', 'b', 'sb', 'vx', 'wk', 'lw', 'subs']) if (!nonNeg(w[k])) out.push(`work ${w.id}.${k} must be non-negative`);
    if (w.rd.next !== null && !Number.isSafeInteger(w.rd.next)) out.push(`work ${w.id} rediscovery day is not a day`);
    if (!(w.src === null || (typeof w.src === 'string' && w.src !== 'activity')) || !(w.title === null || typeof w.title === 'string')) out.push(`work ${w.id} source is invalid`);
    // 販売本数を数える作品（DREAM D13）は再生を持たず、本数は累計の整数部分。
    if (w.kind === 'voice_product') {
      const sale = w.sale;
      if (!sale || !(nonNeg(sale.sb) && nonNeg(sale.sx) && count(sale.sold) && sale.sold === Math.floor(sale.sx)) || w.vx !== 0 || w.b !== 0) out.push(`work ${w.id} sales are invalid`);
    } else if (w.sale !== undefined) out.push(`work ${w.id} has sales but is not sold`);
    if (out.length > 20) break;
  }
  const cur = a.production.current;
  if (cur) {
    const r = releases.get(cur.releaseId);
    if (!r || r.status !== 'in_production') out.push('production.current is not a release in production');
    if (!(nonNeg(cur.hoursDone) && cur.hoursDone < cur.hoursNeeded)) out.push('production hours out of range');
  }
  if (a.streams.recent.length > params.stream.recentLimit) out.push('too many recent streams');
  for (const s of a.streams.recent) if (!(nonNeg(s.minutes) && count(s.viewerMinutes) && count(s.chat))) out.push('a recent stream has bad numbers');
  for (const src of SALES_SOURCES) if (!nonNeg(a.month.sales[src])) out.push(`month.sales.${src} must be non-negative`);
  if (!(count(a.adoptFrom) && a.adoptFrom <= state.releases.length)) out.push('adoptFrom is out of range');
  if (!count(a.streams.occasionSpecial)) out.push('streams.occasionSpecial must be a count');
  out.push(...checkPeers(state, a));
  for (const e of a.week.subs) if (!(count(e.amount) && SUB_SOURCES.includes(e.source))) out.push('bad week attribution (subscribers)');
  for (const e of a.week.views) if (!(count(e.amount) && VIEW_SOURCES.includes(e.source))) out.push('bad week attribution (views)');
  return out;
}
