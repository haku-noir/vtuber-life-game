// 仲間と関係の連鎖（CONTENT D3、D5、ACTIVITY D19）。仲間は名義に属する架空の活動者（同期、リレー・大会で知り合った相手）と
// 切り抜きの投稿者。出会い・親しさ・状態を活動の状態に持ち、共有した出来事は核の出来事の記録（args.peerId）に残す。
// 仲間の出来事の記録には、生活の後日談が読む引数 peerId・peer・peerKind を付ける（LIFE D16）。登録者・再生は変えない。

import { addMonths, ym } from '../core/calendar.js';
import { pow } from '../core/detmath.js';
import { slice } from './common.js';
import { themeLabel } from './formats.js';

export const CREATOR = 'creator';
export const CLIPPER = 'clipper';
export const PEER_ORIGINS = Object.freeze(['dohki', 'relay', 'contest', 'clip']);
export const PEER_STATES = Object.freeze(['active', 'distant', 'graduated']);

// 今の名義の仲間。
export function peersOf(a) {
  return a.peers.filter((p) => p.personaId === a.personaId);
}

export function creatorsOf(a, states = ['active']) {
  return peersOf(a).filter((p) => p.kind === CREATOR && states.includes(p.state));
}

export const peerArgs = (peer, extra = {}) => ({ peerId: peer.id, peer: peer.label, peerKind: peer.kind, ...extra });

// 名前は台帳のテスト用のID（peers.names）から、まだ使っていないものを順に使う。使い切ったら番号の順に重ねて使う。
function nameFor(ctx, a) {
  const names = ctx.params.peers.names;
  const used = new Set(a.peers.map((p) => p.nameId));
  return names.find((n) => !used.has(n.id)) ?? names[a.peerSeq % names.length];
}

// 新しい仲間（名義の仲間が peers.max 人に届いていたら作らず null）。
export function makePeer(ctx, a, { origin, kind = CREATOR, closeness }) {
  if (peersOf(a).length >= ctx.params.peers.max) return null;
  const name = nameFor(ctx, a);
  a.peerSeq += 1;
  const peer = {
    id: `pf${a.peerSeq}`,
    personaId: a.personaId,
    nameId: name.id,
    label: name.value,
    kind,
    origin,
    sinceDay: ctx.date,
    closeness,
    state: 'active',
    stateSinceDay: ctx.date,
    lastDay: ctx.date,
  };
  a.peers.push(peer);
  return peer;
}

// 一緒に何かをした: 親しさを足し、疎遠なら活動に戻す。戻したら true。
export function touchPeer(ctx, peer, gain) {
  peer.closeness = Math.min(100, peer.closeness + gain);
  peer.lastDay = ctx.date;
  if (peer.state === 'distant') {
    peer.state = 'active';
    peer.stateSinceDay = ctx.date;
    return true;
  }
  return false;
}

// 親しさの重みで1人を選ぶ（疎遠の仲間は重み distantWeight 倍）。
function pickPartner(ctx, list, purpose) {
  const w = ctx.params.peers.collab.distantWeight;
  const weights = list.map((p) => (p.closeness + 1) * (p.state === 'distant' ? w : 1));
  return list[ctx.rng.weighted(weights, purpose, ctx.date)];
}

function pickAny(ctx, list, purpose) {
  return list[Math.floor(ctx.rng.uniform(purpose, ctx.date) * list.length)];
}

function activeChannel(ctx) {
  const a = slice(ctx);
  if (a.channelId === null) return false;
  const persona = ctx.persona.get(a.personaId);
  return persona.status === 'active' && ctx.channel.get(a.channelId).closedDate === null;
}

// その仲間と前にコラボをしたか（核の出来事の記録で数える）。
function collabsWith(ctx, peerId) {
  return ctx.state.events.filter((e) => e.area === 'activity' && e.textKey === 'activity.peer.collab' && e.args && e.args.peerId === peerId).length;
}

// 月初の更新（番号33）: 共有した出来事が peers.distantMonths ない活動者の仲間を疎遠にする（記録しない）。
export function updatePeers(ctx) {
  const a = slice(ctx);
  for (const p of a.peers) {
    if (p.kind !== CREATOR || p.state !== 'active') continue;
    if (ctx.date >= addMonths(p.lastDay, ctx.params.peers.distantMonths)) {
      p.state = 'distant';
      p.stateSinceDay = ctx.date;
    }
  }
}

const base = { version: 1, track: 'v', visibility: 'public' };

// 同期（EV15 の同期の部分）: 名義のデビューの後の最初の境界で、デビューのときの所属の大きさで1〜2人。名義ごとに1回。
const dohki = {
  ...base,
  id: 'activity.peer.dohki',
  textKey: 'activity.peer.dohki',
  category: 'milestone',
  trigger: 'boundary',
  eligible: (ctx) => activeChannel(ctx) && !slice(ctx).occasions.dohkiChecked,
  apply: (ctx) => {
    const a = slice(ctx);
    a.occasions.dohkiChecked = true;
    const agency = ctx.world.at(ctx.date, a.personaId).persona.agency;
    const n = agency ? ctx.params.peers.dohki[agency.size] ?? 0 : 0;
    const made = [];
    for (let i = 0; i < n; i += 1) {
      const p = makePeer(ctx, a, { origin: 'dohki', closeness: ctx.params.peers.dohki.closeness });
      if (p) made.push(p);
    }
    if (made.length === 0) return false;
    // 1つの記録に仲間は1人（LIFE D16）。最後の1人はこの出来事の記録になり、ほかは同じ文の記録を先に足す（仲間の番号の順に並ぶ）。
    for (const p of made.slice(0, -1)) {
      ctx.events.record({ category: 'milestone', track: 'v', visibility: 'public', textKey: 'activity.peer.dohki', args: peerArgs(p, { agency: agency.label }), targetIds: [a.channelId] });
    }
    return { args: peerArgs(made[made.length - 1], { agency: agency.label }), targetIds: [a.channelId] };
  },
};

// リレー企画（EV71）: 新しい仲間に出会うか、仲間と一緒に参加する。
const relay = {
  ...base,
  id: 'activity.peer.relay',
  textKey: 'activity.peer.relay',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.peers.relay.monthly,
  eligible: activeChannel,
  apply: (ctx) => {
    const a = slice(ctx);
    const r = ctx.params.peers.relay;
    if (ctx.rng.chance(r.newPeer, 'peerRelayNew', ctx.date)) {
      const p = makePeer(ctx, a, { origin: 'relay', closeness: r.closeness });
      if (p) return { args: peerArgs(p, { newPeer: true }) };
    }
    const list = creatorsOf(a, ['active', 'distant']);
    if (list.length === 0) return { args: { newPeer: false } };
    const p = pickAny(ctx, list, 'peerRelay');
    touchPeer(ctx, p, r.gain);
    return { args: peerArgs(p, { newPeer: false }) };
  },
};

// コラボ（EV05）: 親しさの重みで相手を選び、生配信をする人は次の定期の配信を、しない人は次に公開する作品をコラボにする。
const collab = {
  ...base,
  id: 'activity.peer.collab',
  textKey: 'activity.peer.collab',
  category: 'milestone',
  trigger: 'monthly',
  weight: (ctx) => {
    const c = ctx.params.peers.collab;
    const format = ctx.persona.get(slice(ctx).personaId).format;
    return Math.min(1, c.monthly * (c.formatFactor[format] ?? 1));
  },
  eligible: (ctx) => activeChannel(ctx) && creatorsOf(slice(ctx), ['active', 'distant']).length > 0,
  apply: (ctx) => {
    const a = slice(ctx);
    const p = pickPartner(ctx, creatorsOf(a, ['active', 'distant']), 'peerCollab');
    const first = collabsWith(ctx, p.id) === 0;
    // 疎遠からの再会（2回目からのコラボだけ「久しぶり」。はじめてのコラボは「はじめて」）。
    const reunion = touchPeer(ctx, p, ctx.params.peers.collab.gain) && !first;
    const mode = ctx.persona.get(a.personaId).liveMode === 'regular' ? 'stream' : 'work';
    a.occasions.collabNext = { peerId: p.id, mode };
    return { args: peerArgs(p, { mode, first, reunion }), line: first || reunion };
  },
};

// サーバー・大会の企画（EV11）: ゲームの技術がある人だけ。生配信をしない人は動画で参加する（配信を始めさせない）。
const contest = {
  ...base,
  id: 'activity.peer.contest',
  textKey: 'activity.peer.contest',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.peers.contest.monthly,
  eligible: (ctx) => activeChannel(ctx) && ctx.skills.get().gaming >= ctx.params.peers.contest.gamingSkill,
  apply: (ctx) => {
    const a = slice(ctx);
    const c = ctx.params.peers.contest;
    const mode = ctx.persona.get(a.personaId).liveMode === 'regular' ? 'stream' : 'video';
    if (ctx.rng.chance(c.newPeer, 'peerContestNew', ctx.date)) {
      const p = makePeer(ctx, a, { origin: 'contest', closeness: c.closeness });
      if (p) return { args: peerArgs(p, { mode, newPeer: true }) };
    }
    const list = creatorsOf(a, ['active']);
    if (list.length === 0) return { args: { mode, newPeer: false } };
    const p = pickAny(ctx, list, 'peerContest');
    touchPeer(ctx, p, c.gain);
    return { args: peerArgs(p, { mode, newPeer: false }) };
  },
};

// 切り抜きの元になれるもの: 今のチャンネルの公開済みの作品で再生が peers.clip.minViews 以上のものと、
// 直近の配信で同接の多かったもの（peers.clip.minConcurrent 以上）。未公開の収録・私的な会話は元にしない（AT79）。
function clipWorks(ctx, a) {
  return a.works.filter((w) => w.ch === a.channelId && w.vx >= ctx.params.peers.clip.minViews);
}

function clipStream(ctx, a) {
  return a.streams.recent.some((s) => (s.peak ?? s.average) >= ctx.params.peers.clip.minConcurrent);
}

// 元を選ぶ: 作品は再生の多さの重みで選び（同じ作品ばかりにならない）、作品がなければ配信。
function clipSource(ctx, a) {
  const works = clipWorks(ctx, a);
  if (works.length > 0) {
    const w = works[ctx.rng.weighted(works.map((x) => x.vx + 1), 'peerClipSource', ctx.date)];
    return { source: 'work', kind: w.kind, theme: w.theme, themeLabel: themeLabel(ctx.params, w.kind, w.theme), no: w.no, title: w.title };
  }
  return clipStream(ctx, a) ? { source: 'stream' } : null;
}

// 切り抜き（EV06）: 切り抜きの投稿者（名義に1人）が、公開済みの作品・配信だけを元に切り抜きを作る。
const clip = {
  ...base,
  id: 'activity.peer.clip',
  textKey: 'activity.peer.clip',
  category: 'daily',
  trigger: 'monthly',
  weight: (ctx) => ctx.params.peers.clip.monthly,
  eligible: (ctx) => activeChannel(ctx) && (clipWorks(ctx, slice(ctx)).length > 0 || clipStream(ctx, slice(ctx))),
  apply: (ctx) => {
    const a = slice(ctx);
    const C = ctx.params.peers.clip;
    let p = peersOf(a).find((x) => x.kind === CLIPPER) ?? null;
    if (!p) p = makePeer(ctx, a, { origin: 'clip', kind: CLIPPER, closeness: C.closeness });
    if (!p) return false;
    touchPeer(ctx, p, C.gain);
    return { args: peerArgs(p, clipSource(ctx, a)) };
  },
};

// 仲間の卒業を見送る（EV90）: 出会って peers.graduate.afterMonths 以上の活動者の仲間の、1人ずつの月の確率。
function graduatable(ctx) {
  const after = ctx.params.peers.graduate.afterMonths;
  return creatorsOf(slice(ctx), ['active']).filter((p) => ctx.date >= addMonths(p.sinceDay, after));
}

const graduate = {
  ...base,
  id: 'activity.peer.graduate',
  textKey: 'activity.peer.graduate',
  category: 'milestone',
  trigger: 'monthly',
  weight: (ctx) => 1 - pow(1 - ctx.params.peers.graduate.monthly, graduatable(ctx).length),
  eligible: (ctx) => activeChannel(ctx) && graduatable(ctx).length > 0,
  apply: (ctx) => {
    const p = pickAny(ctx, graduatable(ctx), 'peerGraduate');
    p.state = 'graduated';
    p.stateSinceDay = ctx.date;
    p.lastDay = ctx.date;
    return { args: peerArgs(p), line: true };
  },
};

export const PEER_EVENTS = Object.freeze([dohki, relay, collab, contest, clip, graduate]);

// 結果の振り返りの節「仲間との関係」（活動の帯の番号11。CONTENT D5）: 名義ごとに、仲間1人を1行の連鎖で書く。
// 仲間がいない人生では、そのことを1行で書く（核は登録した節を必ず出す）。
export function peersSection(ctx) {
  const state = ctx.state;
  const a = slice(ctx);
  if (a.peers.length === 0) return { titleKey: 'activity.summary.peers', args: {}, blocks: [{ type: 'text', textKey: 'activity.summary.noPeers', args: {} }] };
  const counts = new Map();
  const graduatedDay = new Map();
  for (const e of state.events) {
    if (e.area !== 'activity' || !e.args || typeof e.args.peerId !== 'string') continue;
    const kind = e.textKey.split('.').pop();
    const c = counts.get(e.args.peerId) ?? {};
    c[kind] = (c[kind] ?? 0) + 1;
    counts.set(e.args.peerId, c);
    if (kind === 'graduate') graduatedDay.set(e.args.peerId, e.date);
  }
  const blocks = [];
  for (const persona of state.personas) {
    const list = a.peers.filter((p) => p.personaId === persona.id);
    if (list.length === 0) continue;
    if (state.personas.length > 1) blocks.push({ type: 'text', textKey: 'activity.summary.peersOf', args: { label: persona.label } });
    blocks.push({
      type: 'rows',
      rows: list.map((p) => ({
        date: p.sinceDay,
        textKey: 'activity.summary.peerRow',
        args: { peer: p.label, kind: p.kind, origin: p.origin, state: p.state, counts: counts.get(p.id) ?? {}, graduatedYm: graduatedDay.has(p.id) ? ym(graduatedDay.get(p.id)) : null },
      })),
    });
  }
  return { titleKey: 'activity.summary.peers', args: {}, blocks };
}
