// 生活の出来事と選択で共有する小さな関数（人の選び方、再発間隔、提示の回数、月数）。

import { addMonths, fromDay } from '../core/calendar.js';
import { lifeOf, mainPersona, newPerson } from './state.js';

export { lifeOf, mainPersona };

export const isActive = (ctx) => mainPersona(ctx.state).status === 'active';
export const isOnHiatus = (ctx) => mainPersona(ctx.state).status === 'hiatus';
export const isEnded = (ctx) => mainPersona(ctx.state).status === 'ended';

// 最初のデビュー（開始の日）から months か月以上たったか（日付で数える）。中の人の活動の経験の長さ。
export function debutAtLeast(ctx, months, day = ctx.date) {
  return day >= addMonths(ctx.state.run.startDate, months);
}

// 今の名義のデビューの日から months か月以上たったか（ERA D8。最初の名義は開始の日）。
export function personaDebutAtLeast(ctx, months, day = ctx.date) {
  return day >= addMonths(mainPersona(ctx.state).debutDay, months);
}

export function atLeastMonthsAfter(day, since, months) {
  return day >= addMonths(since, months);
}

export const isMonthStart = (day) => fromDay(day).d === 1;

// 定義の出来事・選択が前に起きた日と回数（核の記録 eventMeta。選択は出たときに数える）。
export function occurrence(ctx, defId) {
  const meta = ctx.state.eventMeta[defId];
  return meta ? { count: meta.count, lastDay: meta.lastDay } : { count: 0, lastDay: null };
}

// 再発間隔（月）と一周の上限を満たすか。
export function allowedAgain(ctx, defId, { intervalMonths = 0, maxPerRun = Infinity } = {}) {
  const { count, lastDay } = occurrence(ctx, defId);
  if (count >= maxPerRun) return false;
  return lastDay === null || atLeastMonthsAfter(ctx.date, lastDay, intervalMonths);
}

export const friendsNormal = (life) => life.people.filter((x) => x.kind === 'friend' && x.state === 'normal');
export const friendsCount = (life) => life.people.filter((x) => x.kind === 'friend' && x.state !== 'ended').length;

export function partnerOf(life) {
  if (!life.household.partnerId) return null;
  const p = life.people.find((x) => x.id === life.household.partnerId);
  return p && p.state === 'normal' ? p : null;
}

export function acquaintanceOf(life) {
  return life.people.find((x) => x.kind === 'acquaintance' && x.state === 'normal') ?? null;
}

// 重みに比例して人を1人選ぶ（キー life|event|<id>|<日>|who）。
export function pickPerson(ctx, list, defId, weightOf = (x) => Math.max(1, x.good)) {
  if (list.length === 0) return null;
  const i = ctx.rng.weighted(list.map(weightOf), 'event', defId, ctx.date, 'who');
  return list[i];
}

export function addNewPerson(ctx, { prefix, kind, origin, good, knowsActivity }) {
  const life = lifeOf(ctx);
  const counter = prefix === 'fr' ? 'friend' : 'partner';
  const id = `${prefix}${life.nextIds[counter]}`;
  life.nextIds[counter] += 1;
  const person = newPerson({ id, kind, origin, sinceDay: ctx.date, good, knowsActivity });
  life.people.push(person);
  return person;
}

export function setPersonState(x, state, day) {
  x.state = state;
  x.stateSinceDay = day;
}

export const clampScore = (v) => Math.min(100, Math.max(0, v));

// 期限付きの調整を足す（LIFE D3）。
export function addModifier(ctx, { kind, factor = 1, hours = 0, fromDay = ctx.date, untilDay }) {
  const life = lifeOf(ctx);
  const id = `lm${life.nextIds.modifier}`;
  life.nextIds.modifier += 1;
  life.modifiers.push({ id, kind, factor, hours, fromDay, untilDay, eventId: null });
  return id;
}

// 円を刻みで切り捨てる。
export const floorTo = (yen, step) => Math.floor(yen / step) * step;

// その日の段階の乱数で [lo, hi] の整数を引く（刻み step）。
export function drawInt(stream, [lo, hi], step = 1) {
  return lo + step * stream.int(Math.floor((hi - lo) / step) + 1);
}
