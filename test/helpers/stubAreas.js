// 試験の補助（核）: 核の試験で使う仮の領域（ARCHITECTURE D12）。実際の領域の計算ではない。
// 人物・活動・生活の差込口を一通り使い、境界の進行・台帳・出来事・選択・終わりを確かめられるようにする。

import { toDay } from '../../src/core/calendar.js';
import { seedsFromMaster, stream } from '../../src/core/rng.js';
import { SKILL_AXES } from '../../src/core/state.js';

export function stubSetup({ seed = 1, startDate, format = 'video', liveMode, openingBalanceYen = 300000, livingCostYen = 100000 } = {}) {
  const seeds = seedsFromMaster(seed);
  const s = stream(seeds.person, 'stub', 'setup');
  const start = startDate ?? toDay(2016 + s.int(11), 1, 1) + s.int(365);
  const skillsInitial = Object.fromEntries(SKILL_AXES.map((axis) => [axis, 10 + s.int(40)]));
  return {
    seeds,
    person: {
      id: 'ps1',
      startDate: start,
      birthDay: start - 365 * 20 - s.int(3650),
      skillsInitial,
      life: { openingBalanceYen, livingCostYen },
    },
    runSetup: { persona: { label: 'VT-01', format, liveMode: liveMode ?? (format === 'stream' ? 'regular' : 'off') } },
    provenance: {},
  };
}

export const stubPerson = {
  id: 'person',
  version: 'stub-1',
  register(reg) {
    reg.setup({
      quickStart: ({ seeds }) => stubSetup({ seed: seeds.person }),
      describe: ({ setup }) => ({ card: `stub ${setup.runSetup.persona.label}` }),
    });
    reg.slice({ init: () => ({}), validate: () => [] });
  },
};

function lifeOf(ctx) {
  return ctx.state.areas.life;
}

export const stubLife = {
  id: 'life',
  version: 'stub-1',
  register(reg) {
    reg.slice({
      init: (ctx) => ({ jobIncomeYen: 180000, livingCostYen: ctx.state.setup.person.life.livingCostYen, friendsMet: 0, activityHours: 0 }),
      validate: (state) => {
        const s = state.areas.life;
        return [s.jobIncomeYen, s.livingCostYen, s.friendsMet, s.activityHours].every((v) => Number.isFinite(v) && v >= 0) ? [] : ['life stub values must be non-negative'];
      },
    });
    reg.planner({
      id: 'income',
      order: 10,
      run: (ctx) => {
        const month = ctx.ledger.month();
        ctx.ledger.receive({ txId: ctx.ledger.txId('income', ctx.ym), kind: 'jobIncome', category: 'income', amountYen: Math.floor(lifeOf(ctx).jobIncomeYen * month.factor) });
      },
    });
    reg.planner({
      id: 'living',
      order: 11,
      run: (ctx) => {
        const month = ctx.ledger.month();
        ctx.ledger.pay({ txId: ctx.ledger.txId('living', ctx.ym), kind: 'livingCost', category: 'living', amountYen: Math.floor(lifeOf(ctx).livingCostYen * month.factor) });
      },
    });
    reg.processor({ id: 'timeBudget', phase: 'period', order: 10, run: (ctx) => { ctx.period.timeBudget = { availableHours: 3 * (ctx.to - ctx.from) }; } });
    reg.processor({
      id: 'after',
      phase: 'period',
      order: 30,
      run: (ctx) => {
        const hours = ctx.period.activityHours ? ctx.period.activityHours.total : 0;
        lifeOf(ctx).activityHours += hours;
      },
    });
    reg.eventDef({
      id: 'life.friend', version: 1, category: 'daily', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.friend',
      weight: 0.5,
      eligible: () => true,
      apply: (ctx) => {
        lifeOf(ctx).friendsMet += 1;
        return { args: { n: lifeOf(ctx).friendsMet } };
      },
    });
    reg.eventDef({
      id: 'life.checkpoint', version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.checkpoint',
      choice: 'life.checkpoint', weight: 0.08, cooldownMonths: 6,
      eligible: (ctx) => ctx.persona.get('pn1').status === 'active',
    });
    reg.choice({
      id: 'life.checkpoint', version: 1, track: 'life', textKey: 'life.checkpoint',
      eligible: (ctx) => ctx.persona.get('pn1').status === 'active',
      build: (ctx) => ({
        textKey: 'life.checkpoint',
        args: { supportCard: true },
        situation: { textKey: 'life.checkpoint.situation', args: { cash: ctx.ledger.cash() } },
        facts: [{ textKey: 'life.fact.cash', args: { cash: ctx.ledger.cash() } }],
        options: [
          { id: 'continue', textKey: 'life.checkpoint.continue', facts: [{ textKey: 'life.fact.same' }] },
          { id: 'rest', textKey: 'life.checkpoint.rest', args: { months: 2 }, facts: [{ textKey: 'life.fact.rest', args: { months: 2 } }] },
          { id: 'end', textKey: 'life.checkpoint.end' },
        ],
      }),
      apply: (ctx, inst, optionId) => {
        if (optionId === 'rest') {
          ctx.persona.setStatus('pn1', 'hiatus', 'rest');
          ctx.schedule.choice('life.return', ctx.date + 60);
        }
        if (optionId === 'end') {
          ctx.persona.setStatus('pn1', 'ended', 'final');
          ctx.end('final_end');
        }
        return { args: { optionId } };
      },
    });
    reg.choice({
      id: 'life.return', version: 1, track: 'life', textKey: 'life.return', urgent: true,
      eligible: (ctx) => ctx.persona.get('pn1').status === 'hiatus',
      build: () => ({ options: [{ id: 'back' }, { id: 'end' }] }),
      apply: (ctx, inst, optionId) => {
        if (optionId === 'back') ctx.persona.setStatus('pn1', 'active', 'back');
        else {
          ctx.persona.setStatus('pn1', 'ended', 'final');
          ctx.end('final_end');
        }
        return { visibility: 'public' };
      },
    });
    reg.epilogue({
      build: (ctx) => ({
        kind: ctx.state.run.end.reason === 'final_end' ? 'afterword' : 'snapshot',
        reason: ctx.state.run.end.reason,
        date: ctx.state.run.end.date,
        cards: [{ id: 'c1', when: 'now', textKey: 'life.epilogue', args: {}, basis: [], added: [] }],
      }),
    });
    reg.summary({ id: 'life', order: 50, build: (ctx) => ({ titleKey: 'life.summary', blocks: [{ type: 'pairs', items: [{ labelKey: 'life.friends', value: lifeOf(ctx).friendsMet }] }] }) });
    reg.text({ prefix: 'life.', render: (key, args) => `生活:${key}:${JSON.stringify(args)}` });
  },
};

function act(ctx) {
  return ctx.state.areas.activity;
}

export const stubActivity = {
  id: 'activity',
  version: 'stub-1',
  register(reg) {
    reg.slice({
      init: (ctx) => {
        const id = ctx.release.create({ channelId: 'ch1', kind: 'video', costYen: 0 });
        ctx.release.publish(id, ctx.date);
        return { progress: 0, adYen: 0, streams: 0, producing: null };
      },
      validate: (state) => (state.areas.activity.adYen >= 0 ? [] : ['adYen must be non-negative']),
    });
    reg.planner({
      id: 'reserve',
      order: 30,
      run: (ctx) => {
        if (ctx.ledger.reserved('production') === 0) ctx.ledger.reserve({ key: 'production', amountYen: 1000 });
      },
    });
    reg.processor({
      id: 'period',
      phase: 'period',
      order: 20,
      run: (ctx) => {
        const a = act(ctx);
        const persona = ctx.persona.get('pn1');
        const budget = ctx.period.timeBudget ? ctx.period.timeBudget.availableHours : 0;
        if (persona.status !== 'active') {
          ctx.period.activityHours = { total: 0 };
          return;
        }
        a.progress += budget;
        if (a.progress >= 24 && ctx.ledger.reserved('production') > 0) {
          const id = ctx.release.create({ channelId: 'ch1', kind: 'video', costYen: 1000 });
          ctx.release.publish(id, ctx.to - 1);
          ctx.ledger.payFromReserve({ key: 'production', txId: ctx.ledger.txId('production', id), kind: 'activityCost', category: 'production', amountYen: 1000, date: ctx.to - 1 });
          a.progress -= 24;
        }
        const published = ctx.state.releases.filter((r) => r.status === 'published').length;
        for (let d = ctx.from; d < ctx.to; d += 1) {
          const views = published * (5 + Math.floor(ctx.rng.uniform('views', d) * 20));
          const gained = Math.floor(ctx.rng.uniform('subs', d) * 8);
          const ch = ctx.channel.get('ch1');
          const lost = Math.min(ch.subscribers + gained, Math.floor(ctx.rng.uniform('unsub', d) * 3));
          ctx.metrics.add('ch1', 'videoViews', views);
          ctx.metrics.add('ch1', 'newSubscribers', gained);
          ctx.metrics.add('ch1', 'unsubscribers', lost);
          a.adYen += views * 0.15;
        }
        if (persona.liveMode !== 'off') {
          const viewers = Math.floor(ctx.channel.get('ch1').subscribers * 0.05);
          ctx.metrics.add('ch1', 'regularStreamMinutes', 120);
          ctx.metrics.add('ch1', 'regularViewerMinutes', viewers * 120);
          ctx.metrics.add('ch1', 'liveChatCount', Math.floor(viewers * 1.2));
          a.streams += 1;
          if (persona.liveMode === 'one_off') ctx.persona.setLiveMode('pn1', 'off', 'trial done');
        }
        ctx.period.activityHours = { total: Math.min(budget, 3 * (ctx.to - ctx.from)) };
      },
    });
    reg.processor({ id: 'week', phase: 'weekClose', order: 10, run: (ctx) => ctx.metrics.setAttribution('ch1', { releases: ctx.state.releases.length }) });
    reg.processor({
      id: 'settle',
      phase: 'monthClose',
      order: 10,
      run: (ctx) => {
        const a = act(ctx);
        const sales = Math.floor(a.adYen);
        a.adYen = 0;
        if (sales > 0) {
          ctx.ledger.recordSales({ txId: ctx.ledger.txId('sales', ctx.ym, 'ad'), category: 'ad', amountYen: sales });
          ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', ctx.ym, 'ad'), kind: 'receipt', category: 'ad', amountYen: Math.floor(sales * 0.8) });
        }
      },
    });
    reg.eventDef({
      id: 'activity.videoToLive', version: 1, category: 'major', track: 'v', trigger: 'monthly', visibility: 'private', textKey: 'activity.videoToLive',
      choice: 'activity.videoToLive', weight: 0.1, cooldownMonths: 12,
      eligible: (ctx) => ctx.persona.get('pn1').liveMode === 'off' && ctx.persona.get('pn1').status === 'active',
    });
    reg.choice({
      id: 'activity.videoToLive', version: 1, track: 'v', textKey: 'activity.videoToLive',
      eligible: (ctx) => ctx.persona.get('pn1').liveMode === 'off',
      build: () => ({ options: [{ id: 'keep' }, { id: 'trial' }, { id: 'regular' }] }),
      apply: (ctx, inst, optionId) => {
        if (optionId === 'trial') ctx.persona.setLiveMode('pn1', 'one_off', 'trial');
        if (optionId === 'regular') ctx.persona.setLiveMode('pn1', 'regular', 'regular');
        return { args: { optionId } };
      },
    });
    reg.eventDef({
      id: 'activity.hundred', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'activity.hundred', once: true,
      eligible: (ctx) => ctx.channel.get('ch1').subscribers >= 100,
      apply: (ctx) => ({ args: { subscribers: ctx.channel.get('ch1').subscribers }, targetIds: ['ch1'] }),
    });
    reg.view({ name: 'activity.works', build: ({ state, displayRng }) => ({ count: state.releases.length, pick: displayRng.uniform('works', 1) }) });
    reg.summary({ id: 'activity', order: 10, build: (ctx) => ({ titleKey: 'activity.summary', blocks: [{ type: 'releases', ids: ctx.state.releases.slice(0, 3).map((r) => r.id) }, { type: 'text', textKey: 'activity.count', args: { n: ctx.state.releases.length } }] }) });
    reg.text({ prefix: 'activity.', render: (key) => `活動:${key}` });
  },
};

export const STUB_AREAS = Object.freeze([stubPerson, stubActivity, stubLife]);
