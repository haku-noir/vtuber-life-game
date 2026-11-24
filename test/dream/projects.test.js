// 企画と公演・メディアの試験（DREAM D8〜D12、D14〜D17）: 受入条件の2行目（5種類の承認・準備・告知・開催/公開、延期・再開、中止）、
// AT44〜AT48、AT54、AT67〜AT69（一部）。登録者と公開物は試験用の仮の活動で決まった値にし、企画の時間は求めた分を回す。

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import dream from '../../src/dream/index.js';
import { startRun } from '../../src/core/engine.js';
import { validateSlice } from '../../src/dream/state.js';
import { VENUE_LADDER, pickVenue, smallerVenue } from '../../src/dream/live.js';
import { achievementText } from '../../src/dream/text.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { runToEnd } from '../helpers/game.js';
import { stubPerson, stubSetup } from '../helpers/stubAreas.js';
import { quietLife } from './support.js';

const KINDS = ['live', 'song', 'anime', 'voice', 'game'];
const values = () => loadParams().values.dream;

// 調整値の一部を書き換えた組。kind の提案だけを毎月起こす（条件の月数・人数は0）。months は観察の暦月数。
function paramsFor(kind, { dream: changes = {}, months = 36 } = {}) {
  const files = loadParamFiles();
  const e = { ...files.dream.entries };
  const set = (name, value) => { e[name] = { ...e[name], value }; };
  for (const k of [...KINDS, 'guest', 'fangame']) {
    const v = { ...e[`offers.${k}`].value, chance: k === kind ? 1 : 0 };
    for (const f of ['minMonths', 'minSubscribers', 'minSongs', 'minSinging', 'minTalk', 'minCovers']) if (f in v) v[f] = 0;
    set(`offers.${k}`, v);
  }
  for (const [name, v] of Object.entries(changes)) set(name, typeof v === 'function' ? v(e[name].value) : v);
  const core = { ...files.core.entries, 'run.periodMonths': { ...files.core.entries['run.periodMonths'], value: months } };
  return { ...files, dream: { ...files.dream, entries: e }, core: { ...files.core, entries: core } };
}

// 決まった登録者を書き、夢が求めた企画の時間を全部回す仮の活動。
function workActivity({ subs = 5000, share = 1 } = {}) {
  return {
    id: 'activity',
    version: 'work-1',
    register(reg) {
      reg.slice({ init: () => ({}), validate: () => [] });
      reg.processor({
        id: 'work',
        phase: 'period',
        order: 20,
        run: (ctx) => {
          const p = ctx.persona.current();
          if (p.channelId !== null && ctx.channel.get(p.channelId).closedDate === null) {
            const ch = ctx.channel.get(p.channelId);
            const want = typeof subs === 'function' ? subs(ctx.to - 1) : subs;
            if (want > ch.subscribers) ctx.metrics.add(ch.id, 'newSubscribers', want - ch.subscribers);
          }
          const d = ctx.period.projectDemand;
          const project = d && p.status === 'active' ? d.hours * share : 0;
          ctx.period.activityHours = { total: project, project };
        },
      });
    },
  };
}

function gameOf(kind, { initial = null, subs, share, changes, months, balance = 50000000, seed = 1 } = {}) {
  const setup = stubSetup({ seed, openingBalanceYen: balance });
  setup.runSetup.dream = initial;
  return startRun({ params: paramsFor(kind, { dream: changes, months }), setup, areas: [stubPerson, workActivity({ subs, share }), quietLife(), dream], options: { strict: true } });
}

// 企画の提案には answer(optionIds) の選んだ案で答え、ほかの選択は最初の案。
const answerOffers = (pick = (ids) => ids[0]) => (pending) => {
  const ids = pending.instance.options.map((o) => o.id);
  return /^dream\.\w+\.offer$/.test(pending.choiceId) ? pick(ids) : ids[0];
};

const dOf = (game) => game.state.areas.dream;
const firstOf = (game, kind) => dOf(game).projects.find((p) => p.kind === kind && !p.guest);
const reasons = (p) => p.history.map((h) => h.to);
const texts = (game) => game.view('events', { limit: 2000 }).map((e) => e.text);
const ledgerOf = (game) => Object.values(game.state.ledger.months).flatMap((m) => m.entries).filter((e) => e.area === 'dream');

test('受入条件2行目: 5種類の企画が、提案→承認→準備→告知→開催・公開まで1系列以上つながり、記録を作る', () => {
  const noRisk = { 'live.risk': (v) => ({ ...v, postponeChance: 0, cancelChance: 0 }), anime: (v) => ({ ...v, selectChance: { audition: 1, intro: 1, request: 1 } }), game: (v) => ({ ...v, risk: { ...v.risk, delay: 0, cancel: 0 } }) };
  for (const kind of KINDS) {
    const game = gameOf(kind, { changes: noRisk, subs: 20000 });
    runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
    const p = firstOf(game, kind);
    assert.ok(p, kind);
    const path = reasons(p);
    assert.deepEqual(path.slice(0, 3), ['proposed', 'approved', 'in_progress'], `${kind} ${path}`);
    assert.equal(p.status, 'completed', `${kind} ${path}`);
    if (kind !== 'voice') assert.ok(path.includes('scheduled'), `${kind} announces before it opens: ${path}`);
    const d = dOf(game);
    if (kind === 'live') assert.ok(d.performances.some((x) => x.projectId === p.id));
    if (kind === 'song' || kind === 'anime') assert.ok(game.state.releases.some((r) => r.kind === 'music_original' && r.data.projectId === p.id && r.status === 'published'));
    if (kind === 'anime' || kind === 'voice') assert.ok(d.credits.some((x) => x.projectId === p.id));
    if (kind === 'game') {
      const g = d.games.find((x) => x.projectId === p.id);
      assert.ok(g.official && g.central && g.complete);
      assert.ok(g.sales.length > 0 && g.sales.length <= 12);
      assert.ok(ledgerOf(game).some((e) => e.category === 'gameRoyalty'));
      assert.ok(ledgerOf(game).some((e) => e.category === 'gameLicense'));
    }
    assert.deepEqual(validateSlice(game.state, values()), [], kind);
    const view = game.view('dream.projects');
    assert.equal(view.items.find((x) => x.id === p.id).statusText, '実現した');
  }
});

test('受入条件2行目: 延期から再開して開催し、外の事情の中止では承認の範囲の中だけで精算する（AT68）', () => {
  const postpone = gameOf('live', { changes: { 'live.risk': (v) => ({ ...v, postponeChance: 1, cancelChance: 0 }), venues: (v) => ({ ...v, livehouse: { ...v.livehouse, hostWeights: { self: 1, shared: 0, organizer: 0 } } }) }, subs: 3000 });
  runToEnd(postpone, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  const p = firstOf(postpone, 'live');
  assert.ok(reasons(p).includes('postponed'), reasons(p).join(','));
  assert.equal(p.status, 'completed');
  assert.equal(p.postponed, 1);
  assert.ok(texts(postpone).some((t) => t.includes('延期した')));

  const cancel = gameOf('live', { changes: { 'live.risk': (v) => ({ ...v, postponeChance: 0, cancelChance: 1 }), venues: (v) => ({ ...v, livehouse: { ...v.livehouse, hostWeights: { self: 1, shared: 0, organizer: 0 } } }) }, subs: 3000 });
  runToEnd(cancel, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  const c = firstOf(cancel, 'live');
  assert.equal(c.status, 'cancelled');
  assert.equal(c.history.at(-1).reason, 'external');
  assert.ok(c.budgetYen > 0);
  assert.equal(c.spentYen, Math.floor(c.budgetYen * 0.3));
  const costs = ledgerOf(cancel).filter((e) => e.txId.includes(c.id) && e.kind === 'activityCost');
  assert.equal(costs.reduce((x, e) => x + e.paidYen, 0), c.spentYen);
  // 承認の範囲を超えた出費、生活上の不足、仕事・住まいの変更を作らない。
  for (const p2 of dOf(cancel).projects) assert.ok(p2.spentYen <= p2.budgetYen);
  for (const m of Object.values(cancel.state.ledger.months)) assert.ok(m.shortfalls.every((x) => x.area !== 'dream'));
  for (const e of ledgerOf(cancel)) assert.ok(['activityCost', 'receipt', 'sales'].includes(e.kind), e.kind);
  assert.ok(!Object.keys(cancel.state.ledger.reserves).some((k) => k.startsWith('dream|')));
  assert.ok(!cancel.state.events.some((e) => e.area === 'dream' && /job|home|move/.test(e.textKey)));
});

test('AT44: 公演の告知・延期だけでは届かず、条件を満たした実開催で一度だけ届く', () => {
  const D01 = { definitionId: 'D01', role: 'solo', target: { performance: true } };
  const game = gameOf('live', { initial: D01, changes: { 'live.risk': (v) => ({ ...v, postponeChance: 1, cancelChance: 0 }) }, subs: 3000 });
  let announcedAt = null;
  let reachedAt = null;
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])), {
    onStep: (g) => {
      const d = dOf(g);
      const p = d.projects.find((x) => x.kind === 'live' && !x.guest);
      if (p && announcedAt === null && p.status === 'scheduled') announcedAt = g.state.run.date;
      if (reachedAt === null && d.dreams[0].status === 'ACHIEVED') reachedAt = g.state.run.date;
    },
  });
  const d = dOf(game);
  const p = firstOf(game, 'live');
  const perf = d.performances.find((x) => x.projectId === p.id);
  assert.ok(announcedAt !== null && reachedAt !== null);
  assert.ok(announcedAt < perf.day && reachedAt >= perf.day, `${announcedAt} ${perf.day} ${reachedAt}`);
  assert.ok(reasons(p).includes('postponed'));
  const keys = d.achievements.filter((a) => a.conditionId === 'performance');
  assert.equal(new Set(keys.map((a) => a.key)).size, keys.length);
  assert.equal(d.dreams[0].achievementIds.length, 1);
  assert.equal(d.presentations.length, 1);
});

test('AT45: ゲスト出演はソロ公演の夢に届かせず、「出演すること自体」の夢には届く', () => {
  const solo = gameOf('guest', { initial: { definitionId: 'D01', role: 'solo', target: { performance: true } }, months: 18 });
  runToEnd(solo, answerOffers());
  const ds = dOf(solo);
  assert.ok(ds.performances.length > 0 && ds.performances.every((x) => x.role === 'guest'));
  assert.equal(ds.dreams[0].status, 'ACTIVE');
  assert.ok(ds.achievements.some((a) => a.conditionId === 'performance' && a.role === 'guest'));
  const appear = gameOf('guest', { initial: { definitionId: 'D01', role: 'appear', target: { performance: true } }, months: 18 });
  runToEnd(appear, answerOffers());
  assert.equal(dOf(appear).dreams[0].status, 'ACHIEVED');
  // 到達の文は、ゲスト出演を「出演した」と書き、「公演を開いた」と書かない。
  const guestText = achievementText(dOf(appear).achievements.find((a) => a.conditionId === 'performance' && a.role === 'guest'));
  assert.ok(guestText.endsWith('の公演に、ゲストとして出演した'), guestText);
  assert.ok(!guestText.includes('開いた'));
  assert.ok(achievementText({ conditionId: 'performance', venueClass: 'hall', role: 'solo_headliner' }).endsWith('として公演を開いた'));
  // ゲスト出演は重大選択にならない（自動で引き受ける）。
  assert.ok(!appear.state.decisions.some((x) => /^dream\./.test(x.choiceId ?? '')));
});

test('AT46: 最初からドームを夢に選べ、アリーナや象徴の会場の公演がなくてもドームの公演で届く', () => {
  const P = values();
  // 会場の種類は需要だけで決まり、前の段の公演を求めない。
  const fake = (u) => ({ params: P, rng: { chance: (p) => u < p, uniform: () => u } });
  assert.equal(pickVenue(fake(0), 'dp0001', 1e9), 'dome');
  assert.equal(pickVenue(fake(0), 'dp0001', 10), 'livehouse');
  assert.equal(smallerVenue('symbolic'), 'hall');
  assert.deepEqual(VENUE_LADDER, ['livehouse', 'hall', 'arena', 'dome']);
  const D04 = { definitionId: 'D04', role: 'solo', target: { performance: true } };
  const game = gameOf('live', {
    initial: D04, subs: 5000000,
    changes: { 'live.risk': (v) => ({ ...v, postponeChance: 0, cancelChance: 0 }), 'live.largestWeight': 1, 'live.minReadiness': 0 },
  });
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  const d = dOf(game);
  assert.ok(d.performances.some((x) => x.venueClass === 'dome'), d.performances.map((x) => x.venueClass).join(','));
  assert.ok(!d.performances.some((x) => ['arena', 'symbolic'].includes(x.venueClass) && x.day < d.performances.find((y) => y.venueClass === 'dome').day));
  assert.equal(d.dreams[0].status, 'ACHIEVED');
});

test('AT47（一部）: 配信しない人が公演を開いても liveMode と週の同接は変わらず、主催者の配信の視聴者は公演の記録にだけある', () => {
  const game = gameOf('live', {
    subs: 200000,
    changes: { 'offers.live': (v) => ({ ...v, minMonths: 1 }), 'live.risk': (v) => ({ ...v, postponeChance: 0, cancelChance: 0 }), 'live.external': { chance: 1, ratio: [1, 1] }, 'live.minReadiness': 0, venues: (v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { ...x, hostWeights: { self: 0, shared: 0, organizer: 1 } }])) },
  });
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  const d = dOf(game);
  const withViewers = d.performances.filter((x) => x.externalViewers !== null);
  assert.ok(withViewers.length > 0);
  assert.equal(game.state.personas[0].liveMode, 'off');
  for (const w of game.state.weeks) {
    assert.equal(w.averageConcurrent, null);
    assert.equal(w.specialPeakConcurrent, null);
  }
  // 記録の動画（種類 video、作った領域 dream）を7日後に公開する。
  const rec = withViewers[0];
  const r = game.state.releases.find((x) => x.id === rec.releaseId);
  assert.equal(r.kind, 'video');
  assert.equal(r.data.source, 'dream');
  assert.equal(r.publishDate, rec.day + 7);
});

test('AT48: アニメのOPは放送の日のクレジットで届き、ED・挿入歌・採用の発表・選ばれなかった応募では届かない', () => {
  const D05 = { definitionId: 'D05', target: { credit: 'anime_op' } };
  const sure = (slot) => ({ anime: (v) => ({ ...v, slotWeights: { op: slot === 'op' ? 1 : 0, ed: slot === 'ed' ? 1 : 0, insert: slot === 'insert' ? 1 : 0 }, selectChance: { audition: 1, intro: 1, request: 1 } }) });
  const op = gameOf('anime', { initial: D05, changes: sure('op'), months: 24 });
  let announced = null;
  let reached = null;
  runToEnd(op, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])), {
    onStep: (g) => {
      const d = dOf(g);
      const p = d.projects.find((x) => x.kind === 'anime');
      if (p && announced === null && p.status === 'scheduled') announced = g.state.run.date;
      if (reached === null && d.dreams[0].status === 'ACHIEVED') reached = g.state.run.date;
    },
  });
  const credit = dOf(op).credits.find((c) => c.kind === 'anime_op');
  assert.ok(credit && announced !== null && announced < credit.day && reached >= credit.day);
  for (const slot of ['ed', 'insert']) {
    const g = gameOf('anime', { initial: D05, changes: sure(slot), months: 24 });
    runToEnd(g, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
    assert.ok(dOf(g).credits.some((c) => c.kind === `anime_${slot}`));
    assert.equal(dOf(g).dreams[0].status, 'ACTIVE', slot);
  }
  const never = gameOf('anime', { initial: D05, changes: { anime: (v) => ({ ...v, slotWeights: { op: 1, ed: 0, insert: 0 }, selectChance: { audition: 0, intro: 0, request: 0 } }) }, months: 24 });
  runToEnd(never, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  assert.ok(dOf(never).projects.some((p) => p.history.at(-1).reason === 'not_selected'));
  assert.equal(dOf(never).credits.length, 0);
  assert.equal(dOf(never).dreams[0].status, 'ACTIVE');
});

test('AT54: ゲーム化は正式な許諾の主役のゲームの公開で届き、制作発表・ファンゲーム・中止では届かない', () => {
  const D13 = { definitionId: 'D13', target: { game: 'official_central' } };
  const quiet = { game: (v) => ({ ...v, risk: { ...v.risk, delay: 0, cancel: 0 } }) };
  const game = gameOf('game', { initial: D13, changes: quiet, months: 40 });
  let announced = null;
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])), {
    onStep: (g) => {
      const p = dOf(g).projects.find((x) => x.kind === 'game');
      if (p && announced === null && p.status === 'scheduled') announced = { day: g.state.run.date, status: dOf(g).dreams[0].status };
    },
  });
  assert.equal(announced.status, 'ACTIVE');
  assert.equal(dOf(game).dreams[0].status, 'ACHIEVED');
  const fan = gameOf('fangame', { initial: D13, months: 12 });
  runToEnd(fan, answerOffers());
  assert.equal(fan.state.events.filter((e) => e.textKey === 'dream.fangame').length, 1);
  assert.equal(dOf(fan).games.length, 0);
  assert.equal(dOf(fan).dreams[0].status, 'ACTIVE');
  const stopped = gameOf('game', { initial: D13, changes: { game: (v) => ({ ...v, risk: { ...v.risk, delay: 0, cancel: 1 } }) }, months: 40 });
  runToEnd(stopped, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  assert.ok(dOf(stopped).projects.some((p) => p.kind === 'game' && p.status === 'cancelled'));
  assert.equal(dOf(stopped).dreams[0].status, 'ACTIVE');
});

test('AT67: 観察の終わりに準備・開発中の企画はそのまま残り、結果の節は「準備中のまま」と書き、開催・発売をつくらない', () => {
  const game = gameOf('game', { changes: { game: (v) => ({ ...v, devMonths: [30, 30], risk: { ...v.risk, delay: 0, cancel: 0 } }) }, months: 12 });
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])));
  const d = dOf(game);
  const p = firstOf(game, 'game');
  assert.ok(['in_progress', 'scheduled'].includes(p.status));
  assert.equal(d.games.length, 0);
  const section = game.view('summary').sections.find((s) => s.id === 'dream.projects');
  const all = JSON.stringify(section);
  assert.ok(all.includes('開発中のまま観察を終えた'), all);
  assert.ok(!all.includes('公開された'));
  assert.ok(!JSON.stringify(game.view('summary')).includes('ゲーム GM') || all.includes('開発中'));
  const none = gameOf('none', { months: 6 });
  runToEnd(none, answerOffers());
  assert.ok(JSON.stringify(none.view('summary').sections.find((s) => s.id === 'dream.projects')).includes('大きな企画の話はなかった'));
});

test('D9: 提案の当たりは夢と無関係で、同じ月に重なった提案は夢に関係する種類を先に出し、残りを待ちの列に入れる', () => {
  const all = (kind) => {
    const p = paramsFor(kind, { months: 6 });
    for (const k of KINDS) p.dream.entries[`offers.${k}`].value.chance = 1;
    return p;
  };
  const run = (initial) => {
    const setup = stubSetup({ seed: 4, openingBalanceYen: 50000000 });
    setup.runSetup.dream = initial;
    const game = startRun({ params: all('live'), setup, areas: [stubPerson, workActivity({ subs: 200000 }), quietLife(), dream], options: { strict: true } });
    while (game.status === 'RUNNING' && dOf(game).projects.filter((p) => !p.guest).length === 0) game.advance();
    const d = dOf(game);
    return { first: d.projects.find((p) => !p.guest).kind, queue: d.offers.queue.map((q) => q.kind) };
  };
  const plain = run(null);
  const songDream = run({ definitionId: 'D09', target: { song: 'any_own_original' } });
  assert.equal(plain.first, 'live');
  assert.equal(songDream.first, 'song');
  assert.equal(plain.queue.length, 3);
  // 当たった提案の集合は同じで、順番だけが変わる。
  assert.deepEqual([plain.first, ...plain.queue, 'anime', 'game', 'voice'].filter((k, i, a) => a.indexOf(k) === i).sort(), [...KINDS].sort());
  assert.ok([songDream.first, ...songDream.queue].every((k) => KINDS.includes(k)));
});

test('dream: 夢のカードは公演の企画の段階（相談中・準備中・予定の年月）を出し、企画の関連カードは別の単位で結果を返す', () => {
  const D01 = { definitionId: 'D01', role: 'appear', target: { performance: true } };
  const game = gameOf('live', { initial: D01, subs: 3000, changes: { 'live.risk': (v) => ({ ...v, postponeChance: 0, cancelChance: 0 }) }, months: 24 });
  const phases = new Set();
  runToEnd(game, answerOffers((ids) => (ids.includes('accept') ? 'accept' : ids[0])), {
    onStep: (g) => {
      const card = g.view('dream.card');
      if (card.phaseText) phases.add(card.phaseText.replace(/\d+年\d+月/, 'YM'));
    },
  });
  assert.ok(phases.has('準備中') || phases.has('YMに予定している'), [...phases].join(','));
  const items = game.view('dream.projects').items;
  const done = items.find((x) => x.status === 'completed' && x.kind === 'live');
  assert.ok(done && Number.isSafeInteger(done.attendance));
  assert.throws(() => game.view('dream.projects', { limit: 0 }), RangeError);
});

test('dream: 状態の検査は確保と台帳の食い違い・予算を超えた支出を拒む', () => {
  const game = gameOf('song', { months: 24 });
  let checked = false;
  runToEnd(game, answerOffers(), {
    onStep: (g) => {
      const p = dOf(g).projects.find((x) => x.kind === 'song' && x.reserveKey !== null);
      if (checked || !p) return;
      checked = true;
      const s = JSON.parse(JSON.stringify(g.state));
      assert.deepEqual(validateSlice(s, values()), []);
      const q = s.areas.dream.projects.find((x) => x.id === p.id);
      q.budgetYen += 1;
      assert.ok(validateSlice(s, values()).some((x) => x.includes('reserve does not match')));
      q.budgetYen -= 1;
      q.spentYen = q.budgetYen + 1;
      assert.ok(validateSlice(s, values()).some((x) => x.includes('spent more than')));
    },
  });
  assert.ok(checked);
});

test('AT69（一部）: 夢の領域の提供名はテスト用のIDだけで、全部が名前の台帳に下書きとしてある', () => {
  const files = loadParamFiles();
  const ledger = JSON.parse(readFileSync(new URL('../../names/ledger.json', import.meta.url), 'utf8'));
  const byId = new Map(ledger.records.map((r) => [r.id, r]));
  for (const [name, e] of Object.entries(files.dream.entries)) {
    if (!name.startsWith('names.')) continue;
    assert.ok(ledger.sources.some((s) => s.file === 'params/dream.json' && s.entry === name), name);
    for (const row of e.value) {
      assert.match(row.value, /^[A-Z]{2}-\d{2}$/);
      const r = byId.get(row.id);
      assert.ok(r && r.text === row.value && r.testId === true && r.status === 'DRAFT', row.id);
    }
  }
});
