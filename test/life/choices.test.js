// 生活の重大選択（LIFE D7、D8、D10）: 上京（AT34）、既婚で始まる人（AT144の一部）、就職、専業化、暮らしの見直し、
// 交際と将来、休養と休止明け、選択待ちの保存と回答。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, ym } from '../../src/core/calendar.js';
import { hashJson } from '../../src/core/hash.js';
import { loadGame } from '../../src/core/engine.js';
import { answerKeyed, runToEnd } from '../helpers/game.js';
import { stubPerson } from '../helpers/stubAreas.js';
import life from '../../src/life/index.js';
import { advanceMonths, advanceToChoice, familyHousehold, lifeAreas, lifeGame, lifeSetup, paramsWith } from './fixtures.js';

const MOVE = { 'choices.homeMove': { monthly: 1, afterMonths: 0 } };
const optionIds = (p) => p.instance.options.map((o) => o.id);
const monthEntries = (game, ym) => game.state.ledger.months[ym].entries.filter((e) => e.area === 'life');

test('AT34: 上京で費用・拠点・本業条件が反映される', () => {
  const params = paramsWith(MOVE);
  const game = lifeGame({ params, setup: lifeSetup({ region: 'regional_city' }) });
  const p = advanceToChoice(game, 'life.home.move');
  assert.ok(p, 'the move choice appears');
  assert.deepEqual(optionIds(p), ['move', 'commute', 'stay']);
  const view = game.view('pending');
  assert.ok(view.situation.length > 0);
  const moveFacts = view.options.find((o) => o.id === 'move').facts;
  assert.ok(moveFacts.some((t) => t.includes('一度だけの費用: 300,000円')), moveFacts.join(' / '));
  assert.ok(moveFacts.some((t) => t.includes('家賃が月30,000円増える')));
  assert.ok(moveFacts.some((t) => t.startsWith('仕事:')));
  const job = p.instance.options.find((o) => o.id === 'move').args.job;
  game.choose(p.decisionId, 'move');
  const l = game.state.areas.life;
  assert.equal(l.home.region, 'metropolitan_area');
  assert.equal(l.job.incomeYen, job.incomeYen);
  assert.equal(l.job.hoursPerWeek, job.hoursPerWeek);
  const move = monthEntries(game, ym(p.date)).find((e) => e.txId === `life|move|${p.decisionId}`);
  assert.equal(move.amountYen, 300000);
  assert.ok(l.modifiers.some((m) => m.kind === 'move'));
  assert.ok(l.history.some((h) => h.kind === 'home' && h.data.region === 'metropolitan_area'));
  advanceMonths(game, 2);
  const rents = Object.values(game.state.ledger.months).flatMap((m) => m.entries).filter((e) => e.category === 'rent');
  assert.ok(rents.length >= 1);
  assert.equal(rents[rents.length - 1].amountYen, 30000);
  assert.equal(game.view('life.status').home.metro, true);
  // 上京は登録者を変えない（固定の加算をしない。10.5、B.2）。
  assert.equal(game.state.channels[0].subscribers, 0);
  // 上京の事実は公開しない。
  assert.ok(game.state.events.filter((e) => e.defId === 'life.home.move').every((e) => e.visibility === 'private'));
});

test('AT34: 今の拠点で続ける経路も最後まで続き、上京の提示は一周1回まで', () => {
  const params = paramsWith(MOVE);
  const game = lifeGame({ params, setup: lifeSetup({ region: 'regional_family_home' }) });
  const p = advanceToChoice(game, 'life.home.move');
  game.choose(p.decisionId, 'stay');
  assert.equal(game.state.areas.life.home.region, 'regional_family_home');
  runToEnd(game, answerKeyed(5));
  assert.equal(game.status, 'RESULT');
  assert.equal(game.state.decisions.filter((d) => d.choiceId === 'life.home.move' && d.status === 'answered').length, 1);
  assert.equal(Object.values(game.state.ledger.months).flatMap((m) => m.entries).filter((e) => e.category === 'rent').length, 0);
});

test('AT34: 必要な時だけ通う経路は住まいを変えず、交通費と移動の時間がかかる', () => {
  const params = paramsWith(MOVE);
  const game = lifeGame({ params });
  const p = advanceToChoice(game, 'life.home.move');
  game.choose(p.decisionId, 'commute');
  const l = game.state.areas.life;
  assert.equal(l.home.region, 'regional_city');
  assert.equal(l.home.commute, true);
  advanceMonths(game, 2);
  assert.ok(Object.values(game.state.ledger.months).flatMap((m) => m.entries).some((e) => e.category === 'commute' && e.amountYen === 25000));
});

test('AT144（一部）: 既婚で始まった人には結婚の段階が出ず、上京に家族の選択肢が出る', () => {
  const params = paramsWith({ ...MOVE, 'choices.loveFuture': { monthly: 1, afterMonths: 0, intervalMonths: 1, maxPerRun: 99 } });
  const game = lifeGame({ params, setup: lifeSetup({ household: familyHousehold([36]) }) });
  const p = advanceToChoice(game, 'life.home.move');
  assert.deepEqual(optionIds(p), ['move_family', 'move_alone', 'commute', 'stay']);
  game.choose(p.decisionId, 'move_alone');
  assert.equal(game.state.areas.life.home.apart, true);
  assert.equal(game.state.areas.life.home.region, 'regional_city');
  advanceMonths(game, 36);
  assert.equal(game.state.decisions.filter((d) => d.choiceId === 'life.love.future').length, 0);
  assert.equal(game.state.areas.life.household.status, 'married');
});

test('life: 交際中で始まった人には将来の話し合いが出て、結婚すると世帯と費用が変わる（D7）', () => {
  const params = paramsWith({ 'choices.loveFuture': { monthly: 1 } });
  const dating = { status: 'dating', singleParent: false, partner: { id: 'np1', cohabiting: false, incomeBand: null, careShare: null, goodness: 70 }, children: [], birthRole: 'partner' };
  const game = lifeGame({ params, setup: lifeSetup({ household: dating, openingBalanceYen: 500000 }) });
  const p = advanceToChoice(game, 'life.love.future');
  assert.ok(p.date >= addMonths(game.state.run.startDate, 18), 'after 18 months of dating');
  assert.deepEqual(optionIds(p), ['marry', 'live_together', 'as_is']);
  game.choose(p.decisionId, 'marry');
  const hh = game.state.areas.life.household;
  assert.equal(hh.status, 'married');
  assert.equal(hh.cohabiting, true);
  assert.ok(['low', 'mid', 'high'].includes(hh.incomeBand));
  assert.ok(hh.careShare >= 0.3 && hh.careShare <= 0.7);
  assert.equal(hh.livingCostFactor, 0.9);
  const union = Object.values(game.state.ledger.months).flatMap((m) => m.entries).find((e) => e.category === 'union');
  assert.equal(union.amountYen, 100000);
});

test('life: 知り合った人から気持ちを伝えられ、交際を始めるか友人のままでいるかを選べる（D7、10.3）', () => {
  const params = paramsWith({ 'events.loveMeet': { monthly: 1 }, 'choices.loveConfess': { monthly: 1 } });
  const game = lifeGame({ params });
  const p = advanceToChoice(game, 'life.love.confess');
  assert.deepEqual(optionIds(p), ['start', 'friends']);
  const id = p.instance.args.personId;
  game.choose(p.decisionId, 'start');
  const l = game.state.areas.life;
  assert.equal(l.household.status, 'dating');
  assert.equal(l.household.partnerId, id);
  assert.equal(l.people.find((x) => x.id === id).kind, 'partner');
  const other = lifeGame({ params });
  const q = advanceToChoice(other, 'life.love.confess');
  other.choose(q.decisionId, 'friends');
  const x = other.state.areas.life.people.find((y) => y.id === q.instance.args.personId);
  assert.equal(x.kind, 'friend');
  assert.equal(other.state.areas.life.household.status, 'single');
});

test('life: 学生は学業の終わりの日に就職の選択が出て、示した月収と時間で仕事が始まる（D7）', () => {
  const game = lifeGame({ setup: lifeSetup({ profile: 'student', incomeYen: 50000, hoursPerWeek: 30, ageAtStart: 21 }) });
  const end = game.state.areas.life.job.studentEndDay;
  const p = advanceToChoice(game, 'life.job.first');
  assert.equal(p.date, end);
  assert.deepEqual(optionIds(p), ['salary', 'shift', 'parttime']);
  const opt = p.instance.options.find((o) => o.id === 'shift').args;
  game.choose(p.decisionId, 'shift');
  const job = game.state.areas.life.job;
  assert.deepEqual([job.profile, job.incomeYen, job.hoursPerWeek, job.studentEndDay], ['shift', opt.incomeYen, opt.hoursPerWeek, null]);
  assert.ok(opt.incomeYen >= 150000 && opt.incomeYen <= 240000 && opt.incomeYen % 1000 === 0);
});

test('life: 生活費の不足が続くと暮らしの見直しが出て（緊急）、アルバイトを増やすと収入が増える（9.3）', () => {
  const game = lifeGame({ setup: lifeSetup({ profile: 'homemaker', incomeYen: 0, hoursPerWeek: 0, openingBalanceYen: 10000, livingCostYen: 120000 }) });
  const p = advanceToChoice(game, 'life.money.shortfall');
  assert.deepEqual(optionIds(p), ['extra_work', 'less_activity', 'continue']);
  assert.equal(game.tables.choices.get('life.money.shortfall').urgent, true);
  const extra = p.instance.options[0].args;
  game.choose(p.decisionId, 'extra_work');
  assert.deepEqual(game.state.areas.life.job.extra, { incomeYen: extra.incomeYen, hoursPerWeek: extra.hoursPerWeek });
  advanceMonths(game, 2);
  const jobs = Object.values(game.state.ledger.months).flatMap((m) => m.entries).filter((e) => e.area === 'life' && e.category === 'job');
  assert.ok(jobs.some((e) => e.amountYen === extra.incomeYen));
  assert.ok(game.state.ledger.cash >= 0, '借入をしない');
});

test('life: 活動の受取が本業の月収の半分を超えると専業化の選択が出て、退職できる（EV22）', () => {
  const receipts = {
    id: 'activity',
    version: 'test-receipts',
    register(reg) {
      reg.processor({ id: 'hours', phase: 'period', order: 20, run: (ctx) => { ctx.period.activityHours = { total: 0 }; } });
      reg.processor({ id: 'receipt', phase: 'monthClose', order: 10, run: (ctx) => ctx.ledger.receive({ txId: ctx.ledger.txId('receipt', ctx.ym), kind: 'receipt', category: 'ad', amountYen: 150000 }) });
    },
  };
  const game = lifeGame({ areas: [stubPerson, receipts, life] });
  const p = advanceToChoice(game, 'life.job.fulltime');
  assert.ok(p.date >= addMonths(game.state.run.startDate, 12));
  assert.deepEqual(optionIds(p), ['keep', 'reduce', 'quit']);
  assert.ok(game.view('pending').facts.some((t) => t.includes('150,000円')));
  game.choose(p.decisionId, 'quit');
  assert.deepEqual([game.state.areas.life.job.profile, game.state.areas.life.job.incomeYen], ['none', 0]);
});

test('life: 休養の選択は支援の案内を添え、休むと休止に入り、予定の日に休止明けの選択が出る（D8、12.9）', () => {
  const params = paramsWith({ 'choices.restConsider': { monthly: 1, afterMonths: 0 } });
  const budgets = [];
  const game = lifeGame({ params, hours: (ctx) => { budgets.push([ctx.from, ctx.period.timeBudget.availableHours]); return 0; } });
  const p = advanceToChoice(game, 'life.rest.consider');
  const view = game.view('pending');
  assert.equal(view.supportCard, true);
  const card = game.view('life.supportCard');
  assert.ok(card.title.length > 0 && card.body.length > 0);
  assert.deepEqual(optionIds(p), ['rest', 'reduce', 'continue']);
  game.choose(p.decisionId, 'rest');
  const s = game.state;
  assert.equal(s.personas[0].status, 'hiatus');
  assert.equal(s.areas.life.hiatus.kind, 'rest');
  const ret = s.areas.life.hiatus.returnDay;
  assert.equal(ret, addMonths(p.date, 1));
  const record = game.view('events', { track: 'life' }).find((e) => e.defId === 'life.rest.consider');
  assert.equal(record.supportCard, true);
  assert.equal(record.visibility, 'private');
  assert.equal(game.view('events', { track: 'life', visibility: 'public' })[0].text, '「しばらく活動を休みます」と告知した。');
  const q = advanceToChoice(game, 'life.rest.return');
  assert.equal(q.date, ret);
  assert.ok(budgets.filter(([from]) => from >= p.date && from < ret).every(([, h]) => h === 0), 'no activity time while on hiatus');
  assert.deepEqual(optionIds(q), ['back', 'back_slow', 'extend', 'end']);
  game.choose(q.decisionId, 'back_slow');
  assert.equal(game.state.personas[0].status, 'active');
  assert.equal(game.state.areas.life.hiatus, null);
  assert.ok(game.state.areas.life.modifiers.some((m) => m.kind === 'pace' && m.factor === 0.6));
  assert.equal(game.view('events', { track: 'life', visibility: 'public' })[0].text, '活動を再開した。');
});

test('life: 休止明けに活動を終えると、名義が終了して後日談へ進む（D8、D10）', () => {
  const params = paramsWith({ 'choices.restConsider': { monthly: 1, afterMonths: 0 } });
  const game = lifeGame({ params });
  const p = advanceToChoice(game, 'life.rest.consider');
  game.choose(p.decisionId, 'rest');
  const q = advanceToChoice(game, 'life.rest.return');
  game.choose(q.decisionId, 'end');
  assert.equal(game.status, 'EPILOGUE');
  assert.equal(game.state.run.end.reason, 'final_end');
  assert.equal(game.state.personas[0].status, 'ended');
  assert.deepEqual(game.state.areas.life.ending, { day: q.date, reason: 'rest' });
  assert.equal(game.state.channels[0].closedDate, q.date);
  assert.ok(game.state.events.some((e) => e.textKey === 'life.end.final' && e.visibility === 'public'));
});

test('life: 生活の選択待ちを保存して読み込み、同じ回答で同じ続きになる（受入条件2）', () => {
  const params = paramsWith(MOVE);
  const areas = lifeAreas((ctx) => ctx.period.timeBudget.availableHours * 0.5);
  const game = lifeGame({ params, areas });
  const p = advanceToChoice(game, 'life.home.move');
  const text = game.save();
  const loaded = loadGame({ params, text, areas });
  assert.equal(loaded.ok, true);
  const other = loaded.game;
  assert.equal(other.state.pending.decisionId, p.decisionId);
  for (const g of [game, other]) {
    g.choose(p.decisionId, 'move');
    advanceMonths(g, 6);
  }
  assert.equal(hashJson(game.state), hashJson(other.state));
});

test('life: 同じseedと同じ回答から同じ生活の出来事と選択になる（AT14の生活の側）', () => {
  const run = () => {
    const g = lifeGame({ setup: lifeSetup({ seed: 11, household: familyHousehold([12]) }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.8 });
    runToEnd(g, answerKeyed(11), { finish: false });
    return g.state;
  };
  const a = run();
  const b = run();
  assert.equal(hashJson(a.events), hashJson(b.events));
  assert.equal(hashJson(a.areas.life), hashJson(b.areas.life));
  assert.equal(hashJson(a.decisions), hashJson(b.decisions));
});

