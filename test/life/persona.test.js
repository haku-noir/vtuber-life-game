// 名義の交代と転生（ERA D8、D9、LIFE D10、D13）: AT35（一部: 転生は活動の継続へ分岐する）、AT12（一部: 転生で保つもの）、
// 準備中は活動中でない、休止とペースの調整を名義の交代で終える、所属先からの相談は世界の値の所属で決める。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, fromDay } from '../../src/core/calendar.js';
import { loadGame } from '../../src/core/engine.js';
import { stubPerson } from '../helpers/stubAreas.js';
import { runToEnd, withPeriodSlot } from '../helpers/game.js';
import life from '../../src/life/index.js';
import { render } from '../../src/life/text.js';
import { START, advanceMonths, advanceToChoice, lifeGame, lifeSetup, paramsWith } from './fixtures.js';

const END = { 'choices.endConsider': { monthly: 1, afterMonths: 0 } };
const optionIds = (p) => p.instance.options.map((o) => o.id);

// 期間ごとの使える時間を集め、その6割を活動に使う仮の活動。
function recording() {
  const budgets = [];
  const hours = (ctx) => {
    budgets.push({ from: ctx.from, available: ctx.period.timeBudget.availableHours });
    return ctx.period.timeBudget.availableHours * 0.6;
  };
  return { budgets, hours };
}

function lifeOnly(game) {
  const l = game.state.areas.life;
  return JSON.stringify({ job: l.job, home: l.home, household: l.household, people: l.people });
}

test('AT35（一部）、AT12（一部）: 転生は後日談に進まず活動を続け、技術・年齢・暮らし・資金を保ち、新しい名義でデビューする', () => {
  const { budgets, hours } = recording();
  const params = paramsWith(END);
  const game = lifeGame({ params, hours });
  advanceMonths(game, 30);
  const p = advanceToChoice(game, 'life.end.consider');
  assert.deepEqual(optionIds(p), ['continue', 'think', 'reborn', 'end']);
  const facts = game.view('pending').options.find((o) => o.id === 'reborn').facts;
  for (const t of ['告知は「活動を終えます」だけ', '準備をする（3か月）', '技術・年齢・暮らし・資金はそのまま', '登録者は引き継がない', '前の名義とのつながりは公表しない']) {
    assert.ok(facts.some((f) => f.includes(t)), `${t} in ${facts.join(' / ')}`);
  }
  const before = { skills: JSON.stringify(game.state.skills.current), life: lifeOnly(game), cash: game.state.ledger.cash, birthDay: game.state.setup.person.birthDay };
  game.choose(p.decisionId, 'reborn');

  assert.equal(game.status, 'RUNNING', 'no epilogue');
  assert.equal(game.state.run.end, null);
  const [first, second] = game.state.personas;
  assert.equal(first.status, 'ended');
  assert.deepEqual([second.status, second.origin, second.predecessorId, second.debutDay], ['preparing', 'reincarnation', first.id, addMonths(p.date, 3)]);
  assert.deepEqual(
    { skills: JSON.stringify(game.state.skills.current), life: lifeOnly(game), cash: game.state.ledger.cash, birthDay: game.state.setup.person.birthDay },
    before,
  );
  const notice = game.state.events.filter((e) => e.textKey === 'life.end.reborn');
  assert.equal(notice.length, 1);
  assert.equal(notice[0].visibility, 'public');
  assert.equal(render('life.end.reborn', {}), render('life.end.final', {}), 'the public notice says only that the activity ends');
  const l = game.state.areas.life;
  assert.equal(l.ending, null);
  assert.equal(l.personaId, second.id);
  assert.deepEqual([l.history.at(-1).kind, l.history.at(-1).data.origin], ['persona', 'reincarnation']);
  assert.ok(game.view('life.status').rows.some((r) => r.label === '活動' && r.value.includes('デビューを準備している')));
  assert.ok(game.view('life.timeline').at(-1).text.startsWith('別の名義で始め直すことにし、'));
  assert.ok(loadGame({ params, text: game.save(), areas: [stubPerson, withPeriodSlot('activityHours', hours), life] }).ok, 'save and load while preparing');

  // 準備中は使える時間が0。デビューの日から活動中に戻る。
  while (game.state.run.date < second.debutDay + 40) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  assert.equal(game.state.personas[1].status, 'active');
  assert.ok(game.state.personas[1].channelId !== null);
  const prep = budgets.filter((b) => b.from >= p.date && b.from < second.debutDay);
  const after = budgets.filter((b) => b.from >= second.debutDay);
  assert.ok(prep.length > 0 && prep.every((b) => b.available === 0));
  assert.ok(after.some((b) => b.available > 0));

  runToEnd(game);
  assert.equal(game.status, 'RESULT');
  assert.equal(game.state.run.end.reason === 'final_end', false);
  const ending = game.view('summary').sections.find((x) => x.id === 'life.ending');
  const ym = fromDay(p.date);
  assert.ok(ending.blocks.some((b) => b.type === 'text' && b.text === `${ym.y}年${ym.m}月、別の名義で始め直した（「${second.label}」）。`), JSON.stringify(ending.blocks));
});

test('AT35（一部）: 観察の終わりまでに新しい名義がデビューできないときは、転生の選択肢を出さない', () => {
  const game = lifeGame({ params: paramsWith({ 'choices.endConsider': { monthly: 1, afterMonths: 0, intervalMonths: 0, maxPerRun: 1000 } }) });
  const seen = { offered: 0, hidden: 0 };
  for (let p = advanceToChoice(game, 'life.end.consider'); p; p = advanceToChoice(game, 'life.end.consider')) {
    const near = addMonths(p.date, 3) >= game.state.run.endDate;
    assert.equal(optionIds(p).includes('reborn'), !near, `on ${p.date}`);
    seen[near ? 'hidden' : 'offered'] += 1;
    game.choose(p.decisionId, 'continue');
  }
  assert.ok(seen.offered > 0 && seen.hidden > 0, JSON.stringify(seen));
});

// 決めた日に後継の名義を作る仮の年代（オーディションの合格の代わり）。
function successorEra(day) {
  return {
    id: 'era',
    version: 't',
    register(reg) {
      reg.slice({ init: (ctx) => { ctx.schedule.choice('era.t.audition', day); return {}; }, validate: () => [] });
      reg.choice({
        id: 'era.t.audition', version: 1, track: 'v', textKey: 'era.t.audition',
        eligible: () => true,
        build: () => ({ options: [{ id: 'go' }, { id: 'stay' }] }),
        apply: (ctx, inst, optionId) => {
          if (optionId === 'go') ctx.persona.successor({ origin: 'audition', reason: 'audition', debutDay: ctx.date + 30 });
          return { args: { optionId } };
        },
      });
      reg.text({ prefix: 'era.', render: (key) => `年代:${key}` });
    },
  };
}

test('life: 休止中に名義が替わると、休止とペースの調整を終え、前の名義の戻りの選択を出さない（ERA D8、LIFE D13）', () => {
  const areas = [stubPerson, successorEra(START + 200), withPeriodSlot('activityHours', () => ({ total: 0 })), life];
  const params = paramsWith({ 'choices.endConsider': { monthly: 1, afterMonths: 0, considerMonths: 12 } });
  const game = lifeGame({ params, areas });
  const p = advanceToChoice(game, 'life.end.consider');
  assert.ok(p.date < START + 200);
  game.choose(p.decisionId, 'think');
  const l = game.state.areas.life;
  assert.equal(game.state.personas[0].status, 'hiatus');
  l.modifiers.push({ id: `lm${l.nextIds.modifier}`, kind: 'pace', factor: 0.6, hours: 0, fromDay: game.state.run.date, untilDay: game.state.run.date + 400, eventId: null });
  l.nextIds.modifier += 1;
  const q = advanceToChoice(game, 'era.t.audition');
  game.choose(q.decisionId, 'go');
  assert.equal(game.state.personas[0].status, 'ended');
  assert.notEqual(l.hiatus, null, 'life follows at the next period');
  assert.ok(loadGame({ params, text: game.save(), areas }).ok, 'the state between the change and the next period is valid');
  game.advance();
  assert.equal(l.hiatus, null);
  assert.ok(l.modifiers.every((m) => m.kind !== 'pace'));
  assert.deepEqual([l.history.at(-1).kind, l.history.at(-1).data.origin], ['persona', 'audition']);
  const seen = [];
  while (game.state.run.date < p.date + 400 && (game.status === 'RUNNING' || game.status === 'CHOICE')) {
    if (game.status === 'CHOICE') {
      seen.push(game.state.pending.choiceId);
      game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    } else game.advance();
  }
  assert.ok(!seen.includes('life.rest.return'), seen.join(','));
  assert.equal(game.state.personas[1].status, 'active');
});

// 所属だけを返す仮の年代の世界の値。
function agencyEra(agency) {
  return {
    id: 'era',
    version: 't',
    register(reg) {
      reg.slice({ init: () => ({}), validate: () => [] });
      reg.world({
        at: (view, day, personaId) => ({
          day,
          year: fromDay(day).y,
          period: 'test',
          future: false,
          unlocked: { shorts: true },
          spread: { reach: { video: 1, shorts: 1, music: 1, stream_video: 1, short_video: 1 }, model3dVideo: 1, rediscovery: 1, spill: 1, walkIn: 1, liveStart: 1 },
          persona: { id: personaId, model: { mode: '2d', environment: null }, agency, support: { costShare: 0, promotion: 1, promotionKinds: [], receiptShare: null } },
        }),
      });
    },
  };
}

test('life: 上京のきっかけ「所属先からの相談」は、今の名義の所属（世界の値）があるときだけ出る（ERA D6）', () => {
  const agency = { id: 'ag1', label: '事務所', size: 'small', strength: 'video', contract: 'support' };
  const triggers = { with: [], without: [] };
  for (let seed = 1; seed <= 8; seed += 1) {
    for (const [key, ag] of [['with', agency], ['without', null]]) {
      const areas = [stubPerson, agencyEra(ag), withPeriodSlot('activityHours', () => ({ total: 0 })), life];
      const game = lifeGame({ params: paramsWith({ 'choices.homeMove': { monthly: 1, afterMonths: 0 } }), setup: lifeSetup({ seed, profile: 'parttime' }), areas });
      const p = advanceToChoice(game, 'life.home.move');
      if (p) triggers[key].push(p.instance.args.trigger);
    }
  }
  assert.ok(triggers.with.includes('agency'), triggers.with.join(','));
  assert.ok(!triggers.without.includes('agency'), triggers.without.join(','));
});

test('AT35（一部）: 転生の後に活動を終えると、後日談と結果の「活動の区切り」に名義の交代が残る', () => {
  const params = paramsWith({ 'choices.endConsider': { monthly: 1, afterMonths: 0, intervalMonths: 0 } });
  const game = lifeGame({ params, hours: (ctx) => ctx.period.timeBudget.availableHours * 0.6 });
  advanceMonths(game, 30);
  const p = advanceToChoice(game, 'life.end.consider');
  game.choose(p.decisionId, 'reborn');
  const q = advanceToChoice(game, 'life.end.consider');
  assert.ok(q.date >= game.state.personas[1].debutDay, 'not offered while preparing');
  game.choose(q.decisionId, 'end');
  assert.equal(game.status, 'EPILOGUE');
  assert.deepEqual(game.state.personas.map((x) => x.status), ['ended', 'ended']);
  const e = game.view('epilogue');
  assert.equal(e.kind, 'afterword');
  const chars = e.cards.reduce((a, c) => a + c.text.length, 0);
  assert.ok(e.cards.length <= 4 && chars <= 350, `${e.cards.length} cards, ${chars} characters`);
  const card = game.state.epilogue.cards.find((c) => c.id === 'e6');
  if (card) assert.deepEqual(card.basis, game.state.areas.life.history.filter((h) => h.kind === 'persona').map((h) => h.id));
  game.finishEpilogue();
  const texts = game.view('summary').sections.find((x) => x.id === 'life.ending').blocks.filter((b) => b.type === 'text').map((b) => b.text);
  assert.ok(texts[0].includes('に活動を終えた。'));
  assert.ok(texts.some((t) => t.includes('別の名義で始め直した')));
});
