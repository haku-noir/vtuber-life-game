// 活動の試験の補助（活動の領域）。人物は核の仮の領域、生活は空き時間と生活費だけを書く試験用の領域で置き換える（ACTIVITY D16）。

import { makeGame } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stubPerson, stubSetup } from '../helpers/stubAreas.js';
import { nextMonthStart, toDay } from '../../src/core/calendar.js';
import activity from '../../src/activity/index.js';

// 開始設定: 核の仮の開始設定に、活動が読む欄（policy、aptitude）を足す。
export function activitySetup({ seed = 1, format = 'video', liveMode, distance = 'balanced', voiceTraining = false, startDate, openingBalanceYen = 300000, livingCostYen = 100000, aptitude, skills } = {}) {
  const setup = stubSetup({ seed, format, liveMode, startDate: startDate ?? toDay(2022, 4, 1), openingBalanceYen, livingCostYen });
  if (skills !== undefined) for (const axis of Object.keys(setup.person.skillsInitial)) setup.person.skillsInitial[axis] = skills;
  setup.runSetup.policy = { id: 'CS93_01', distance, voiceTraining };
  if (aptitude) setup.person.aptitude = aptitude;
  return setup;
}

// 試験用の生活: 毎期間 timeBudget を書き、月初に本業の収入と生活費を払う。hiatus は [開始日, 終了日) の日番号。
// splitEvery を渡すと、月初にその日数ごとの予定（何も記録しない出来事）を入れて、期間を細かく分ける。
// lifeEvents を真にすると、毎月初に私生活の出来事（非公開の交際・結婚・子供・別れ・上京・住所と、公開の転居）を記録する（AT39、AT145 の試験用）。
export const LIFE_TOPICS = Object.freeze(['dating', 'marriage', 'child', 'breakup', 'move_to_tokyo', 'address']);

export function testLife({ hoursPerDay = 5, incomeYen = 200000, livingYen = 100000, hiatus = null, budget, splitEvery = 0, lifeEvents = false } = {}) {
  return {
    id: 'life',
    version: 'test-1',
    register(reg) {
      reg.slice({ init: () => ({ activityHours: 0 }), validate: () => [] });
      reg.planner({
        id: 'money',
        order: 10,
        run: (ctx) => {
          const f = ctx.ledger.month().factor;
          if (incomeYen > 0) ctx.ledger.receive({ txId: ctx.ledger.txId('income', ctx.ym), kind: 'jobIncome', category: 'income', amountYen: Math.floor(incomeYen * f) });
          if (livingYen > 0) ctx.ledger.pay({ txId: ctx.ledger.txId('living', ctx.ym), kind: 'livingCost', category: 'living', amountYen: Math.floor(livingYen * f) });
          if (lifeEvents) {
            for (const topic of LIFE_TOPICS) ctx.events.record({ category: 'milestone', track: 'life', textKey: `life.test.${topic}`, visibility: 'private', args: { topic } });
            ctx.events.record({ category: 'milestone', track: 'life', textKey: 'life.test.public_move', visibility: 'public', args: { topic: 'move' } });
          }
          if (splitEvery > 0) {
            const end = Math.min(nextMonthStart(ctx.date), ctx.state.run.endDate);
            for (let d = ctx.date + splitEvery; d < end; d += splitEvery) ctx.schedule.event('life.split', d);
          }
        },
      });
      reg.eventDef({ id: 'life.split', version: 1, category: 'daily', track: 'life', trigger: 'monthly', weight: 0, visibility: 'private', textKey: 'life.split', eligible: () => true, apply: () => false });
      reg.processor({
        id: 'time',
        phase: 'period',
        order: 10,
        run: (ctx) => {
          if (hiatus) {
            const status = ctx.persona.get('pn1').status;
            const inHiatus = ctx.from >= hiatus[0] && ctx.from < hiatus[1];
            if (inHiatus && status === 'active') ctx.persona.setStatus('pn1', 'hiatus', 'test_hiatus');
            if (!inHiatus && status === 'hiatus') ctx.persona.setStatus('pn1', 'active', 'test_return');
          }
          const onHiatus = ctx.persona.get('pn1').status === 'hiatus';
          const hours = budget ? budget(ctx) : hoursPerDay * (ctx.to - ctx.from);
          ctx.period.timeBudget = { availableHours: onHiatus ? 0 : hours };
        },
      });
      reg.processor({
        id: 'after',
        phase: 'period',
        order: 30,
        run: (ctx) => { ctx.state.areas.life.activityHours += ctx.period.activityHours ? ctx.period.activityHours.total : 0; },
      });
    },
  };
}

// 活動の調整値の一部を書き換えた組（試験用。ファイルは変えない）。changes は { '名前': 値 }。months は観察の暦月数。
export function paramsWith(changes = {}, { months } = {}) {
  const files = loadParamFiles();
  const entries = { ...files.activity.entries };
  for (const [name, value] of Object.entries(changes)) {
    if (!entries[name]) throw new Error(`unknown activity param ${name}`);
    entries[name] = { ...entries[name], value };
  }
  const out = { ...files, activity: { ...files.activity, entries } };
  if (months) {
    const core = { ...files.core.entries, 'run.periodMonths': { ...files.core.entries['run.periodMonths'], value: months } };
    out.core = { ...files.core, entries: core };
  }
  return out;
}

export function activityGame({ setup = {}, life = {}, params, options = { strict: true } } = {}) {
  return makeGame({ setup: activitySetup(setup), areas: [stubPerson, activity, testLife(life)], params: params ?? loadParamFiles(), options });
}

// 活動の領域が記入した台帳の記入（月の順）。
export function activityEntries(state) {
  const out = [];
  for (const name of Object.keys(state.ledger.months).sort()) {
    for (const e of state.ledger.months[name].entries) if (e.area === 'activity') out.push({ ...e, ym: name });
  }
  return out;
}

// 2つの重大選択の調整値を書き換える（既定は両方とも起こさない）。
export function choicesWith({ videoToLive = {}, formatReview = {} } = {}) {
  const e = loadParamFiles().activity.entries;
  return {
    'choices.videoToLive': { ...e['choices.videoToLive'].value, monthlyChance: 0, ...videoToLive },
    'choices.formatReview': { ...e['choices.formatReview'].value, monthlyChance: 0, ...formatReview },
  };
}

// 回答の決まり: 選択の id ごとの選択肢（なければ最初の選択肢）。
export function answerBy(map) {
  return (pending) => {
    const want = map[pending.choiceId];
    const ids = pending.instance.options.map((o) => o.id);
    return want && ids.includes(want) ? want : ids[0];
  };
}
