// オリジナル曲・アニメの主題歌・声の仕事・ゲーム化（DREAM D12）。選考・クレジット・公開物・販売を別々の記録にし、
// 人気だけで採用を確約しない（28.4）。名前はテスト用のIDだけで、作品名・役名・スタッフ名を作らない（D8、28.4）。

import { addMonths } from '../core/calendar.js';
import { nextDreamId } from './common.js';
import {
  moveProject, payReserved, personaNow, planHours, projectEvent, readiness, receive, settleCancel,
} from './projects.js';

const between = (lo, hi, u) => lo + Math.floor(u * (hi - lo + 1));
const yenBetween = (lo, hi, u) => Math.floor((lo + u * (hi - lo)) / 10000) * 10000;
const pickKey = (ctx, weights, ...keys) => {
  const names = Object.keys(weights);
  return names[ctx.rng.weighted(names.map((k) => weights[k]), ...keys)];
};
const pickName = (ctx, list, ...keys) => list[Math.floor(ctx.rng.uniform(...keys) * list.length)];

export const SLOT_CREDITS = Object.freeze({ op: 'anime_op', ed: 'anime_ed', insert: 'anime_insert' });
const work = (row) => ({ workNameId: row.id, workName: row.value });
const gameName = (row) => ({ nameId: row.id, name: row.value });

// 提案の時に固定する条件（キー project|<id>|<用途>）。
export function songTerms(ctx, id) {
  const S = ctx.params.song;
  const costYen = yenBetween(S.costYen[0], S.costYen[1], ctx.rng.uniform('project', id, 'cost'));
  const hours = between(S.hours[0], S.hours[1], ctx.rng.uniform('project', id, 'hours'));
  return {
    costYen, hours, months: between(S.months[0], S.months[1], ctx.rng.uniform('project', id, 'months')),
    cheaperCostYen: Math.floor((costYen * S.cheaper.cost) / 10000) * 10000, cheaperHours: Math.round(hours * S.cheaper.hours),
  };
}

export function animeTerms(ctx, id) {
  const A = ctx.params.anime;
  return {
    slot: pickKey(ctx, A.slotWeights, 'project', id, 'slot'),
    route: pickKey(ctx, A.routeWeights, 'project', id, 'route'),
    recordHours: A.recordHours,
    feeYen: yenBetween(A.feeYen[0], A.feeYen[1], ctx.rng.uniform('project', id, 'fee')),
    ...work(pickName(ctx, ctx.params.names.anime, 'project', id, 'work')),
  };
}

export function voiceTerms(ctx, id) {
  const V = ctx.params.voice;
  return {
    workKind: pickKey(ctx, V.kindWeights, 'project', id, 'workKind'),
    roleSize: pickKey(ctx, V.roleWeights, 'project', id, 'roleSize'),
    hours: V.hours,
    months: V.months,
    feeYen: yenBetween(V.feeYen[0], V.feeYen[1], ctx.rng.uniform('project', id, 'fee')),
    ...work(pickName(ctx, ctx.params.names.voiceWorks, 'project', id, 'work')),
  };
}

export function gameTerms(ctx, id) {
  const G = ctx.params.game;
  return {
    devMonths: between(G.devMonths[0], G.devMonths[1], ctx.rng.uniform('project', id, 'devMonths')),
    licenseFeeYen: yenBetween(G.licenseFeeYen[0], G.licenseFeeYen[1], ctx.rng.uniform('project', id, 'license')),
    royaltyShare: G.royaltyShare,
    priceYen: G.priceYen,
    ...gameName(pickName(ctx, ctx.params.names.games, 'project', id, 'name')),
  };
}

const inside = (day, from, to) => day !== null && day >= from && day < to;

// ---- オリジナル曲 ----

// 制作の時間が済んだ（か、期間の上限の announceDays 日前になった）期間に告知し、約2週間後（上限の日まで）に公開する。
export function songStep(ctx, d, p, from, to) {
  if (p.status === 'in_progress' && p.announceDay === null) {
    const S = ctx.params.song;
    const deadline = p.dueDay;
    if (p.hoursDone >= p.hoursNeeded || from >= deadline - S.announceDays) {
      p.announceDay = from;
      p.dueDay = Math.min(from + S.announceDays, deadline);
      projectEvent(ctx, p, 'dream.song.announced', { dueDay: p.dueDay }, { day: from });
      moveProject(p, from, 'scheduled', 'announced');
      return true;
    }
    return false;
  }
  if (p.status === 'scheduled' && inside(p.dueDay, from, to)) {
    const day = p.dueDay;
    const now = personaNow(ctx);
    if (!now.channel) {
      settleCancel(ctx, p, 'songCost', day);
      projectEvent(ctx, p, 'dream.song.cancelled', { reason: 'no_channel' }, { day, visibility: 'private', track: 'life' });
      moveProject(p, day, 'cancelled', 'no_channel');
      return true;
    }
    const eventId = projectEvent(ctx, p, 'dream.song.released', { cheaper: p.option === 'cheaper', ready: readiness(p) >= 1 }, { day, category: 'milestone' });
    const releaseId = ctx.release.create({
      channelId: now.channel.id, kind: 'music_original',
      data: { source: 'dream', projectId: p.id, eventId, official: true, fullLength: true, mainVocal: true },
    });
    ctx.release.publish(releaseId, day);
    p.resultIds.push(releaseId);
    payReserved(ctx, p, 'songCost', day);
    moveProject(p, day, 'completed', 'released');
    return true;
  }
  return false;
}

// ---- アニメの主題歌 ----

// 1か月後に選考の結果、選ばれたら2か月後に採用の発表、6か月後に放送（収録が済んでいれば）。
export function animeStep(ctx, d, p, from, to) {
  const A = ctx.params.anime;
  if (p.status === 'in_progress' && p.checkDay !== null && inside(p.checkDay, from, to)) {
    const day = p.checkDay;
    p.checkDay = null;
    const singing = ctx.skills.get().singing;
    const chance = Math.min(1, A.selectChance[p.terms.route] * (0.5 + singing / 100));
    if (!ctx.rng.chance(chance, 'project', p.id, 'select')) {
      projectEvent(ctx, p, 'dream.anime.notSelected', { slot: p.terms.slot, workNameId: p.terms.workNameId, workName: p.terms.workName }, { day, visibility: 'private', track: 'life' });
      moveProject(p, day, 'cancelled', 'not_selected');
      return true;
    }
    p.announceDay = addMonths(day, A.announceMonths);
    p.dueDay = addMonths(day, A.airMonths);
    // 収録は放送の1か月前までに済ませる計画にする（放送の日の判断は前の期間までの時間を使う。D8）。
    const until = Math.max(day + 7, addMonths(p.dueDay, -1));
    planHours(p, (A.recordHours * 7) / (until - day), A.weights, day, until);
    p.hoursNeeded = A.recordHours;
    p.history.push({ day, from: p.status, to: p.status, reason: 'selected' });
    return true;
  }
  if (p.status === 'in_progress' && p.announceDay !== null && inside(p.announceDay, from, to)) {
    projectEvent(ctx, p, 'dream.anime.announced', { slot: p.terms.slot, workNameId: p.terms.workNameId, workName: p.terms.workName, dueDay: p.dueDay }, { day: p.announceDay });
    moveProject(p, p.announceDay, 'scheduled', 'announced');
    return true;
  }
  if (['in_progress', 'scheduled'].includes(p.status) && p.checkDay === null && inside(p.dueDay, from, to)) {
    const day = p.dueDay;
    const now = personaNow(ctx);
    if (p.hoursDone + 1e-9 < p.hoursNeeded || !now.channel) {
      const announced = p.eventIds.length > 0;
      projectEvent(ctx, p, 'dream.anime.missed', { slot: p.terms.slot, workNameId: p.terms.workNameId, workName: p.terms.workName }, { day, visibility: announced ? 'public' : 'private', track: announced ? 'v' : 'life' });
      moveProject(p, day, 'cancelled', 'not_recorded');
      return true;
    }
    const creditId = nextDreamId(d, 'credit');
    const eventId = projectEvent(ctx, p, 'dream.anime.aired', { slot: p.terms.slot, workNameId: p.terms.workNameId, workName: p.terms.workName }, { day, category: 'milestone', targetIds: [creditId] });
    const releaseId = ctx.release.create({
      channelId: now.channel.id, kind: 'music_original',
      data: { source: 'dream', projectId: p.id, eventId, creditId, official: true, fullLength: true, mainVocal: true, title: `${p.terms.workName} ${SLOT_TITLES[p.terms.slot]}` },
    });
    ctx.release.publish(releaseId, day);
    d.credits.push({ id: creditId, projectId: p.id, personaId: now.persona.id, kind: SLOT_CREDITS[p.terms.slot], workNameId: p.terms.workNameId, role: 'vocal', day, eventId, releaseId });
    p.resultIds.push(creditId, releaseId);
    receive(ctx, p, 'animeFee', p.terms.feeYen, day);
    moveProject(p, day, 'completed', 'aired');
    return true;
  }
  return false;
}

const SLOT_TITLES = Object.freeze({ op: 'OP', ed: 'ED', insert: '挿入歌' });

export function nameText(list, id) {
  const row = list.find((x) => x.id === id);
  return row ? row.value : id;
}

// ---- 声の仕事 ----

// 引き受けてから声の仕事の月数の間に収録し、出演の公開の日にクレジットと謝礼を記録する（夢の達成にしない）。
export function voiceStep(ctx, d, p, from, to) {
  if (!['in_progress', 'scheduled'].includes(p.status) || !inside(p.dueDay, from, to)) return false;
  const day = p.dueDay;
  const now = personaNow(ctx);
  if (p.hoursDone + 1e-9 < p.hoursNeeded) {
    projectEvent(ctx, p, 'dream.voice.missed', { workKind: p.terms.workKind, workNameId: p.terms.workNameId, workName: p.terms.workName }, { day, visibility: 'private', track: 'life' });
    moveProject(p, day, 'cancelled', 'not_recorded');
    return true;
  }
  const creditId = nextDreamId(d, 'credit');
  const eventId = projectEvent(ctx, p, 'dream.voice.released', { workKind: p.terms.workKind, roleSize: p.terms.roleSize, workNameId: p.terms.workNameId, workName: p.terms.workName }, { day, category: 'milestone', targetIds: [creditId] });
  d.credits.push({ id: creditId, projectId: p.id, personaId: now.persona.id, kind: 'voice_role', workNameId: p.terms.workNameId, role: p.terms.roleSize, day, eventId, releaseId: null });
  p.resultIds.push(creditId);
  receive(ctx, p, 'voiceFee', p.terms.feeYen, day);
  moveProject(p, day, 'completed', 'released');
  return true;
}

// ---- ゲーム化 ----

// 承認の4か月後に制作発表、開発の期間（と固定した遅れ）の終わりに公開。承認のときに引いた中止なら、その日に中止。
export function gameStep(ctx, d, p, from, to) {
  if (p.status === 'in_progress' && p.announceDay !== null && inside(p.announceDay, from, to)) {
    projectEvent(ctx, p, 'dream.game.announced', { nameId: p.terms.nameId, name: p.terms.name, dueDay: p.dueDay }, { day: p.announceDay });
    moveProject(p, p.announceDay, 'scheduled', 'announced');
    return true;
  }
  if (!['in_progress', 'scheduled', 'postponed'].includes(p.status) || !inside(p.dueDay, from, to)) return false;
  const day = p.dueDay;
  if (p.risk.cancel && !p.risk.used) {
    p.risk.used = true;
    projectEvent(ctx, p, 'dream.game.cancelled', { nameId: p.terms.nameId, name: p.terms.name }, { day });
    moveProject(p, day, 'cancelled', 'external');
    return true;
  }
  if (p.risk.delayMonths > 0 && !p.risk.used) {
    p.risk.used = true;
    const was = p.dueDay;
    p.dueDay = addMonths(p.dueDay, p.risk.delayMonths);
    projectEvent(ctx, p, 'dream.game.delayed', { nameId: p.terms.nameId, name: p.terms.name, from: was, dueDay: p.dueDay }, { day });
    moveProject(p, day, 'postponed', 'external');
    return true;
  }
  const now = personaNow(ctx);
  const gameId = nextDreamId(d, 'game');
  const eventId = projectEvent(ctx, p, 'dream.game.released', { nameId: p.terms.nameId, name: p.terms.name }, { day, category: 'milestone', targetIds: [gameId] });
  const G = ctx.params.game;
  const [lo, hi] = G.salesVariation;
  d.games.push({
    id: gameId, projectId: p.id, personaId: now.persona.id, nameId: p.terms.nameId, official: true, central: true, complete: true, day, eventId,
    subscribersAtRelease: now.channel ? now.channel.subscribers : 0,
    variation: Math.round((lo + (hi - lo) * ctx.rng.uniform('project', p.id, 'salesVariation')) * 1e6) / 1e6,
    sales: [],
  });
  p.resultIds.push(gameId);
  moveProject(p, day, 'completed', 'released');
  return true;
}
