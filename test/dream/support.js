// 夢の領域の試験の補助（DREAM D18）。登録者・オリジナル曲の再生・公演などの事実を決まった値で作る仮の領域。

import dream from '../../src/dream/index.js';
import { startRun } from '../../src/core/engine.js';
import { loadParamFiles } from '../helpers/params.js';
import { stubPerson, stubSetup } from '../helpers/stubAreas.js';

// 決まった値を書く仮の活動。subs(day) はその日の終わりの登録者数の目標（今のチャンネル）、
// songs は { day, kind, data, views(day) } の公開物（views はその日の終わりの累計再生の目標）。
export function scriptActivity({ subs = () => 0, songs = [] } = {}) {
  return {
    id: 'activity',
    version: 'script-1',
    register(reg) {
      reg.slice({
        init: (ctx) => {
          // デビューの節目（公開）。演出の回想に使える記録。
          ctx.events.record({ category: 'milestone', track: 'v', visibility: 'public', textKey: 'activity.debut', args: {}, targetIds: [], date: ctx.date });
          return { made: [] };
        },
        validate: () => [],
      });
      reg.processor({
        id: 'script',
        phase: 'period',
        order: 20,
        run: (ctx) => {
          const a = ctx.state.areas.activity;
          const last = ctx.to - 1;
          const p = ctx.persona.current();
          if (p.channelId !== null && ctx.channel.get(p.channelId).closedDate === null) {
            const ch = ctx.channel.get(p.channelId);
            const want = subs(last, p);
            if (want > ch.subscribers) ctx.metrics.add(ch.id, 'newSubscribers', want - ch.subscribers);
            else if (want < ch.subscribers) ctx.metrics.add(ch.id, 'unsubscribers', ch.subscribers - want);
          }
          songs.forEach((s, i) => {
            if (a.made[i] === undefined && s.day >= ctx.from && s.day < ctx.to) {
              const ch = ctx.persona.current().channelId;
              const id = ctx.release.create({ channelId: ch, kind: s.kind ?? 'music_original', data: s.data ?? { official: true, fullLength: true, mainVocal: true } });
              ctx.release.publish(id, s.day);
              ctx.events.record({ category: 'daily', track: 'v', visibility: 'public', textKey: 'activity.release', args: {}, targetIds: [id], date: s.day });
              a.made[i] = id;
            }
            if (a.made[i] !== undefined) {
              const r = ctx.release.get(a.made[i]);
              const want = s.views ? s.views(last) : 0;
              if (want > r.totals.views) ctx.release.addTotals(r.id, { views: want - r.totals.views });
            }
          });
          ctx.period.activityHours = { total: 0 };
        },
      });
      reg.text({ prefix: 'activity.', render: (key) => `活動:${key}` });
    },
  };
}

// 静かな仮の生活: 空き時間だけを書き、choiceDay に choiceId の選択（続ける／終える）を出す。
export function quietLife({ choiceDay = null, choiceId = 'life.home.move', endOption = false } = {}) {
  return {
    id: 'life',
    version: 'quiet-1',
    register(reg) {
      reg.slice({
        init: (ctx) => {
          if (choiceDay !== null) ctx.schedule.choice(choiceId, choiceDay);
          return {};
        },
        validate: () => [],
      });
      reg.processor({ id: 'time', phase: 'period', order: 10, run: (ctx) => { ctx.period.timeBudget = { availableHours: 10 * (ctx.to - ctx.from) }; } });
      reg.choice({
        id: choiceId, version: 1, track: 'life', textKey: 'life.choice',
        eligible: () => true,
        build: () => ({ options: [{ id: 'stay' }, { id: endOption ? 'end' : 'move' }] }),
        apply: (ctx, inst, optionId) => {
          if (optionId === 'end') {
            ctx.persona.setStatus(ctx.persona.current().id, 'ended', 'final end');
            ctx.end('final_end');
          }
          return { args: { optionId } };
        },
      });
      reg.text({ prefix: 'life.', render: (key) => `生活:${key}` });
    },
  };
}

export function dreamSetup({ seed = 1, dream: initial = null, startDate } = {}) {
  const s = stubSetup({ seed, startDate });
  s.runSetup.dream = initial;
  return s;
}

export function makeDreamGame({ seed = 1, activity = scriptActivity(), life = quietLife(), setup, initial = null, options = { strict: true } } = {}) {
  return startRun({
    params: loadParamFiles(),
    setup: setup ?? dreamSetup({ seed, dream: initial }),
    areas: [stubPerson, activity, life, dream],
    options,
  });
}

// day の日まで進める（選択が出たら止まる）。
export function advanceTo(game, day) {
  while (game.status === 'RUNNING' && game.state.run.date < day) game.advance();
  return game;
}

export const dreamOf = (game) => game.state.areas.dream;
