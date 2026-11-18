import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthSegments, nextMonthStart, toDay, weekCount, weekIndex, ym } from '../../src/core/calendar.js';
import { RefusedError, resumeGame } from '../../src/core/engine.js';
import { answerFirst, answerKeyed, answerWith, makeGame, runToEnd } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { STUB_AREAS, stubPerson, stubSetup } from '../helpers/stubAreas.js';

const NEVER_END = answerWith({ 'life.checkpoint': 'continue', 'life.return': 'back', 'activity.videoToLive': 'keep' });

function area(id, register) {
  return { id, version: 't1', register };
}

function untilChoice(game, maxSteps = 3000) {
  for (let i = 0; i < maxSteps && game.status === 'RUNNING'; i += 1) game.advance();
  return game.status === 'CHOICE';
}

test('core: 仮の領域で観察の上限まで画面なしで進み、観察終了の描写から結果になる', () => {
  const game = makeGame({ seed: 11 });
  const { start, end } = { start: game.state.run.startDate, end: game.state.run.endDate };
  runToEnd(game, NEVER_END);
  const s = game.state;
  assert.equal(s.run.status, 'RESULT');
  assert.deepEqual(s.run.end, { reason: 'period_limit', date: end });
  assert.equal(s.epilogue.kind, 'snapshot');
  assert.equal(s.weeks.length, weekCount(start, end));
  assert.equal(s.weeks.at(-1).endDate, end);
  assert.equal(s.weeks.at(-1).partial, (end - start) % 7 !== 0);
  const segments = monthSegments(start, end);
  assert.deepEqual(Object.keys(s.ledger.months), segments.map((m) => m.ym));
  for (const month of Object.values(s.ledger.months)) assert.ok(month.planned && month.closed, month.ym);
  assert.deepEqual(s.summary.sections.map((x) => x.id), ['persona', 'activity', 'life']);
});

test('AT03: 重大選択への回答だけで最後まで進み、毎月・毎週の入力待ちがない', () => {
  for (const seed of [1, 2, 5]) {
    const game = makeGame({ seed });
    let choiceStops = 0;
    const { choices } = runToEnd(game, answerKeyed(seed), {
      onStep: (g, result) => {
        assert.ok(['RUNNING', 'CHOICE', 'EPILOGUE'].includes(result.status));
        if (result.status === 'CHOICE') choiceStops += 1;
      },
    });
    assert.equal(game.status, 'RESULT');
    assert.equal(choices, choiceStops, 'the only stops are major choices');
    assert.equal(game.state.decisions.filter((d) => d.status === 'answered').length, choices);
  }
});

test('AT04（計算の部分）: 選択待ちの間は日付・収支・週の記録が止まり、二重の回答を適用しない', () => {
  let game;
  for (let seed = 1; seed < 50; seed += 1) {
    game = makeGame({ seed });
    if (untilChoice(game)) break;
  }
  assert.equal(game.status, 'CHOICE');
  const before = stateHash(game.state);
  for (let i = 0; i < 3; i += 1) {
    const r = game.advance();
    assert.equal(r.status, 'CHOICE');
  }
  assert.equal(stateHash(game.state), before, 'advance does nothing while a choice is pending');
  const pending = game.state.pending;
  assert.throws(() => game.choose(pending.decisionId, 'nope'), (e) => e instanceof RefusedError && e.code === 'NO_SUCH_OPTION');
  assert.throws(() => game.choose('other@1', pending.instance.options[0].id), (e) => e.code === 'NO_PENDING_DECISION');
  assert.equal(stateHash(game.state), before, 'refused answers change nothing');
  game.choose(pending.decisionId, pending.instance.options[0].id);
  const after = stateHash(game.state);
  assert.throws(() => game.choose(pending.decisionId, pending.instance.options[0].id), (e) => e.code === 'NO_PENDING_DECISION');
  assert.equal(stateHash(game.state), after);
  assert.equal(game.state.events.filter((e) => e.choice && e.choice.decisionId === pending.decisionId).length, 1);
  assert.equal(game.error, null);
});

test('core: 同じ seed と同じ回答の列から同じ結果になり、回答が違えば変わる', () => {
  const a = makeGame({ seed: 21 });
  runToEnd(a, answerKeyed(3));
  const b = makeGame({ seed: 21 });
  runToEnd(b, answerKeyed(3));
  assert.equal(stateHash(a.state), stateHash(b.state));
  const c = makeGame({ seed: 21 });
  runToEnd(c, NEVER_END);
  if (a.state.decisions.length > 0) assert.notEqual(stateHash(a.state), stateHash(c.state));
});

test('AT06（一部）: 週の途中・選択待ちから状態の写しで続けても、抽選と支払いが重ならず同じ結果になる', () => {
  const params = loadParamFiles();
  const answer = answerKeyed(9);
  const reference = makeGame({ seed: 31 });
  runToEnd(reference, answer);
  const expected = stateHash(reference.state);
  // 選択待ちの時点と、週の途中（月初で分かれた週）の時点の両方から続ける。
  for (const stopAt of ['choice', 'midweek']) {
    const game = makeGame({ seed: 31 });
    let copied = null;
    for (let i = 0; i < 4000 && !copied; i += 1) {
      if (game.status === 'CHOICE') {
        if (stopAt === 'choice') copied = JSON.parse(JSON.stringify(game.state));
        else game.choose(game.state.pending.decisionId, answer(game.state.pending));
      } else if (game.status === 'RUNNING') {
        const r = game.advance();
        const s = game.state;
        if (stopAt === 'midweek' && s.week && s.run.date > s.week.startDate && s.run.date === toDayOfMonthStart(s.run.date)) copied = JSON.parse(JSON.stringify(s));
        if (r.status !== 'RUNNING' && r.status !== 'CHOICE') break;
      }
    }
    assert.ok(copied, `found a ${stopAt} point`);
    const resumed = resumeGame({ params, state: copied, areas: STUB_AREAS, options: { strict: true } });
    runToEnd(resumed, answer);
    assert.equal(stateHash(resumed.state), expected, stopAt);
  }
  const ids = Object.values(reference.state.ledger.months).flatMap((m) => m.entries.map((e) => e.txId));
  assert.equal(new Set(ids).size, ids.length, 'no duplicate payments');
  for (const month of Object.values(reference.state.ledger.months)) {
    assert.ok(month.entries.filter((e) => e.category === 'living').length <= 1, `living cost once in ${month.ym}`);
  }
});

function toDayOfMonthStart(day) {
  return nextMonthStart(day - 1);
}

test('AT23（一部）: 境界の進行で、期間は1つの週と1つの暦月に収まり、週は7日、最後の週だけ端数になる', () => {
  const game = makeGame({ seed: 41, setupOptions: { startDate: toDay(2019, 12, 30) } });
  const start = game.state.run.startDate;
  const periods = [];
  runToEnd(game, NEVER_END, { onStep: (g, r) => { if (r.to > r.from) periods.push([r.from, r.to]); } });
  let cursor = start;
  for (const [from, to] of periods) {
    assert.equal(from, cursor);
    assert.equal(weekIndex(start, from), weekIndex(start, to - 1));
    assert.equal(ym(from), ym(to - 1));
    cursor = to;
  }
  assert.equal(cursor, game.state.run.endDate);
  const weeks = game.state.weeks;
  for (const w of weeks.slice(0, -1)) assert.equal(w.endDate - w.startDate, 7);
  assert.ok(weeks.some((w) => w.startDate === toDay(2020, 2, 24)), 'the week over 2020-02-29 is one week');
  const feb = game.state.ledger.months['2020-02'];
  assert.equal(feb.to - feb.from, 29);
});

test('core: 段階は番号の順に動き、生活の空き時間が同じ期間の活動に渡る', () => {
  const order = [];
  const seen = [];
  const life = area('life', (reg) => {
    reg.processor({ id: 'budget', phase: 'period', order: 10, run: (ctx) => { order.push('life10'); ctx.period.timeBudget = { availableHours: ctx.to - ctx.from }; } });
    reg.processor({ id: 'after', phase: 'period', order: 30, run: (ctx) => { order.push('life30'); seen.push(ctx.period.activityHours); } });
  });
  const activity = area('activity', (reg) => {
    reg.processor({ id: 'p', phase: 'period', order: 20, run: (ctx) => { order.push('act20'); ctx.period.activityHours = { total: ctx.period.timeBudget.availableHours }; } });
  });
  const game = makeGame({ areas: [stubPerson, activity, life] });
  game.advance();
  assert.deepEqual(order, ['life10', 'act20', 'life30']);
  assert.ok(seen[0].total > 0);
  const alone = [];
  const onlyActivity = area('activity', (reg) => reg.processor({ id: 'p', phase: 'period', order: 20, run: (ctx) => alone.push(ctx.period.timeBudget) }));
  const g2 = makeGame({ areas: [stubPerson, onlyActivity] });
  g2.advance();
  assert.deepEqual(alone, [null]);
});

test('core: 同じ暦月の重大選択は上限で翌月の初日へ延び、緊急は延びず、成り立たない選択は取り消す', () => {
  const start = toDay(2020, 3, 10);
  const shown = [];
  const life = area('life', (reg) => {
    const choice = (id, extra = {}) => reg.choice({
      id, version: 1, track: 'life', textKey: `life.${id}`, ...extra,
      eligible: extra.eligible ?? (() => true),
      build: () => ({ options: [{ id: 'a' }, { id: 'b' }] }),
      apply: () => ({}),
    });
    choice('first');
    choice('second');
    choice('urgent', { urgent: true });
    choice('gone', { eligible: () => false });
    reg.slice({
      init: (ctx) => {
        ctx.schedule.choice('first', start + 2);
        ctx.schedule.choice('second', start + 3);
        ctx.schedule.choice('urgent', start + 4);
        ctx.schedule.choice('gone', start + 5);
        return {};
      },
      validate: () => [],
    });
  });
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: start } });
  runToEnd(game, (p) => { shown.push([p.choiceId, p.date]); return 'a'; }, { finish: false });
  assert.deepEqual(shown.slice(0, 3), [['first', start + 2], ['urgent', start + 4], ['second', toDay(2020, 4, 1)]]);
  assert.ok(game.state.decisions.some((d) => d.choiceId === 'gone' && d.status === 'canceled' && d.reason === 'ineligible'));
  assert.equal(game.state.majorByMonth['2020-03'], 2);
});

test('core: 月の上限で延びた選択は、同じ定義の抽選で重ねて予定しない', () => {
  const life = area('life', (reg) => {
    for (const id of ['a', 'b']) {
      reg.eventDef({ id: `ev.${id}`, version: 1, category: 'major', track: 'life', trigger: 'monthly', visibility: 'private', textKey: `life.${id}`, weight: 1, choice: `life.${id}`, eligible: () => true });
      reg.choice({ id: `life.${id}`, version: 1, track: 'life', textKey: `life.${id}`, eligible: () => true, build: () => ({ options: [{ id: 'x' }, { id: 'y' }] }), apply: () => ({}) });
    }
  });
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: toDay(2022, 1, 1) } });
  const shown = [];
  for (let i = 0; i < 200 && shown.length < 12; i += 1) {
    if (game.status === 'CHOICE') {
      shown.push([game.state.pending.choiceId, ym(game.state.pending.date)]);
      game.choose(game.state.pending.decisionId, 'x');
    } else game.advance();
    const counts = {};
    for (const item of game.state.schedule) counts[item.defId] = (counts[item.defId] ?? 0) + 1;
    assert.ok(Object.values(counts).every((n) => n <= 1), 'at most one waiting item per choice');
  }
  const perMonth = {};
  for (const [, m] of shown) perMonth[m] = (perMonth[m] ?? 0) + 1;
  assert.ok(Object.values(perMonth).every((n) => n === 1), 'one major choice per calendar month');
});

test('AT16: 観察の上限と利用者の観察の終了は卒業を作らず、名義は活動中のまま', () => {
  const limit = makeGame({ seed: 51 });
  runToEnd(limit, NEVER_END);
  const p = limit.state.personas[0];
  assert.equal(p.status, 'active');
  assert.ok(!p.history.some((h) => h.to === 'ended'));
  assert.equal(limit.state.epilogue.kind, 'snapshot');
  assert.equal(limit.state.channels[0].closedDate, null);

  let game;
  for (let seed = 1; seed < 60; seed += 1) {
    game = makeGame({ seed });
    if (untilChoice(game)) break;
  }
  const pending = game.state.pending;
  game.endObservation();
  assert.equal(game.status, 'EPILOGUE');
  assert.equal(game.state.run.end.reason, 'observer_end');
  assert.equal(game.state.personas[0].status === 'ended', false);
  assert.equal(game.state.pending, null);
  assert.ok(game.state.decisions.some((d) => d.decisionId === pending.decisionId && d.status === 'canceled'));
  assert.equal(game.state.epilogue.kind, 'snapshot');
  assert.throws(() => game.endObservation(), (e) => e.code === 'NOT_RUNNING');
  assert.equal(game.advance().status, 'EPILOGUE');
  assert.throws(() => game.choose('x', 'y'), (e) => e.code === 'NO_PENDING_DECISION');
  game.finishEpilogue();
  assert.equal(game.status, 'RESULT');
  assert.deepEqual(game.state.opLog.map((o) => o.op), ['endObservation', 'finishEpilogue']);
});

test('AT08（一部）: 最終の活動終了・観察の終了の後に週を作らず、0で埋めない', () => {
  const ended = makeGame({ seed: 3 });
  runToEnd(ended, answerWith({ 'life.checkpoint': 'end', 'life.return': 'end', 'activity.videoToLive': 'keep' }));
  const s = ended.state;
  assert.equal(s.run.end.reason, 'final_end');
  assert.equal(s.epilogue.kind, 'afterword');
  const endDay = s.run.end.date;
  assert.ok(endDay < s.run.endDate);
  assert.equal(s.channels[0].closedDate, endDay);
  assert.equal(s.personas[0].status, 'ended');
  assert.ok(s.weeks.every((w) => w.endDate <= endDay));
  assert.equal(s.weeks.at(-1).endDate, endDay, 'the last week ends on the end day');
  assert.ok(Object.values(s.ledger.months).every((m) => m.closed));
  assert.ok(Object.keys(s.ledger.months).every((name) => name <= ym(endDay)));

  const observed = makeGame({ seed: 4 });
  for (let i = 0; i < 37; i += 1) {
    if (observed.status === 'CHOICE') observed.choose(observed.state.pending.decisionId, answerFirst(observed.state.pending));
    else observed.advance();
  }
  const day = observed.state.run.date;
  const weeksBefore = observed.state.weeks.length;
  observed.endObservation();
  const last = observed.state.weeks.at(-1);
  assert.ok(observed.state.weeks.length <= weeksBefore + 1);
  assert.ok(last.endDate <= day);
  assert.equal(observed.state.week, null);
});

test('AT15（実行中の検査）: 負の数・非数・存在しない参照・範囲外の日付を拒み、そのゲームを止める', () => {
  const cases = [
    (ctx) => ctx.metrics.add('ch1', 'newSubscribers', -1),
    (ctx) => ctx.metrics.add('ch1', 'newSubscribers', 1.5),
    (ctx) => ctx.metrics.add('ch1', 'videoViews', Number.NaN),
    (ctx) => ctx.metrics.add('ch1', 'unsubscribers', 1),
    (ctx) => ctx.metrics.add('ch9', 'videoViews', 1),
    (ctx) => ctx.release.create({ channelId: 'ch9', kind: 'video' }),
    (ctx) => ctx.release.publish('rl9999', ctx.from),
    (ctx) => { const id = ctx.release.create({ channelId: 'ch1', kind: 'video' }); ctx.release.publish(id, ctx.to + 30); },
    (ctx) => ctx.ledger.receive({ txId: ctx.ledger.txId('x', 1), kind: 'jobIncome', category: 'x', amountYen: -5 }),
    (ctx) => ctx.ledger.receive({ txId: 'life|x|1', kind: 'jobIncome', category: 'x', amountYen: 5 }),
    (ctx) => ctx.skills.add('luck', 1),
    (ctx) => ctx.events.record({ category: 'daily', track: 'v', visibility: 'public', textKey: 'activity.x', targetIds: ['bad id'] }),
    (ctx) => { ctx.state.areas.activity.bad = Number.NaN; },
  ];
  for (const [i, bad] of cases.entries()) {
    const activity = area('activity', (reg) => {
      reg.slice({ init: () => ({}), validate: () => [] });
      reg.processor({ id: 'bad', phase: 'period', order: 20, run: bad });
    });
    const game = makeGame({ areas: [stubPerson, activity] });
    assert.throws(() => game.advance(), Error, `case ${i}`);
    assert.ok(game.error, `case ${i} marks the game`);
    assert.throws(() => game.advance(), (e) => e instanceof RefusedError && e.code === 'BROKEN');
  }
});
