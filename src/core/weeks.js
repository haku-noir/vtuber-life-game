// 週の記録（ARCHITECTURE D4。付録A.2、6.1、6.4、17.1）。
// 活動は期間ごとに ctx.metrics で足し、核が週末に WeeklySnapshot を確定する。

import { assertAmount, assertCount, assertJson } from './state.js';
import { findChannel } from './entities.js';

const COUNT_FIELDS = Object.freeze(['newSubscribers', 'unsubscribers', 'videoViews', 'liveChatCount', 'workCommentCount']);
const MINUTE_FIELDS = Object.freeze(['regularStreamMinutes', 'regularViewerMinutes']);
const MAX_FIELDS = Object.freeze(['specialPeakConcurrent']);
export const METRIC_FIELDS = Object.freeze([...COUNT_FIELDS, ...MINUTE_FIELDS, ...MAX_FIELDS]);

function emptyAcc(subscribersStart) {
  return {
    subscribersStart,
    newSubscribers: 0,
    unsubscribers: 0,
    regularStreamMinutes: 0,
    regularViewerMinutes: 0,
    specialPeakConcurrent: null,
    videoViews: 0,
    liveChatCount: 0,
    workCommentCount: 0,
    attribution: null,
  };
}

function channelOpenAt(channel, day) {
  return channel.openedDate <= day && (channel.closedDate === null || channel.closedDate > day);
}

export function openWeek(state, index, startDate) {
  const channels = {};
  for (const channel of state.channels) {
    if (channelOpenAt(channel, startDate)) channels[channel.id] = emptyAcc(channel.subscribers);
  }
  state.week = { index, startDate, firstEventIndex: state.events.length, channels };
}

// 週の途中で開いた後継のチャンネルを、進行中の週の集計に入れる（D4。最初の週は週の始まりの日を startDate に持つ）。
export function openChannelInWeek(state, channel) {
  if (state.week && !state.week.channels[channel.id]) state.week.channels[channel.id] = emptyAcc(channel.subscribers);
}

function accFor(state, channelId) {
  const channel = findChannel(state, channelId);
  if (channel.closedDate !== null) throw new RangeError(`channel ${channelId} is closed`);
  if (!state.week) throw new RangeError('no week is open');
  if (!state.week.channels[channelId]) state.week.channels[channelId] = emptyAcc(channel.subscribers);
  return { channel, acc: state.week.channels[channelId] };
}

export function metricsApi(state, win) {
  return Object.freeze({
    add(channelId, field, value) {
      if (!['period', 'afterPeriod'].includes(win.phase)) throw new RangeError(`metrics.add is not allowed in ${win.phase}`);
      const { channel, acc } = accFor(state, channelId);
      if (COUNT_FIELDS.includes(field)) assertCount(value, field);
      else if (MINUTE_FIELDS.includes(field)) assertAmount(value, field);
      else throw new RangeError(`metrics.add does not take ${field}`);
      if (field === 'newSubscribers') channel.subscribers += value;
      if (field === 'unsubscribers') {
        if (value > channel.subscribers) throw new RangeError(`unsubscribers ${value} exceed subscribers ${channel.subscribers}`);
        channel.subscribers -= value;
      }
      acc[field] += value;
    },
    max(channelId, field, value) {
      if (!['period', 'afterPeriod'].includes(win.phase)) throw new RangeError(`metrics.max is not allowed in ${win.phase}`);
      if (!MAX_FIELDS.includes(field)) throw new RangeError(`metrics.max does not take ${field}`);
      assertCount(value, field);
      const { acc } = accFor(state, channelId);
      acc[field] = acc[field] === null ? value : Math.max(acc[field], value);
    },
    // 週末に週の寄与を渡す。その日に終わったチャンネルにも、その週の分は渡せる。
    setAttribution(channelId, data) {
      if (win.phase !== 'weekClose') throw new RangeError('the week attribution is set at weekClose');
      assertJson(data, 'attribution');
      findChannel(state, channelId);
      const acc = state.week && state.week.channels[channelId];
      if (!acc) throw new RangeError(`channel ${channelId} has no week to close`);
      acc.attribution = JSON.parse(JSON.stringify(data));
    },
  });
}

// 週を to（含まない）で確定する。openNext なら次の週を to から開く。
export function finalizeWeek(state, to, openNext, limits) {
  const week = state.week;
  if (!week || to <= week.startDate) throw new RangeError('no days to close in this week');
  if (to - week.startDate > 7) throw new RangeError('a week has at most 7 days');
  // 最後の週（次の週を開かない）は、終わりの日の記録（最終の活動終了の選択など）も含める。
  const last = openNext ? to - 1 : to;
  const eventIds = [];
  for (let i = week.firstEventIndex; i < state.events.length; i += 1) {
    const e = state.events[i];
    if (e.date >= week.startDate && e.date <= last) eventIds.push(e.id);
  }
  for (const channel of state.channels) {
    const acc = week.channels[channel.id];
    if (!acc) continue;
    const end = acc.subscribersStart + acc.newSubscribers - acc.unsubscribers;
    if (end !== channel.subscribers) throw new RangeError(`week ${week.index} ${channel.id}: S does not equal start + G - U`);
    if (state.weeks.length >= limits.weeks) throw new RangeError('too many weeks');
    state.weeks.push(Object.freeze({
      weekIndex: week.index,
      startDate: week.startDate,
      endDate: to,
      partial: to - week.startDate < 7,
      channelId: channel.id,
      subscribersStart: acc.subscribersStart,
      newSubscribers: acc.newSubscribers,
      unsubscribers: acc.unsubscribers,
      subscribersEnd: end,
      regularStreamMinutes: acc.regularStreamMinutes,
      regularViewerMinutes: acc.regularViewerMinutes,
      averageConcurrent: acc.regularStreamMinutes > 0 ? acc.regularViewerMinutes / acc.regularStreamMinutes : null,
      specialPeakConcurrent: acc.specialPeakConcurrent,
      videoViews: acc.videoViews,
      liveChatCount: acc.liveChatCount,
      workCommentCount: acc.workCommentCount,
      eventIds: Object.freeze(eventIds.slice()),
      attribution: acc.attribution === null ? null : Object.freeze(acc.attribution),
    }));
  }
  if (openNext) openWeek(state, week.index + 1, to);
  else state.week = null;
}

// 進行中の週を、確定した期間の分だけ partial の週として読む（7.3）。
export function currentWeekView(state, channelId) {
  const week = state.week;
  if (!week || !week.channels[channelId] || state.run.date <= week.startDate) return null;
  const acc = week.channels[channelId];
  const channel = findChannel(state, channelId);
  return {
    weekIndex: week.index,
    startDate: week.startDate,
    endDate: state.run.date,
    partial: true,
    channelId,
    subscribersStart: acc.subscribersStart,
    newSubscribers: acc.newSubscribers,
    unsubscribers: acc.unsubscribers,
    subscribersEnd: channel.subscribers,
    regularStreamMinutes: acc.regularStreamMinutes,
    regularViewerMinutes: acc.regularViewerMinutes,
    averageConcurrent: acc.regularStreamMinutes > 0 ? acc.regularViewerMinutes / acc.regularStreamMinutes : null,
    specialPeakConcurrent: acc.specialPeakConcurrent,
    videoViews: acc.videoViews,
    liveChatCount: acc.liveChatCount,
    workCommentCount: acc.workCommentCount,
  };
}
