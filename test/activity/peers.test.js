// 仲間と関係の連鎖（CONTENT D3、D5、ACTIVITY D19）: 同期、リレー、コラボ（作品と配信）、疎遠と再会、大会、切り抜き（AT79（一部））、
// 卒業の見送り、結果の節「仲間との関係」、生活に渡す記録の引数（LIFE D16）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../../src/core/calendar.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import activity from '../../src/activity/index.js';
import era from '../../src/era/index.js';
import person from '../../src/person/index.js';
import { sizeAt } from '../../src/era/common.js';
import { startRun } from '../../src/core/engine.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { activityGame, choicesWith, paramsWith } from './support.js';

const P = loadParams().values.activity;
const peerRecords = (game, key) => game.state.events.filter((e) => e.area === 'activity' && (!key || e.textKey === key) && e.args && typeof e.args.peerId === 'string');

function run(game, months) {
  const end = addMonths(game.state.run.startDate, months);
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE') && game.state.run.date < end; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  return game;
}

// 時間だけを渡す仮の生活と、実際の人物・年代・活動。
const timeLife = {
  id: 'life',
  version: 't',
  register(reg) {
    reg.slice({ init: () => ({}), validate: () => [] });
    reg.processor({ id: 'time', phase: 'period', order: 10, run: (ctx) => { ctx.period.timeBudget = { availableHours: 3 * (ctx.to - ctx.from) }; } });
  },
};

test('content: 中・大の事務所からデビューした名義には同期が2人でき、記録は仲間1人ごとに生活へ渡す引数を持つ（EV15、LIFE D16）', () => {
  const files = loadParamFiles();
  const seen = { mid: null, none: null };
  for (let seed = 1; seed <= 200 && (!seen.mid || !seen.none); seed += 1) {
    const setup = quickStartWith({ params: files, seeds: seedsFromMaster(seed), areas: AREAS });
    const aff = setup.world.initial.affiliation;
    const agency = aff ? setup.world.agencies.find((x) => x.id === aff.agencyId) : null;
    const size = agency ? sizeAt(agency, setup.person.startDate) : null;
    if (['mid', 'large'].includes(size) && !seen.mid) seen.mid = setup;
    if (!aff && !seen.none) seen.none = setup;
  }
  const game = run(startRun({ params: files, setup: seen.mid, areas: [person, era, activity, timeLife], options: { strict: true } }), 1);
  const a = game.state.areas.activity;
  assert.equal(a.occasions.dohkiChecked, true);
  assert.deepEqual(a.peers.map((p) => [p.label, p.origin, p.kind, p.closeness]), [['VF-01', 'dohki', 'creator', 40], ['VF-02', 'dohki', 'creator', 40]]);
  const recs = peerRecords(game, 'activity.peer.dohki');
  assert.deepEqual(recs.map((e) => [e.args.peerId, e.args.peer, e.args.peerKind, e.visibility]), [['pf1', 'VF-01', 'creator', 'public'], ['pf2', 'VF-02', 'creator', 'public']]);
  assert.ok(game.view('events', { track: 'v' }).some((e) => e.text.includes('同期として活動を始めた')));
  const solo = run(startRun({ params: files, setup: seen.none, areas: [person, era, activity, timeLife], options: { strict: true } }), 1);
  assert.equal(solo.state.areas.activity.occasions.dohkiChecked, true);
  assert.equal(solo.state.areas.activity.peers.length, 0);
});

test('content: リレーで仲間に出会い、コラボは親しさを足して次の作品をコラボ作品にし、最初のコラボだけに発言が付く（EV71、EV05）', () => {
  const params = paramsWith({
    ...choicesWith(),
    'peers.relay': { ...P.peers.relay, monthly: 1, newPeer: 1 },
    'peers.collab': { ...P.peers.collab, monthly: 1 },
  });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 18);
  const a = game.state.areas.activity;
  assert.ok(a.peers.length >= 2 && a.peers.length <= P.peers.max, `${a.peers.length} peers`);
  assert.ok(a.peers.every((p) => p.kind === 'creator' && p.origin === 'relay'));
  const collabs = peerRecords(game, 'activity.peer.collab');
  assert.ok(collabs.length >= 3, `${collabs.length} collabs`);
  for (const p of a.peers) {
    const mine = collabs.filter((e) => e.args.peerId === p.id);
    if (mine.length === 0) continue;
    assert.equal(mine[0].args.first, true);
    assert.equal(mine[0].lineNo !== null && mine[0].lineNo !== undefined, true, 'the first collab has a line');
    for (const e of mine.slice(1)) if (!e.args.reunion) assert.ok(e.lineNo === null || e.lineNo === undefined, 'later collabs have no line');
  }
  const withWorks = a.works.filter((w) => w.with);
  assert.ok(withWorks.length > 0, 'collab works');
  assert.ok(withWorks.every((w) => a.peers.some((p) => p.id === w.with)));
  const card = game.view('activity.works', { sort: 'recent', limit: 50 }).items.find((c) => c.withPeer);
  assert.ok(card && /^VF-\d\d$/.test(card.withPeer), 'the work card names the partner');
  assert.ok(a.peers.some((p) => p.closeness > P.peers.relay.closeness), 'closeness grows');
  // 生配信をする人のコラボは定期の配信になる。
  const streamer = run(activityGame({ setup: { format: 'stream', liveMode: 'regular' }, params }), 12);
  assert.ok(streamer.state.areas.activity.streams.recent.some((s) => s.with) || peerRecords(streamer, 'activity.peer.collab').every((e) => e.args.mode === 'stream'));
});

test('content: 共有した出来事がないと疎遠になり、疎遠の仲間とのコラボは「久しぶり」として活動に戻し、発言が付く（CONTENT D3）', () => {
  const params = paramsWith({
    ...choicesWith(),
    'peers.relay': { ...P.peers.relay, monthly: 1, newPeer: 1 },
    'peers.collab': { ...P.peers.collab, monthly: 0.3 },
    'peers.distantMonths': 1,
  });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 36);
  const reunions = peerRecords(game, 'activity.peer.collab').filter((e) => e.args.reunion);
  assert.ok(reunions.length > 0, 'some reunion collabs');
  for (const e of reunions) assert.ok(Number.isSafeInteger(e.lineNo), 'a reunion has a line');
  assert.ok(game.view('events', { track: 'v' }).some((e) => e.text.startsWith('久しぶりに')));
});

test('AT79（一部）: 切り抜きは公開済みの作品か直近の配信だけを元にし、投稿者は名義に1人（EV06）', () => {
  const params = paramsWith({ ...choicesWith(), 'peers.clip': { ...P.peers.clip, monthly: 1, minViews: 0 } });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 12);
  const s = game.state;
  const clips = peerRecords(game, 'activity.peer.clip');
  assert.ok(clips.length >= 6, `${clips.length} clips`);
  const clippers = s.areas.activity.peers.filter((p) => p.kind === 'clipper');
  assert.equal(clippers.length, 1);
  for (const e of clips) {
    assert.equal(e.args.peerKind, 'clipper');
    if (e.args.source === 'work') {
      const release = s.releases.find((r) => r.kind === e.args.kind && r.data && r.data.no === e.args.no && r.channelId === s.areas.activity.channelId);
      assert.ok(release && release.status === 'published' && release.publishDate <= e.date, `a published source for ${e.id}`);
    } else assert.equal(e.args.source, 'stream');
  }
});

test('content: 出会って24か月を過ぎた仲間は卒業することがあり、見送りの記録は発言付きで、その後はコラボの相手にならない（EV90）', () => {
  const params = paramsWith({
    ...choicesWith(),
    'peers.relay': { ...P.peers.relay, monthly: 1, newPeer: 1 },
    'peers.graduate': { ...P.peers.graduate, monthly: 1, afterMonths: 3 },
    'peers.collab': { ...P.peers.collab, monthly: 1 },
  });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 18);
  const grads = peerRecords(game, 'activity.peer.graduate');
  assert.ok(grads.length > 0);
  const a = game.state.areas.activity;
  for (const e of grads) {
    const p = a.peers.find((x) => x.id === e.args.peerId);
    assert.equal(p.state, 'graduated');
    assert.ok(Number.isSafeInteger(e.lineNo));
    assert.ok(!peerRecords(game, 'activity.peer.collab').some((c) => c.args.peerId === p.id && c.date > e.date), 'no collab after the graduation');
  }
});

test('content: 結果の節「仲間との関係」は仲間ごとの出会いと共有した出来事と今の状態を書き、仲間がいなければそう書く（CONTENT D5）', () => {
  const params = paramsWith({ ...choicesWith(), 'peers.relay': { ...P.peers.relay, monthly: 1, newPeer: 1 }, 'peers.collab': { ...P.peers.collab, monthly: 1 } });
  const game = run(activityGame({ setup: { format: 'video' }, params }), 8);
  game.endObservation();
  game.finishEpilogue();
  const section = game.view('summary').sections.find((x) => x.id === 'activity.peers');
  assert.equal(section.title, '仲間との関係');
  const rows = section.blocks.find((b) => b.type === 'rows').rows;
  assert.equal(rows.length, game.state.areas.activity.peers.length);
  assert.ok(rows.every((r) => /^VF-\d\d（リレー企画で知り合った）。/.test(r.text) && r.text.endsWith('。')), rows.map((r) => r.text).join(' / '));
  assert.ok(rows.some((r) => r.text.includes('コラボ')));
  const none = run(activityGame({ setup: { format: 'video' }, params: paramsWith(choicesWith()) }), 2);
  none.endObservation();
  none.finishEpilogue();
  const empty = none.view('summary').sections.find((x) => x.id === 'activity.peers');
  assert.equal(empty.blocks[0].text, 'この人生では、繰り返し一緒に活動する仲間はいなかった。');
});
