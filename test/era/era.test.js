// 年代の領域の試験（ERA D2〜D7、D10、D15）。年表、世界の部分、世界の値、所属の出来事と選択、結果の節と読取り。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, fromDay, parseIso, toDay } from '../../src/core/calendar.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import era from '../../src/era/index.js';
import person from '../../src/person/index.js';
import { sizeAt } from '../../src/era/common.js';
import { buildTimeline } from '../../src/era/timeline.js';
import { buildWorld } from '../../src/era/setup.js';
import { worldAt } from '../../src/era/world.js';
import { TEXT_KEYS, render } from '../../src/era/text.js';
import { answerWith, runToEnd } from '../helpers/game.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { channelActivity, stubPersonV2 } from '../helpers/stubAreas.js';

const P = loadParams().values.era;
const GAME_AREAS = [person, era, channelActivity];

function files(edit) {
  const f = loadParamFiles();
  if (edit) edit(f.era.entries);
  return f;
}

function setupFor(seed, f = loadParamFiles()) {
  return quickStartWith({ params: f, seeds: seedsFromMaster(seed), areas: AREAS });
}

function play(setup, f, { answer = answerWith({}), until } = {}) {
  const game = startRun({ params: f, setup, areas: GAME_AREAS, options: { strict: true } });
  if (until) {
    for (let i = 0; i < 6000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
      if (until(game)) break;
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
      else game.advance();
    }
  } else runToEnd(game, answer);
  return game;
}

const choicesOf = (game, id) => game.state.decisions.filter((d) => d.choiceId === id && d.status === 'answered');
const eventsOf = (game, defId) => game.state.events.filter((e) => e.defId === defId);

test('era: 年表は世界シードで決まり、どの世界にも大きくなる事務所と解散する事務所、動画と音楽に強い事務所がある（ERA D5）', () => {
  const a = buildTimeline(P, 123);
  assert.deepEqual(buildTimeline(P, 123), a);
  assert.notDeepEqual(buildTimeline(P, 124), a);
  for (let seed = 1; seed <= 60; seed += 1) {
    const t = buildTimeline(P, seed);
    assert.equal(t.length, 9);
    assert.deepEqual(t.map((x) => x.label), P.agencies.labels.map((l) => l.value));
    assert.ok(t.every((x, i) => i === 0 || t[i - 1].foundedDay <= x.foundedDay), 'ids follow the founding order');
    const riser = t.find((x) => x.archetype === 'riser_stream');
    assert.equal(riser.stages[0].size, 'small');
    assert.equal(sizeAt(riser, toDay(2020, 6, 1)), 'large', 'small at first, large later');
    assert.ok(t.some((x) => x.dissolvedDay !== null));
    assert.ok(t.some((x) => x.strength === 'video') && t.some((x) => x.strength === 'music'));
    for (const x of t) {
      assert.ok(x.stages.every((s, i) => i === 0 || x.stages[i - 1].fromDay < s.fromDay));
      if (x.dissolvedDay !== null) assert.ok(x.dissolvedDay > x.stages[x.stages.length - 1].fromDay);
      assert.equal(sizeAt(x, x.foundedDay - 1), null);
      if (x.dissolvedDay !== null) assert.equal(sizeAt(x, x.dissolvedDay), null);
    }
  }
});

test('AT11（一部）: 初期の所属は開始の日にある事務所だけで、設立の前・解散の後には所属しない（ERA D7）', () => {
  let affiliated = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = setupFor(seed);
    const aff = s.world.initial.affiliation;
    if (!aff) continue;
    affiliated += 1;
    const agency = s.world.agencies.find((x) => x.id === aff.agencyId);
    const size = sizeAt(agency, s.person.startDate);
    assert.ok(size !== null, `seed ${seed}`);
    assert.equal(aff.contract, P.contract.sizes[size].type);
    assert.ok(s.world.startYear >= P.initial.minYear.small);
  }
  assert.ok(affiliated > 10 && affiliated < 120, `${affiliated}`);
});

test('era: モデルの方式は開始年の区分の重みで決まり、黎明期は3Dが多く、利用者の上書きで固定でき、由来に残る（ERA D2、D4）', () => {
  const base = setupFor(1);
  const count = (year) => {
    let d3 = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
      const seeds = seedsFromMaster(seed);
      const person2 = { ...base.person, startDate: toDay(year, 6, 1) };
      if (buildWorld({ params: P, seeds, person: person2, runSetup: base.runSetup, base: null, overrides: {} }).avatar.mode === '3d') d3 += 1;
    }
    return d3 / 400;
  };
  const dawn = count(2016);
  const diverse = count(2024);
  assert.ok(dawn > 0.5 && diverse < 0.3 && dawn > diverse, `${dawn} ${diverse}`);
  const s = setupFor(5);
  const w = buildWorld({ params: P, seeds: s.seeds, person: s.person, runSetup: s.runSetup, base: null, overrides: { avatarMode: '3d' } });
  assert.equal(w.avatar.mode, '3d');
  assert.ok(['self_made', 'team', 'agency'].includes(w.avatar.environment));
  assert.equal(w.provenance['world.avatar.mode'].method, 'player');
  assert.throws(() => buildWorld({ params: P, seeds: s.seeds, person: s.person, runSetup: s.runSetup, base: null, overrides: { avatarMode: 'x' } }), RangeError);
});

test('AT13（一部）: 別年代の世界は元の年表を写し、時代・Shortsのない年の短い動画・モデル・所属の置換を記録する（ERA D10）', () => {
  let shown = false;
  for (let seed = 1; seed <= 80 && !shown; seed += 1) {
    const s = setupFor(seed);
    const moved = { ...s.person, startDate: toDay(2017, 4, 1) };
    const runSetup = { ...s.runSetup, persona: { ...s.runSetup.persona, format: 'shorts' } };
    const alt = buildWorld({ params: P, seeds: s.seeds, person: moved, runSetup, base: s.world, overrides: {} });
    assert.deepEqual(alt.agencies, s.world.agencies, 'the same timeline');
    assert.deepEqual(alt.base, { startYear: s.world.startYear, period: s.world.period });
    const items = alt.replacements.map((r) => r.item);
    assert.equal(items[0], 'period');
    assert.ok(items.includes('shortVideo'));
    if (items.includes('avatar') || items.includes('affiliation')) shown = true;
  }
  assert.ok(shown, 'some seed changes the model or the affiliation');
});

test('era: 世界の値は日付で解禁・普及・架空の将来が変わり、個人は中立の支援、所属先があれば規模の支援を返す（ERA D1〜D3、D6）', () => {
  const s = setupFor(8);
  const personas = [{ id: 'pn1', origin: 'initial', createdDay: s.person.startDate }];
  const view = (slice) => ({ setup: s, personas, slice, params: P });
  const before = worldAt(view(null), toDay(2020, 12, 31), 'pn1');
  const after = worldAt(view(null), toDay(2021, 1, 1), 'pn1');
  assert.equal(before.unlocked.shorts, false);
  assert.equal(after.unlocked.shorts, true);
  assert.equal(after.spread.reach.shorts, 0.7, 'the first year of Shorts');
  assert.equal(worldAt(view(null), toDay(2022, 1, 1), 'pn1').spread.reach.shorts, 1.0);
  assert.equal(worldAt(view(null), toDay(2016, 5, 1), 'pn1').period, 'dawn');
  assert.equal(worldAt(view(null), toDay(2026, 10, 17), 'pn1').future, false);
  assert.equal(worldAt(view(null), toDay(2026, 10, 18), 'pn1').future, true);
  const ag = s.world.agencies.find((x) => sizeAt(x, toDay(2021, 6, 1)) === 'large');
  const slice = { careers: { pn1: { agencyId: ag.id, contract: 'talent', joinedDay: toDay(2021, 6, 1), model: { mode: '2d', environment: null }, lastStage: 'large' } } };
  const w = worldAt(view(slice), toDay(2021, 6, 1), 'pn1');
  assert.deepEqual([w.persona.agency.size, w.persona.support.costShare, w.persona.support.promotion, w.persona.support.receiptShare], ['large', 0.8, 1.5, 0.5]);
  if (ag.dissolvedDay !== null) assert.equal(worldAt(view(slice), ag.dissolvedDay, 'pn1').persona.agency, null);
  const alone = worldAt(view({ careers: { pn1: { ...slice.careers.pn1, agencyId: null, contract: null } } }), toDay(2021, 6, 1), 'pn1');
  assert.deepEqual(alone.persona.support, { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null });
});

// 開始の日に小さな事務所があり、個人で始める seed。
function independentWithSmall(f) {
  for (let seed = 1; seed < 400; seed += 1) {
    const s = setupFor(seed, f);
    if (!s.world.initial.affiliation && s.world.agencies.some((a) => sizeAt(a, s.person.startDate) === 'small')) return s;
  }
  throw new Error('no seed');
}

test('era: 小さな事務所からの声で加入すると、支援の契約で同じ名義のまま所属する（ERA D6、D7、EV16）', () => {
  const f = files((e) => { Object.assign(e['choices.offer'].value, { monthly: 1, minMonthsSinceDebut: 0, minReleases: 0 }); });
  const s = independentWithSmall(f);
  const game = play(s, f, { until: (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.agency.offer' });
  const p = game.view('pending');
  assert.ok(p.title.includes('声がかかった'));
  assert.ok(p.options[0].facts.some((x) => x.includes('配信を始めることは求められない')));
  game.choose(game.state.pending.decisionId, 'join');
  const career = game.state.areas.era.careers.pn1;
  assert.equal(career.contract, 'support');
  assert.equal(game.state.personas.length, 1);
  assert.ok(game.view('era.now').affiliation.includes('小さな事務所'));
  assert.ok(game.state.areas.era.history.some((h) => h.kind === 'join'));
});

test('era: オーディションに応募して合格すると、準備の後に事務所の新しい名義で始まり、落ちても今の名義は続く（ERA D7、D8、EV17）', () => {
  const run = (pass) => {
    const f = files((e) => {
      Object.assign(e['choices.audition'].value, { monthly: 1, minMonthsSinceDebut: 0, selectionWeeks: [1, 1], prepMonths: [1, 1] });
      e['choices.audition'].value.pass = { ...e['choices.audition'].value.pass, min: pass, max: pass };
    });
    const s = setupFor(3, f);
    const game = play(s, f, { until: (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.audition' });
    assert.equal(game.state.pending.choiceId, 'era.audition');
    game.choose(game.state.pending.decisionId, 'apply');
    const result = game.state.areas.era.audition.resultDay;
    while (game.state.run.date <= result + 40 && (game.status === 'RUNNING' || game.status === 'CHOICE')) {
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
      else game.advance();
    }
    return game;
  };
  const passed = run(1);
  assert.equal(passed.state.personas.length, 2);
  const [p1, p2] = passed.state.personas;
  assert.deepEqual([p1.status, p2.origin, p2.status], ['ended', 'audition', 'active']);
  const c2 = passed.state.areas.era.careers[p2.id];
  assert.equal(c2.contract, P.contract.sizes[c2.lastStage].type);
  assert.ok(eventsOf(passed, 'era.audition.result')[0].args.passed);
  const failed = run(0);
  assert.equal(failed.state.personas.length, 1);
  assert.equal(failed.state.personas[0].status, 'active');
  assert.equal(eventsOf(failed, 'era.audition.result')[0].args.passed, false);
});

// 所属して始める開始設定を作る（年表の事務所を1つ選び、規模と解散の日を決める）。
function affiliatedSetup(seed, { size = 'small', contract = 'support', rights = 'return', dissolveAfterDays = null, growAfterDays = null, avatar = null }) {
  const s = setupFor(seed);
  const start = s.person.startDate;
  const ag = s.world.agencies[0];
  ag.foundedDay = start - 400;
  ag.stages = [{ size, fromDay: start - 400 }];
  if (growAfterDays !== null) ag.stages.push({ size: 'large', fromDay: addMonths(start, Math.ceil(growAfterDays / 30)) });
  ag.dissolvedDay = dissolveAfterDays === null ? null : addMonths(start, Math.ceil(dissolveAfterDays / 30));
  ag.rights = rights;
  s.world.initial.affiliation = { agencyId: ag.id, contract };
  if (avatar) s.world.avatar = avatar;
  return s;
}

test('era: 所属先の解散の日に緊急の選択が出て、名義の権利が本人に戻れば同じ名義で続けられ、戻らなければ新しい名義を準備する（ERA D7、EV20）', () => {
  const f = loadParamFiles();
  const keep = play(affiliatedSetup(4, { dissolveAfterDays: 90 }), f, { until: (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.agency.dissolve' });
  assert.deepEqual(keep.state.pending.instance.options.map((o) => o.id), ['continue', 'continue_seek', 'reborn']);
  keep.choose(keep.state.pending.decisionId, 'continue');
  assert.equal(keep.state.personas.length, 1);
  assert.equal(keep.state.areas.era.careers.pn1.agencyId, null);
  const lose = play(affiliatedSetup(4, { size: 'mid', contract: 'talent', rights: 'retained', dissolveAfterDays: 90 }), f, { until: (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.agency.dissolve' });
  assert.deepEqual(lose.state.pending.instance.options.map((o) => o.id), ['prep_quick', 'prep_slow']);
  lose.choose(lose.state.pending.decisionId, 'prep_slow');
  assert.equal(lose.state.personas[1].origin, 'dissolution');
  assert.equal(lose.state.personas[1].debutDay, addMonths(lose.state.personas[1].createdDay, 9));
});

test('era: 所属先が大きくなると公開の節目を記録し、専属の名義には3Dが用意され、初めから3Dの名義には用意の出来事を出さない（ERA D4、D7、AT29（一部））', () => {
  const f = loadParamFiles();
  const grow = play(affiliatedSetup(6, { size: 'mid', contract: 'talent', growAfterDays: 60, avatar: { mode: '2d', environment: null } }), f, { until: (g) => g.state.run.date > g.state.run.startDate + 500 });
  assert.equal(eventsOf(grow, 'era.agency.stage').length, 1);
  assert.equal(eventsOf(grow, 'era.model.provided').length, 1);
  assert.equal(grow.state.areas.era.careers.pn1.model.mode, '3d');
  const already = play(affiliatedSetup(6, { size: 'large', contract: 'talent', avatar: { mode: '3d', environment: 'agency' } }), f);
  assert.equal(eventsOf(already, 'era.model.provided').length, 0);
});

test('era: 独立は支援の契約なら同じ名義で個人に戻り、専属なら新しい名義で個人として始め直す（ERA D7、EV19）', () => {
  const f = files((e) => { Object.assign(e['choices.independence'].value, { monthly: 1, minMonthsInAgency: 0 }); });
  const until = (g) => g.status === 'CHOICE' && g.state.pending.choiceId === 'era.independence';
  const support = play(affiliatedSetup(7, {}), f, { until });
  assert.deepEqual(support.state.pending.instance.options.map((o) => o.id), ['stay', 'leave', 'leave_seek']);
  support.choose(support.state.pending.decisionId, 'leave_seek');
  assert.equal(support.state.personas.length, 1);
  assert.ok(support.state.areas.era.seekingUntil > support.state.run.date);
  const talent = play(affiliatedSetup(7, { size: 'large', contract: 'talent', rights: 'retained' }), f, { until });
  assert.deepEqual(talent.state.pending.instance.options.map((o) => o.id), ['stay', 'leave']);
  talent.choose(talent.state.pending.decisionId, 'leave');
  assert.equal(talent.state.personas[1].origin, 'independence');
});

test('era: Shorts の解禁は2021年より前に始めた複合型の名義に一度だけ記録する（ERA D3）', () => {
  // 実際の人物は QS1 で複合型を作らないので、仮の人物で複合型の名義を作る。
  const f = loadParamFiles();
  const stubAreas = [stubPersonV2, era, channelActivity];
  let s;
  for (let seed = 1; seed < 300; seed += 1) {
    s = quickStartWith({ params: f, seeds: seedsFromMaster(seed), areas: stubAreas });
    if (s.world.startYear <= 2019) break;
  }
  s.runSetup = { ...s.runSetup, persona: { ...s.runSetup.persona, format: 'mixed', liveMode: 'off' } };
  const game = startRun({ params: f, setup: s, areas: stubAreas, options: { strict: true } });
  while (game.state.run.date <= toDay(2021, 3, 1)) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const ev = eventsOf(game, 'era.unlock.shorts');
  assert.equal(ev.length, 1);
  assert.ok(ev[0].date >= parseIso('2021-01-01') && ev[0].date < parseIso('2021-01-15'));
});

test('era: 結果の節・読取り・文章は日本語で、保存と読込みが通る（ERA D15）', () => {
  const f = loadParamFiles();
  const game = play(affiliatedSetup(9, { size: 'mid', contract: 'talent', growAfterDays: 60 }), f);
  const sec = game.view('summary').sections.find((x) => x.id === 'era.summary');
  assert.equal(sec.title, '所属と時代');
  assert.ok(sec.blocks.some((b) => b.type === 'rows' && b.rows.length > 0));
  const now = game.view('era.now');
  assert.ok(now.rows.length >= 3 && now.periodLabel.length > 0);
  const premise = game.view('era.premise');
  assert.equal(premise.startYear, fromDay(game.state.run.startDate).y);
  for (const key of TEXT_KEYS) {
    const out = render(key, { agency: 'AG-01', size: 'small', strength: 'video', months: 3, weeks: 4, share: 0.3, kind: 'update', from: 'small', to: 'large', grew: true, passed: true, year: 2017, period: '黎明期', affiliation: '個人で活動', model: '2D' });
    assert.ok(typeof out === 'string' && !out.includes('era.') && !out.includes('undefined'), `${key}: ${out}`);
  }
  assert.ok(loadGame({ params: f, text: game.save(), areas: GAME_AREAS }).ok);
});
