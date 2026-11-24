// 再生と発見（ACTIVITY D4）、登録と解除と寄与（ACTIVITY D5）、作品コメントの総数（ACTIVITY D7）、広告の売上（ACTIVITY D9）。

import { exp } from '../core/detmath.js';
import { VIEW_SOURCES, geomSum, largestRemainder } from './common.js';
import { nextRediscovery } from './production.js';
import { themeLabel } from './formats.js';

// 源の添字（VIEW_SOURCES の順）。
const INITIAL = 0;
const TAIL = 1;
const SUBSCRIBERS = 2;
const BUZZ = 3;
const REDISCOVERY = 4;
const SPILL = 5;

function attrKey(e) {
  return `${e.source}|${e.releaseId ?? ''}|${e.eventId ?? ''}|${e.effect}`;
}

// 週の寄与の集計に足す（組ごとの和。挿入の順を保つ配列）。
function addAttribution(list, index, source, releaseId, eventId, effect, amount) {
  if (amount <= 0) return;
  const e = { source, releaseId, eventId, effect, amount };
  const key = attrKey(e);
  const hit = index.get(key);
  if (hit) hit.amount += amount;
  else {
    list.push(e);
    index.set(key, e);
  }
}

function indexOf(list) {
  const m = new Map();
  for (const e of list) m.set(attrKey(e), e);
  return m;
}

// 再発見の波（同じ作品で重ならない）。期間の再生を、波ごとの出来事idと量の組で返す。
function rediscoveryViews(ctx, w, from, to) {
  const D = ctx.params.discovery;
  const rd = w.rd;
  const amp = w.b * D.tailRatio * D.rediscoveryMultiplier;
  const parts = [];
  let cursor = Math.max(from, w.pub);
  while (cursor < to) {
    if (rd.start !== null) {
      const end = rd.start + D.waveMaxDays;
      const segEnd = Math.min(to, end);
      if (segEnd > cursor) parts.push({ eventId: rd.eventId, amount: amp * geomSum(cursor - rd.start, segEnd - cursor, D.decayDays) });
      if (end <= to) {
        rd.n += 1;
        rd.start = null;
        rd.eventId = null;
        rd.next = nextRediscovery(ctx, w.id, rd.n, end);
        cursor = end;
      } else cursor = to;
    } else if (rd.next !== null && rd.next < to) {
      const start = Math.max(rd.next, cursor);
      rd.start = start;
      rd.eventId = ctx.events.record({
        category: 'milestone',
        track: 'v',
        textKey: 'activity.rediscovery',
        visibility: 'public',
        args: { kind: w.kind, theme: w.theme, themeLabel: themeLabel(ctx.params, w.kind, w.theme), no: w.no, old: start - w.pub >= D.oldWorkDays },
        targetIds: [w.id],
        date: start,
      });
      cursor = start;
    } else cursor = to;
  }
  return parts;
}

// 公開物の中で累計再生が最も多い別の作品（同じなら id の小さいもの。販売本数を数える作品は除く）。
function topOther(a, id) {
  let best = null;
  for (const w of a.works) {
    if (w.ch !== a.channelId || w.sale) continue;
    if (w.id === id) continue;
    if (!best || w.vx > best.vx || (w.vx === best.vx && w.id < best.id)) best = w;
  }
  return best ? best.id : null;
}

// 1作品の期間の再生を源ごとの実数で求める（波の始まりの出来事もここで記録する）。
function workViews(ctx, a, w, from, to, spillIn, spillFactor) {
  const P = ctx.params;
  const D = P.discovery;
  const s = Math.max(from, w.pub);
  const m = to - s;
  const age0 = s - w.pub;
  const real = [0, 0, 0, 0, 0, 0];
  const ev = { buzz: null, rediscovery: [], spill: [] };
  // 初動と登録者の視聴は公開から 10 × decayDays 日まで（日で切るので、期間の分け方に依存しない）。
  const m1 = Math.min(to, w.pub + 10 * D.decayDays + 1) - s;
  if (m1 > 0) {
    real[INITIAL] = w.b * geomSum(age0, m1, D.decayDays);
    real[SUBSCRIBERS] = w.sb * geomSum(age0, m1, D.decayDays);
  }
  real[TAIL] = w.b * D.tailRatio * m;
  const bz = w.buzz;
  if (bz && bz.start < to) {
    if (bz.eventId === null && bz.start >= from) {
      bz.spillTo = topOther(a, w.id);
      // 発言は、そのチャンネルで最初に話題になった作品だけに付ける（目立つ節目。CHARACTER D3）。
      const firstBuzz = !a.works.some((x) => x !== w && x.ch === w.ch && x.buzz && x.buzz.eventId !== null);
      bz.eventId = ctx.events.record({
        category: 'milestone', track: 'v', textKey: 'activity.buzz', visibility: 'public',
        args: { kind: w.kind, theme: w.theme, themeLabel: themeLabel(P, w.kind, w.theme), no: w.no }, targetIds: [w.id], date: bz.start,
        ...(firstBuzz ? { line: true } : {}),
      });
    }
    const bs = Math.max(s, bz.start);
    const bm = Math.min(to, bz.start + 10 * P.buzz.decayDays + 1) - bs;
    if (bm > 0) {
      real[BUZZ] = w.b * bz.m * geomSum(bs - bz.start, bm, P.buzz.decayDays);
      ev.buzz = bz.eventId;
      if (bz.spillTo && real[BUZZ] > 0) {
        const list = spillIn.get(bz.spillTo) ?? [];
        list.push({ eventId: bz.eventId, amount: real[BUZZ] * P.buzz.spillRatio * spillFactor });
        spillIn.set(bz.spillTo, list);
      }
    }
  }
  for (const part of rediscoveryViews(ctx, w, from, to)) {
    real[REDISCOVERY] += part.amount;
    ev.rediscovery.push(part);
  }
  return { real, ev };
}

// 継続の流入だけの作品か（初動・バズ・再発見がこの期間にない）。
function tailOnly(P, w, from, to) {
  const s = Math.max(from, w.pub);
  if (s - w.pub <= 10 * P.discovery.decayDays) return false;
  const bz = w.buzz;
  if (bz && s - bz.start <= 10 * P.buzz.decayDays) return false;
  const rd = w.rd;
  return rd.start === null && (rd.next === null || rd.next >= to);
}

// 期間の再生・登録・解除・作品コメント・広告の売上。streamWalkIns は同じ期間の配信の通りすがりの人数。
export function runAudience(ctx, a, from, to, streamWalkIns) {
  const P = ctx.params;
  const D = P.discovery;
  const A = P.audience;
  const n = to - from;
  const spillIn = new Map();
  const per = [];
  // バズの波及の割合に年代の倍率を掛ける（作品の拡散。ERA D2）。
  const spillFactor = ctx.world.at().spread.spill;
  for (const w of a.works) {
    // 有料の音声作品は再生を計算しない（販売本数は sales.js。DREAM D13）。
    if (w.pub >= to || w.ch !== a.channelId || w.sale) continue;
    if (tailOnly(P, w, from, to)) per.push({ w, real: null, ev: null, tail: w.b * D.tailRatio * (to - Math.max(from, w.pub)) });
    else {
      const r = workViews(ctx, a, w, from, to, spillIn, spillFactor);
      per.push({ w, real: r.real, ev: r.ev, tail: 0 });
    }
  }

  const weekViews = a.week.views;
  const viewIndex = indexOf(weekViews);
  const commentRate = A.commentRate;
  const uniq = A.uniqueReachRatio;
  const reach = [];
  const tailReach = [];
  let tailReachSum = 0;
  let tailViews = 0;
  let maxWork = 0;
  let T = 0;
  let views = 0;
  let comments = 0;
  let subViews = 0;
  let adYen = 0;
  for (const item of per) {
    const w = item.w;
    const spill = spillIn.get(w.id);
    if (spill && item.real === null) {
      item.real = [0, item.tail, 0, 0, 0, 0];
      item.ev = { buzz: null, rediscovery: [], spill: [] };
    }
    if (spill) {
      for (const part of spill) {
        item.real[SPILL] += part.amount;
        item.ev.spill.push(part);
      }
    }
    const real = item.real;
    const total = real === null ? item.tail : real[0] + real[1] + real[2] + real[3] + real[4] + real[5];
    const before = w.vx;
    const after = before + total;
    const intViews = Math.floor(after) - Math.floor(before);
    w.vx = after;
    w.wk += intViews;
    views += intViews;
    comments += Math.floor(after * commentRate) - Math.floor(before * commentRate);
    adYen += intViews * (P.money.adYenPerView[w.kind] ?? 0);
    if (real === null) {
      // 継続の流入だけ: 再生の寄与は全作品で1つにまとめ、到達は作品ごとに覚えて後で配る。
      tailViews += intViews;
      const r = item.tail * uniq;
      if (r > 0) {
        tailReach.push(w);
        tailReach.push(r);
        tailReachSum += r;
        T += r;
        if (r > maxWork) maxWork = r;
      }
      continue;
    }
    subViews += real[SUBSCRIBERS];
    const split = largestRemainder(real, intViews);
    tailViews += split[TAIL];
    addAttribution(weekViews, viewIndex, 'initial', w.id, w.eventId, 'direct', split[INITIAL]);
    addAttribution(weekViews, viewIndex, 'subscribers', w.id, w.eventId, 'direct', split[SUBSCRIBERS]);
    addAttribution(weekViews, viewIndex, 'buzz', w.id, item.ev.buzz, 'direct', split[BUZZ]);
    for (const src of [REDISCOVERY, SPILL]) {
      if (split[src] <= 0) continue;
      const parts = src === REDISCOVERY ? item.ev.rediscovery : item.ev.spill;
      const sub = largestRemainder(parts.map((p) => p.amount), split[src]);
      for (let j = 0; j < parts.length; j += 1) addAttribution(weekViews, viewIndex, VIEW_SOURCES[src], w.id, parts[j].eventId, src === SPILL ? 'spill' : 'direct', sub[j]);
    }
    // 到達人数（登録者の視聴は数えない）。
    let workReach = 0;
    if (real[INITIAL] > 0) {
      const r = real[INITIAL] * uniq;
      reach.push({ work: w, source: 'initial', eventId: w.eventId, effect: 'direct', reach: r });
      workReach += r;
    }
    if (real[TAIL] > 0) {
      const r = real[TAIL] * uniq;
      tailReach.push(w);
      tailReach.push(r);
      tailReachSum += r;
      workReach += r;
    }
    if (real[BUZZ] > 0) {
      const r = real[BUZZ] * uniq;
      reach.push({ work: w, source: 'buzz', eventId: item.ev.buzz, effect: 'direct', reach: r });
      workReach += r;
    }
    for (const src of [REDISCOVERY, SPILL]) {
      if (real[src] <= 0) continue;
      const parts = src === REDISCOVERY ? item.ev.rediscovery : item.ev.spill;
      const r = real[src] * uniq;
      const sum = parts.reduce((x, p) => x + p.amount, 0);
      for (const p of parts) reach.push({ work: w, source: VIEW_SOURCES[src], eventId: p.eventId, effect: src === SPILL ? 'spill' : 'direct', reach: sum > 0 ? (r * p.amount) / sum : 0 });
      workReach += r;
    }
    T += workReach;
    if (workReach > maxWork) maxWork = workReach;
  }
  addAttribution(weekViews, viewIndex, 'tail', null, null, 'direct', tailViews);

  // 登録（ACTIVITY D5）: 重なりを引いた到達人数 × 登録率 ＋ 配信の通りすがり × 登録率。
  const U = T - A.overlapRatio * (T - maxWork);
  const scale = T > 0 ? (U / T) * A.subscribeRate : 0;
  const gStream = streamWalkIns * P.stream.walkInSubscribeRate;
  const g = U * A.subscribeRate + gStream;
  const au = a.audience;
  const G = Math.floor(au.accG + g);
  au.accG = au.accG + g - G;
  // 1段目: 継続以外の組・継続の全体・配信の通りすがりに配る。2段目: 継続の分を作品に配る。
  const weights = reach.map((r) => r.reach * scale);
  weights.push(tailReachSum * scale, gStream);
  const split = largestRemainder(weights, G);
  const weekSubs = a.week.subs;
  const subIndex = indexOf(weekSubs);
  for (let i = 0; i < reach.length; i += 1) {
    if (split[i] <= 0) continue;
    const r = reach[i];
    r.work.subs += split[i];
    addAttribution(weekSubs, subIndex, r.source, r.work.id, r.eventId, r.effect, split[i]);
  }
  const tailSubs = split[reach.length];
  if (tailSubs > 0) {
    const tw = [];
    for (let i = 1; i < tailReach.length; i += 2) tw.push(tailReach[i]);
    const ts = largestRemainder(tw, tailSubs);
    for (let i = 0; i < ts.length; i += 1) tailReach[2 * i].subs += ts[i];
    addAttribution(weekSubs, subIndex, 'tail', null, null, 'direct', tailSubs);
  }
  addAttribution(weekSubs, subIndex, 'stream', null, null, 'direct', split[reach.length + 1]);

  // 解除（ACTIVITY D5）: 今の登録者 × 日ごとの率 × 日数。休止でも同じ率。
  const S0 = au.subscribers;
  const u = S0 * A.dailyChurnRate * n;
  let Ui = Math.floor(au.accU + u);
  au.accU = au.accU + u - Ui;
  Ui = Math.min(Ui, S0 + G);
  au.subscribers = S0 + G - Ui;
  au.recentSubViews = au.recentSubViews * exp(-n / P.stream.recentDays) + subViews;

  const ch = a.channelId;
  if (G > 0) ctx.metrics.add(ch, 'newSubscribers', G);
  if (Ui > 0) ctx.metrics.add(ch, 'unsubscribers', Ui);
  if (views > 0) ctx.metrics.add(ch, 'videoViews', views);
  if (comments > 0) ctx.metrics.add(ch, 'workCommentCount', comments);
  return { views, comments, adYen, G, U: Ui };
}
