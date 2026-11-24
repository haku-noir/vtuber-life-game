// 試験の補助（核）: 核の試験で使う仮の領域（ARCHITECTURE D12）。実際の領域の計算ではない。
// 人物・活動・生活の差込口を一通り使い、境界の進行・台帳・出来事・選択・終わりを確かめられるようにする。

import { fromDay, isLeapYear, toDay } from '../../src/core/calendar.js';
import { keyedUniform, seedsFromMaster, stream } from '../../src/core/rng.js';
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

// ---------------- v0.2.0 の核の変更の試験用の仮の領域（ERA、DREAM、CHARACTER の差込口） ----------------

// 仮の年代: 世界の部分（開始年、モデルの方式、元の世界の開始年）と世界の値（名義ごとの宣伝の倍率）を返す。
export const stubEra = {
  id: 'era',
  version: 'stub-1',
  register(reg) {
    reg.worldSetup({
      build: ({ seeds, person, base, overrides }) => ({
        startYear: fromDay(person.startDate).y,
        avatar: { mode: overrides.avatarMode ?? (keyedUniform(seeds.v, 'stub', 'avatar') < 0.5 ? '2d' : '3d') },
        baseStartYear: base ? base.startYear : null,
      }),
      describe: ({ setup }) => ({ rows: [{ label: 'モデル', value: setup.world.avatar.mode }] }),
      options: ({ setup }) => [{ key: 'world.avatar.mode', group: 'look', value: setup.world.avatar.mode, candidates: [{ id: '2d' }, { id: '3d' }] }],
    });
    reg.world({
      at: ({ setup }, day, personaId) => ({
        day,
        year: fromDay(day).y,
        period: 'stub',
        future: false,
        unlocked: { shorts: false },
        spread: { reach: { video: 1, shorts: 1, music: 1, stream_video: 1, short_video: 1 }, model3dVideo: 1, rediscovery: 1, spill: 1, walkIn: 1, liveStart: 1 },
        persona: {
          id: personaId,
          model: { mode: setup.world.avatar.mode, environment: null },
          agency: null,
          support: { costShare: 0, promotion: personaId === 'pn1' ? 1 : 2, promotionKinds: [], receiptShare: null },
        },
      }),
    });
    reg.setupView({ name: 'era.modes', build: ({ params }) => ({ modes: ['2d', '3d'], params: Object.keys(params).length }) });
  },
};

// 仮の人物（v0.2.0）: 開始前の操作（choices を由来に残す）、別年代の relocate、後継の名義の personaInit、声。
function stubChoicesOf(setup) {
  return setup.provenance && setup.provenance.vChoices ? setup.provenance.vChoices : { entry: 'QS1', roll: 0, fixed: [] };
}

function shiftYears(day, years) {
  const d = fromDay(day);
  const y = d.y + years;
  return toDay(y, d.m, d.m === 2 && d.d === 29 && !isLeapYear(y) ? 28 : d.d);
}

export const stubPersonV2 = {
  id: 'person',
  version: 'stub-2',
  register(reg) {
    reg.setup({
      quickStart: ({ seeds, choices }) => {
        const base = stubSetup({ seed: seeds.person });
        const c = choices ?? { entry: 'QS1', roll: 0, fixed: [] };
        const name = c.fixed.find((f) => f.key === 'v.persona.label');
        const label = name ? (name.text ?? name.id) : 'VT-' + String((seeds.v % 12) + 1);
        return {
          ...base,
          person: { ...base.person, startYear: fromDay(base.person.startDate).y },
          runSetup: { persona: { ...base.runSetup.persona, label, nameId: name && name.how === 'free' ? null : 'NM_T01' } },
          provenance: { vChoices: c, personChoicesSeen: c.fixed.map((f) => f.key) },
        };
      },
      describe: ({ setup }) => ({ card: 'stub ' + setup.runSetup.persona.label }),
      relocate: ({ setup, startYear }) => {
        const years = startYear - setup.person.startYear;
        const startDate = shiftYears(setup.person.startDate, years);
        return {
          person: { ...setup.person, startYear, startDate, birthDay: shiftYears(setup.person.birthDay, years) },
          runSetup: setup.runSetup,
          provenance: { ...setup.provenance, relocated: startYear },
        };
      },
      options: ({ setup }) => ({ items: [{ key: 'v.persona.label', group: 'v', value: setup.runSetup.persona.label, candidates: [] }] }),
      reroll: ({ setup, locks }) => {
        const c = stubChoicesOf(setup);
        return { entry: 'QS2', roll: c.roll + 1, fixed: locks.includes('look') ? c.fixed : c.fixed.filter((f) => !f.key.startsWith('world.')) };
      },
      pick: ({ setup, key, id, text }) => {
        const c = stubChoicesOf(setup);
        const item = text !== undefined ? { key, how: 'free', text } : { key, how: 'pick', id };
        return { entry: 'QS3', roll: c.roll, fixed: [...c.fixed.filter((f) => f.key !== key), item] };
      },
      check: ({ setup }) => ({ errors: [], confirms: [], notes: ['stub ' + setup.runSetup.persona.label] }),
      encodeSeed: ({ setup, mark }) => ({ code: ['STUB', mark, setup.seeds.person, setup.seeds.v, setup.seeds.world, stubChoicesOf(setup).roll].join('-'), notice: null }),
      decodeSeed: ({ code, mark }) => {
        const m = /^STUB-(\d+)-(\d+)-(\d+)-(\d+)-(\d+)$/.exec(code);
        if (!m) return { ok: false, reason: 'unreadable' };
        if (Number(m[1]) !== mark) return { ok: false, reason: 'other_version' };
        return { ok: true, seeds: { person: Number(m[2]), v: Number(m[3]), world: Number(m[4]) }, choices: { entry: 'SEED', roll: Number(m[5]), fixed: [] }, notices: [] };
      },
    });
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.personaInit({ build: (ctx, { index }) => ({ label: 'VT-S' + String(index), nameId: null, pick: Math.floor(ctx.rng.uniform('successor', index) * 3) }) });
    reg.voice({ build: ({ persona }) => ({ style: persona.id === 'pn1' ? 'plain' : 'polite', catchphrase: persona.id === 'pn1' ? { kind: 'cp' } : null }) });
  },
};

// 仮の生活の選択: 決めた日に「別の名義で始め直す」を出す（後継の名義。ERA D8、D9）。
// days を渡すと、その日ごとに出す（同じ人生で何度も名義を替える）。
export function successorLife({ day, days, prepDays = 40, origin = 'reincarnation' }) {
  return {
    id: 'life',
    version: 'stub-succ',
    register(reg) {
      reg.slice({ init: (ctx) => { for (const d of days ?? [day]) ctx.schedule.choice('life.reborn', d); return {}; }, validate: () => [] });
      reg.choice({
        id: 'life.reborn', version: 1, track: 'life', textKey: 'life.reborn',
        eligible: () => true,
        build: () => ({ options: [{ id: 'reborn' }, { id: 'stay' }] }),
        apply: (ctx, inst, optionId) => {
          if (optionId === 'reborn') ctx.persona.successor({ origin, reason: 'reincarnation', debutDay: ctx.date + prepDays });
          return { args: { optionId } };
        },
      });
      reg.text({ prefix: 'life.', render: (key) => '生活:' + key });
    },
  };
}

// 今の名義のチャンネルに毎日1人の登録を足す仮の活動（後継のチャンネルの週を確かめる）。
export const channelActivity = {
  id: 'activity',
  version: 'stub-ch',
  register(reg) {
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.processor({
      id: 'grow',
      phase: 'period',
      order: 20,
      run: (ctx) => {
        const p = ctx.persona.current();
        if (p.status !== 'active') return;
        ctx.metrics.add(p.channelId, 'newSubscribers', ctx.to - ctx.from);
        ctx.period.activityHours = { total: 0 };
      },
    });
  },
};

// 仮の夢: 利用者の操作 dream.note（RUNNING・CHOICE）と開始前の読取り dream.candidates。
export const stubDream = {
  id: 'dream',
  version: 'stub-1',
  register(reg) {
    reg.slice({ init: () => ({ notes: [] }), validate: (state) => (Array.isArray(state.areas.dream.notes) ? [] : ['notes must be a list']) });
    reg.operation({
      id: 'dream.note',
      states: ['RUNNING', 'CHOICE'],
      check: (ctx, args) => (args && typeof args.text === 'string' && args.text.length <= 10 ? null : 'TOO_LONG'),
      apply: (ctx, args) => { ctx.state.areas.dream.notes.push({ day: ctx.date, text: args.text }); },
    });
    reg.setupView({ name: 'dream.candidates', build: () => ({ ids: ['D01', 'D02'] }) });
  },
};

// 発言の印（line: true）を付けて記録し、line の文を声と語尾で作る仮の活動。
export const lineActivity = {
  id: 'activity',
  version: 'stub-line',
  register(reg) {
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.processor({
      id: 'talk',
      phase: 'period',
      order: 20,
      run: (ctx) => { ctx.events.record({ category: 'daily', track: 'v', visibility: 'public', textKey: 'activity.talk', args: {}, line: true, date: ctx.from }); },
    });
    reg.text({ prefix: 'activity.', render: (key) => '活動:' + key, line: (key, args, { voice, ending }) => voice.style + ':' + ending });
  },
};

// おまかせの試験（OMAKASE D10）: 仮の領域の選択に omakase.pick を足す。picks は choice id → pick(ctx, instance)。
// outcome が真なら、回答の後の結果の抽選（decisionId と optionId のキー）を記録の引数に入れる（AT104 の一致を確かめるため）。
export function withOmakase(area, picks, { outcome = false } = {}) {
  return {
    id: area.id,
    version: area.version,
    register(reg) {
      const wrapped = {
        ...reg,
        choice(spec) {
          let next = picks[spec.id] ? { ...spec, omakase: { pick: picks[spec.id] } } : spec;
          if (outcome) {
            const apply = next.apply;
            next = {
              ...next,
              apply: (ctx, inst, optionId) => {
                const r = apply(ctx, inst, optionId) ?? {};
                const roll = ctx.rng.uniform('outcome', ctx.decision.decisionId, ctx.decision.optionId);
                return { ...r, args: { ...(r.args ?? {}), roll } };
              },
            };
          }
          reg.choice(next);
        },
      };
      area.register(Object.freeze(wrapped));
    },
  };
}

// おまかせの試験の開始設定: 仮の開始設定に基本気質と活動との距離感を足す。
export function omakaseSetup({ seed = 1, disposition, distance = 'balanced', ...rest } = {}) {
  const setup = stubSetup({ seed, ...rest });
  const axes = ['sociability', 'caution', 'planning', 'expressiveness', 'competitiveness', 'curiosity', 'careOrientation', 'feedbackSensitivity'];
  const d = disposition ?? Object.fromEntries(axes.map((a, i) => [a, Math.round(keyedUniform(seed, 'stub', 'disposition', i) * 1000) / 1000]));
  return { ...setup, person: { ...setup.person, coreDisposition: d }, runSetup: { ...setup.runSetup, policy: { id: 'stub', distance, voiceTraining: false } } };
}
