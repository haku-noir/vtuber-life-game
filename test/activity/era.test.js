// 活動の年代・所属・3D・名義の交代の試験（ERA D2〜D4、D6、D8、ACTIVITY D1、D3、D4、D9）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, parseIso, toDay } from '../../src/core/calendar.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import activity from '../../src/activity/index.js';
import era from '../../src/era/index.js';
import person from '../../src/person/index.js';
import { eraReach, productionSpec } from '../../src/activity/era.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

const P = loadParams().values.activity;

// 時間だけを渡す仮の生活（期間の進行の番号10）。
const timeLife = {
  id: 'life',
  version: 't',
  register(reg) {
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.processor({ id: 'time', phase: 'period', order: 10, run: (ctx) => { ctx.period.timeBudget = { availableHours: 3 * (ctx.to - ctx.from) }; } });
  },
};
const AREAS_T = [person, era, activity, timeLife];

function world({ mode = '2d', agency = null, support = null, reach = {}, model3dVideo = 1.25 } = {}) {
  return {
    spread: { reach: { video: 1, shorts: 1, music: 1, stream_video: 1, short_video: 0.6, ...reach }, model3dVideo, rediscovery: 1, spill: 1, walkIn: 1, liveStart: 1 },
    persona: { model: { mode, environment: null }, agency, support: support ?? { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null } },
  };
}

test('activity: 発見の基準に普及・3Dの表現・所属の宣伝の倍率が掛かり、制作の時間と費用は3Dと支援で変わる（ERA D2、D4、D6）', () => {
  assert.equal(eraReach(world(), 'video', P), 1);
  assert.equal(eraReach(world({ reach: { video: 0.9 } }), 'video', P), 0.9);
  assert.equal(eraReach(world({ mode: '3d' }), 'video', P), 1.25);
  assert.equal(eraReach(world({ mode: '3d' }), 'music', P), 1, '3D changes only the videos made with it');
  const agency = { id: 'ag1', size: 'large', strength: 'video', contract: 'talent' };
  const support = { costShare: 0.8, promotion: 1.5, offKindPromotion: 1.25, promotionKinds: ['video', 'shorts', 'short_video'], receiptShare: 0.5 };
  assert.equal(eraReach(world({ agency, support }), 'video', P), 1.5);
  assert.equal(eraReach(world({ agency, support }), 'music', P), 1.25, 'half of the promotion for other kinds');
  const plain = productionSpec(P, world(), 'video');
  const with3d = productionSpec(P, world({ mode: '3d' }), 'video');
  assert.deepEqual([plain.hours, plain.costYen], [P.kinds.video.productionHours, P.kinds.video.productionCostYen]);
  assert.equal(with3d.hours, P.kinds.video.productionHours * P.model3d.production.hoursFactor);
  assert.equal(with3d.costYen, P.kinds.video.productionCostYen + P.model3d.production.useCostYen);
  assert.equal(productionSpec(P, world({ mode: '3d', agency, support }), 'video').costYen, (P.kinds.video.productionCostYen + P.model3d.production.useCostYen) / 5);
});

function setupFor(seed, f) {
  return quickStartWith({ params: f, seeds: seedsFromMaster(seed), areas: AREAS });
}

function play(game, until) {
  for (let i = 0; i < 8000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (until(game)) return game;
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  return game;
}

function forceVideo(s) {
  s.runSetup = { ...s.runSetup, mainActivityId: 'CS92_00', persona: { ...s.runSetup.persona, format: 'video', liveMode: 'off' } };
  return s;
}

test('AT11（一部）: Shorts の解禁の前の短尺の志向は短い動画として公開し、解禁の日から Shorts を作る（ERA D3）', () => {
  const f = loadParamFiles();
  let s;
  for (let seed = 1; seed < 400; seed += 1) {
    s = setupFor(seed, f);
    if (s.person.startYear === 2019 || s.person.startYear === 2020) break;
  }
  s.runSetup = { ...s.runSetup, mainActivityId: 'CS92_01', persona: { ...s.runSetup.persona, format: 'shorts', liveMode: 'off' } };
  const game = play(startRun({ params: f, setup: s, areas: AREAS_T, options: { strict: true } }), (g) => g.state.run.date > toDay(2021, 4, 1));
  const unlock = parseIso('2021-01-01');
  const published = game.state.releases.filter((r) => r.status === 'published');
  assert.ok(published.some((r) => r.kind === 'short_video' && r.publishDate < unlock));
  assert.ok(published.every((r) => r.kind !== 'shorts' || r.publishDate >= unlock), 'no Shorts before the unlock day');
  assert.ok(published.some((r) => r.kind === 'shorts'));
  assert.ok(published.every((r) => r.kind !== 'stream_video'), 'no switch to streaming');
  assert.equal(game.state.personas[0].format, 'shorts', 'the intent stays');
});

// 所属して始める開始設定（年表の最初の事務所に、決めた規模で）。
function affiliated(seed, f, { size, contract, avatar }) {
  const s = forceVideo(setupFor(seed, f));
  const ag = s.world.agencies[0];
  ag.foundedDay = s.person.startDate - 400;
  ag.stages = [{ size, fromDay: s.person.startDate - 400 }];
  ag.dissolvedDay = null;
  ag.strength = 'video';
  s.world.initial.affiliation = { agencyId: ag.id, contract };
  if (avatar) s.world.avatar = avatar;
  return s;
}

test('activity: 大きな事務所の専属では、制作費の8割を事務所が持ち、受取は売上の半分になる（ERA D6、ACTIVITY D9）', () => {
  const f = loadParamFiles();
  const s = affiliated(5, f, { size: 'large', contract: 'talent', avatar: { mode: '2d', environment: null } });
  const game = play(startRun({ params: f, setup: s, areas: AREAS_T, options: { strict: true } }), (g) => g.state.run.date > addMonths(g.state.run.startDate, 8));
  // 大きな事務所の専属は途中で3Dを提供されることがある。提供の後は3Dの使う費用も8割を事務所が持つ。
  const provided = game.state.events.find((e) => e.defId === 'era.model.provided');
  const until = provided ? provided.date : Infinity;
  const videos = game.state.releases.filter((r) => r.kind === 'video' && r.costYen > 0);
  assert.ok(videos.some((r) => r.createdDate < until));
  for (const r of videos) {
    const full = P.kinds.video.productionCostYen + (r.createdDate < until ? 0 : P.model3d.production.useCostYen);
    assert.equal(r.costYen, full / 5);
  }
  let checked = 0;
  for (const m of Object.values(game.state.ledger.months)) {
    for (const e of m.entries.filter((x) => x.kind === 'sales' && x.area === 'activity')) {
      const receipt = m.entries.find((x) => x.kind === 'receipt' && x.category === e.category);
      if (receipt) {
        assert.equal(receipt.amountYen, Math.floor(e.amountYen * 0.5));
        checked += 1;
      }
    }
  }
  assert.ok(checked > 0);
});

test('AT29（一部）: 初めから3Dの動画の人は動画の公開でデビューし、3Dの制作時間・使う費用と、持つ費用を払う（ERA D4、9.5）', () => {
  const f = loadParamFiles();
  const s = forceVideo(setupFor(7, f));
  s.world.initial.affiliation = null;
  s.world.avatar = { mode: '3d', environment: 'self_made' };
  const game = play(startRun({ params: f, setup: s, areas: AREAS_T, options: { strict: true } }), (g) => g.state.run.date > addMonths(g.state.run.startDate, 4));
  const debut = game.state.releases[0];
  assert.deepEqual([debut.kind, debut.status, debut.publishDate], ['video', 'published', game.state.run.startDate]);
  assert.equal(game.state.events.filter((e) => e.defId === 'era.model.provided').length, 0);
  const made = game.state.releases.filter((r) => r.kind === 'video' && r.costYen > 0);
  assert.ok(made.every((r) => r.costYen === P.kinds.video.productionCostYen + P.model3d.production.useCostYen));
  const upkeep = Object.values(game.state.ledger.months).flatMap((m) => m.entries).filter((e) => e.category === 'model3d' && e.area === 'activity');
  assert.ok(upkeep.length >= 3);
  assert.ok(upkeep.every((e) => e.amountYen <= P.model3d.maintenanceYen));
});

test('activity: 名義が替わると作りかけを取りやめて確保を戻し、新しいチャンネルで0人から始め、デビューの日に公開し、前の作品は伸びない（ERA D8）', () => {
  const f = loadParamFiles();
  const a = f.era.entries['choices.audition'].value;
  Object.assign(a, { monthly: 1, minMonthsSinceDebut: 0, selectionWeeks: [1, 1], prepMonths: [1, 1] });
  a.pass = { ...a.pass, min: 1, max: 1 };
  let game;
  let s;
  for (let seed = 1; seed < 60; seed += 1) {
    s = forceVideo(setupFor(seed, f));
    s.world.initial.affiliation = null;
    game = play(startRun({ params: f, setup: s, areas: AREAS_T, options: { strict: true } }), (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.audition');
    if (game.status === 'CHOICE') break;
  }
  game.choose(game.state.pending.decisionId, 'apply');
  game = play(game, (g) => g.state.personas.length === 2);
  const changeDay = game.state.personas[1].createdDay;
  const oldWorks = game.state.areas.activity.works.map((w) => ({ id: w.id, vx: w.vx }));
  game = play(game, (g) => g.state.personas[1].status === 'active' && g.state.run.date > g.state.personas[1].debutDay + 60);
  const st = game.state;
  const act = st.areas.activity;
  const p2 = st.personas[1];
  assert.deepEqual([act.personaId, act.channelId], [p2.id, p2.channelId]);
  assert.equal(st.channels.find((c) => c.id === p2.channelId).subscribers, act.audience.subscribers);
  const cancelled = st.releases.filter((r) => r.status === 'cancelled');
  assert.ok(cancelled.every((r) => r.channelId === 'ch1' && r.createdDate <= changeDay));
  assert.ok(cancelled.length > 0, 'the change came while a work was in production');
  for (const r of cancelled) assert.equal(st.ledger.reserves[`activity|production.${r.data.no}`], undefined, 'the reserve is released');
  const debutRelease = st.releases.find((r) => r.channelId === p2.channelId);
  assert.equal(debutRelease.publishDate, p2.debutDay);
  assert.ok(st.events.some((e) => e.textKey === 'activity.debut' && e.date === p2.debutDay));
  assert.ok(st.releases.filter((r) => r.channelId === p2.channelId && r.status === 'published').length >= 2, 'production goes on in the new channel');
  for (const w of oldWorks) assert.equal(act.works.find((x) => x.id === w.id).vx, w.vx, `old work ${w.id} does not grow`);
  const cards = game.view('activity.works', { sort: 'top', limit: 50 });
  assert.equal(cards.channelId, p2.channelId);
  assert.ok(cards.items.every((c) => c.channelId === p2.channelId));
  const oldCards = game.view('activity.works', { sort: 'recent', limit: 50, channelId: 'ch1' });
  assert.deepEqual(oldCards.items.map((c) => c.id).sort(), oldWorks.map((w) => w.id).sort(), 'the cards of the first channel stay');
  assert.throws(() => game.view('activity.works', { channelId: 'ch9' }), RangeError);
  game.endObservation();
  game.finishEpilogue();
  const sec = game.view('summary').sections.find((x) => x.id === 'activity');
  assert.ok(sec.blocks.some((b) => b.type === 'pairs' && b.items.some((it) => it.label.includes(p2.label))));
  assert.ok(loadGame({ params: f, text: game.save(), areas: AREAS_T }).ok);
});
