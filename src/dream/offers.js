// 企画の提案（DREAM D9）。月初の計画（monthOpen の番号50）で、種類ごとの条件と月ごとの確率で抽選する
// （キー offer|<種類>|<YYYY-MM>、日は offerDay|<種類>|<YYYY-MM>）。確率と条件に夢は入らない。
// 重大選択の提案が同じ月に2つ以上なら1つだけを予定にし、残りは待ちの列に入れる。先に出す種類だけを今の夢で変える。

import { addMonths, monthIndex, nextMonthStart, ym as ymOf } from '../core/calendar.js';
import { sliceOf } from './common.js';
import { defOf } from './defs.js';
import { guestTerms, liveTerms } from './live.js';
import { animeTerms, gameTerms, songTerms, voiceTerms } from './media.js';
import { moveProject, newProject, personaNow, planHours } from './projects.js';

const monthsSince = (day0, day) => monthIndex(day0, day) - 1;

// 提案の条件の材料（今の名義のチャンネルの公開物と能力）。
function factsOf(ctx, persona, channel) {
  let songs = 0;
  let covers = 0;
  let bigViews = false;
  for (const r of ctx.state.releases) {
    if (r.channelId !== channel.id || r.status !== 'published') continue;
    if (r.kind === 'music') covers += 1;
    if (r.kind === 'music' || r.kind === 'music_original') songs += 1;
    if (r.totals.views >= ctx.params.offers.game.minViews) bigViews = true;
  }
  const skills = ctx.skills.get();
  return { months: monthsSince(persona.debutDay, ctx.date), subscribers: channel.subscribers, songs, covers, bigViews, singing: skills.singing, talk: skills.talk, format: persona.format };
}

function renotifyOk(ctx, d, kind) {
  const last = d.offers.last[kind];
  return last === undefined || last === null || monthsSince(last, ctx.date) >= ctx.params.offers[kind].renotifyMonths;
}

// 種類ごとの条件（D9の表）。名義が活動中であることは呼ぶ側で確かめる。
export function offerOpen(ctx, d, kind, f) {
  const O = ctx.params.offers[kind];
  if (kind !== 'fangame' && !renotifyOk(ctx, d, kind)) return false;
  switch (kind) {
    case 'live': return f.months >= O.minMonths && (f.subscribers >= O.minSubscribers || f.songs >= O.minSongs);
    case 'guest': return f.months >= O.minMonths && (f.songs >= O.minSongs || f.singing >= O.minSinging);
    case 'song': return f.months >= O.minMonths && (O.formats.includes(f.format) || f.covers >= O.minCovers || f.singing >= O.minSinging)
      && !d.projects.some((p) => p.kind === 'song' && ['proposed', 'approved', 'in_progress', 'scheduled', 'postponed'].includes(p.status));
    case 'anime': return f.months >= O.minMonths && f.songs >= O.minSongs && f.singing >= O.minSinging;
    case 'voice': return f.months >= O.minMonths && (f.talk >= O.minTalk || O.formats.includes(f.format));
    case 'game': return f.months >= O.minMonths && (f.subscribers >= O.minSubscribers || f.bigViews);
    case 'fangame': return !d.offers.fangame && f.subscribers >= O.minSubscribers;
    default: return false;
  }
}

// 先に出す順（今の夢に関係する種類、ほかは決まった順）。
function priorityOf(ctx, d) {
  const order = ctx.params.offers.order;
  const cur = d.currentId === null ? null : d.dreams.find((m) => m.id === d.currentId);
  const def = cur && cur.status === 'ACTIVE' ? defOf(ctx.params, cur.definitionId) : null;
  const first = def ? ctx.params.offers.dreamKinds[def.kind] ?? [] : [];
  return (kind) => (first.includes(kind) ? first.indexOf(kind) : first.length + order.indexOf(kind));
}

function offerDayOf(ctx, kind, month) {
  const day = ctx.date;
  const span = nextMonthStart(day) - day;
  return day + Math.floor(ctx.rng.uniform('offerDay', kind, month) * span);
}

const TERMS = { live: liveTerms, song: songTerms, anime: animeTerms, voice: voiceTerms, game: gameTerms };

// 提案を企画にして、重大選択を予定にする。観察の終わり以降なら作らない。
function propose(ctx, d, kind, month) {
  const day = offerDayOf(ctx, kind, month);
  if (day >= ctx.state.run.endDate) return false;
  const p = newProject(ctx, d, kind, { day: ctx.date, terms: {} });
  if (!p) return false;
  p.terms = TERMS[kind](ctx, p.id, day);
  ctx.schedule.choice(`dream.${kind}.offer`, day, { projectId: p.id });
  d.offers.last[kind] = ctx.date;
  return true;
}

// ゲスト出演は重大選択にせず、自動で引き受ける（D8、28.6）。
function startGuest(ctx, d, month) {
  const day = offerDayOf(ctx, 'guest', month);
  const p = newProject(ctx, d, 'live', { day: ctx.date, terms: {}, guest: true });
  if (!p) return;
  p.terms = guestTerms(ctx, p.id);
  p.option = 'accept';
  moveProject(p, ctx.date, 'approved', 'guest');
  p.startDay = ctx.date;
  p.dueDay = addMonths(day, p.terms.leadMonths);
  planHours(p, p.terms.main.weeklyHours, ctx.params.live.weights, ctx.date, p.dueDay);
  moveProject(p, ctx.date, 'in_progress', 'start');
  d.offers.last.guest = ctx.date;
}

// 月初の計画（番号50）。
export function planOffers(ctx) {
  const d = sliceOf(ctx.state);
  const P = ctx.params.offers;
  const month = ymOf(ctx.date);
  // 待ちの列は queueMonths か月で消える。
  d.offers.queue = d.offers.queue.filter((q) => monthIndex(q.day, ctx.date) - 1 < P.queueMonths);
  const now = personaNow(ctx);
  if (!now.active) return;
  const f = factsOf(ctx, now.persona, now.channel);
  const hits = [];
  for (const kind of P.order) {
    if (offerOpen(ctx, d, kind, f) && ctx.rng.chance(P[kind].chance, 'offer', kind, month)) hits.push({ kind, day: ctx.date });
  }
  if (offerOpen(ctx, d, 'guest', f) && ctx.rng.chance(P.guest.chance, 'offer', 'guest', month)) startGuest(ctx, d, month);
  if (offerOpen(ctx, d, 'fangame', f) && ctx.rng.chance(P.fangame.chance, 'offer', 'fangame', month)) {
    d.offers.fangame = true;
    ctx.events.record({ category: 'daily', track: 'v', visibility: 'public', textKey: 'dream.fangame', args: {}, targetIds: [], date: ctx.date });
  }
  // 待ちの列から出すときも条件を確かめ直す。重大選択の提案を待っている企画があれば、今月は新しく出さない。
  const waiting = d.projects.some((p) => p.status === 'proposed' && !p.guest);
  const queued = d.offers.queue.filter((q) => offerOpen(ctx, d, q.kind, f) && !hits.some((h) => h.kind === q.kind));
  const rank = priorityOf(ctx, d);
  const all = [...queued, ...hits].sort((x, y) => (rank(x.kind) - rank(y.kind)) || (x.day - y.day));
  let rest = all;
  if (!waiting && all.length > 0 && propose(ctx, d, all[0].kind, month)) rest = all.slice(1);
  d.offers.queue = rest.slice(0, P.queueMax).map((q) => ({ kind: q.kind, day: q.day }));
}

