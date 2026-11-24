// 年代の通しの試験（ERA D16）: 実際の全領域で、別年代の2つの人生、転生の人生、所属の出来事（合格・独立・解散）で
// 名義が替わる人生を最後まで動かす。AT08（実際の領域）、AT12（一部: 別年代は初期の状態から）、AT72（一部）、AT146。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGame, startRun } from '../../src/core/engine.js';
import { hashJson } from '../../src/core/hash.js';
import { worldApi, worldMemo } from '../../src/core/world.js';
import { currentPersona } from '../../src/core/entities.js';
import { buildRegistry } from '../../src/core/registry.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { AREAS, alternateLife, answerFor, findSeed, runLife, setupFor } from './support.js';

const FIXED = ['ageAtStart', 'ageMonthsAtStart', 'skillsInitial', 'aptitude', 'coreDisposition', 'coreDispositionHash', 'naturalSpeech', 'career', 'background', 'work', 'life', 'household'];

// 名義ごとのチャンネルの週が、そのチャンネルが開いてから閉じるまでにだけあり、後ろを0で埋めていない（AT08）。
function checkChannels(state) {
  const channelIds = state.personas.filter((p) => p.channelId !== null).map((p) => p.channelId);
  assert.equal(new Set(channelIds).size, channelIds.length, 'one channel per persona');
  for (const p of state.personas) {
    if (p.channelId === null) {
      assert.ok(['preparing', 'ended'].includes(p.status), `${p.id} without a channel`);
      continue;
    }
    const channel = state.channels.find((c) => c.id === p.channelId);
    const rows = state.weeks.filter((w) => w.channelId === channel.id);
    assert.ok(rows.length > 0, `${channel.id} has weeks`);
    assert.ok(rows.every((w) => w.endDate > channel.openedDate), `${channel.id} has no week before it opened`);
    if (channel.closedDate !== null) assert.ok(rows.every((w) => w.startDate < channel.closedDate), `${channel.id} has no week after it closed`);
    if (p.origin !== 'initial') assert.equal(rows[0].subscribersStart, 0, `${channel.id} starts from zero subscribers`);
  }
  for (const p of state.personas.slice(1)) {
    const before = state.personas.find((x) => x.id === p.predecessorId);
    assert.ok(before, `${p.id} has a predecessor`);
    assert.equal(before.status, 'ended', `${before.id} ended when ${p.id} was made`);
  }
}

test('AT12（一部）・AT146: 同じ人物を2017年と2024年に置いた2つの人生が最後まで進み、人物の固定の値・Vの設定・能力の初期値が同じで、年代の置換を記録する（ERA D10）', () => {
  const seed = findSeed((s) => s.person.startYear === 2017);
  const { base, setup, game } = alternateLife(seed, 2024);
  assert.equal(base.game.status, 'RESULT');
  assert.equal(game.status, 'RESULT');
  const a = base.game.state.setup;
  const b = game.state.setup;
  assert.equal(b.person.startYear, 2024);
  for (const key of FIXED) assert.deepEqual(b.person[key], a.person[key], `${key} stays`);
  assert.deepEqual(b.runSetup, a.runSetup, 'the V settings stay');
  assert.deepEqual(b.seeds, a.seeds);
  assert.deepEqual(b.link, { kind: 'alternate_era', baseRunId: base.game.state.run.runId, baseStartYear: 2017 });
  assert.deepEqual(b.world.agencies, a.world.agencies, 'the same agency timeline');
  assert.ok(b.world.replacements.some((r) => r.item === 'period'), JSON.stringify(b.world.replacements));
  assert.deepEqual(setup, b, 'the run keeps the alternate setup as it was made');
  // 進んだ後の状態を写さず、初期の状態から始まる（AT12 の別年代の部分）。
  assert.deepEqual(game.state.skills.atDebut, base.game.state.skills.atDebut);
  assert.deepEqual(game.state.skills.atDebut, a.person.skillsInitial);
  assert.equal(game.state.personas[0].origin, 'initial');
  assert.ok(game.state.weeks.length > 700 || game.state.run.end.reason !== 'period_limit');
  checkChannels(game.state);
  const loaded = loadGame({ params: loadParamFiles(), text: game.save(), areas: AREAS });
  assert.equal(loaded.ok, true, loaded.detail);
  assert.deepEqual(loaded.game.state.setup.link, b.link);
});

test('AT08（実際の領域）・AT72（一部）: 転生した人生が最後まで進み、名義ごとにチャンネルが分かれ、終わった名義の後ろを0で埋めず、基本気質は転生の前後で同じ', () => {
  let life = null;
  for (let seed = 1; seed <= 80 && !life; seed += 1) {
    const l = runLife(seed, 'reborn');
    if (l.game.state.personas.some((p) => p.origin === 'reincarnation' && p.channelId !== null)) life = l;
  }
  assert.ok(life, 'a reincarnated life that debuts again exists among the fixed seeds');
  const s = life.game.state;
  assert.equal(life.game.status, 'RESULT');
  const second = s.personas.find((p) => p.origin === 'reincarnation');
  const first = s.personas.find((p) => p.id === second.predecessorId);
  assert.notEqual(second.channelId, first.channelId);
  assert.ok(s.events.some((e) => e.textKey === 'life.end.reborn'), 'the public notice of the reincarnation');
  assert.ok(s.areas.life.history.some((h) => h.kind === 'persona'), 'the life timeline has the persona change');
  checkChannels(s);
  const fresh = setupFor(life.seed).person;
  assert.deepEqual(s.setup.person.coreDisposition, fresh.coreDisposition);
  assert.equal(s.setup.person.coreDispositionHash, fresh.coreDispositionHash);
  assert.equal(hashJson(s.setup.person.coreDisposition), s.setup.person.coreDispositionHash);
});

test('era: オーディションの合格・独立・所属先の解散で名義が替わる人生も、実際の領域で最後まで進み、名義ごとに別のチャンネルになる（ERA D7、D8）', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 40 && seen.size < 3; seed += 1) {
    const l = runLife(seed, 'careers');
    for (const p of l.game.state.personas) if (['audition', 'independence', 'dissolution'].includes(p.origin) && !seen.has(p.origin)) seen.set(p.origin, l);
  }
  assert.deepEqual([...seen.keys()].sort(), ['audition', 'dissolution', 'independence']);
  const historyKind = { audition: 'audition_passed', independence: 'leave_reborn', dissolution: 'dissolved' };
  for (const [origin, life] of seen) {
    const s = life.game.state;
    assert.equal(life.game.status, 'RESULT', origin);
    checkChannels(s);
    const p = s.personas.find((x) => x.origin === origin);
    assert.ok(s.areas.era.history.some((h) => h.kind === historyKind[origin]), `${origin}: era history`);
    assert.ok(s.areas.life.history.some((h) => h.kind === 'persona' && h.data.origin === origin), `${origin}: life timeline`);
    assert.ok(p.debutDay > p.createdDay, `${origin}: the new persona prepares before its debut`);
  }
});

test('era: 名義が替わる人生を、替わった後の準備中・デビューの後の途中で保存して読み込んでも、続きが同じ（世界の値の覚え書きを含む）', () => {
  let life = null;
  for (let seed = 1; seed <= 40 && !life; seed += 1) {
    const l = runLife(seed, 'careers');
    if (l.game.state.personas.filter((p) => p.channelId !== null).length >= 3) life = l;
  }
  assert.ok(life, 'a life with three channels exists among the fixed seeds');
  const params = loadParamFiles();
  const answer = answerFor('careers', life.seed);
  const game = startRun({ params, setup: life.setup, areas: AREAS, options: { strict: false } });
  const savedAt = [];
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    const cur = currentPersona(game.state);
    const kind = cur.status === 'preparing' ? 'preparing' : game.state.personas.length > 1 && game.status === 'RUNNING' && game.state.run.date > game.state.week.startDate ? 'after' : null;
    if (kind && !savedAt.includes(`${kind}${game.state.personas.length}`)) {
      savedAt.push(`${kind}${game.state.personas.length}`);
      const loaded = loadGame({ params, text: game.save(), areas: AREAS });
      assert.equal(loaded.ok, true, loaded.detail);
      const g = loaded.game;
      for (let k = 0; k < 20000 && (g.status === 'RUNNING' || g.status === 'CHOICE'); k += 1) {
        if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answer(g.state.pending));
        else g.advance();
      }
      g.finishEpilogue();
      assert.equal(stateHash(g.state), stateHash(life.game.state), savedAt[savedAt.length - 1]);
    }
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.ok(savedAt.length >= 4, savedAt.join(', '));
});

test('era: 核の世界の値の覚え書きは、覚え書きなしで作った値と同じ値を返す（名義ごと、観察の全期間）', () => {
  const life = runLife(1, 'careers');
  const state = life.game.state;
  const paramSet = loadParams();
  const tables = buildRegistry(AREAS).finalize();
  const shared = worldMemo();
  const current = () => currentPersona(state);
  const cached = worldApi({ state, tables, paramSet, date: state.run.startDate, current, memo: shared });
  for (let day = state.run.startDate; day <= state.run.endDate; day += 17) {
    for (const p of state.personas) {
      const fresh = worldApi({ state, tables, paramSet, date: day, current }).at(day, p.id);
      const a = cached.at(day, p.id);
      assert.deepEqual(a, fresh, `day ${day} ${p.id}`);
      assert.ok(Object.isFrozen(a) && Object.isFrozen(a.persona) && Object.isFrozen(a.spread.reach));
      assert.equal(cached.at(day, p.id), a, 'the same frozen value is reused');
    }
  }
  assert.throws(() => cached.at(state.run.endDate + 1), /outside the run/);
});
