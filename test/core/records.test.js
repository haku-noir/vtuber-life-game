import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDay } from '../../src/core/calendar.js';
import { answerWith, makeGame } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { STUB_AREAS, stubPerson } from '../helpers/stubAreas.js';

function area(id, register) {
  return { id, version: 't1', register };
}

const START = toDay(2021, 4, 5);

test('AT22: 新規1,000・解除300の週は、棒が1,000、登録者の差が700になる', () => {
  const activity = area('activity', (reg) => {
    reg.processor({
      id: 'p',
      phase: 'period',
      order: 20,
      run: (ctx) => {
        if (ctx.weekIndex !== 1 || ctx.from !== START) return;
        ctx.metrics.add('ch1', 'newSubscribers', 1000);
        ctx.metrics.add('ch1', 'unsubscribers', 300);
      },
    });
  });
  const game = makeGame({ areas: [stubPerson, activity], setupOptions: { startDate: START } });
  while (game.state.weeks.length < 2) game.advance();
  const [w1, w2] = game.state.weeks;
  assert.equal(w1.newSubscribers, 1000);
  assert.equal(w1.unsubscribers, 300);
  assert.equal(w1.subscribersEnd - w1.subscribersStart, 700);
  assert.equal(w2.subscribersStart, 700);
  assert.equal(w1.endDate - w1.startDate, 7);
});

test('AT07: 配信しない週の同接は null、配信して視聴者0人の週は0として区別する', () => {
  const activity = area('activity', (reg) => {
    reg.processor({
      id: 'p',
      phase: 'period',
      order: 20,
      run: (ctx) => {
        if (ctx.weekIndex % 2 === 0) {
          ctx.metrics.add('ch1', 'regularStreamMinutes', 60);
          ctx.metrics.add('ch1', 'regularViewerMinutes', 0);
        }
        if (ctx.weekIndex === 5) ctx.metrics.max('ch1', 'specialPeakConcurrent', 12);
      },
    });
  });
  const game = makeGame({ areas: [stubPerson, activity], setupOptions: { startDate: START } });
  while (game.state.weeks.length < 6) game.advance();
  const weeks = game.state.weeks;
  assert.deepEqual(weeks.slice(0, 6).map((w) => w.averageConcurrent), [null, 0, null, 0, null, 0]);
  assert.equal(weeks[4].specialPeakConcurrent, 12);
  assert.equal(weeks[3].specialPeakConcurrent, null);
  const current = game.view('currentWeek');
  assert.ok(current === null || current.partial === true);
});

test('core: 名義の状態・liveMode・形式は理由付きで履歴に残り、終了で チャンネルが閉じる', () => {
  const seen = [];
  const life = area('life', (reg) => {
    reg.slice({
      init: (ctx) => {
        assert.equal(ctx.persona.setLiveMode('pn1', 'one_off', 'trial'), true);
        assert.equal(ctx.persona.setLiveMode('pn1', 'one_off', 'again'), false);
        ctx.persona.setFormat('pn1', 'mixed', 'review');
        ctx.persona.setStatus('pn1', 'hiatus', 'rest');
        assert.throws(() => ctx.persona.setStatus('pn1', 'preparing', 'x'), /cannot move/);
        assert.throws(() => ctx.persona.setLiveMode('pn1', 'sometimes', 'x'), TypeError);
        assert.throws(() => ctx.persona.setStatus('pn1', 'active', ''), /reason/);
        ctx.persona.setStatus('pn1', 'active', 'back');
        ctx.persona.setStatus('pn1', 'ended', 'final');
        assert.throws(() => ctx.persona.setStatus('pn1', 'active', 'x'), /cannot move/);
        seen.push(ctx.channel.get('ch1').closedDate);
        assert.throws(() => ctx.release.create({ channelId: 'ch1', kind: 'video' }), /closed/);
        return {};
      },
      validate: () => [],
    });
  });
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: START } });
  const p = game.state.personas[0];
  assert.deepEqual(p.history.map((h) => [h.field, h.from, h.to, h.reason]), [
    ['liveMode', 'off', 'one_off', 'trial'],
    ['format', 'video', 'mixed', 'review'],
    ['status', 'active', 'hiatus', 'rest'],
    ['status', 'hiatus', 'active', 'back'],
    ['status', 'active', 'ended', 'final'],
  ]);
  assert.deepEqual(seen, [START]);
});

test('core: 公開物は作成・公開・累計の加算ができ、未公開への加算や二度の公開を拒む', () => {
  const activity = area('activity', (reg) => {
    reg.slice({
      init: (ctx) => {
        const id = ctx.release.create({ channelId: 'ch1', kind: 'video', costYen: 0, data: { theme: 'game' } });
        assert.throws(() => ctx.release.addTotals(id, { views: 1 }), /not published/);
        ctx.release.publish(id, ctx.date);
        assert.throws(() => ctx.release.publish(id, ctx.date), /already published/);
        ctx.release.addTotals(id, { views: 10, workComments: 2, subscribersGained: 1 });
        assert.throws(() => ctx.release.addTotals(id, { views: -1 }), RangeError);
        ctx.skills.add('singing', 3.5);
        ctx.skills.add('editing', 1000);
        return { id };
      },
      validate: () => [],
    });
  });
  const game = makeGame({ areas: [stubPerson, activity], setupOptions: { startDate: START } });
  const r = game.state.releases[0];
  assert.equal(r.id, 'rl0001');
  assert.equal(r.publishDate, START);
  assert.deepEqual(r.totals, { views: 10, workComments: 2, subscribersGained: 1 });
  assert.equal(game.state.skills.current.editing, 100);
  assert.equal(game.state.skills.current.singing, game.state.skills.atDebut.singing + 3.5);
});

test('core: 定義のない出来事の記録は id を返し、読取りは track で絞り、文章を付ける', () => {
  const ids = [];
  const activity = area('activity', (reg) => {
    reg.processor({
      id: 'p',
      phase: 'period',
      order: 20,
      run: (ctx) => {
        if (ctx.from !== START) return;
        ids.push(ctx.events.record({ category: 'milestone', track: 'v', visibility: 'public', textKey: 'activity.debut', args: { n: 1 }, targetIds: ['rl0001'], date: ctx.from + 1 }));
        assert.throws(() => ctx.events.record({ category: 'major', track: 'v', visibility: 'public', textKey: 'activity.x' }), /category/);
        assert.throws(() => ctx.events.record({ category: 'daily', track: 'v', visibility: 'public', textKey: 'life.x' }), /textKey/);
      },
    });
    reg.text({ prefix: 'activity.', render: (key, args) => `デビュー${args.n}` });
  });
  const life = area('life', (reg) => {
    reg.processor({ id: 'q', phase: 'period', order: 30, run: (ctx) => { if (ctx.from === START) ids.push(ctx.events.record({ category: 'daily', track: 'life', visibility: 'private', textKey: 'life.work' })); } });
  });
  const game = makeGame({ areas: [stubPerson, activity, life], setupOptions: { startDate: START } });
  game.advance();
  assert.deepEqual(ids, ['ev000001', 'ev000002']);
  const v = game.view('events', { track: 'v' });
  assert.deepEqual(v.map((e) => [e.id, e.text, e.day, e.releaseId]), [['ev000001', 'デビュー1', START + 1, null]], 'rl0001 is not a release here, so no release id');
  const lifeEvents = game.view('events', { track: 'life' });
  assert.deepEqual(lifeEvents.map((e) => [e.id, e.text]), [['ev000002', 'life.work']], 'no renderer: the key is shown');
  assert.ok(Object.isFrozen(v[0]));
});

test('core: 月ごとの抽選は確率と一度限り・再発間隔・競合グループを守り、境界の出来事は条件で起こる', () => {
  const life = area('life', (reg) => {
    const base = { version: 1, category: 'daily', track: 'life', trigger: 'monthly', visibility: 'private', eligible: () => true, apply: () => ({}) };
    reg.eventDef({ ...base, id: 'always', textKey: 'life.always', weight: 1 });
    reg.eventDef({ ...base, id: 'never', textKey: 'life.never', weight: 0 });
    reg.eventDef({ ...base, id: 'once', textKey: 'life.once', weight: 1, once: true });
    reg.eventDef({ ...base, id: 'cool', textKey: 'life.cool', weight: 1, cooldownMonths: 3 });
    reg.eventDef({ ...base, id: 'g1', textKey: 'life.g1', weight: 1, group: 'g', priority: 1 });
    reg.eventDef({ ...base, id: 'g2', textKey: 'life.g2', weight: 1, group: 'g', priority: 2 });
    reg.eventDef({ ...base, id: 'param', textKey: 'life.param', weight: 'events.none' });
    reg.eventDef({ ...base, id: 'edge', textKey: 'life.edge', trigger: 'boundary', once: true, eligible: (ctx) => ctx.date >= START + 40 });
  });
  const files = loadParamFiles();
  files.life.entries['events.none'] = { value: 0, from: 'test', class: 'ゲーム設定', provisional: false };
  const game = makeGame({ areas: [stubPerson, life], setupOptions: { startDate: START }, params: files });
  while (game.state.run.date < START + 200) game.advance();
  const count = (id) => game.state.events.filter((e) => e.defId === id).length;
  const months = Object.keys(game.state.ledger.months).length;
  assert.equal(count('always'), months);
  assert.equal(count('never'), 0);
  assert.equal(count('once'), 1);
  assert.equal(count('cool'), Math.ceil(months / 3), 'cooldown of 3 months: Apr, Jul, Oct');
  assert.equal(count('g1'), 0);
  assert.equal(count('g2'), months);
  assert.equal(count('param'), 0);
  assert.equal(count('edge'), 1);
  const edge = game.state.events.find((e) => e.defId === 'edge');
  assert.ok(edge.date >= START + 40);
  for (const e of game.state.events) assert.ok(e.date >= START && e.date < game.state.run.date);
});

test('core: 画面用の読取りは確定した値の写しを凍結して返し、呼んでも状態を変えない', () => {
  const game = makeGame({ seed: 8, areas: STUB_AREAS });
  const answer = answerWith({ 'life.checkpoint': 'continue', 'activity.videoToLive': 'keep', 'life.return': 'back' });
  let pendingView = null;
  for (let i = 0; i < 400 && game.status !== 'EPILOGUE'; i += 1) {
    if (game.status === 'CHOICE') {
      pendingView = pendingView ?? game.view('pending');
      game.choose(game.state.pending.decisionId, answer(game.state.pending));
    } else game.advance();
    if (i === 33) break;
  }
  const before = stateHash(game.state);
  const names = game.views();
  for (const name of ['header', 'weeks', 'currentWeek', 'events', 'skills', 'money', 'ledger', 'pending', 'epilogue', 'summary', 'meta', 'activity.works']) {
    assert.ok(names.includes(name), name);
  }
  const header = game.view('header');
  assert.equal(header.persona.label, 'VT-01');
  assert.match(header.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(header.age >= 18);
  const weeks = game.view('weeks').rows;
  assert.equal(weeks.length, game.state.weeks.length);
  assert.ok(Object.isFrozen(weeks) && Object.isFrozen(weeks[0]));
  assert.throws(() => { weeks[0].newSubscribers = 1; }, TypeError);
  const money = game.view('money');
  assert.equal(money.cash, game.state.ledger.cash);
  const works = game.view('activity.works');
  assert.ok(works.pick >= 0 && works.pick < 1);
  assert.equal(game.view('activity.works').pick, works.pick, 'the display rng is keyed, not consumed');
  if (pendingView) {
    assert.ok(pendingView.options.length >= 2);
    assert.match(pendingView.title, /^(活動|生活):/);
  }
  assert.throws(() => game.view('nothing'), /no such view/);
  assert.equal(stateHash(game.state), before);
});

test('core: 仮の領域の一生（180暦月）は画面なしで2秒以内に終わる', () => {
  const t0 = performance.now();
  const game = makeGame({ seed: 77 });
  const answer = answerWith({ 'life.checkpoint': 'continue', 'life.return': 'back', 'activity.videoToLive': 'regular' });
  for (let i = 0; i < 5000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  const ms = performance.now() - t0;
  assert.equal(game.state.run.end.reason, 'period_limit');
  assert.ok(ms < 2000, `${ms} ms`);
});
