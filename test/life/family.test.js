// 家族と関係の重大イベント（LIFE D9、仕様37章、P-21）: EV93〜EV96、EV94の予兆と自動の対応、家族が増える。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../../src/core/calendar.js';
import { bindRng } from '../../src/core/rng.js';
import { loadParams } from '../helpers/params.js';
import { BANNED_WORDS } from '../../src/life/text.js';
import { careHoursPerWeek, slotWeights } from '../../src/life/time.js';
import { crisisOpen, crisisOutcomeWeights, goodDelta, pickOutcome } from '../../src/life/family.js';
import { advanceMonths, advanceToChoice, advanceWithTension, familyHousehold, lifeGame, lifeSetup, paramsWith } from './fixtures.js';

const params = loadParams().values.life;
const WISH = { 'family.childWish': { monthly: 1 } };
const optionIds = (p) => p.instance.options.map((o) => o.id);
const allText = (v) => [v.title, v.situation ?? '', ...v.facts, ...v.options.flatMap((o) => [o.label, ...o.facts])];
const clean = (texts) => texts.every((t) => BANNED_WORDS.every((w) => !t.includes(w)));

function wishGame({ role = 'partner', children = [], hours, edits = {} } = {}) {
  return lifeGame({
    params: paramsWith({ ...WISH, ...edits }),
    setup: lifeSetup({ household: familyHousehold(children, { birthRole: role }), openingBalanceYen: 800000 }),
    hours,
  });
}

test('AT140: EV93の4つの選択肢がすべて選べ、正解の表示・評価の文言・登録者の直接の減点がない', () => {
  for (const option of ['leave', 'not_now', 'keep_going', 'later']) {
    const game = wishGame();
    const p = advanceToChoice(game, 'life.family.child_wish');
    assert.deepEqual(optionIds(p), ['leave', 'not_now', 'keep_going', 'later']);
    const view = game.view('pending');
    assert.ok(clean(allText(view)), allText(view).join(' / '));
    const subs = game.state.channels[0].subscribers;
    game.choose(p.decisionId, option);
    assert.equal(game.state.channels[0].subscribers, subs);
    const record = game.view('events', { track: 'life' }).find((e) => e.defId === 'life.family.child_wish');
    assert.ok(clean([record.text, record.optionText]));
    assert.equal(record.visibility, 'private');
  }
});

test('AT140: 「今は望まない」を1,000回引くと、パートナーとの関係が悪化しない結果が含まれる', () => {
  const rng = bindRng('life', 12345);
  const deltas = [];
  for (let i = 0; i < 1000; i += 1) deltas.push(goodDelta(rng.stream('apply', `life.family.child_wish@${i}`, 'not_now', 'plan'), params.family.childWish.goodNotNow));
  assert.ok(deltas.some((d) => d >= 0), 'some results do not worsen the relationship');
  assert.ok(deltas.some((d) => d < 0));
  assert.ok(deltas.every((d) => d >= -10 && d <= 5));
});

test('AT141: EV93・EV96の文面に妊娠・出産の場面描写がなく、birthRoleに応じた表現になる', () => {
  const own = wishGame({ role: 'self' });
  const po = advanceToChoice(own, 'life.family.child_wish');
  const ov = own.view('pending');
  assert.ok(ov.options[0].label.includes('妊娠・出産のための休止と育児休業'));
  assert.ok(ov.options[0].facts.some((t) => t.startsWith('妊娠・出産のための休止と育児休業: 6〜18か月')));
  const partner = wishGame({ role: 'partner' });
  advanceToChoice(partner, 'life.family.child_wish');
  const pv = partner.view('pending');
  assert.ok(pv.options[0].label.includes('パートナーの出産に合わせた育児休業'));
  assert.ok(!pv.options[0].label.includes('妊娠'));
  assert.ok(clean([...allText(ov), ...allText(pv)]));
  // 本人の立場で休止して迎える経路: 休業の始まり、家族が増える、休止明け（EV96）の文。
  own.choose(po.decisionId, 'leave');
  const q = advanceToChoice(own, 'life.family.return');
  assert.ok(q, 'EV96 appears at the end of the leave');
  const rv = own.view('pending');
  assert.equal(rv.situation, '休止と育児休業の予定の日になった。');
  const texts = own.view('events', { track: 'life' }).map((e) => e.text);
  assert.ok(texts.includes('妊娠・出産のための休止と育児休業に入った。'));
  assert.ok(texts.includes('家族が増えた。'));
  assert.ok(clean([...texts, ...allText(rv)]));
});

test('life: 休止して迎えると、家族が増える前から休止し、休止明けの選択（EV96）で戻る（D9）', () => {
  const game = wishGame({ role: 'self' });
  const p = advanceToChoice(game, 'life.family.child_wish');
  game.choose(p.decisionId, 'leave');
  const plan = game.state.areas.life.family.plan;
  assert.ok(plan.arrivalDay >= addMonths(p.date, 10) && plan.arrivalDay <= addMonths(p.date, 34));
  const q = advanceToChoice(game, 'life.family.return');
  const s = game.state;
  const child = s.areas.life.household.children[0];
  assert.equal(child.birthDay, plan.arrivalDay);
  const start = s.events.find((e) => e.defId === 'life.family.leave');
  assert.ok(start.date < plan.arrivalDay, 'the leave starts before the family grows');
  assert.ok(s.events.some((e) => e.textKey === 'life.hiatus.start' && e.visibility === 'public'));
  assert.equal(s.personas[0].status, 'hiatus');
  assert.deepEqual(optionIds(q), ['back', 'back_changed', 'extend', 'consider_end']);
  game.choose(q.decisionId, 'back_changed');
  const l = game.state.areas.life;
  assert.equal(game.state.personas[0].status, 'active');
  const pace = l.modifiers.find((m) => m.kind === 'pace');
  assert.ok(pace.factor >= 0.5 && pace.factor <= 0.8);
  assert.ok(l.modifiers.some((m) => m.kind === 'slots'));
  // 家族が増えた後は育児の費用がかかる（世帯の分担あり）。
  advanceMonths(game, 2);
  assert.ok(Object.values(game.state.ledger.months).flatMap((m) => m.entries).some((e) => e.category === 'childcare'));
});

test('AT147: 新しく子が増えると週の可処分時間と候補時間帯が変わり、技術は変わらない', () => {
  const game = wishGame({ role: 'partner', edits: { 'family.childWish': { monthly: 1, leavePartnerMonths: [0, 0] } } });
  const p = advanceToChoice(game, 'life.family.child_wish');
  game.choose(p.decisionId, 'leave');
  const arrival = game.state.areas.life.family.plan.arrivalDay;
  while (game.state.areas.life.household.children.length === 0 && game.status === 'RUNNING') game.advance();
  const life = game.state.areas.life;
  assert.equal(careHoursPerWeek(life, arrival - 1, params), 0);
  assert.equal(careHoursPerWeek(life, arrival, params), 20 * 0.5);
  assert.equal(slotWeights(life, arrival, params).night, 1.5);
  assert.equal(game.state.personas[0].status, 'active', '0か月の育児休業なら休まない');
  assert.deepEqual(game.state.skills.current, game.state.setup.person.skillsInitial);
});

test('life: 続けながら子育てすると、短い休みは選択なしで戻り、時間を減らして夜・早朝に寄せる（D9）', () => {
  const game = wishGame({ role: 'self', edits: { 'family.childWish': { monthly: 1, shortBreakMonths: [1, 1] } } });
  const p = advanceToChoice(game, 'life.family.child_wish');
  game.choose(p.decisionId, 'keep_going');
  const arrival = game.state.areas.life.family.plan.arrivalDay;
  // ほかの重大選択はいつも最初の選択肢で答えて進める（月ごとの抽選でこの間に出ることがある）。
  while ((game.status === 'RUNNING' || game.status === 'CHOICE') && game.state.run.date < addMonths(arrival, 2)) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const s = game.state;
  assert.equal(s.decisions.filter((d) => d.choiceId === 'life.family.return').length, 0);
  assert.ok(s.events.some((e) => e.defId === 'life.family.leave_end'));
  assert.equal(s.personas[0].status, 'active');
  const l = s.areas.life;
  assert.ok(l.modifiers.some((m) => m.kind === 'pace' && m.factor >= 0.6 && m.factor <= 0.8));
  assert.equal(slotWeights(l, arrival + 40, params).night, 1.5 * 1.5);
});

test('life: 先送りすると1〜2年後にもう一度話し合いが出て、EV93は一周2回まで（P-21）', () => {
  const game = wishGame({ hours: () => 0 });
  const p = advanceToChoice(game, 'life.family.child_wish');
  game.choose(p.decisionId, 'later');
  const again = game.state.areas.life.family.nextChildWishDay;
  assert.ok(again >= addMonths(p.date, 12) && again <= addMonths(p.date, 24));
  const q = advanceToChoice(game, 'life.family.child_wish');
  assert.equal(q.date, again);
  game.choose(q.decisionId, 'later');
  advanceMonths(game, 60);
  assert.equal(game.state.decisions.filter((d) => d.choiceId === 'life.family.child_wish' && d.status === 'answered').length, 2);
});

test('AT142: EV95はEV94の予兆が規定回数以上ない限り起こらず、緊張度の閾値以上が要る', () => {
  const c = params.family.crisis;
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([]) }) });
  game.advance();
  const ctx = { state: game.state, params, date: game.state.run.date };
  const partner = game.state.areas.life.people.find((x) => x.id === 'np1');
  partner.tension = 80;
  partner.hintCount = c.minHints - 1;
  assert.equal(crisisOpen(ctx), false);
  partner.hintCount = c.minHints;
  assert.equal(crisisOpen(ctx), true);
  partner.tension = c.minTension - 1;
  assert.equal(crisisOpen(ctx), false);
});

test('AT142: 活動のしすぎが続くと予兆（EV94）が先に出て、次の月初に会う時間を作り、破局の選択は予兆が規定回数に達した後', () => {
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([]) }), hours: (ctx) => ctx.period.timeBudget.freeHours });
  const p = advanceToChoice(game, 'life.rel.crisis', { maxSteps: 4000 });
  const s = game.state;
  const hints = s.events.filter((e) => e.defId === 'life.rel.hint');
  assert.ok(hints.length >= 1, 'hints appear');
  assert.ok(s.events.some((e) => e.textKey === 'life.rel.response'), 'automatic response at the next month start');
  assert.ok(p, 'EV95 appears after sustained overwork');
  const target = p.instance.args.personId;
  const before = hints.filter((e) => e.targetIds.includes(target) && e.date <= p.date);
  assert.ok(before.length >= params.family.crisis.minHints, 'the required number of hints with the same person before EV95');
});

test('AT143: EV95の結果に「話し合いで続く」「疎遠」「別れる」が現れ得て、誰も責めず、支援の案内が付く', () => {
  for (const option of ['talk', 'time_apart', 'consult']) {
    for (const t of [70, 100]) {
      const w = crisisOutcomeWeights(option, t, true, params);
      assert.ok(w.continue > 0 && w.distance > 0 && w.end > 0, `${option} ${t}`);
      const seen = new Set();
      for (let i = 0; i < 100; i += 1) seen.add(pickOutcome(w, i / 100));
      assert.deepEqual([...seen].sort(), ['continue', 'distance', 'end']);
      const friend = crisisOutcomeWeights(option, t, false, params);
      assert.equal(friend.end, 0);
    }
  }
  assert.deepEqual(crisisOutcomeWeights('accept', 85, true, params), { continue: 0, distance: 0, end: 1 });
  assert.deepEqual(crisisOutcomeWeights('accept', 85, false, params), { continue: 0, distance: 1, end: 0 });
  // 既婚で子のいる人が関係の終わりを受け入れる経路。
  const game = lifeGame({ params: paramsWith({ 'family.crisis': { monthly: 1 } }), setup: lifeSetup({ household: familyHousehold([48]) }) });
  const p = advanceWithTension(game, 'np1', 90);
  assert.equal(game.state.areas.life.people.find((x) => x.id === 'np1').tension, 90, 'the crisis comes at the pinned tension');
  const view = game.view('pending');
  assert.equal(view.supportCard, true);
  assert.deepEqual(optionIds(p), ['talk', 'time_apart', 'accept', 'consult']);
  assert.ok(clean(allText(view)));
  game.choose(p.decisionId, 'accept');
  const l = game.state.areas.life;
  assert.equal(l.household.status, 'single');
  assert.equal(l.household.partnerId, null);
  assert.equal(l.people.find((x) => x.id === 'np1').state, 'ended');
  assert.ok(l.household.careShare >= 0 && l.household.careShare <= 0.4, '本人の分担0.6〜1.0');
  const record = game.view('events', { track: 'life' }).find((e) => e.defId === 'life.rel.crisis');
  assert.equal(record.text, '話し合って、別々の道を選んだ。別居・離婚の手続きをした。');
  assert.equal(record.supportCard, true);
  assert.equal(record.visibility, 'private');
  assert.ok(clean([record.text, record.optionText]));
});

test('life: 今の暮らしの読取りは画面が出せる題と行（項目と値）を返す', () => {
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([40]) }), hours: () => 1 });
  advanceMonths(game, 1);
  const v = game.view('life.status');
  assert.equal(v.title, '今の暮らし');
  assert.deepEqual(v.rows.map((r) => r.label), ['仕事', '住まい', '世帯', '直近の週の時間', '活動しやすい時間帯', '身近な人']);
  for (const r of v.rows) assert.ok(typeof r.value === 'string' && /[぀-ヿ一-鿿]/.test(r.value), r.value);
  assert.equal(v.rows[0].value, '会社勤め（事務の仕事）、週40時間、月収220,000円');
  assert.ok(!JSON.stringify(v.rows).includes('regional_'));
});
