// 録音の音声作品と公開物の取り込み、企画の時間（DREAM D10、D13）: AT62〜AT65、AT47（一部）、販売本数、形式の見直しの行き先。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { makeGame } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stubPerson } from '../helpers/stubAreas.js';
import activity from '../../src/activity/index.js';
import { SKILL_AXES } from '../../src/activity/common.js';
import { qualityOf } from '../../src/activity/production.js';
import { expectedChat } from '../../src/activity/streams.js';
import { validateSlice } from '../../src/activity/state.js';
import { activityEntries, activityGame, activitySetup, answerBy, choicesWith, paramsWith, testLife } from './support.js';

const audioParams = (months = 48, extra = {}) => paramsWith({ ...choicesWith(), ...extra }, { months });

function audioLife(seed = 3, months = 48, extra = {}) {
  const game = activityGame({ setup: { seed, format: 'audio' }, params: audioParams(months, extra) });
  runToEnd(game, answerBy({}));
  return game;
}

const lives = new Map();
function cachedLife(seed) {
  if (!lives.has(seed)) lives.set(seed, audioLife(seed));
  return lives.get(seed);
}

test('AT62: 録音ASMRだけの人生が結果まで進み、同接は null のまま、反応は作品コメントとして出る', () => {
  const game = cachedLife(3);
  const s = game.state;
  assert.equal(s.run.status, 'RESULT');
  const persona = s.personas[0];
  assert.equal(persona.format, 'audio');
  assert.equal(persona.liveMode, 'off');
  const a = s.areas.activity;
  assert.equal(a.streams.count, 0);
  assert.ok(s.weeks.length > 100);
  for (const w of s.weeks) {
    assert.equal(w.averageConcurrent, null);
    assert.equal(w.specialPeakConcurrent, null);
    assert.equal(w.liveChatCount, 0);
  }
  assert.ok(s.weeks.reduce((x, w) => x + w.workCommentCount, 0) > 0);
  // 最初の5件は asmr で、作る種類は音声作品だけ。
  const kinds = a.works.map((w) => w.kind);
  assert.deepEqual(kinds.slice(0, 5), ['asmr', 'asmr', 'asmr', 'asmr', 'asmr']);
  assert.ok(kinds.every((k) => ['asmr', 'voice_product', 'voice_trial'].includes(k)), kinds.join(','));
  // 作品コメントの読取りは ASMR の候補から出る。
  const top = a.works.filter((w) => w.kind === 'asmr').sort((x, y) => y.vx - x.vx)[0];
  const c = game.view('activity.comments', { target: 'release', id: top.id });
  assert.equal(c.label, '作品コメント');
  assert.ok(c.total > 0 && c.shown.length > 0);
  assert.equal(game.view('activity.streams').note, '配信なし');
  // 録り直しは最初の3件の asmr の制作の中だけで、中の人の非公開の出来事。
  const retakes = s.events.filter((e) => e.textKey === 'activity.asmr.retake');
  const third = a.works.filter((w) => w.kind === 'asmr')[2];
  for (const e of retakes) {
    assert.equal(e.track, 'life');
    assert.equal(e.visibility, 'private');
    assert.ok(e.date <= third.pub);
  }
  assert.ok(retakes.length <= 3);
});

test('AT63: ASMRの再生・試聴の再生・有料の音声作品の販売本数を別の値で持ち、販売は月末に売上と受取に記入する', () => {
  const game = cachedLife(3);
  const s = game.state;
  const a = s.areas.activity;
  const products = a.works.filter((w) => w.kind === 'voice_product');
  const trials = a.works.filter((w) => w.kind === 'voice_trial');
  assert.ok(products.length >= 2, `products ${products.length}`);
  assert.equal(trials.length, products.length);
  const releases = new Map(s.releases.map((r) => [r.id, r]));
  for (const p of products) {
    const t = trials.find((x) => releases.get(x.id).data.productId === p.id);
    assert.ok(t, p.id);
    assert.equal(t.pub, p.pub);
    assert.equal(t.q, p.q);
    assert.equal(t.eventId, p.eventId);
    assert.equal(releases.get(p.id).totals.views, 0);
    assert.equal(p.vx, 0);
    assert.ok(t.vx > 0);
  }
  const sold = products.reduce((x, p) => x + p.sale.sold, 0);
  assert.ok(sold > 0);
  // 作品カード: 販売本数は有料の音声作品だけ（ほかは null）、再生は試聴とASMRにだけある。
  const cards = game.view('activity.works', { limit: 50 }).items;
  for (const card of cards) {
    if (card.kind === 'voice_product') assert.ok(card.sold >= 0 && card.views === 0);
    else assert.equal(card.sold, null);
  }
  // 月末の記入: 販売の売上（現金でない記録）と、その sales.receiptShare の本人受取。
  const entries = activityEntries(s);
  const voiceSales = entries.filter((e) => e.kind === 'sales' && e.category === 'voice');
  assert.ok(voiceSales.length > 0);
  for (const e of voiceSales) {
    const r = entries.find((x) => x.kind === 'receipt' && x.category === 'voice' && x.ym === e.ym);
    assert.equal(r.amountYen, Math.floor(e.amountYen * 0.6));
    assert.equal(e.amountYen % 1100, 0);
  }
  assert.ok(voiceSales.reduce((x, e) => x + e.amountYen, 0) <= sold * 1100);
  // 最初に売れた節目は1回だけで、公開の出来事に発言の印がある。
  const first = s.events.filter((e) => e.textKey === 'activity.sales.first');
  assert.equal(first.length, 1);
  assert.equal(first[0].visibility, 'public');
  assert.ok(Number.isSafeInteger(first[0].lineNo));
  // 結果の節に販売本数の行がある。
  const sec = game.view('summary').sections.find((x) => x.id === 'activity');
  const row = sec.blocks[0].items.find((i) => i.label === '有料の音声作品の販売（本）');
  assert.equal(row.value, sold);
});

test('AT64: ASMRの配信の参加率は低く、同じ形式・時間なら期待コメント数は同接に比例して増える', () => {
  const P = loadParamFiles();
  const values = {};
  for (const [name, e] of Object.entries(P.activity.entries)) {
    const parts = name.split('.');
    let node = values;
    for (let i = 0; i < parts.length - 1; i += 1) node = node[parts[i]] ??= {};
    node[parts[parts.length - 1]] = e.value;
  }
  const base = expectedChat(values, 10, 120, 'audio');
  assert.ok(base > 0);
  for (const c of [20, 50, 400]) assert.ok(Math.abs(expectedChat(values, c, 120, 'audio') / base - c / 10) < 1e-9);
  assert.ok(Math.abs(expectedChat(values, 10, 120, 'audio') / expectedChat(values, 10, 120, 'video') - 0.1 / 0.3) < 1e-9);
  assert.equal(expectedChat(values, 10, 120), expectedChat(values, 10, 120, 'stream'));
});

test('AT65: 8軸の能力のままで、ASMRと音声作品を歌唱だけで評価しない', () => {
  const P = loadParamFiles();
  const kinds = P.activity.entries;
  for (const kind of ['asmr', 'voice_product', 'voice_trial']) {
    const w = kinds[`kinds.${kind}`].value.abilityWeights;
    assert.deepEqual(Object.keys(w), SKILL_AXES);
    assert.ok(w.singing < 0.5, kind);
    assert.ok(Math.abs(Object.values(w).reduce((x, y) => x + y, 0) - 1) < 1e-9, kind);
  }
  const params = { kinds: { asmr: kinds['kinds.asmr'].value }, discovery: { qualityFloor: kinds['discovery.qualityFloor'].value }, ability: { max: 100 } };
  const ctxOf = (skills) => ({ params, skills: { get: () => skills } });
  const singer = Object.fromEntries(SKILL_AXES.map((x) => [x, x === 'singing' ? 100 : 0]));
  const talker = Object.fromEntries(SKILL_AXES.map((x) => [x, ['talk', 'editing', 'planning'].includes(x) ? 100 : 0]));
  assert.equal(qualityOf(ctxOf(singer), 'asmr'), params.discovery.qualityFloor);
  assert.ok(qualityOf(ctxOf(talker), 'asmr') > 0.9);
  const game = cachedLife(3);
  assert.deepEqual(Object.keys(game.state.skills.current), SKILL_AXES);
  assert.ok(!JSON.stringify(game.state).includes('mbti'));
});

// 他の領域が公開した公開物と企画の時間の求めを書く仮の夢の領域（期間の進行の番号15）。
function releaseArea({ songDay, videoDay, demand = null } = {}) {
  return {
    id: 'dream',
    version: 'test-1',
    register(reg) {
      reg.slice({ init: () => ({ done: [] }), validate: () => [] });
      reg.processor({
        id: 'publish',
        phase: 'period',
        order: 15,
        run: (ctx) => {
          const d = ctx.state.areas.dream;
          const ch = ctx.persona.current().channelId;
          for (const [name, day, kind, extra] of [['song', songDay, 'music_original', { official: true, fullLength: true, mainVocal: true, title: 'テスト曲' }], ['video', videoDay, 'video', { externalViewers: 9999 }]]) {
            if (day === undefined || d.done.includes(name) || day < ctx.from || day >= ctx.to) continue;
            const eventId = ctx.events.record({ category: 'milestone', track: 'v', textKey: `dream.test.${name}`, visibility: 'public', args: {}, date: day });
            const id = ctx.release.create({ channelId: ch, kind, data: { source: 'dream', eventId, ...extra } });
            ctx.release.publish(id, day);
            d.done.push(name);
          }
          if (demand) ctx.period.projectDemand = demand(ctx);
        },
      });
      reg.text({ prefix: 'dream.', render: (key) => key });
    },
  };
}

function gameWith(dreamArea, { seed = 4, format = 'video', months = 24, extra = {} } = {}) {
  const params = paramsWith({ ...choicesWith(), ...extra }, { months });
  const areas = [stubPerson, activity, testLife(), ...(dreamArea ? [dreamArea] : [])];
  return makeGame({ setup: activitySetup({ seed, format }), areas, params, options: { strict: true } });
}

test('取り込みとAT47（一部）: 他の領域が公開したオリジナル曲と記録の動画を作品に加え、再生と登録を計算し、同接と配信の状態は変えない', () => {
  const plain = gameWith(null);
  const start = plain.state.run.startDate;
  runToEnd(plain, answerBy({}));
  const game = gameWith(releaseArea({ songDay: start + 100, videoDay: start + 200 }));
  runToEnd(game, answerBy({}));
  const s = game.state;
  const a = s.areas.activity;
  const adopted = a.works.filter((w) => w.src === 'dream');
  assert.deepEqual(adopted.map((w) => w.kind), ['music_original', 'video']);
  const releases = new Map(s.releases.map((r) => [r.id, r]));
  for (const w of adopted) {
    assert.equal(w.pub, releases.get(w.id).publishDate);
    assert.equal(w.no, null);
    assert.ok(w.vx > 0, w.kind);
    assert.ok(releases.get(w.id).totals.views > 0, w.kind);
    // 公開の出来事は作った領域のもので、活動は公開の出来事を記録しない。
    assert.equal(s.events.find((e) => e.id === w.eventId).area, 'dream');
    assert.ok(!s.events.some((e) => e.area === 'activity' && e.textKey === 'activity.release' && e.targetIds.includes(w.id)));
  }
  const card = game.view('activity.works', { sort: 'top', limit: 50 }).items.find((c) => c.id === adopted[0].id);
  assert.equal(card.title, 'オリジナル曲「テスト曲」');
  assert.equal(card.source, 'dream');
  // 名義の配信の状態と週の同接は、取り込みのない人生と同じ（外部配信の視聴者を週の記録に入れない）。
  assert.equal(s.personas[0].liveMode, plain.state.personas[0].liveMode);
  assert.equal(a.streams.count, plain.state.areas.activity.streams.count);
  for (const w of s.weeks) {
    assert.equal(w.averageConcurrent, null);
    assert.equal(w.specialPeakConcurrent, null);
  }
  assert.ok(!JSON.stringify(s.weeks).includes('9999'));
  // 曲の再生の寄与は、作った領域の出来事に結び付く。
  const views = s.weeks.flatMap((w) => (w.attribution ? w.attribution.views : []));
  assert.ok(views.some((e) => e.releaseId === adopted[0].id && e.eventId === adopted[0].eventId));
  assert.ok(a.adoptFrom > 0 && a.adoptFrom <= s.releases.length);
  assert.deepEqual(validateSlice(s, paramsValues()), []);
});

function paramsValues() {
  const values = {};
  for (const [name, e] of Object.entries(loadParamFiles().activity.entries)) {
    const parts = name.split('.');
    let node = values;
    for (let i = 0; i < parts.length - 1; i += 1) node = node[parts[i]] ??= {};
    node[parts[parts.length - 1]] = e.value;
  }
  return values;
}

test('企画の時間（DREAM D10）: 求めた時間をレッスンの後の残りから回し、活動の合計の時間と疲労は変えず、求めた重みで能力が伸びる', () => {
  const demand = (ctx) => {
    const hours = 1.5 * (ctx.to - ctx.from);
    return { hours, items: [{ projectId: 'pj1', hours: hours * 2 / 3, weights: { singing: 1 } }, { projectId: 'pj2', hours: hours / 3, weights: { dance: 1 } }] };
  };
  const plain = gameWith(null, { months: 12 });
  runToEnd(plain, answerBy({}));
  const game = gameWith(releaseArea({ demand }), { months: 12 });
  runToEnd(game, answerBy({}));
  const a = game.state.areas.activity;
  const b = plain.state.areas.activity;
  assert.ok(a.totals.project > 0);
  assert.equal(game.state.areas.life.activityHours, plain.state.areas.life.activityHours);
  assert.equal(a.fatigue, b.fatigue);
  assert.ok(a.totals.production < b.totals.production);
  const close = (x, y) => Math.abs(x - y) < 1e-6;
  assert.ok(close(a.totals.production + a.totals.practice + a.totals.stream + a.totals.lesson + a.totals.project, b.totals.production + b.totals.practice + b.totals.stream + b.totals.lesson));
  assert.ok(a.totals.axisHours.singing > b.totals.axisHours.singing + a.totals.project * 0.6);
  assert.ok(a.totals.axisHours.dance > b.totals.axisHours.dance + a.totals.project * 0.3);
  assert.ok(game.state.skills.current.singing > plain.state.skills.current.singing);
  // 形の違う求めは計算の誤りとして止める。
  const bad = gameWith(releaseArea({ demand: () => ({ hours: -1, items: [] }) }), { months: 2 });
  assert.throws(() => runToEnd(bad, answerBy({})), /projectDemand/);
});

test('形式の見直しの行き先に音声作品があり、移ると制作が asmr から始まる。regular の人は配信を続ける', () => {
  const P = loadParamFiles().activity.entries['choices.formatReview'].value.targets;
  for (const mode of ['off', 'regular']) for (const f of ['video', 'music', 'mixed']) assert.ok(P[mode][f].includes('to_audio'), `${mode} ${f}`);
  assert.deepEqual(P.off.audio, ['to_video', 'to_mixed']);
  assert.deepEqual(P.regular.audio, ['stop_live', 'to_stream', 'to_video', 'to_mixed']);
  const review = { monthlyChance: 1, minMonthsSinceDebut: 0, minMonthsSinceChange: 0, renotifyMonths: 0 };
  let done = 0;
  for (const liveMode of ['off', 'regular']) {
    for (let seed = 1; seed <= 12; seed += 1) {
      const params = paramsWith(choicesWith({ formatReview: review }), { months: 24 });
      const game = makeGame({ setup: activitySetup({ seed, format: 'music', liveMode }), areas: [stubPerson, activity, testLife()], params, options: { strict: true } });
      let changedAt = null;
      runToEnd(game, (pending) => {
        const ids = pending.instance.options.map((o) => o.id);
        if (changedAt === null && ids.includes('to_audio')) {
          changedAt = game.state.run.date;
          return 'to_audio';
        }
        return ids.includes('keep') ? 'keep' : ids[0];
      });
      if (changedAt === null) continue;
      const s = game.state;
      assert.equal(s.personas[0].format, 'audio');
      assert.equal(s.personas[0].liveMode, liveMode);
      const after = s.areas.activity.works.filter((w) => w.pub > changedAt && ['asmr', 'voice_product', 'voice_trial'].includes(w.kind));
      assert.ok(after.length > 0);
      assert.equal(after[0].kind, 'asmr');
      if (liveMode === 'regular') assert.ok(s.areas.activity.streams.recent.some((x) => x.day > changedAt));
      done += 1;
      break;
    }
  }
  assert.equal(done, 2);
});

test('activity: 状態の検査は販売本数と取り込みの位置の食い違いを拒む', () => {
  const game = cachedLife(3);
  const values = paramsValues();
  const s = JSON.parse(JSON.stringify(game.state));
  assert.deepEqual(validateSlice(s, values), []);
  const p = s.areas.activity.works.find((w) => w.kind === 'voice_product');
  p.sale.sold += 1;
  assert.ok(validateSlice(s, values).some((x) => x.includes('sales are invalid')));
  p.sale.sold -= 1;
  s.areas.activity.adoptFrom = s.releases.length + 1;
  assert.ok(validateSlice(s, values).includes('adoptFrom is out of range'));
});
