// 重い出来事（EV86〜EV88。CONTENT D7、LIFE D15、仕様12.9、35.5）。起きるたびに止まる重大選択にし、対処を選ぶ。
// 場面・文面・手口・場所・病名を書かず、事実と選べる対処だけを短く示し、支援の案内を添える。応援・反応を強制しない。
// 発生の条件と重み（月の確率）は全員に同じで、減らす設定・除く仕組みを持たない（CH42、AT135）。
// どの対処を選んでも、登録者・再生・視聴者の印象を変えない（記録は非公開）。

import { addMonths } from '../core/calendar.js';
import { addModifier, allowedAgain, isActive, isOnHiatus, mainPersona } from './common.js';
import { startHiatus } from './ending.js';
import { REST_RETURN } from './rest.js';

const fact = (kind, args = {}) => ({ textKey: `life.fact.${kind}`, args });

export const HEAVY_IDS = Object.freeze({
  comments: 'life.heavy.comments',
  stalking: 'life.heavy.stalking',
  health: 'life.heavy.health',
});

// 今の名義のチャンネルの登録者（チャンネルがなければ0）。
function subscribersOf(ctx) {
  const p = mainPersona(ctx.state);
  return p.channelId ? ctx.channel.get(p.channelId).subscribers : 0;
}

// 起こる条件（その日に選択を出すときも同じ条件で確かめる）。再発間隔は調整値 heavy.<種類>.cooldownMonths。
const CONDITIONS = Object.freeze({
  comments: (ctx) => isActive(ctx) && subscribersOf(ctx) >= ctx.params.heavy.comments.minSubscribers,
  stalking: (ctx) => isActive(ctx) || isOnHiatus(ctx),
  health: () => true,
});

function openFor(kind) {
  return (ctx) => CONDITIONS[kind](ctx) && allowedAgain(ctx, HEAVY_IDS[kind], { intervalMonths: ctx.params.heavy[kind].cooldownMonths });
}

// 健康休養（P-22 healthLeave。1暦月、活動の時間をペースの調整で減らす）。
function healthLeave(ctx) {
  const h = ctx.params.heavy.healthLeave;
  addModifier(ctx, { kind: 'pace', factor: h.paceFactor, untilDay: addMonths(ctx.date, h.months) });
}

const COMMON_FACTS = [fact('privateMatter'), fact('heavyNoEffect')];

function choiceOf(kind, options, apply) {
  const id = HEAVY_IDS[kind];
  const key = `life.c.heavy.${kind}`;
  return {
    id,
    version: 1,
    track: 'life',
    textKey: `${key}.done`,
    eligible: openFor(kind),
    build: (ctx) => ({
      textKey: key,
      args: { supportCard: true },
      situation: { textKey: `${key}.situation`, args: {} },
      facts: COMMON_FACTS,
      supportCard: true,
      options: options(ctx).map((o) => ({ id: o.id, textKey: `${key}.${o.id}`, args: o.args ?? {}, facts: o.facts })),
    }),
    apply: (ctx, inst, optionId) => {
      apply(ctx, optionId);
      return { args: { optionId, supportCard: true } };
    },
  };
}

// EV86 心ないコメントが続く: 非表示にする・報告する・休む・信頼できる人に相談する。
export const heavyComments = choiceOf('comments', (ctx) => [
  { id: 'hide', facts: [fact('commentsHidden')] },
  { id: 'report', facts: [fact('reported')] },
  { id: 'rest', args: { months: ctx.params.heavy.healthLeave.months }, facts: [fact('activityTimeMuchLess', { months: ctx.params.heavy.healthLeave.months })] },
  { id: 'consult', facts: [fact('consulted')] },
], (ctx, optionId) => {
  if (optionId === 'rest') healthLeave(ctx);
});

// EV87 つきまといの不安: 相談する・身の回りの対策をする・活動を休止する（休止中は出さない）。
export const heavyStalking = choiceOf('stalking', (ctx) => [
  { id: 'consult', facts: [fact('consulted')] },
  { id: 'safety', facts: [fact('safetyMeasures')] },
  ...(isOnHiatus(ctx) ? [] : [{ id: 'pause', args: { months: ctx.params.heavy.stalkingHiatusMonths }, facts: [fact('hiatusMonths', { months: ctx.params.heavy.stalkingHiatusMonths }), fact('hiatusAnnounced')] }]),
], (ctx, optionId) => {
  if (optionId === 'pause') {
    // 休止の種類は休養（rest）。休止明けの選択（EV26）と年表は休養の休止と同じに扱う（LIFE D8）。
    startHiatus(ctx, { kind: 'rest', returnDay: addMonths(ctx.date, ctx.params.heavy.stalkingHiatusMonths), returnChoice: REST_RETURN });
  }
});

// EV88 体調・喉の不調: 休む・予定を減らす（復帰を急がせる選択肢は置かない）。
export const heavyHealth = choiceOf('health', (ctx) => [
  { id: 'rest', args: { months: ctx.params.heavy.healthLeave.months }, facts: [fact('activityTimeMuchLess', { months: ctx.params.heavy.healthLeave.months })] },
  { id: 'reduce', args: { months: ctx.params.heavy.reducePlan.months }, facts: [fact('activityTimeLess', { months: ctx.params.heavy.reducePlan.months })] },
], (ctx, optionId) => {
  if (optionId === 'rest') healthLeave(ctx);
  else if (optionId === 'reduce') {
    const r = ctx.params.heavy.reducePlan;
    addModifier(ctx, { kind: 'pace', factor: r.paceFactor, untilDay: addMonths(ctx.date, r.months) });
  }
});

export const HEAVY_CHOICES = Object.freeze([heavyComments, heavyStalking, heavyHealth]);

// 月ごとの抽選の定義。重みは調整値の月の確率だけで、人物・設定で変えない（AT135）。
export const HEAVY_EVENTS = Object.freeze(Object.keys(HEAVY_IDS).map((kind) => ({
  id: HEAVY_IDS[kind],
  version: 1,
  category: 'major',
  track: 'life',
  trigger: 'monthly',
  visibility: 'private',
  textKey: `life.c.heavy.${kind}`,
  choice: HEAVY_IDS[kind],
  priority: 3,
  weight: (ctx) => ctx.params.heavy[kind].monthly,
  eligible: openFor(kind),
})));
