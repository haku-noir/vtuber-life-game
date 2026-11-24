// 到達の記録と夢の照合（DREAM D6、D7）。結果の反映（afterPeriod の夢の番号30）で、確定した器の値と夢の領域の記録だけから
// 一度だけ作る。乱数を使わない。演出の材料（回想の出来事）は作った時点で固定する。

import { weekIndex } from '../core/calendar.js';
import { nextDreamId, sliceOf } from './common.js';
import { achievementMatches, defOf, isEligibleOriginal } from './defs.js';
import { currentDream, followChannels, note } from './dreams.js';

function findReleaseIn(state, id) {
  const n = Number(id.slice(2));
  const guess = state.releases[n - 1];
  return guess && guess.id === id ? guess : state.releases.find((r) => r.id === id);
}

// 公開物の公開の出来事（なければ null）。夢の領域が作った曲は data.eventId を持つ。
function publishEventOf(state, r) {
  if (r.data && typeof r.data.eventId === 'string' && state.events.some((e) => e.id === r.data.eventId)) return r.data.eventId;
  const e = state.events.find((x) => x.targetIds.includes(r.id) && x.track === 'v');
  return e ? e.id : null;
}

// 新しい到達の候補を集める（一意の鍵がまだないものだけ）。
function collect(ctx, d, day) {
  const state = ctx.state;
  const keys = new Set(d.achievements.map((a) => a.key));
  const wk = weekIndex(state.run.startDate, day);
  const found = [];
  const add = (spec) => {
    if (keys.has(spec.key)) return;
    keys.add(spec.key);
    found.push({ ...spec, date: day, weekIndex: wk });
  };
  // 登録者（チャンネルごと。合算しない）。
  for (const ch of state.channels) {
    for (const t of ctx.params.achievements.subscribers) {
      if (ch.subscribers >= t) {
        add({
          conditionId: 'subscribers', key: `subscribers|v1|${ch.id}|${t}`, subjectId: ch.id, threshold: t, role: null, venueClass: null,
          observedValue: ch.subscribers, evidence: { kind: 'boundary', channelId: ch.id, eventIds: [] },
        });
      }
    }
  }
  // オリジナル曲（単一の公開物ごと）。種類は作った時に決まるので、新しい公開物だけを見て候補の一覧に足す。
  for (let i = d.scan.releases; i < state.releases.length; i += 1) {
    if (state.releases[i].kind === 'music_original') d.songIds.push(state.releases[i].id);
  }
  d.scan.releases = state.releases.length;
  for (const id of d.songIds) {
    const r = findReleaseIn(state, id);
    if (!isEligibleOriginal(state, r)) continue;
    for (const t of ctx.params.achievements.originalViews) {
      if (r.totals.views >= t && !keys.has(`original_views|v1|${r.id}|${t}`)) {
        const ev = publishEventOf(state, r);
        add({
          conditionId: 'original_views', key: `original_views|v1|${r.id}|${t}`, subjectId: r.id, threshold: t, role: null, venueClass: null,
          observedValue: r.totals.views, evidence: { kind: 'boundary', releaseId: r.id, eventIds: ev ? [ev] : [] },
        });
      }
    }
  }
  // 公演（会場の種類 × 役割の組ごとの初回）、アニメのOPの歌唱クレジット、正式なゲームの公開。
  for (let i = d.scan.performances; i < d.performances.length; i += 1) {
    const p = d.performances[i];
    add({
      conditionId: 'performance', key: `performance|v1|${p.venueClass}|${p.role}`, subjectId: p.id, threshold: null, role: p.role, venueClass: p.venueClass,
      observedValue: p.attendance, evidence: { kind: 'record', recordId: p.id, eventIds: p.eventId ? [p.eventId] : [], projectEventIds: projectEvents(d, p) },
    });
  }
  d.scan.performances = d.performances.length;
  for (let i = d.scan.credits; i < d.credits.length; i += 1) {
    const c = d.credits[i];
    if (c.kind !== 'anime_op') continue;
    add({
      conditionId: 'anime_op', key: `anime_op|v1|${c.id}|vocal`, subjectId: c.id, threshold: null, role: null, venueClass: null,
      observedValue: null, evidence: { kind: 'record', recordId: c.id, eventIds: c.eventId ? [c.eventId] : [], projectEventIds: projectEvents(d, c) },
    });
  }
  d.scan.credits = d.credits.length;
  for (let i = d.scan.games; i < d.games.length; i += 1) {
    const g = d.games[i];
    if (!(g.official && g.central && g.complete)) continue;
    add({
      conditionId: 'official_game', key: `official_game|v1|${g.id}|central`, subjectId: g.id, threshold: null, role: null, venueClass: null,
      observedValue: null, evidence: { kind: 'record', recordId: g.id, eventIds: g.eventId ? [g.eventId] : [], projectEventIds: projectEvents(d, g) },
    });
  }
  d.scan.games = d.games.length;
  return found;
}

// 記録の企画の公開の出来事（告知など。証拠の出来事を除く）。回想に使う（D7）。
function projectEvents(d, rec) {
  const p = rec.projectId ? (d.projects ?? []).find((x) => x.id === rec.projectId) : null;
  return p ? p.eventIds.filter((id) => id !== rec.eventId) : [];
}

// 回想の出来事（D7）: 証拠の出来事、企画の出来事、届いた日に最も近い公開の節目の順に、届いた日以前の記録から最大 max 件。
function recallFor(state, a, day, max) {
  const picked = [];
  const ok = (e) => e && e.date <= day && !picked.includes(e.id);
  const byId = (id) => state.events.find((e) => e.id === id) ?? null;
  const first = a.evidence.eventIds.length > 0
    ? byId(a.evidence.eventIds[0])
    : state.events.find((e) => e.track === 'v' && e.visibility === 'public' && e.category === 'milestone') ?? null;
  if (ok(first)) picked.push(first.id);
  for (const id of a.evidence.projectEventIds ?? []) {
    if (picked.length >= max) break;
    const e = byId(id);
    if (ok(e)) picked.push(e.id);
  }
  for (let i = state.events.length - 1; i >= 0 && picked.length < max; i -= 1) {
    const e = state.events[i];
    if (e.track === 'v' && e.visibility === 'public' && e.category === 'milestone' && ok(e)) {
      picked.push(e.id);
      break;
    }
  }
  return picked.slice(0, max);
}

// 境界の結果の反映の最後: チャンネルの終わりの扱い、到達の記録、夢の照合、演出。
export function checkAchievements(ctx) {
  const d = sliceOf(ctx.state);
  const day = ctx.to - 1;
  followChannels(ctx, d, day);
  const found = collect(ctx, d, day);
  if (found.length === 0) return;
  const room = ctx.params.limits.achievements - d.achievements.length;
  if (found.length > room) {
    ctx.devlog('dream: achievement limit reached', { dropped: found.length - Math.max(0, room) });
    found.length = Math.max(0, room);
  }
  const created = found.map((spec) => {
    const a = { id: nextDreamId(d, 'achievement'), conditionVersion: 1, ...spec, dreamMatches: [] };
    d.achievements.push(a);
    return a;
  });
  // 今の夢（ACTIVE）との照合。
  const cur = currentDream(d);
  if (cur && cur.status === 'ACTIVE') {
    const def = defOf(ctx.params, cur.definitionId);
    const matched = created.filter((a) => achievementMatches(ctx.params, def, cur, a));
    if (matched.length > 0) reach(ctx, d, cur, def, matched, created, day);
  }
  // 保留・区切った夢: 記録に照合を残し、控えめな出来事を一度だけ。状態は戻さない（26.3）。
  for (const m of d.dreams) {
    if (m.status !== 'ON_HOLD' && m.status !== 'RETIRED') continue;
    const def = defOf(ctx.params, m.definitionId);
    const matched = created.filter((a) => achievementMatches(ctx.params, def, m, a));
    if (matched.length === 0) continue;
    for (const a of matched) a.dreamMatches.push({ dreamId: m.id, status: m.status });
    if (m.laterReachedDay === null) {
      m.laterReachedDay = day;
      note(ctx, 'dream.event.quiet', { title: def.label }, { targetIds: [m.id], date: day });
    }
  }
}

function reach(ctx, d, m, def, matched, created, day) {
  m.history.push({ day, from: m.status, to: 'ACHIEVED', reason: 'reached' });
  m.status = 'ACHIEVED';
  m.reachedDay = day;
  m.achievementIds = matched.map((a) => a.id);
  d.currentId = null;
  for (const a of matched) a.dreamMatches.push({ dreamId: m.id, status: 'ACTIVE' });
  note(ctx, 'dream.event.reached', { title: def.label, setDay: m.setDay }, { category: 'milestone', targetIds: [m.id], date: day });
  if (m.visibility === 'public') {
    note(ctx, 'dream.event.reachedPublic', { title: def.label }, { category: 'milestone', track: 'v', visibility: 'public', targetIds: [m.id], date: day });
  }
  if (d.presentations.length >= ctx.params.limits.presentations) return;
  d.presentations.push({
    id: nextDreamId(d, 'presentation'),
    date: day,
    dreamId: m.id,
    achievementIds: matched.map((a) => a.id),
    alsoIds: created.filter((a) => !matched.includes(a)).map((a) => a.id),
    recallEventIds: recallFor(ctx.state, matched[0], day, ctx.params.presentation.recallMax),
  });
}
