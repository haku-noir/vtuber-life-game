// v0.2.0 の核の変更（年代 ERA.md、夢 DREAM.md、キャラ設定 CHARACTER.md の「全体構成の変更」）の試験。
// 仮の領域で、差込口・後継の名義・世界の読取り口・月ごとの抽選の鍵・別年代の開始設定・利用者の操作・
// 開始前の操作・発言の番号を確かめる。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthIndex, toDay, weekIndex } from '../../src/core/calendar.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { PHASES, buildRegistry } from '../../src/core/registry.js';
import { keyedUniform, rolledSeed, seedsFromMaster } from '../../src/core/rng.js';
import {
  checkSetupWith, decodeSetupSeedWith, describeSetupWith, encodeSetupSeedWith, pickSetupItemWith,
  quickStartWith, rerollSetupWith, setupOptionsWith, setupViewWith,
} from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import { answerFirst, answerWith, makeGame, replayOps, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import {
  STUB_AREAS, channelActivity, lineActivity, stubActivity, stubDream, stubEra, stubLife, stubPerson,
  stubPersonV2, stubSetup, successorLife,
} from '../helpers/stubAreas.js';

const noop = () => {};
const areaOf = (id, register) => ({ id, version: 't', register });
const build = (id, register) => buildRegistry([areaOf(id, register)]).finalize();

test('core: 領域の順は person・era・activity・life・dream で、v0.2.0 の番号の帯と差込口の持ち主を検査する', () => {
  assert.deepEqual(AREAS.map((a) => a.id), ['person', 'era', 'activity', 'life', 'dream']);
  assert.ok(!PHASES.includes('achievements'));
  build('era', (reg) => reg.processor({ id: 's', phase: 'period', order: 5, run: noop }));
  build('era', (reg) => reg.eventSource({ id: 'e', order: 40, run: noop }));
  build('dream', (reg) => reg.processor({ id: 'a', phase: 'afterPeriod', order: 30, run: noop }));
  build('dream', (reg) => reg.planner({ id: 'm', order: 50, run: noop }));
  build('dream', (reg) => reg.summary({ id: 'd', order: 60, build: noop }));
  build('era', (reg) => reg.summary({ id: 'e', order: 70, build: noop }));
  assert.throws(() => build('life', (reg) => reg.processor({ id: 'x', phase: 'period', order: 15, run: noop })), /outside/);
  assert.throws(() => build('life', (reg) => reg.worldSetup({ build: noop, describe: noop })), /only the era/);
  assert.throws(() => build('person', (reg) => reg.world({ at: noop })), /only the era/);
  assert.throws(() => build('era', (reg) => reg.personaInit({ build: noop })), /only the person/);
  assert.throws(() => build('activity', (reg) => reg.voice({ build: noop })), /only the person/);
  assert.throws(() => build('dream', (reg) => reg.operation({ id: 'life.x', states: ['RUNNING'], check: noop, apply: noop })), /must start with dream/);
  assert.throws(() => build('dream', (reg) => reg.operation({ id: 'dream.x', states: ['RESULT'], check: noop, apply: noop })), /states/);
  assert.throws(() => build('dream', (reg) => reg.setupView({ name: 'era.x', build: noop })), /must start with dream/);
  assert.throws(() => build('person', (reg) => reg.setup({ quickStart: noop, describe: noop, relocate: 1 })), /relocate must be a function/);
  assert.throws(() => build('activity', (reg) => reg.text({ prefix: 'activity.', render: noop, line: 'x' })), /line must be a function/);
});

test('core: ctx.world は年代がなければ中立の値、あれば年代の値を凍結して返し、観察の外の日を拒む（ERA D1）', () => {
  const seen = [];
  const probe = areaOf('activity', (reg) => reg.slice({
    init: (ctx) => {
      seen.push(ctx.world.at());
      assert.throws(() => ctx.world.at(ctx.state.run.startDate - 1), /outside the run/);
      assert.throws(() => ctx.world.at(ctx.date, 'pn9'), /no such persona/);
      return {};
    },
    validate: () => [],
  }));
  makeGame({ areas: [stubPerson, probe] });
  const neutral = seen[0];
  assert.equal(neutral.period, null);
  assert.equal(neutral.unlocked.shorts, true);
  assert.equal(neutral.persona.id, 'pn1');
  assert.deepEqual(neutral.persona.support, { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null });
  assert.ok(Object.isFrozen(neutral.spread.reach));
  const params = loadParamFiles();
  const areas = [stubPersonV2, stubEra, probe];
  const setup = quickStartWith({ params, seeds: seedsFromMaster(5), areas });
  startRun({ params, setup, areas, options: { strict: true } });
  assert.equal(seen[1].period, 'stub');
  assert.equal(seen[1].unlocked.shorts, false);
  assert.equal(seen[1].persona.model.mode, setup.world.avatar.mode);
});

test('AT08（一部）: 後継の名義は準備の後に新しいチャンネルで始まり、前のチャンネルの週は終わりで止まり、0で埋めない（ERA D8）', () => {
  const setup = stubSetup({ seed: 4 });
  const start = setup.person.startDate;
  const day = start + 100;
  const areas = [stubPersonV2, channelActivity, successorLife({ day, prepDays: 40 })];
  const game = makeGame({ setup, areas });
  runToEnd(game, answerWith({ 'life.reborn': 'reborn' }));
  const s = game.state;
  assert.equal(s.personas.length, 2);
  const [p1, p2] = s.personas;
  assert.equal(p1.status, 'ended');
  assert.deepEqual([p2.origin, p2.predecessorId, p2.label, p2.nameId, p2.createdDay, p2.debutDay], ['reincarnation', 'pn1', 'VT-S2', null, day, day + 40]);
  assert.equal(p2.settings.label, 'VT-S2');
  assert.deepEqual(p2.history.map((h) => [h.date, h.to]), [[day, 'preparing'], [day + 40, 'active']]);
  assert.equal(p2.channelId, 'ch2');
  assert.deepEqual([s.channels[0].closedDate, s.channels[1].openedDate], [day, day + 40]);
  const w1 = s.weeks.filter((w) => w.channelId === 'ch1');
  const w2 = s.weeks.filter((w) => w.channelId === 'ch2');
  assert.ok(w1.every((w) => w.startDate < day), 'no weeks of the old channel after its end');
  assert.equal(w2[0].weekIndex, weekIndex(start, day + 40));
  assert.equal(w2[0].subscribersStart, 0);
  assert.ok(w1[w1.length - 1].weekIndex < w2[0].weekIndex, 'no weeks while preparing');
  assert.equal(s.channels[1].subscribers, w2[w2.length - 1].subscribersEnd);
  assert.equal(s.channels[0].subscribers, w1[w1.length - 1].subscribersEnd, 'the old channel keeps its own count');
  const personas = game.view('personas');
  assert.deepEqual(personas.map((p) => [p.id, p.originName, p.debutDate !== null]), [['pn1', '最初の名義', true], ['pn2', '転生', true]]);
  assert.equal(game.view('header').persona.id, 'pn2');
  assert.equal(game.view('weeks').channelId, 'ch2');
  const section = game.view('summary').sections.find((x) => x.id === 'persona');
  assert.equal(section.blocks.filter((b) => b.type === 'pairs').length, 2);
  assert.ok(section.blocks[0].items[2].label.includes('名義を替えた'));
  const loaded = loadGame({ params: loadParamFiles(), text: game.save(), areas });
  assert.ok(loaded.ok, loaded.detail);
});

test('core: 後継の名義は選択と予定の出来事の apply の中だけで作れ、観察の終わりより後のデビューは準備中のまま終わる', () => {
  const misuse = areaOf('life', (reg) => reg.slice({
    init: (ctx) => {
      assert.throws(() => ctx.persona.successor({ origin: 'reincarnation', debutDay: ctx.date + 10 }), /only in a choice apply/);
      return {};
    },
    validate: () => [],
  }));
  makeGame({ areas: [stubPersonV2, misuse] });
  const setup = stubSetup({ seed: 2 });
  const late = makeGame({ setup, areas: [stubPersonV2, channelActivity, successorLife({ day: setup.person.startDate + 3000, prepDays: 9000 })] });
  runToEnd(late, answerWith({ 'life.reborn': 'reborn' }), { finish: false });
  const p2 = late.state.personas[1];
  assert.equal(p2.status, 'preparing');
  assert.equal(p2.channelId, null);
  const header = late.view('header');
  assert.equal(header.persona.status, 'preparing');
  assert.equal(header.subscribers, null);
  assert.equal(late.view('weeks').channelId, 'ch1');
  late.finishEpilogue();
  assert.ok(loadGame({ params: loadParamFiles(), text: late.save(), areas: [stubPersonV2, channelActivity, successorLife({ day: 0 })] }).ok);
});

test('core: 月ごとの抽選の鍵はデビューの月からの番号で、開始年が違っても同じ番号の月に同じ一様乱数を使う（ERA D11）', () => {
  const coin = areaOf('life', (reg) => {
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.eventDef({ id: 'life.coin', version: 1, category: 'daily', track: 'life', trigger: 'monthly', visibility: 'private', textKey: 'life.coin', weight: 0.5, eligible: () => true, apply: () => ({}) });
  });
  const monthsOf = (year) => {
    const setup = stubSetup({ seed: 9, startDate: toDay(year, 3, 10) });
    const game = makeGame({ setup, areas: [stubPerson, coin] });
    while (game.state.run.date < setup.person.startDate + 730) game.advance();
    return game.state.events.filter((e) => e.defId === 'life.coin').map((e) => monthIndex(setup.person.startDate, e.date));
  };
  const a = monthsOf(2017);
  assert.ok(a.length >= 4);
  assert.deepEqual(monthsOf(2024), a);
});

test('AT12（一部）・AT13（一部）: 結果の状態のゲームから、開始年だけを変えた別年代の開始設定を作り、元の人生の id を link に持つ（ERA D10）', () => {
  const params = loadParamFiles();
  const areas = [stubPersonV2, stubEra, stubActivity, stubLife];
  const setup = quickStartWith({ params, seeds: seedsFromMaster(7), areas });
  const game = startRun({ params, setup, areas, options: { strict: true } });
  assert.throws(() => game.alternateEraSetup({ startYear: 2020 }), (e) => e.code === 'NOT_RESULT');
  runToEnd(game, answerFirst);
  assert.throws(() => game.alternateEraSetup({ startYear: setup.person.startYear }), (e) => e.code === 'BAD_YEAR');
  const year = setup.person.startYear === 2024 ? 2017 : 2024;
  const alt = game.alternateEraSetup({ startYear: year });
  assert.ok(Object.isFrozen(alt));
  assert.deepEqual(alt.link, { kind: 'alternate_era', baseRunId: game.state.run.runId, baseStartYear: setup.person.startYear });
  assert.deepEqual(alt.seeds, setup.seeds);
  assert.equal(alt.person.startYear, year);
  assert.deepEqual(alt.person.skillsInitial, setup.person.skillsInitial, 'the same initial skills (not the progressed ones)');
  assert.equal(alt.person.startDate - alt.person.birthDay, setup.person.startDate - setup.person.birthDay);
  assert.deepEqual([alt.world.startYear, alt.world.baseStartYear], [year, setup.world.startYear]);
  const next = startRun({ params, setup: alt, areas, options: { strict: true } });
  assert.deepEqual(next.view('meta').link, alt.link);
  assert.notEqual(next.state.run.runId, game.state.run.runId);
  assert.deepEqual(next.state.skills.current, setup.person.skillsInitial);
  const plain = makeGame({ areas: STUB_AREAS });
  runToEnd(plain);
  assert.throws(() => plain.alternateEraSetup({ startYear: 2020 }), (e) => e.code === 'NOT_AVAILABLE');
});

test('AT14（一部）: 利用者の操作 act は拒否を状態を変える前に返し、操作の列に残り、やり直しと保存・読込みで同じになる', () => {
  const areas = [stubPerson, stubActivity, stubLife, stubDream];
  const setup = stubSetup({ seed: 6 });
  const game = makeGame({ setup, areas });
  game.advance();
  const before = stateHash(game.state);
  assert.throws(() => game.act('dream.none', {}), (e) => e.code === 'NO_SUCH_OPERATION');
  assert.throws(() => game.act('dream.note', { text: '十文字を超える長い文字列' }), (e) => e.code === 'TOO_LONG');
  assert.throws(() => game.act('dream.note', { text: 'x'.repeat(5000) }), (e) => e.code === 'NOT_ALLOWED');
  assert.equal(stateHash(game.state), before);
  assert.equal(game.error, null);
  assert.deepEqual(game.act('dream.note', { text: 'はじめ' }), { status: 'RUNNING', saveHint: true });
  assert.equal(game.state.opLog.at(-1).op, 'act');
  let acted = false;
  runToEnd(game, answerFirst, {
    onStep: (g) => {
      if (!acted && g.state.run.stepCount >= 50 && g.status === 'RUNNING') {
        g.act('dream.note', { text: 'なかば' });
        acted = true;
      }
    },
  });
  assert.deepEqual(game.state.areas.dream.notes.map((n) => n.text), ['はじめ', 'なかば']);
  assert.throws(() => game.act('dream.note', { text: 'あと' }), (e) => e.code === 'NOT_ALLOWED');
  const again = replayOps({ setup, opLog: game.state.opLog, areas });
  assert.equal(stateHash(again.state), stateHash(game.state));
  const loaded = loadGame({ params: loadParamFiles(), text: game.save(), areas });
  assert.ok(loaded.ok, loaded.detail);
});

test('core: 開始前の操作は人物と年代の差込口を順に呼び、世界の項目を年代の上書きにし、たねコードは生成器の印で版を見分ける', () => {
  const params = loadParamFiles();
  const areas = [stubPersonV2, stubEra, stubActivity, stubLife, stubDream];
  const seeds = seedsFromMaster(11);
  const s0 = quickStartWith({ params, seeds, areas });
  assert.deepEqual(s0.seeds, seeds);
  assert.ok(['2d', '3d'].includes(s0.world.avatar.mode));
  const fixed = [{ key: 'world.avatar.mode', how: 'pick', id: '3d' }, { key: 'v.persona.label', how: 'free', text: 'なまえ' }];
  const s1 = quickStartWith({ params, seeds, areas, choices: { entry: 'QS3', roll: 0, fixed } });
  assert.equal(s1.world.avatar.mode, '3d');
  assert.deepEqual(s1.provenance.personChoicesSeen, ['v.persona.label'], 'the person does not receive world items');
  assert.equal(s1.runSetup.persona.nameId, null);
  const r1 = rerollSetupWith({ params, setup: s0, locks: [], areas });
  assert.equal(r1.provenance.vChoices.roll, 1);
  assert.equal(r1.world.avatar.mode, keyedUniform(rolledSeed(seeds.v, 1), 'stub', 'avatar') < 0.5 ? '2d' : '3d');
  assert.equal(pickSetupItemWith({ params, setup: s0, key: 'world.avatar.mode', id: '2d', areas }).world.avatar.mode, '2d');
  assert.deepEqual(checkSetupWith({ params, setup: s0, areas }).errors, []);
  assert.deepEqual(setupOptionsWith({ params, setup: s0, areas }).items.map((i) => i.key), ['v.persona.label', 'world.avatar.mode']);
  const { code } = encodeSetupSeedWith({ params, setup: r1, areas });
  const back = decodeSetupSeedWith({ params, code, areas });
  assert.ok(back.ok);
  assert.deepEqual(back.setup.seeds, seeds);
  assert.equal(back.setup.world.avatar.mode, r1.world.avatar.mode);
  const changed = { ...params, era: { ...params.era, entries: { 'x.y': { value: 1, from: 'test', class: 'ゲーム設定', provisional: true } } } };
  assert.deepEqual(decodeSetupSeedWith({ params: changed, code, areas }), { ok: false, reason: 'other_version' });
  assert.deepEqual(decodeSetupSeedWith({ params, code: 'nonsense', areas }), { ok: false, reason: 'unreadable' });
  assert.equal(describeSetupWith({ params, setup: s0, areas }).world.rows[0].value, s0.world.avatar.mode);
  assert.equal(describeSetupWith({ params, setup: stubSetup(), areas: STUB_AREAS }).world, null);
  assert.deepEqual(setupViewWith({ params, name: 'dream.candidates', areas }), { ids: ['D01', 'D02'] });
  assert.throws(() => setupViewWith({ params, name: 'dream.none', areas }), RangeError);
  assert.throws(() => rerollSetupWith({ params, setup: s0, locks: [], areas: STUB_AREAS }), /setup.reroll/);
  assert.equal(rolledSeed(123, 0), 123);
  assert.notEqual(rolledSeed(123, 1), 123);
  assert.equal(rolledSeed(123, 2), rolledSeed(123, 2));
});

test('AT108（一部）: 発言の番号は記録の順に増え、語尾は3つに1つ口癖で、声のない人物では発言を作らない（CHARACTER D3）', () => {
  const areas = [stubPersonV2, lineActivity];
  const game = makeGame({ areas });
  for (let i = 0; i < 12; i += 1) game.advance();
  const talk = game.view('events', { track: 'v' }).slice().reverse();
  assert.ok(talk.length >= 7);
  talk.forEach((r, i) => {
    assert.equal(r.lineNo, i + 1);
    assert.equal(r.line, i % 3 === 0 ? 'plain:cp' : 'plain:plain');
  });
  assert.equal(game.state.run.lineCount, talk.length);
  const loaded = loadGame({ params: loadParamFiles(), text: game.save(), areas });
  assert.ok(loaded.ok, loaded.detail);
  const quiet = makeGame({ areas: [stubPerson, lineActivity] });
  quiet.advance();
  quiet.advance();
  assert.ok(quiet.view('events').every((r) => r.line === null && r.lineNo >= 1));
});

test('core: 公開物は取りやめ（cancelled）にでき、取りやめた公開物は公開できず、期間の受け渡し欄に projectDemand が null で用意される', () => {
  const seen = [];
  const area = areaOf('activity', (reg) => {
    reg.slice({
      init: (ctx) => {
        const id = ctx.release.create({ channelId: 'ch1', kind: 'video' });
        ctx.release.setStatus(id, 'cancelled');
        assert.throws(() => ctx.release.publish(id), /cancelled/);
        assert.throws(() => ctx.release.setStatus(id, 'in_production'), /cannot become/);
        return {};
      },
      validate: () => [],
    });
    reg.processor({ id: 'p', phase: 'period', order: 20, run: (ctx) => { seen.push(ctx.period.projectDemand); } });
  });
  const game = makeGame({ areas: [stubPerson, area] });
  game.advance();
  assert.deepEqual(seen, [null]);
  assert.equal(game.state.releases[0].status, 'cancelled');
  assert.ok(loadGame({ params: loadParamFiles(), text: game.save(), areas: [stubPerson, area] }).ok);
});
