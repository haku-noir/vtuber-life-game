// 後日談と観察終了時の描写（LIFE D11。15.3〜15.6）。実際の記録だけを根拠にし、根拠の id（年表の行、人、公開物）と、
// 後日談として足した内容（その後の暮らしの描写）を分けて持つ。後日談は年表・週の記録・グラフに足さない。

import { ageOn, ym } from '../core/calendar.js';
import { SKILL_AXES } from '../core/state.js';
import { lifeOf, mainPersona } from './common.js';
import { render } from './text.js';

const card = (id, when, textKey, args, basis = [], added = []) => ({ id, when, textKey, args, basis, added });
const length = (c) => (render(c.textKey, c.args) ?? '').length;

function lastHistory(life, kind) {
  for (let i = life.history.length - 1; i >= 0; i -= 1) if (life.history[i].kind === kind) return life.history[i];
  return null;
}

function closestFriend(life) {
  const list = life.people.filter((x) => x.kind === 'friend' && x.state === 'normal');
  list.sort((a, b) => b.good - a.good || (a.id < b.id ? -1 : 1));
  return list[0] ?? null;
}

function cohabitingPartner(life) {
  const hh = life.household;
  if (!hh.partnerId || !hh.cohabiting) return null;
  const x = life.people.find((p) => p.id === hh.partnerId && p.state === 'normal');
  return x ?? null;
}

function datingPartner(life) {
  const hh = life.household;
  if (!hh.partnerId || hh.cohabiting) return null;
  return life.people.find((p) => p.id === hh.partnerId && p.state === 'normal') ?? null;
}

function topRelease(state) {
  const list = state.releases.filter((r) => r.status === 'published');
  list.sort((a, b) => b.totals.views - a.totals.views || (a.id < b.id ? -1 : 1));
  return list[0] ?? null;
}

// 活動の仲間の記録（核の出来事の記録のうち、活動の領域が args.peerId を付けたもの。LIFE D16、CONTENT D6）。
// 生活は活動の状態を読まないので、共有した出来事の数は記録の数で数える。最少 epilogue.peerMinEvents 件。
function topPeer(state, minEvents) {
  const byPeer = new Map();
  for (const e of state.events) {
    if (e.area !== 'activity' || !e.args || typeof e.args.peerId !== 'string') continue;
    const cur = byPeer.get(e.args.peerId) ?? { peerId: e.args.peerId, peer: null, kind: 'creator', ids: [], graduated: false };
    cur.ids.push(e.id);
    if (typeof e.args.peer === 'string') cur.peer = e.args.peer;
    if (e.args.peerKind === 'clipper') cur.kind = 'clipper';
    if (e.textKey === 'activity.peer.graduate') cur.graduated = true;
    byPeer.set(e.args.peerId, cur);
  }
  const list = [...byPeer.values()].filter((p) => p.peer !== null && p.ids.length >= minEvents);
  list.sort((a, b) => b.ids.length - a.ids.length || (a.ids[0] < b.ids[0] ? -1 : 1));
  return list[0] ?? null;
}

function topAxis(state) {
  const cur = state.skills.current;
  return SKILL_AXES.reduce((best, a) => (cur[a] > cur[best] ? a : best), SKILL_AXES[0]);
}

function placeCard(life, when, id) {
  const job = life.job;
  const home = life.home;
  const basis = [lastHistory(life, 'job'), lastHistory(life, 'home')].filter(Boolean).map((h) => h.id);
  const added = job.profile === 'none' ? ['job_search'] : [];
  return card(id, when, 'life.epilogue.place', { profile: job.profile, region: home.region, apart: home.apart, metro: home.region === 'metropolitan_area' || home.apart, reason: life.ending ? life.ending.reason : null }, basis, added);
}

function peopleCard(state, life, when, id, textKey = 'life.epilogue.people') {
  const day = Math.min(state.run.date, state.run.endDate - 1);
  const partner = cohabitingPartner(life);
  const dating = partner ? null : datingPartner(life);
  const kids = life.household.children.filter((c) => c.birthDay <= day);
  const friend = closestFriend(life);
  const basis = [...(partner ? [partner.id] : []), ...(dating ? [dating.id] : []), ...kids.map((c) => c.id), ...(friend ? [friend.id] : [])];
  return card(id, when, textKey, {
    partner: partner !== null,
    married: life.household.status === 'married',
    dating: dating !== null,
    kids: kids.length,
    youngestAge: kids.length ? Math.min(...kids.map((c) => ageOn(c.birthDay, day))) : null,
    friend: friend ? friend.origin : null,
  }, basis);
}

// 後日談（最終の活動終了。2〜4枚、合計150〜350字。P-17a）。
function afterword(ctx) {
  const state = ctx.state;
  const life = lifeOf(ctx);
  const [minChars, maxChars] = ctx.params.epilogue.afterwordChars;
  const cards = [placeCard(life, 'months_later', 'e1'), peopleCard(state, life, 'years_later', 'e2')];
  const extra = [];
  const rel = topRelease(state);
  if (rel) extra.push(card('e3', 'legacy', 'life.epilogue.legacy', { kind: rel.kind, year: Number(ym(rel.publishDate).slice(0, 4)) }, [rel.id]));
  const changes = life.history.filter((h) => h.kind === 'persona');
  if (changes.length > 0) extra.push(card('e6', 'legacy', 'life.epilogue.personas', { count: changes.length + 1 }, changes.map((h) => h.id)));
  const peer = topPeer(state, ctx.params.epilogue.peerMinEvents);
  if (peer) extra.push(card('e7', 'legacy', 'life.epilogue.peer', { peer: peer.peer, kind: peer.kind, graduated: peer.graduated }, peer.ids.slice(0, 10), ['memory']));
  const motivation = state.setup.person.life.motivation;
  const axis = topAxis(state);
  extra.push(card('e4', 'values', 'life.epilogue.values', { motivation, axis }, [], [`${motivation}:${axis}`]));
  let total = cards.reduce((a, c) => a + length(c), 0);
  for (const c of extra) {
    if (cards.length >= 4) break;
    if (total + length(c) <= maxChars) {
      cards.push(c);
      total += length(c);
    }
  }
  if (total < minChars) cards.push(card('e5', 'closing', 'life.epilogue.closing', {}, []));
  return { kind: 'afterword', reason: state.run.end.reason, date: state.run.end.date, cards };
}

// 観察終了時の描写（15.4。「まだ活動中」。卒業の文章を使わない。150字以内）。
function snapshot(ctx) {
  const state = ctx.state;
  const life = lifeOf(ctx);
  const status = mainPersona(state).status;
  const maxChars = ctx.params.epilogue.snapshotChars[1];
  const now = card('s1', 'now', 'life.epilogue.now', { status, hiatusKind: life.hiatus ? life.hiatus.kind : null, profile: life.job.profile, region: life.home.region, apart: life.home.apart },
    [lastHistory(life, 'job'), lastHistory(life, 'home'), lastHistory(life, status === 'preparing' ? 'persona' : 'hiatus')].filter(Boolean).map((h) => h.id));
  const cards = [now];
  const people = peopleCard(state, life, 'now', 's2', 'life.epilogue.peopleNow');
  if (length(now) + length(people) <= maxChars) cards.push(people);
  return { kind: 'snapshot', reason: state.run.end.reason, date: state.run.end.date, cards };
}

export function buildEpilogue(ctx) {
  return ctx.state.run.end.reason === 'final_end' ? afterword(ctx) : snapshot(ctx);
}
