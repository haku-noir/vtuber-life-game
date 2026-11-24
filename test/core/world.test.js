// 世界の値の覚え書き（core/world.js、ARCHITECTURE D2 の world）の試験。覚えた値は、年代の状態が書き換わった後の読取りで
// 必ず作り直す（ctx を作った時に頼らない）。境界の出来事は全部の ctx を先に作ってから順に apply するので、その間の書換えを確かめる。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDay } from '../../src/core/calendar.js';
import { quickStartWith } from '../../src/core/setup.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { makeGame } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stubEra, stubPersonV2 } from '../helpers/stubAreas.js';

// 仮の年代の開始設定の差込口（stubEra のものをそのまま使う）。
let stubWorldSetup = null;
stubEra.register({ worldSetup: (spec) => { stubWorldSetup = spec; }, world: () => {}, setupView: () => {} });

const SWITCH_AFTER = 30;

// 仮の年代: 世界の値のモデルの方式は年代の状態 mode。境界の出来事 era.switch が開始から30日後に mode を 3d に書き換える。
const eraWriter = {
  id: 'era',
  version: 'stub-memo',
  register(reg) {
    reg.worldSetup(stubWorldSetup);
    reg.slice({ init: () => ({ mode: '2d' }), validate: () => [] });
    reg.world({
      at: ({ slice }, day, personaId) => ({
        day,
        year: fromDay(day).y,
        period: 'stub',
        future: false,
        unlocked: { shorts: true },
        spread: { reach: { video: 1, shorts: 1, music: 1, stream_video: 1, short_video: 1 }, model3dVideo: 1, rediscovery: 1, spill: 1, walkIn: 1, liveStart: 1 },
        persona: { id: personaId, model: { mode: slice.mode, environment: null }, agency: null, support: { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null } },
      }),
    });
    reg.eventDef({
      id: 'era.switch', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'era.switch', once: true,
      eligible: (ctx) => ctx.date >= ctx.state.run.startDate + SWITCH_AFTER,
      apply: (ctx) => {
        ctx.state.areas.era.mode = '3d';
        return { args: {} };
      },
    });
    reg.text({ prefix: 'era.', render: (key) => key });
  },
};

// 年代でない領域の境界の出来事: 判定（eligible）でも apply でも世界の値を読み、apply で見た値を状態に残す。
// 判定は年代の ctx が作られた後・年代の apply の前に走るので、ここで覚えた値が apply の時に古いまま返らないかを確かめる。
const reader = {
  id: 'activity',
  version: 'stub-memo',
  register(reg) {
    reg.slice({ init: () => ({ checked: [], applied: [] }), validate: () => [] });
    reg.eventDef({
      id: 'activity.look', version: 1, category: 'milestone', track: 'v', trigger: 'boundary', visibility: 'public', textKey: 'activity.look', once: true,
      eligible: (ctx) => {
        ctx.world.at();
        return ctx.date >= ctx.state.run.startDate + SWITCH_AFTER;
      },
      apply: (ctx) => {
        ctx.state.areas.activity.applied.push(ctx.world.at().persona.model.mode);
        return { args: {} };
      },
    });
    reg.text({ prefix: 'activity.', render: (key) => key });
  },
};

test('core: 境界で年代の出来事が年代の状態を書き換えた後、同じ境界の年代でない出来事が読む世界の値は新しい値になる（覚え書きの作り直し）', () => {
  const params = loadParamFiles();
  const areas = [stubPersonV2, eraWriter, reader];
  const setup = quickStartWith({ params, seeds: seedsFromMaster(5), areas });
  const game = makeGame({ setup, areas });
  for (let i = 0; i < 200 && game.state.areas.activity.applied.length === 0; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const switched = game.state.events.find((e) => e.textKey === 'era.switch');
  const looked = game.state.events.find((e) => e.textKey === 'activity.look');
  assert.ok(switched && looked, 'both boundary events fired');
  assert.equal(looked.date, switched.date, 'in the same boundary');
  assert.ok(switched.id < looked.id, 'the era event applied first');
  assert.equal(game.state.areas.era.mode, '3d');
  assert.deepEqual(game.state.areas.activity.applied, ['3d'], 'the read after the era write sees the new slice');
});
