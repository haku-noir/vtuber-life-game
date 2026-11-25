// 話題化・誤解・修復（EV14。EXPRESSION D11）。公開した場面を文脈に月 topic.monthly で起こり、
// 起こる日もその後の予定の日も、元から境界である週の始まりにする（予定の日は境界を増やし、期間の区切りが変わって数が変わるため）。
// heavyShare の割合で誤解が広がる重い局面にして、止まる重大な選択 expression.topic.heavy で対処を選ぶ。
// 重い局面は生活の重い出来事と同じ扱い（supportCard、priority 3、非公開、omakase を持たない＝おまかせでも止まる）。
// どの局面も登録者・再生・同接・収支を変えず、新しい再生の経路を作らない。私生活の推測を話題にしない（12.5、12.6、31.5）。

import { monthIndex, nextMonthStart, nextWeekStart } from '../core/calendar.js';
import { AREA, currentPersonaOf, monthsBetween, sliceOf, subscribersOf } from './common.js';
import { isSceneRecord } from './scenes.js';

export const TOPIC_ID = `${AREA}.topic`;
export const TOPIC_SETTLED_ID = `${AREA}.topic.settled`;
export const TOPIC_REPAIRED_ID = `${AREA}.topic.repaired`;
export const TOPIC_HEAVY_ID = `${AREA}.topic.heavy`;
export const TOPIC_OPTIONS = Object.freeze(['explain', 'quiet', 'consult']);

const fact = (name, args = {}) => ({ textKey: `${AREA}.topic.fact.${name}`, args });

// 文脈: その名義の最も新しい公開の表現の記録。なければ最も新しい公開物。contextMonths か月より前のものは使わない。
function contextOf(ctx, personaId) {
  const months = ctx.params.topic.contextMonths;
  const evs = ctx.state.events;
  for (let i = evs.length - 1; i >= 0; i -= 1) {
    const e = evs[i];
    if (monthsBetween(e.date, ctx.date) > months) break;
    if (e.area === AREA && e.visibility === 'public' && e.args && e.args.personaId === personaId && e.args.scene) {
      return { kind: 'expression', id: e.id, scene: e.args.scene, work: e.args.work ?? null };
    }
  }
  const p = ctx.persona.get(personaId);
  const rel = ctx.state.releases.filter((r) => r.channelId === p.channelId && r.status === 'published' && r.publishDate !== null && monthsBetween(r.publishDate, ctx.date) <= months);
  if (rel.length === 0) return null;
  const r = rel[rel.length - 1];
  return { kind: 'release', id: r.id, scene: 'release', work: { kind: r.kind, themeLabel: null } };
}

// 起こる条件は公開の活動の記録（場面）で決め、表現の記録の有無を使わない（見せ方だけが違う人生で、話題化の日と
// 予定が同じになるように。予定の日は境界を増やし、期間の区切りが変わるため。AT74）。
function hasRecentScene(ctx, personaId) {
  const months = ctx.params.topic.contextMonths;
  const evs = ctx.state.events;
  for (let i = evs.length - 1; i >= 0; i -= 1) {
    const e = evs[i];
    if (monthsBetween(e.date, ctx.date) > months) break;
    if (isSceneRecord(e) && e.targetIds.some((id) => ctx.state.releases.some((r) => r.id === id && ctx.persona.get(personaId).channelId === r.channelId) || id === ctx.persona.get(personaId).channelId)) return true;
  }
  return false;
}

function eligibleTopic(ctx) {
  const x = sliceOf(ctx.state);
  if (x.topic !== null) return false;
  if (x.lastTopicDay !== null && monthsBetween(x.lastTopicDay, ctx.date) < ctx.params.topic.cooldownMonths) return false;
  const p = currentPersonaOf(ctx.state);
  if (p.status !== 'active') return false;
  if (subscribersOf(ctx.state, p.id) < ctx.params.topic.minSubscribers) return false;
  return hasRecentScene(ctx, p.id);
}

// 予定の日は lo〜hi 日後の後の、最初の週の始まり（週の始まりは元から境界なので、対処や見せ方で境界が増えない）。
function dayAfter(ctx, [lo, hi], purpose, key) {
  const d = ctx.date + lo + Math.floor(ctx.rng.uniform(purpose, key) * (hi - lo + 1));
  return nextWeekStart(ctx.state.run.startDate, d - 1);
}

// 月初（公開表現の月初の計画）に、その月の話題化を月の確率で引き、当たれば月の中の週の始まりの1日に予定する。
// 鍵はデビューの月を0とする月の番号（別年代の人生でも k 番目の月は同じ一様乱数。ERA D11）。
export function planTopic(ctx) {
  const x = sliceOf(ctx.state);
  if (x.topicDay !== null || !eligibleTopic(ctx)) return;
  const k = `m${monthIndex(ctx.state.run.startDate, ctx.date) - 1}`;
  if (!ctx.rng.chance(ctx.params.topic.monthly, 'topicMonth', k)) return;
  const end = Math.min(nextMonthStart(ctx.date), ctx.state.run.endDate);
  const days = [];
  for (let d = nextWeekStart(ctx.state.run.startDate, ctx.date); d < end; d = nextWeekStart(ctx.state.run.startDate, d)) days.push(d);
  if (days.length === 0) return;
  const day = days[Math.floor(ctx.rng.uniform('topicDay', k) * days.length)];
  x.topicDay = day;
  ctx.schedule.event(TOPIC_ID, day, {});
}

export const TOPIC_EVENTS = Object.freeze([
  // 話題になった（月初に予定した日にだけ起こる）。
  {
    id: TOPIC_ID, version: 1, category: 'daily', track: 'v', trigger: 'monthly', weight: 0, visibility: 'public', textKey: TOPIC_ID,
    eligible: (ctx) => sliceOf(ctx.state).topicDay === ctx.date && eligibleTopic(ctx),
    apply: (ctx) => {
      const x = sliceOf(ctx.state);
      x.topicDay = null;
      const p = currentPersonaOf(ctx.state);
      const context = contextOf(ctx, p.id) ?? { kind: 'scene', id: null, scene: 'release', work: null };
      const heavy = ctx.rng.chance(ctx.params.topic.heavyShare, 'topicHeavy', ctx.date);
      const D = ctx.params.topic.delayDays;
      const day = dayAfter(ctx, heavy ? D.heavy : D.settle, 'topicDelay', ctx.date);
      x.topic = { personaId: p.id, startDay: ctx.date, heavy, day, repair: null };
      x.lastTopicDay = ctx.date;
      if (heavy) ctx.schedule.choice(TOPIC_HEAVY_ID, day, { personaId: p.id });
      else ctx.schedule.event(TOPIC_SETTLED_ID, day, { personaId: p.id });
      return { args: { personaId: p.id, context, heavy }, targetIds: context.kind === 'release' ? [context.id] : [] };
    },
  },
  // 話題が落ち着いた（重くならなかった話題）。予定の日にだけ起こる。
  {
    id: TOPIC_SETTLED_ID, version: 1, category: 'daily', track: 'v', trigger: 'monthly', weight: 0, visibility: 'public', textKey: TOPIC_SETTLED_ID,
    eligible: (ctx) => {
      const t = sliceOf(ctx.state).topic;
      return t !== null && !t.heavy && t.day === ctx.date;
    },
    apply: (ctx) => {
      const x = sliceOf(ctx.state);
      const personaId = x.topic.personaId;
      x.topic = null;
      return { args: { personaId } };
    },
  },
  // 受け取り方が落ち着いた（重い局面の対処の後）。説明を選んだときは札「誠実」の根拠になる。
  {
    id: TOPIC_REPAIRED_ID, version: 1, category: 'daily', track: 'v', trigger: 'monthly', weight: 0, visibility: 'public', textKey: TOPIC_REPAIRED_ID,
    eligible: (ctx) => {
      const t = sliceOf(ctx.state).topic;
      return t !== null && t.repair !== null && t.repair.day === ctx.date;
    },
    apply: (ctx) => {
      const x = sliceOf(ctx.state);
      const { personaId, repair } = x.topic;
      x.topic = null;
      return { args: { personaId, option: repair.option, heavyPhase: true, ...(repair.option === 'explain' ? { tag: 'sincere' } : {}) } };
    },
  },
]);

// 重い局面の選択（止まる。omakase を持たない）。題・状況・分かっていることを事実と対処だけで短く書く。
export const TOPIC_HEAVY_CHOICE = Object.freeze({
  id: TOPIC_HEAVY_ID,
  version: 1,
  track: 'v',
  textKey: `${TOPIC_HEAVY_ID}.done`,
  visibility: 'private',
  priority: 3,
  eligible: (ctx) => {
    const t = sliceOf(ctx.state).topic;
    if (t === null || !t.heavy || t.repair !== null) return false;
    const p = ctx.persona.get(t.personaId);
    return !!p && p.status !== 'ended';
  },
  build: (ctx) => ({
    textKey: TOPIC_HEAVY_ID,
    args: { supportCard: true },
    situation: { textKey: `${TOPIC_HEAVY_ID}.situation`, args: {} },
    facts: [fact('publicOnly'), fact('noNumbers')],
    supportCard: true,
    options: TOPIC_OPTIONS.map((id) => {
      const [lo, hi] = ctx.params.topic.repairDays[id];
      return { id, textKey: `${TOPIC_HEAVY_ID}.${id}`, args: {}, facts: [fact(`${id}`, { from: lo, to: hi })] };
    }),
  }),
  apply: (ctx, inst, optionId) => {
    const x = sliceOf(ctx.state);
    const day = dayAfter(ctx, ctx.params.topic.repairDays[optionId], 'topicRepair', ctx.decision.decisionId);
    x.topic.repair = { option: optionId, day };
    x.topic.day = day;
    ctx.schedule.event(TOPIC_REPAIRED_ID, day, { personaId: x.topic.personaId });
    return { args: { optionId, supportCard: true } };
  },
});

// 予定の日を過ぎても終わらなかった話題（名義の終わりなどで予定が取り消された）を片付ける（月初）。
export function clearStaleTopic(ctx) {
  const x = sliceOf(ctx.state);
  if (x.topic !== null && x.topic.day < ctx.date) x.topic = null;
  if (x.topicDay !== null && x.topicDay < ctx.date) x.topicDay = null;
}
