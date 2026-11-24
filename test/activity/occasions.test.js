// 活動の機会の出来事（CONTENT D4、ACTIVITY D20）: 衣装、活動周年、設定上の誕生日、自己紹介企画、設定にちなむ企画、
// ファンアート、耐久配信、お悩み相談の企画。既存の計算を使い、記録は自分の文で、代表の発言は最初の1回など代表の記録だけ。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, fromDay, toDay } from '../../src/core/calendar.js';
import { makeGame } from '../helpers/game.js';
import { loadParams } from '../helpers/params.js';
import { stubPerson } from '../helpers/stubAreas.js';
import activity from '../../src/activity/index.js';
import { activityEntries, activityGame, activitySetup, choicesWith, paramsWith, testLife } from './support.js';

const P = loadParams().values.activity;
const recs = (game, key) => game.state.events.filter((e) => e.area === 'activity' && e.textKey === key);
const hasLine = (e) => Number.isSafeInteger(e.lineNo);

function run(game, months) {
  const end = addMonths(game.state.run.startDate, months);
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE') && game.state.run.date < end; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  return game;
}

const NONE = { selfIntro: 0, motifProject: 0, fanArt: 0, endurance: 0, advice: 0 };
const occasionsWith = (o) => ({ 'occasions': { ...P.occasions, ...NONE, ...o } });

test('content: 新衣装は前の衣装から10か月以上で、費用を活動費に払い、最初の1回だけ発言が付き、生配信の人はお披露目を特別配信にする（EV09）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({}), costume: { ...P.costume, monthly: 1, afterMonths: 3 } });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 14);
  const list = recs(game, 'activity.costume');
  assert.ok(list.length >= 2, `${list.length} costumes`);
  assert.ok(hasLine(list[0]) && list.slice(1).every((e) => !hasLine(e)), 'a line only on the first costume');
  for (let k = 1; k < list.length; k += 1) assert.ok(list[k].date >= addMonths(list[k - 1].date, 3));
  const paid = activityEntries(game.state).filter((e) => e.category === 'costume');
  assert.equal(paid.length, list.length);
  assert.ok(paid.every((e) => e.amountYen === P.costume.costYen));
  assert.equal(list[0].args.live, false);
  // 生配信の人: お披露目は特別配信の計算で、記録は衣装の文だけ（登録者の節目の記念配信の文を使わない）。
  const live = run(activityGame({ setup: { format: 'stream', liveMode: 'regular' }, params }), 8);
  const c = recs(live, 'activity.costume');
  assert.ok(c.length > 0 && c.every((e) => e.args.live === true));
  assert.ok(live.state.areas.activity.streams.recent.some((s) => s.kind === 'occasion') || live.state.areas.activity.streams.count > 0);
  assert.equal(recs(live, 'activity.stream.special').length, recs(live, 'activity.milestone.subscribers').length, 'special-stream records only for subscriber milestones');
  // 資金が足りなければ起こさない。
  const poor = run(activityGame({ setup: { format: 'video', openingBalanceYen: 0 }, life: { incomeYen: 0, livingYen: 0 }, params }), 6);
  assert.equal(recs(poor, 'activity.costume').length, 0);
});

test('content: 活動周年は名義のデビューから12・36か月を過ぎた最初の境界に1回ずつ、作品の数と登録者を添えて、発言付きで記録する（EV76）', () => {
  const game = run(activityGame({ setup: { format: 'video' }, params: paramsWith({ ...choicesWith(), ...occasionsWith({}) }) }), 40);
  const list = recs(game, 'activity.anniversary');
  assert.deepEqual(list.map((e) => e.args.months), [12, 36]);
  const debut = game.state.personas[0].debutDay;
  for (const e of list) {
    assert.ok(e.date >= addMonths(debut, e.args.months) && e.date < addMonths(debut, e.args.months) + 8, `${e.date}`);
    assert.ok(hasLine(e));
    assert.ok(Number.isSafeInteger(e.args.works) && Number.isSafeInteger(e.args.subscribers));
  }
  const text = game.view('events', { track: 'v' }).find((e) => e.defId === 'activity.anniversary').text;
  assert.ok(/^活動(1|3)年。これまでに作品を/.test(text), text);
});

test('content: 自己紹介企画は名義のデビューから3か月以内に1回で発言付き、お悩み相談の企画は相談の中身を書かず発言もない（EV68、EV83）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({ selfIntro: 1, advice: 1 }) });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 12);
  const intro = recs(game, 'activity.selfIntro');
  assert.equal(intro.length, 1);
  assert.ok(intro[0].date < addMonths(game.state.personas[0].debutDay, 3) && hasLine(intro[0]));
  const advice = recs(game, 'activity.advice');
  assert.ok(advice.length >= 6 && advice.every((e) => !hasLine(e)));
  const texts = game.view('events', { track: 'v' }).filter((e) => e.defId === 'activity.advice').map((e) => e.text);
  assert.ok(texts.every((t) => t === 'お悩み相談の企画をした（相談の中身は残さない）'));
});

// 人物が開始設定に置く、キャラ設定から決まる値（PERSON D8）を持たせた開始設定。
function withFacts(facts, opts = {}) {
  const s = activitySetup({ format: 'video', ...opts });
  s.runSetup.characterFacts = { birthday: null, fanArtTag: null, ...facts };
  return s;
}

// 記録の日と、その年の誕生日（2月29日はうるう年でない年は2月28日）の差。
const after = (e, mm, dd) => {
  const d = fromDay(e.date);
  const day = mm === 2 && dd === 29 && d.y % 4 !== 0 ? 28 : dd;
  return e.date - toDay(d.y, mm, day);
};
// 計算の値（登録者・台帳・週の記録）。誕生日とファンアートはこれを変えない（仕様34.4、AT105）。
const numbers = (game) => JSON.stringify({ audience: game.state.areas.activity.audience, ledger: game.state.ledger, weeks: game.state.weeks.map((w) => [w.subscribersEnd, w.videoViews, w.averageConcurrent, w.liveChatCount]) });

test('content: 設定上の誕生日は毎年、誕生日から7日以内の最初の境界に記録し、発言は名義の最初の誕生日だけで、計算の値を変えない（EV74）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({}) });
  const areas = () => [stubPerson, activity, testLife()];
  const game = run(makeGame({ setup: withFacts({ birthday: '06-15' }), areas: areas(), params }), 30);
  const list = recs(game, 'activity.birthday');
  assert.deepEqual(list.map((e) => fromDay(e.date).y), [2022, 2023, 2024]);
  for (const e of list) assert.ok(after(e, 6, 15) >= 0 && after(e, 6, 15) < 7, `${e.date}`);
  assert.ok(hasLine(list[0]) && list.slice(1).every((e) => !hasLine(e)));
  assert.ok(list.every((e) => e.args.live === false));
  const text = game.view('events', { track: 'v' }).find((e) => e.defId === 'activity.birthday').text;
  assert.equal(text, '設定上の誕生日（6月15日）を記念して、投稿をした');
  // 誕生日を持たない名義には起こらず、計算の値は誕生日があってもなくても同じ。
  const none = run(makeGame({ setup: withFacts({}), areas: areas(), params }), 30);
  assert.equal(recs(none, 'activity.birthday').length, 0);
  assert.equal(numbers(game), numbers(none));
  // 生配信をする人は記念の配信の記録で、配信の計算は通常の配信のまま（特別配信にしない）。
  const live = run(makeGame({ setup: withFacts({ birthday: '05-20' }, { format: 'stream', liveMode: 'regular' }), areas: areas(), params }), 3);
  const b = recs(live, 'activity.birthday');
  assert.equal(b.length, 1);
  assert.equal(b[0].args.live, true);
  assert.equal(live.view('events', { track: 'v' }).find((e) => e.defId === 'activity.birthday').text, '設定上の誕生日（5月20日）を記念して、配信をした');
  const liveNone = run(makeGame({ setup: withFacts({}, { format: 'stream', liveMode: 'regular' }), areas: areas(), params }), 3);
  assert.equal(numbers(live), numbers(liveNone));
  // 2月29日の誕生日は、うるう年でない年は2月28日から数える。
  const leap = run(makeGame({ setup: withFacts({ birthday: '02-29' }), areas: areas(), params }), 24);
  const l = recs(leap, 'activity.birthday');
  assert.deepEqual(l.map((e) => fromDay(e.date).y), [2023, 2024]);
  for (const e of l) assert.ok(after(e, 2, 29) >= 0 && after(e, 2, 29) < 7, `${e.date}`);
});

test('content: ファンアートはタグのある名義だけに届き、紹介するかは距離感の方針で決め、発言は最初の1回だけ（EV92）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({ fanArt: 1, fanArtMinSubscribers: 0 }) });
  const game = run(makeGame({ setup: withFacts({ fanArtTag: '#FA-01' }), areas: [stubPerson, activity, testLife()], params }), 6);
  const list = recs(game, 'activity.fanArt');
  assert.ok(list.length >= 3);
  assert.ok(hasLine(list[0]) && list.slice(1).every((e) => !hasLine(e)));
  assert.ok(list.every((e) => e.args.introduced === true), 'balanced introduces');
  const hobby = run(makeGame({ setup: withFacts({ fanArtTag: '#FA-01' }, { distance: 'hobby' }), areas: [stubPerson, activity, testLife()], params }), 6);
  const h = recs(hobby, 'activity.fanArt');
  assert.ok(h.length >= 3 && h.every((e) => e.args.introduced === false), 'hobby does not introduce');
  assert.ok(hobby.view('events', { track: 'v' }).filter((e) => e.defId === 'activity.fanArt').every((e) => e.text === 'ファンアートが届いた'));
  const none = run(makeGame({ setup: withFacts({}), areas: [stubPerson, activity, testLife()], params }), 6);
  assert.equal(recs(none, 'activity.fanArt').length, 0, 'no fan art without a tag');
  // 抽選と予定の日はタグの有無によらず同じなので、計算の値も同じ（仕様34.4、AT105）。
  assert.equal(numbers(game), numbers(none));
});

test('content: 設定にちなむ企画は種族の設定がある名義だけに起こる（EV70）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({ motifProject: 1 }) });
  const s = activitySetup({ format: 'video' });
  s.runSetup.characterProfile = { species: 'SP07', tags: 'CS09_00' };
  const game = run(makeGame({ setup: s, areas: [stubPerson, activity, testLife()], params }), 4);
  assert.ok(recs(game, 'activity.motifProject').length >= 3);
  const plain = run(activityGame({ setup: { format: 'video' }, params }), 4);
  assert.equal(recs(plain, 'activity.motifProject').length, 0, 'no character profile, no motif project');
});

test('content: 耐久配信は定期的に配信する人で、疲れが少なく時間が足りるときだけ起こり、疲労を足し、発言は最初の1回だけで称賛の言葉がない（EV81）', () => {
  const params = paramsWith({ ...choicesWith(), ...occasionsWith({ endurance: 1 }), endurance: { ...P.endurance, minMonthHours: 0, maxFatigueShare: 1 } });
  const game = run(activityGame({ setup: { format: 'stream', liveMode: 'regular' }, params }), 6);
  const list = recs(game, 'activity.endurance');
  assert.ok(list.length >= 3);
  assert.ok(hasLine(list[0]) && list.slice(1).every((e) => !hasLine(e)));
  assert.ok(game.state.areas.activity.streams.recent.some((s) => s.kind === 'occasion'), 'an occasion special stream');
  const lines = game.view('events', { track: 'v' }).filter((e) => e.defId === 'activity.endurance' && e.line).map((e) => `${e.text}${e.line}`);
  for (const t of lines) for (const w of ['徹夜', '寝ないで', 'えらい', 'すごい', '限界']) assert.ok(!t.includes(w), t);
  // 動画の人には起こらない。前の月に活動に使えた時間が足りないときも起こらない。
  const video = run(activityGame({ setup: { format: 'video' }, params }), 6);
  assert.equal(recs(video, 'activity.endurance').length, 0);
  const busy = run(activityGame({ setup: { format: 'stream', liveMode: 'regular' }, params: paramsWith({ ...choicesWith(), ...occasionsWith({ endurance: 1 }), endurance: { ...P.endurance, minMonthHours: 100000, maxFatigueShare: 1 } }) }), 6);
  assert.equal(recs(busy, 'activity.endurance').length, 0);
});

test('content: 名義が替わると機会の状態（同期・衣装・周年・自己紹介）は新しい名義で作り直す（ERA D8）', async () => {
  const { syncPersona } = await import('../../src/activity/persona.js');
  const game = run(activityGame({ setup: { format: 'video' }, params: paramsWith({ ...choicesWith(), ...occasionsWith({ selfIntro: 1 }) }) }), 2);
  const a = game.state.areas.activity;
  assert.equal(a.occasions.selfIntroDone, true);
  a.occasions.birthdayDone = true;
  const fakeCtx = {
    persona: { current: () => ({ id: 'pn9', channelId: null, status: 'preparing', origin: 'reincarnation' }) },
    release: { setStatus: () => {} },
    ledger: { release: () => {} },
    date: game.state.run.date,
  };
  syncPersona(fakeCtx, a);
  assert.equal(a.occasions.selfIntroDone, false);
  assert.equal(a.occasions.dohkiChecked, false);
  assert.deepEqual(a.occasions.anniversaries, []);
  assert.equal(a.occasions.birthdayDone, false);
  assert.equal(a.occasions.lastBirthdayDay, null);
});
