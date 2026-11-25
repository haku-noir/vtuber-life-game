// 重大選択（ACTIVITY D10）: 配信を始めるか（付録A.1、EV32）と、公開形式を見直すか（EV33）。どちらもおまかせの対象（OMAKASE D1）。

import { monthIndex, toIso } from '../core/calendar.js';
import { slice } from './common.js';
import { shortsAvailable } from './formats.js';

export const VIDEO_TO_LIVE = 'activity.video_to_live';
export const FORMAT_REVIEW = 'activity.format_review';

function monthsSince(day0, day) {
  return monthIndex(day0, day) - 1;
}

// 同じ提案の再通知の間隔（最後に出した日から）。
function renotifyOk(ctx, defId, months) {
  const meta = ctx.state.eventMeta[defId];
  return !meta || meta.lastDay === null || monthsSince(meta.lastDay, ctx.date) >= months;
}

function noteChange(a, ctx, kind, from, to, reason) {
  a.policy.lastChangeDay = ctx.date;
  a.history.push({ day: ctx.date, kind, from, to, reason });
}

// ---- 配信を始めるか ----

function videoToLiveOpen(ctx) {
  const a = slice(ctx);
  const c = ctx.params.choices.videoToLive;
  const persona = ctx.persona.get(a.personaId);
  if (persona.status !== 'active' || persona.liveMode !== 'off' || persona.format === 'stream') return false;
  if (a.works.length === 0) return false;
  if (monthsSince(ctx.state.run.startDate, ctx.date) < c.minMonthsSinceDebut) return false;
  return ctx.date + c.trialDelayMaxDays < ctx.state.run.endDate;
}

function buildVideoToLive(ctx) {
  const a = slice(ctx);
  const c = ctx.params.choices.videoToLive;
  const persona = ctx.persona.get(a.personaId);
  const span = c.trialDelayMaxDays - c.trialDelayMinDays + 1;
  const trialDay = ctx.date + c.trialDelayMinDays + Math.floor(ctx.rng.uniform('trialDay', ctx.date) * span);
  const prepCostYen = c.prepCostYen;
  const affordable = ctx.ledger.available() >= prepCostYen;
  const subscribers = a.audience.subscribers;
  const date = toIso(trialDay);
  return {
    textKey: VIDEO_TO_LIVE,
    args: { subscribers, trialDay, prepCostYen, affordable },
    situation: { textKey: `${VIDEO_TO_LIVE}.situation`, args: { works: a.works.length, format: persona.format } },
    facts: [
      { textKey: 'activity.fact.subscribers', args: { subscribers } },
      { textKey: 'activity.fact.format', args: { format: persona.format, liveMode: persona.liveMode } },
    ],
    options: [
      { id: 'trial', textKey: `${VIDEO_TO_LIVE}.trial`, args: { date }, facts: [{ textKey: 'activity.fact.trialDate', args: { date } }, { textKey: 'activity.fact.trialOnce', args: {} }] },
      { id: 'regular', textKey: `${VIDEO_TO_LIVE}.regular`, args: { prepCostYen, affordable }, facts: [{ textKey: 'activity.fact.prepCost', args: { prepCostYen, affordable } }, { textKey: 'activity.fact.regularTime', args: { share: ctx.params.live.regularStreamShare } }] },
      { id: 'keep', textKey: `${VIDEO_TO_LIVE}.keep`, args: {}, facts: [{ textKey: 'activity.fact.noPenalty', args: {} }] },
    ],
  };
}

function applyVideoToLive(ctx, inst, optionId) {
  const a = slice(ctx);
  const pid = a.personaId;
  let paid = false;
  if (optionId === 'trial') {
    ctx.persona.setLiveMode(pid, 'one_off', 'video_to_live_trial');
    a.streams.oneOff = { day: inst.args.trialDay, decisionId: ctx.decision.decisionId };
  } else if (optionId === 'regular') {
    ctx.persona.setLiveMode(pid, 'regular', 'video_to_live_regular');
    if (inst.args.affordable) {
      paid = ctx.ledger.spendOptional({ txId: ctx.ledger.txId('prep', ctx.decision.decisionId), kind: 'activityCost', category: 'equipment', amountYen: inst.args.prepCostYen });
    }
    noteChange(a, ctx, 'liveMode', 'off', 'regular', 'video_to_live_regular');
  }
  return { args: { optionId, paid }, visibility: 'private' };
}

// ---- 公開形式を見直すか ----

function formatReviewOpen(ctx) {
  const a = slice(ctx);
  const c = ctx.params.choices.formatReview;
  const persona = ctx.persona.get(a.personaId);
  if (persona.status !== 'active' || persona.liveMode === 'one_off') return false;
  if (monthsSince(ctx.state.run.startDate, ctx.date) < c.minMonthsSinceDebut) return false;
  return monthsSince(a.policy.lastChangeDay, ctx.date) >= c.minMonthsSinceChange;
}

function reviewWeight(ctx) {
  const c = ctx.params.choices.formatReview;
  const w = c.monthlyChance * (slice(ctx).fatigue >= c.fatigueHigh ? c.fatigueBoost : 1);
  return Math.min(1, w);
}

// 選択肢の効果（形式と liveMode）。
function targetEffect(persona, optionId) {
  if (optionId === 'stop_live') return { format: persona.format, liveMode: 'off' };
  if (optionId === 'to_stream') return { format: 'stream', liveMode: 'regular' };
  const format = optionId.slice(3);
  if (persona.format === 'stream') return { format, liveMode: format === 'video' ? 'off' : 'regular' };
  return { format, liveMode: persona.liveMode };
}

function buildFormatReview(ctx) {
  const a = slice(ctx);
  const c = ctx.params.choices.formatReview;
  const persona = ctx.persona.get(a.personaId);
  const mode = persona.liveMode === 'regular' ? 'regular' : 'off';
  const table = c.targets[mode][persona.format] ?? [];
  const shortsOk = shortsAvailable(ctx, ctx.date);
  const candidates = table.filter((id) => id !== `to_${persona.format}` && (shortsOk || id !== 'to_shorts'));
  const ranked = candidates.map((id, i) => [ctx.rng.uniform('reviewPick', ctx.date, id), i]).sort((x, y) => (x[0] - y[0]) || (x[1] - y[1]));
  const picked = ranked.slice(0, 2).map((r) => r[1]).sort((x, y) => x - y).map((i) => candidates[i]);
  const options = [{ id: 'keep', textKey: `${FORMAT_REVIEW}.keep`, args: {}, facts: [{ textKey: 'activity.fact.noPenalty', args: {} }] }];
  for (const id of picked) {
    const effect = targetEffect(persona, id);
    const args = { from: persona.format, to: effect.format, liveMode: effect.liveMode };
    const facts = [{ textKey: 'activity.fact.formatChange', args: { from: persona.format, to: effect.format } }];
    if (effect.liveMode !== persona.liveMode) facts.push({ textKey: 'activity.fact.liveModeChange', args: { to: effect.liveMode } });
    facts.push({ textKey: 'activity.fact.currentWork', args: {} });
    options.push({ id, textKey: `${FORMAT_REVIEW}.${id === 'stop_live' || id === 'to_stream' ? id : 'to'}`, args, facts });
  }
  if (a.fatigue >= c.fatigueHigh && a.policy.pace === 'normal') {
    options.push({ id: 'pace_calm', textKey: `${FORMAT_REVIEW}.pace_calm`, args: {}, facts: [{ textKey: 'activity.fact.paceCalm', args: { share: ctx.params.time.calmPace } }] });
  } else if (a.policy.pace === 'calm' && a.fatigue < c.calmRecoverFatigue) {
    options.push({ id: 'pace_normal', textKey: `${FORMAT_REVIEW}.pace_normal`, args: {}, facts: [{ textKey: 'activity.fact.paceNormal', args: {} }] });
  }
  const fatigue = Math.round(a.fatigue);
  return {
    textKey: FORMAT_REVIEW,
    args: { format: persona.format, liveMode: persona.liveMode },
    situation: { textKey: `${FORMAT_REVIEW}.situation`, args: { months: monthsSince(a.policy.lastChangeDay, ctx.date), tired: a.fatigue >= c.fatigueHigh } },
    facts: [
      { textKey: 'activity.fact.format', args: { format: persona.format, liveMode: persona.liveMode } },
      { textKey: 'activity.fact.fatigue', args: { fatigue } },
      { textKey: 'activity.fact.subscribers', args: { subscribers: a.audience.subscribers } },
    ],
    options: options.slice(0, 4),
  };
}

function applyFormatReview(ctx, inst, optionId) {
  const a = slice(ctx);
  const pid = a.personaId;
  const persona = ctx.persona.get(pid);
  if (optionId === 'pace_calm' || optionId === 'pace_normal') {
    const to = optionId === 'pace_calm' ? 'calm' : 'normal';
    noteChange(a, ctx, 'pace', a.policy.pace, to, FORMAT_REVIEW);
    a.policy.pace = to;
  } else if (optionId !== 'keep') {
    const effect = targetEffect(persona, optionId);
    const before = { format: persona.format, liveMode: persona.liveMode };
    if (effect.format !== persona.format) ctx.persona.setFormat(pid, effect.format, FORMAT_REVIEW);
    if (effect.liveMode !== persona.liveMode) ctx.persona.setLiveMode(pid, effect.liveMode, FORMAT_REVIEW);
    noteChange(a, ctx, 'format', `${before.format}/${before.liveMode}`, `${effect.format}/${effect.liveMode}`, optionId);
  }
  return { args: { optionId, ...(inst.options.find((o) => o.id === optionId)?.args ?? {}) }, visibility: 'private' };
}

// ---- おまかせ（OMAKASE D3、D4） ----
// 調整値 omakase.<選択> の規則（選択肢の id から rule）で核の score を呼び、条件と活動の理由を足す。
// 使うのは選択待ちに示した事実（instance）と、核が ctx.omakase に置く気質・距離感だけ。

const reasonLine = (name) => ({ textKey: `activity.omakase.${name}`, args: {} });

function scoreOf(ctx, rules, key, choiceId) {
  const rule = rules && rules[key];
  if (!rule) throw new RangeError(`activity params omakase has no rule ${key} for ${choiceId}`);
  return ctx.omakase.score(rule);
}

function pickVideoToLive(ctx, inst) {
  const rules = ctx.params.omakase.videoToLive;
  const short = inst.args.affordable !== true;
  return {
    options: inst.options.map((o) => {
      if (o.id === 'regular' && short) return { id: o.id, weight: 0, because: [] };
      const { weight, because } = scoreOf(ctx, rules, o.id, VIDEO_TO_LIVE);
      return { id: o.id, weight, because: o.id === 'keep' && short ? [reasonLine('prepCost'), ...because] : because };
    }),
  };
}

// 形式の行き先 to_<形式> は1つの規則 to を使う（配信を中心にする to_stream は別の規則）。
const reviewRuleKey = (id) => (id.startsWith('to_') && id !== 'to_stream' ? 'to' : id);
const REVIEW_REASON = Object.freeze({ pace_calm: 'tired', pace_normal: 'rested' });

function pickFormatReview(ctx, inst) {
  const rules = ctx.params.omakase.formatReview;
  return {
    options: inst.options.map((o) => {
      const { weight, because } = scoreOf(ctx, rules, reviewRuleKey(o.id), FORMAT_REVIEW);
      const reason = REVIEW_REASON[o.id];
      return { id: o.id, weight, because: reason ? [reasonLine(reason), ...because] : because };
    }),
  };
}

export function registerChoices(reg) {
  reg.eventDef({
    id: VIDEO_TO_LIVE, version: 1, category: 'major', track: 'v', trigger: 'monthly', visibility: 'private', textKey: VIDEO_TO_LIVE, choice: VIDEO_TO_LIVE,
    // 配信の機会の年代の倍率（ERA D2）。
    weight: (ctx) => Math.min(1, ctx.params.choices.videoToLive.monthlyChance * ctx.world.at().spread.liveStart),
    eligible: (ctx) => videoToLiveOpen(ctx) && renotifyOk(ctx, VIDEO_TO_LIVE, ctx.params.choices.videoToLive.renotifyMonths),
  });
  reg.choice({ id: VIDEO_TO_LIVE, version: 2, track: 'v', textKey: VIDEO_TO_LIVE, visibility: 'private', eligible: videoToLiveOpen, build: buildVideoToLive, apply: applyVideoToLive, omakase: { pick: pickVideoToLive } });
  reg.eventDef({
    id: FORMAT_REVIEW, version: 1, category: 'major', track: 'v', trigger: 'monthly', visibility: 'private', textKey: FORMAT_REVIEW, choice: FORMAT_REVIEW,
    weight: reviewWeight,
    eligible: (ctx) => formatReviewOpen(ctx) && renotifyOk(ctx, FORMAT_REVIEW, ctx.params.choices.formatReview.renotifyMonths),
  });
  reg.choice({ id: FORMAT_REVIEW, version: 2, track: 'v', textKey: FORMAT_REVIEW, visibility: 'private', eligible: formatReviewOpen, build: buildFormatReview, apply: applyFormatReview, omakase: { pick: pickFormatReview } });
}
