// 夢と到達の記録の試験（DREAM D2〜D7、D14〜D16、D18）。登録者・再生・公演などの事実は試験用の仮の領域で決まった値にする。

import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import dream from '../../src/dream/index.js';
import { RefusedError, loadGame } from '../../src/core/engine.js';
import { validateSlice } from '../../src/dream/state.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { answerWith, replayOps, runToEnd } from '../helpers/game.js';
import { stateHash } from '../helpers/state.js';
import { stubPerson, successorLife } from '../helpers/stubAreas.js';
import { advanceTo, dreamOf, dreamSetup, makeDreamGame, quietLife, scriptActivity } from './support.js';

const params = () => loadParams().values.dream;
const D06 = { definitionId: 'D06', target: { channel: 'first' } };
const keyCount = (game, key) => dreamOf(game).achievements.filter((a) => a.key === key).length;
const publicTexts = (game) => game.view('events', { visibility: 'public', limit: 1000 }).map((e) => e.text);

function lifeOf(setup, { subs, songs, life, initial = null }) {
  const start = setup.person.startDate;
  const activity = scriptActivity({ subs: subs ? (day, p) => subs(day - start, p) : undefined, songs: (songs ?? []).map((s) => ({ ...s, day: start + s.day, views: s.views ? (day) => s.views(day - start) : undefined })) });
  setup.runSetup.dream = initial;
  return makeDreamGame({ setup, activity, life: life ?? quietLife() });
}

test('AT41: 夢を決めずに結果まで進み、警告・不足の扱い・強制の設定がない', () => {
  const setup = dreamSetup({ seed: 2 });
  const game = lifeOf(setup, { subs: (t) => Math.min(5000, t * 3) });
  const { choices } = runToEnd(game);
  assert.equal(game.status, 'RESULT');
  // 夢を決める選択は出ない（企画の提案の重大選択だけは、夢の有無にかかわらず起こり得る。D9）。
  const offers = game.state.decisions.filter((x) => /^dream\.(live|song|anime|voice|game)\.offer$/.test(x.choiceId ?? '')).length;
  assert.equal(choices - offers, 0);
  const d = dreamOf(game);
  assert.deepEqual([d.currentId, d.dreams.length, d.presentations.length], [null, 0, 0]);
  const section = game.view('summary').sections.find((s) => s.id === 'dream.dreams');
  assert.equal(section.title, '夢と到達');
  const all = JSON.stringify(section);
  for (const word of ['未設定', '不足', '警告', '決めてください']) assert.ok(!all.includes(word), word);
  assert.equal(game.view('dream.card').statusText, '今の活動を楽しんでいる');
});

test('AT43: 夢を決める・変える・保留する・戻す・宣言する・未設定に戻すで、登録者・技術・資金が変わらない', () => {
  const setup = dreamSetup({ seed: 3 });
  const game = lifeOf(setup, { subs: (t) => t * 10 });
  advanceTo(game, setup.person.startDate + 60);
  const snap = () => JSON.stringify([game.state.channels, game.state.skills, game.state.ledger, game.state.weeks.length]);
  const before = snap();
  game.act('dream.set', { definitionId: 'D04', role: 'appear' });
  game.act('dream.set', { definitionId: 'D06' });
  game.act('dream.hold');
  game.act('dream.resume');
  game.act('dream.declare');
  game.act('dream.clear');
  assert.equal(snap(), before);
  const d = dreamOf(game);
  assert.deepEqual(d.dreams.map((m) => m.status), ['RETIRED', 'RETIRED']);
  assert.equal(d.currentId, null);
  assert.deepEqual(d.dreams[1].history.map((h) => h.reason), ['set', 'hold', 'resume', 'declared', 'cleared']);
  assert.equal(game.state.opLog.filter((o) => o.op === 'act').length, 6);
});

test('AT42（一部）: 走っている間と選択待ちの間に夢を決められ、見直しの欄は対象の選択だけに出て、必須の選択を足さない', () => {
  const setup = dreamSetup({ seed: 4 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { life: quietLife({ choiceDay: start + 40, choiceId: 'life.home.move' }) });
  assert.equal(game.view('dream.review').offered, false);
  game.act('dream.set', { definitionId: 'D01' });
  advanceTo(game, start + 100);
  assert.equal(game.status, 'CHOICE');
  const review = game.view('dream.review');
  assert.equal(review.offered, true);
  assert.deepEqual(review.options.map((o) => o.id), ['keep', 'hold', 'clear', 'set']);
  const pending = game.state.pending.decisionId;
  const scheduled = game.state.schedule.length;
  game.act('dream.set', { definitionId: 'D06' });
  assert.equal(game.status, 'CHOICE');
  assert.equal(game.state.pending.decisionId, pending);
  assert.equal(game.state.schedule.length, scheduled);
  game.choose(pending, 'stay');
  assert.equal(dreamOf(game).dreams[1].definitionId, 'D06');

  const other = lifeOf(dreamSetup({ seed: 4 }), { life: quietLife({ choiceDay: start + 40, choiceId: 'life.other' }) });
  advanceTo(other, start + 100);
  assert.equal(other.status, 'CHOICE');
  assert.equal(other.view('dream.review').offered, false);
});

test('AT49: 登録者は指定した単一のチャンネルの実数で判定し、99,999人では届かない', () => {
  const setup = dreamSetup({ seed: 5 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 60 ? 99999 : 100000), initial: D06 });
  advanceTo(game, start + 50);
  assert.equal(game.state.channels[0].subscribers, 99999);
  assert.equal(dreamOf(game).achievements.length, 0);
  assert.equal(game.view('dream.card').state, 'active');
  assert.deepEqual(game.view('dream.card').value, { label: 'チャンネルの登録者', current: 99999, target: 100000, unit: '人', note: null });
  advanceTo(game, start + 80);
  const [a] = dreamOf(game).achievements;
  assert.deepEqual([a.conditionId, a.subjectId, a.threshold, a.observedValue], ['subscribers', 'ch1', 100000, 100000]);
  assert.equal(dreamOf(game).dreams[0].status, 'ACHIEVED');
});

test('AT50: 下がって上がっても、保存と読込みの後も、読取りを繰り返しても、同じ到達を二重に記録しない', () => {
  const setup = dreamSetup({ seed: 6 });
  const start = setup.person.startDate;
  const subs = (t) => (t < 30 ? 1000 : t < 60 ? 100500 : t < 90 ? 90000 : 120000);
  const game = lifeOf(setup, { subs, initial: D06 });
  advanceTo(game, start + 70);
  const text = game.save();
  for (let i = 0; i < 3; i += 1) {
    game.view('dream.presentations', {});
    game.view('dream.overview');
  }
  advanceTo(game, start + 200);
  const key = 'subscribers|v1|ch1|100000';
  assert.equal(keyCount(game, key), 1);
  assert.equal(dreamOf(game).presentations.length, 1);
  const areas = [stubPerson, { ...scriptActivity({ subs: (day) => subs(day - start) }) }, quietLife(), dream];
  const loaded = loadGame({ params: loadParamFiles(), text, areas, options: { strict: true } });
  assert.ok(loaded.ok, loaded.detail);
  advanceTo(loaded.game, start + 200);
  assert.equal(keyCount(loaded.game, key), 1);
  assert.equal(dreamOf(loaded.game).presentations.length, 1);
});

test('AT51: 一度に複数の閾値に届いたら到達はそれぞれ記録し、演出は1つにまとめる', () => {
  const setup = dreamSetup({ seed: 7 });
  const game = lifeOf(setup, { subs: (t) => (t < 30 ? 10 : 600000), initial: D06 });
  advanceTo(game, setup.person.startDate + 60);
  const d = dreamOf(game);
  assert.deepEqual(d.achievements.map((a) => a.threshold), [100000, 500000]);
  assert.equal(d.presentations.length, 1);
  const [p] = game.view('dream.presentations', {}).items;
  assert.deepEqual(p.achieved, ['チャンネルの登録者が10万人に届いた']);
  assert.deepEqual(p.also, ['チャンネルの登録者が50万人に届いた']);
  assert.equal(game.state.events.filter((e) => e.textKey === 'dream.event.reached').length, 1);
  assert.equal(game.status, 'RUNNING');
});

test('AT52: 原曲の再生は適格な単一の公式フル尺の公開物で判定し、カバー・Shorts・別曲の合算・音声作品を数えない', () => {
  const setup = dreamSetup({ seed: 8 });
  const big = () => 2000000;
  const songs = [
    { day: 5, kind: 'music', data: {}, views: big },
    { day: 6, kind: 'shorts', data: {}, views: big },
    { day: 7, kind: 'music_original', data: { official: true, fullLength: false, mainVocal: true }, views: big },
    { day: 8, kind: 'voice_product', data: {}, views: big },
    { day: 9, views: () => 600000 },
    { day: 10, views: () => 600000 },
    { day: 11, views: (t) => (t < 100 ? 999999 : 1000000) },
  ];
  const game = lifeOf(setup, { songs, initial: { definitionId: 'D09', target: { song: 'any_own_original' } } });
  advanceTo(game, setup.person.startDate + 90);
  assert.equal(dreamOf(game).achievements.length, 0);
  assert.equal(game.view('dream.card').value.current, 999999);
  advanceTo(game, setup.person.startDate + 130);
  const [a] = dreamOf(game).achievements;
  const target = game.state.areas.activity.made[6];
  assert.deepEqual([a.conditionId, a.subjectId, a.threshold], ['original_views', target, 1000000]);
  assert.equal(a.evidence.eventIds.length, 1);
  assert.equal(dreamOf(game).dreams[0].status, 'ACHIEVED');
});

test('AT53: 候補は指定の12件で、D12は新しい夢・候補・演出に出ず、D13を選べる', () => {
  const ids = ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11', 'D13'];
  const game = makeDreamGame({ seed: 9 });
  assert.deepEqual(game.view('dream.catalog').items.map((x) => x.id), ids);
  const before = api.setupView('dream.candidates', { params: loadParamFiles() });
  assert.deepEqual(before.items.map((x) => x.id), ids);
  assert.ok(!JSON.stringify(before).includes('声優'));
  assert.throws(() => game.act('dream.set', { definitionId: 'D12' }), (e) => e instanceof RefusedError && e.code === 'NO_SUCH_DREAM');
  game.act('dream.set', { definitionId: 'D13' });
  assert.equal(game.view('dream.card').title, '自分のVTuberがゲーム化');
  assert.equal(game.view('dream.card').phaseText, '機会を待っている');
});

test('AT55: 届いた後は自動で卒業せず、次の夢を強制せず、そのまま活動を続ける', () => {
  const setup = dreamSetup({ seed: 10 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 20 ? 0 : 150000), initial: D06 });
  advanceTo(game, start + 40);
  const d = dreamOf(game);
  assert.equal(d.currentId, null);
  assert.equal(game.state.pending, null);
  assert.equal(game.state.personas[0].status, 'active');
  const card = game.view('dream.card');
  assert.deepEqual([card.state, card.showNext], ['reached', true]);
  advanceTo(game, start + 400);
  assert.equal(game.status, 'RUNNING');
  assert.equal(game.view('dream.card').state, 'unset');
});

test('AT56: 演出の回想は保存済みの記録だけを使い、決めた時期を書いて以前からの夢にしない', () => {
  const setup = dreamSetup({ seed: 11 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 200 ? t * 10 : 200000) });
  advanceTo(game, start + 100);
  game.act('dream.set', { definitionId: 'D06' });
  const setDay = game.state.run.date;
  advanceTo(game, start + 260);
  const [p] = dreamOf(game).presentations;
  assert.ok(p.recallEventIds.length >= 1);
  for (const id of p.recallEventIds) {
    const e = game.state.events.find((x) => x.id === id);
    assert.ok(e && e.date <= p.date);
  }
  const [item] = game.view('dream.presentations', {}).items;
  assert.equal(dreamOf(game).dreams[0].setDay, setDay);
  assert.ok(item.setText.endsWith('に決めた'));
  const reached = game.view('events', { track: 'life', limit: 100 }).find((e) => e.text.includes('に決めた夢'));
  assert.ok(reached);
  for (const word of ['ずっと', '以前から', '子供の頃から']) assert.ok(!JSON.stringify(item).includes(word) && !reached.text.includes(word), word);
});

test('AT57: もう届いている夢を選ぶと届いていると示し、演出・予算・新しい到達を作らない', () => {
  const setup = dreamSetup({ seed: 12 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 20 ? 0 : 120000) });
  advanceTo(game, start + 60);
  assert.equal(dreamOf(game).achievements.length, 1);
  const item = game.view('dream.catalog').items.find((x) => x.id === 'D06');
  assert.ok(item.reached && item.reached.date);
  const ledger = JSON.stringify(game.state.ledger);
  game.act('dream.set', { definitionId: 'D06' });
  const [m] = dreamOf(game).dreams;
  assert.deepEqual([m.status, m.alreadyReached, dreamOf(game).currentId], ['ACHIEVED', true, null]);
  assert.equal(dreamOf(game).achievements.length, 1);
  assert.equal(dreamOf(game).presentations.length, 0);
  assert.equal(JSON.stringify(game.state.ledger), ledger);
  assert.ok(game.view('dream.card').statusText.includes('もう届いていた'));
});

test('AT58: 非公開の夢を視聴者が知っている文にせず、宣言した夢だけ公開の文にする', () => {
  const setup = dreamSetup({ seed: 13 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 30 ? 0 : t < 90 ? 150000 : 600000), initial: D06 });
  advanceTo(game, start + 60);
  assert.ok(publicTexts(game).every((t) => !t.includes('登録者10万人')));
  assert.ok(game.view('events', { track: 'life', limit: 100 }).some((e) => e.text.includes('登録者10万人')));
  game.act('dream.set', { definitionId: 'D07' });
  game.act('dream.declare');
  advanceTo(game, start + 120);
  const texts = publicTexts(game);
  assert.ok(texts.some((t) => t.includes('登録者50万人') && t.includes('伝えていた')));
  assert.ok(texts.every((t) => !t.includes('登録者10万人')));
});

test('AT59（一部）: 開始設定の規則から最初の夢を作り、途中で決めた夢を開始設定に書き戻さない', () => {
  const setup = dreamSetup({ seed: 14, dream: D06 });
  const game = makeDreamGame({ setup });
  const [m] = dreamOf(game).dreams;
  assert.deepEqual([m.origin, m.definitionId, m.target], ['initial', 'D06', { kind: 'channel', channelId: 'ch1' }]);
  game.act('dream.set', { definitionId: 'D09' });
  assert.deepEqual(game.state.setup.runSetup.dream, D06);
  const perf = makeDreamGame({ setup: dreamSetup({ seed: 14, dream: { definitionId: 'D04', role: 'appear', target: { performance: true } } }) });
  assert.equal(dreamOf(perf).dreams[0].role, 'appear');
  for (const bad of [{ definitionId: 'D12' }, { definitionId: 'D06', role: 'solo' }, { definitionId: 'D06', target: { channel: 'ch1' } }]) {
    assert.throws(() => makeDreamGame({ setup: dreamSetup({ seed: 14, dream: bad }) }), /dream:/);
  }
});

test('AT60（一部）: 対象のチャンネルが終わったら保留にし、付け替えの印があれば新しいチャンネルへ付け替え、前の登録者を足さない', () => {
  const run = (follow) => {
    const setup = dreamSetup({ seed: 15, dream: D06 });
    const start = setup.person.startDate;
    const day = start + 100;
    const activity = scriptActivity({ subs: (d, p) => (p.id === 'pn1' ? 90000 : (d - (day + 40)) * 2000) });
    const game = makeDreamGame({ setup, activity, life: successorLife({ day, prepDays: 40 }) });
    advanceTo(game, day + 1);
    assert.equal(game.status, 'CHOICE');
    if (follow) game.act('dream.follow');
    game.choose(game.state.pending.decisionId, 'reborn');
    advanceTo(game, day + 150);
    return game;
  };
  const held = run(false);
  const m = dreamOf(held).dreams[0];
  assert.equal(m.status, 'ON_HOLD');
  assert.ok(m.history.some((h) => h.reason === 'target_ended'));
  const moved = run(true);
  const n = dreamOf(moved).dreams[0];
  assert.ok(n.history.some((h) => h.reason === 'retargeted'));
  assert.equal(n.status, 'ACHIEVED');
  const [a] = dreamOf(moved).achievements;
  assert.deepEqual([a.subjectId, a.threshold], ['ch2', 100000]);
  assert.ok(a.observedValue < 190000, 'the old channel is not added');
});

test('dream: 公演・クレジット・ゲームの記録から到達を作り、役割と会場の種類と区分で夢を照合する', () => {
  const setup = dreamSetup({ seed: 16 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, {});
  const d = () => dreamOf(game);
  const push = (list, rec) => { d()[list].push(rec); d().nextIds[list === 'performances' ? 'performance' : list.slice(0, -1)] += 1; };
  advanceTo(game, start + 10);
  game.act('dream.set', { definitionId: 'D01' });
  push('performances', { id: 'dv0001', projectId: null, venueClass: 'livehouse', role: 'guest', day: game.state.run.date, attendance: 120, eventId: null });
  advanceTo(game, start + 30);
  assert.equal(d().dreams[0].status, 'ACTIVE', 'a guest appearance does not reach a solo dream');
  assert.equal(d().achievements.length, 1);
  game.act('dream.set', { definitionId: 'D01', role: 'appear' });
  assert.equal(d().dreams[1].status, 'ACHIEVED');
  assert.equal(d().dreams[1].alreadyReached, true);
  game.act('dream.set', { definitionId: 'D02' });
  push('performances', { id: 'dv0002', projectId: null, venueClass: 'symbolic', role: 'solo_headliner', day: game.state.run.date, attendance: 9000, eventId: null });
  advanceTo(game, start + 50);
  assert.equal(d().dreams[2].status, 'ACTIVE', 'a symbolic venue is not an arena');
  game.act('dream.set', { definitionId: 'D03' });
  assert.equal(d().dreams[3].status, 'ACHIEVED');
  game.act('dream.set', { definitionId: 'D05' });
  push('credits', { id: 'dc0001', projectId: null, kind: 'anime_ed', day: game.state.run.date, eventId: null });
  advanceTo(game, start + 70);
  assert.equal(d().dreams[4].status, 'ACTIVE', 'an ED is not an OP');
  push('credits', { id: 'dc0002', projectId: null, kind: 'anime_op', day: game.state.run.date, eventId: null });
  advanceTo(game, start + 90);
  assert.equal(d().dreams[4].status, 'ACHIEVED');
  game.act('dream.set', { definitionId: 'D13' });
  push('games', { id: 'dg0001', projectId: null, official: false, central: true, complete: true, day: game.state.run.date, eventId: null });
  advanceTo(game, start + 110);
  assert.equal(d().dreams[5].status, 'ACTIVE', 'an unofficial game is not a game adaptation');
  push('games', { id: 'dg0002', projectId: null, official: true, central: true, complete: true, day: game.state.run.date, eventId: null });
  advanceTo(game, start + 130);
  assert.equal(d().dreams[5].status, 'ACHIEVED');
  assert.deepEqual(d().achievements.map((a) => a.conditionId), ['performance', 'performance', 'anime_op', 'official_game']);
});

test('dream: 保留・区切った夢の条件に後から届いたら記録に残し、控えめな出来事を一度だけにし、状態を戻さない', () => {
  const setup = dreamSetup({ seed: 17 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 60 ? 0 : t < 120 ? 120000 : 600000) });
  game.act('dream.set', { definitionId: 'D06' });
  game.act('dream.hold');
  game.act('dream.set', { definitionId: 'D07' });
  game.act('dream.hold');
  advanceTo(game, start + 90);
  const d = dreamOf(game);
  assert.deepEqual(d.dreams.map((m) => m.status), ['RETIRED', 'ON_HOLD']);
  assert.equal(d.dreams[0].laterReachedDay !== null, true);
  assert.deepEqual(d.achievements[0].dreamMatches, [{ dreamId: d.dreams[0].id, status: 'RETIRED' }]);
  assert.equal(d.presentations.length, 0);
  advanceTo(game, start + 200);
  assert.equal(game.state.events.filter((e) => e.textKey === 'dream.event.quiet').length, 2);
  game.act('dream.resume');
  assert.deepEqual([d.dreams[1].status, d.dreams[1].alreadyReached], ['ACHIEVED', true]);
});

test('dream: 夢の操作の拒否は状態を変えず、ゲームを止めない', () => {
  const setup = dreamSetup({ seed: 18 });
  const game = lifeOf(setup, { songs: [{ day: 1, kind: 'video', data: {} }] });
  advanceTo(game, setup.person.startDate + 20);
  const hash = stateHash(game.state);
  const refuse = (id, args, code) => assert.throws(() => game.act(id, args), (e) => e instanceof RefusedError && e.code === code, `${id} ${code}`);
  refuse('dream.hold', undefined, 'NO_DREAM');
  refuse('dream.set', { definitionId: 'D06', role: 'solo' }, 'BAD_ROLE');
  refuse('dream.set', { definitionId: 'D09', song: game.state.areas.activity.made[0] }, 'BAD_SONG');
  refuse('dream.set', null, 'BAD_ARGS');
  assert.equal(stateHash(game.state), hash);
  game.act('dream.set', { definitionId: 'D09' });
  refuse('dream.set', { definitionId: 'D09' }, 'SAME_DREAM');
  refuse('dream.follow', undefined, 'NOT_CHANNEL_DREAM');
  refuse('dream.resume', undefined, 'NOT_ON_HOLD');
  game.act('dream.declare');
  refuse('dream.declare', undefined, 'ALREADY_PUBLIC');
  assert.equal(game.error, null);
  assert.equal(game.status, 'RUNNING');
  game.advance();
});

test('dream: 夢の操作を含む操作の列からやり直すと同じ状態になる', () => {
  const setup = dreamSetup({ seed: 19 });
  const start = setup.person.startDate;
  const subs = (day) => ((day - start) < 50 ? 0 : 130000);
  const areas = [stubPerson, scriptActivity({ subs }), quietLife({ choiceDay: start + 30 }), dream];
  const game = makeDreamGame({ setup, activity: areas[1], life: areas[2] });
  game.act('dream.set', { definitionId: 'D04' });
  advanceTo(game, start + 35);
  game.act('dream.set', { definitionId: 'D06' });
  game.choose(game.state.pending.decisionId, 'stay');
  advanceTo(game, start + 100);
  game.act('dream.set', { definitionId: 'D07' });
  runToEnd(game);
  const again = replayOps({ setup, opLog: game.state.opLog, areas });
  assert.equal(stateHash(again.state), stateHash(game.state));
});

test('dream: 結果の節は、最終の活動終了なら届かなかった、観察の終わりなら目指していると書く', () => {
  const setup = dreamSetup({ seed: 20, dream: D06 });
  const start = setup.person.startDate;
  const ended = makeDreamGame({ setup, life: quietLife({ choiceDay: start + 50, endOption: true }) });
  runToEnd(ended, answerWith({ 'life.home.move': 'end' }));
  const text = (g) => JSON.stringify(g.view('summary').sections.find((s) => s.id === 'dream.dreams'));
  assert.ok(text(ended).includes('活動の区切りの時点では届かなかった'));
  assert.ok(text(ended).includes('最初の夢'));
  assert.equal(ended.view('dream.card').statusText, '活動の区切りの時点では届かなかった');
  const observed = makeDreamGame({ setup: dreamSetup({ seed: 20, dream: D06 }) });
  advanceTo(observed, start + 30);
  observed.endObservation();
  observed.finishEpilogue();
  assert.ok(text(observed).includes('引き続き目指している'));
  assert.ok(!text(observed).includes('届かなかった'));
});

test('dream: 週グラフの印は、決めた週・宣言した週・届いた週を分けて返す', () => {
  const setup = dreamSetup({ seed: 21 });
  const start = setup.person.startDate;
  const game = lifeOf(setup, { subs: (t) => (t < 100 ? 0 : 120000) });
  advanceTo(game, start + 20);
  game.act('dream.set', { definitionId: 'D06' });
  advanceTo(game, start + 50);
  game.act('dream.declare');
  advanceTo(game, start + 130);
  const { marks } = game.view('dream.marks', {});
  assert.deepEqual(marks.map((x) => x.kind), ['set', 'declared', 'reached']);
  assert.ok(marks[0].weekIndex < marks[1].weekIndex && marks[1].weekIndex < marks[2].weekIndex);
  assert.deepEqual(game.view('dream.marks', { fromIndex: marks[2].weekIndex }).marks.map((x) => x.kind), ['reached']);
  assert.throws(() => game.view('dream.marks', { fromIndex: 'a' }), RangeError);
});

test('dream: 状態の検査は壊れた値を拒む', () => {
  const setup = dreamSetup({ seed: 22, dream: D06 });
  const game = lifeOf(setup, { subs: (t) => (t < 10 ? 0 : 120000), initial: D06 });
  advanceTo(game, setup.person.startDate + 30);
  const p = params();
  assert.deepEqual(validateSlice(game.state, p), []);
  const broken = (fn) => {
    const s = JSON.parse(JSON.stringify(game.state));
    fn(s.areas.dream, s);
    return validateSlice(s, p);
  };
  assert.ok(broken((d) => { d.currentId = d.dreams[0].id; }).length > 0, 'an achieved dream cannot be current');
  assert.ok(broken((d) => { d.achievements.push({ ...d.achievements[0], id: 'da0099' }); }).length > 0, 'duplicated key');
  assert.ok(broken((d) => { d.achievements[0].subjectId = 'ch9'; }).length > 0, 'unknown subject');
  assert.ok(broken((d) => { d.dreams[0].status = 'DONE'; }).length > 0, 'unknown status');
  assert.ok(broken((d, s) => { s.setup.runSetup.dream = { definitionId: 'D12' }; }).length > 0, 'D12 in the setup');
});

test('dream: 実際の領域で、夢を決めた人生と決めない人生が進み、夢は週の数字・お金・能力を変えない', async () => {
  const { setupFor, AREAS } = await import('../integration/support.js');
  const { startRun } = await import('../../src/core/engine.js');
  const { answerKeyed } = await import('../helpers/game.js');
  const setup = setupFor(3);
  const live = (dreamId) => {
    const game = startRun({ params: loadParamFiles(), setup, areas: AREAS, options: { strict: false } });
    if (dreamId) game.act('dream.set', { definitionId: dreamId });
    const stop = setup.person.startDate + 4 * 365;
    const answer = answerKeyed(3);
    while (game.status === 'RUNNING' || game.status === 'CHOICE') {
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
      else if (game.state.run.date >= stop) game.endObservation();
      else game.advance();
    }
    game.finishEpilogue();
    return game;
  };
  const plain = live(null);
  const withDream = live('D06');
  assert.equal(withDream.status, 'RESULT');
  assert.equal(withDream.error, null);
  const numbers = (g) => g.state.weeks.map((w) => [w.weekIndex, w.subscribersEnd, w.newSubscribers, w.unsubscribers, w.averageConcurrent, w.videoViews, w.workCommentCount]);
  assert.deepEqual(numbers(withDream), numbers(plain), 'a dream does not change the weekly numbers');
  assert.deepEqual(withDream.state.ledger, plain.state.ledger, 'a dream does not change the money');
  assert.deepEqual(withDream.state.skills, plain.state.skills);
  assert.ok(withDream.view('summary').sections.some((s) => s.id === 'dream.dreams'));
});
