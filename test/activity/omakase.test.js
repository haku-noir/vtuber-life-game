// 活動の選択のおまかせ（OMAKASE D3、D4）と、設定を生かした企画の確かめ（OMAKASE D8、AT106 の活動の部分）。
// 規則は調整値 omakase.videoToLive・omakase.formatReview。核の score に渡し、条件と活動の理由の行を足す。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISPOSITION_AXES, DISTANCES, score } from '../../src/core/omakase.js';
import { buildRegistry } from '../../src/core/registry.js';
import { makeGame } from '../helpers/game.js';
import { loadParams } from '../helpers/params.js';
import { stubPerson } from '../helpers/stubAreas.js';
import activity from '../../src/activity/index.js';
import { render } from '../../src/activity/text.js';
import { OCCASION_EVENTS } from '../../src/activity/occasions.js';
import { loadParamSet } from '../../src/core/params.js';
import { activitySetup, choicesWith, paramsWith, testLife } from './support.js';

const VALUES = loadParams().values;
const P = VALUES.activity;
const CORE = VALUES.core.omakase;
const AREAS = [stubPerson, activity, testLife()];
const CHOICES = buildRegistry(AREAS).finalize().choices;

const flat = (v) => Object.fromEntries(DISPOSITION_AXES.map((a) => [a, v]));
// 試す気質: すべて0、すべて1、すべて0.5、1つの軸だけ0か1。
const DISPOSITIONS = [flat(0), flat(1), flat(0.5), ...DISPOSITION_AXES.flatMap((a) => [{ ...flat(0.5), [a]: 0 }, { ...flat(0.5), [a]: 1 }])];
const pickCtx = (disposition, distance) => ({ params: P, omakase: { disposition, distance, score: (rule) => score(rule, { disposition, distance, params: CORE }) } });
const pick = (choiceId, inst, disposition = flat(0.5), distance = 'balanced') => CHOICES.get(choiceId).omakase.pick(pickCtx(disposition, distance), inst);
const optionsOf = (ids) => ids.map((id) => ({ id }));
const weightOf = (res, id) => res.options.find((o) => o.id === id).weight;
const keysOf = (res, id) => res.options.find((o) => o.id === id).because.map((b) => b.textKey);

test('activity: おまかせの規則は、どの気質と距離感でも、出せる選択肢のすべてに正の重みを持つ（どの選択肢も選ばれ得る）', () => {
  const targets = Object.values(P.choices.formatReview.targets).flatMap((byFormat) => Object.values(byFormat).flat());
  const reviewIds = [...new Set(['keep', ...targets, 'pace_calm', 'pace_normal'])];
  for (const disposition of DISPOSITIONS) {
    for (const distance of DISTANCES) {
      const v = pick('activity.video_to_live', { args: { affordable: true }, options: optionsOf(['trial', 'regular', 'keep']) }, disposition, distance);
      for (const o of v.options) assert.ok(Number.isFinite(o.weight) && o.weight > 0, `video_to_live ${o.id} ${distance}`);
      const r = pick('activity.format_review', { args: {}, options: optionsOf(reviewIds) }, disposition, distance);
      for (const o of r.options) assert.ok(Number.isFinite(o.weight) && o.weight > 0, `format_review ${o.id} ${distance}`);
    }
  }
  // 規則は D4 の表の選択肢だけを持つ（形式の行き先は1つの規則 to）。
  assert.deepEqual(Object.keys(P.omakase.videoToLive).sort(), ['keep', 'regular', 'trial']);
  assert.deepEqual(Object.keys(P.omakase.formatReview).sort(), ['keep', 'pace_calm', 'pace_normal', 'stop_live', 'to', 'to_stream']);
});

test('activity: 準備の費用が払えないと、おまかせは定期の配信を選ばず、続ける選択肢の理由の先頭に費用の行を置く', () => {
  const options = optionsOf(['trial', 'regular', 'keep']);
  for (const disposition of DISPOSITIONS) {
    const short = pick('activity.video_to_live', { args: { affordable: false }, options }, disposition, 'career');
    assert.equal(weightOf(short, 'regular'), 0);
    assert.ok(weightOf(short, 'trial') > 0 && weightOf(short, 'keep') > 0);
    assert.equal(keysOf(short, 'keep')[0], 'activity.omakase.prepCost');
    const ok = pick('activity.video_to_live', { args: { affordable: true }, options }, disposition, 'career');
    assert.ok(!keysOf(ok, 'keep').includes('activity.omakase.prepCost'));
  }
  // 気質と距離感の傾向: 専業志向で人と関わるのが好きな人は、趣味で慎重な人より定期の配信の重みが大きい。
  const eager = pick('activity.video_to_live', { args: { affordable: true }, options }, { ...flat(0.5), sociability: 1, competitiveness: 1, caution: 0 }, 'career');
  const careful = pick('activity.video_to_live', { args: { affordable: true }, options }, { ...flat(0.5), sociability: 0, competitiveness: 0, caution: 1 }, 'hobby');
  assert.ok(weightOf(eager, 'regular') > weightOf(careful, 'regular') * 4);
  assert.ok(weightOf(careful, 'keep') > weightOf(eager, 'keep') * 2);
  assert.deepEqual(keysOf(eager, 'regular'), ['core.omakase.axis', 'core.omakase.axis', 'core.omakase.distance']);
});

test('activity: 形式の見直しのおまかせは、ペースを落とす選択肢に疲れの理由、戻す選択肢に疲れが抜けた理由を先頭に置き、理由の文を持つ', () => {
  const res = pick('activity.format_review', { args: {}, options: optionsOf(['keep', 'to_music', 'stop_live', 'pace_calm']) });
  assert.equal(keysOf(res, 'pace_calm')[0], 'activity.omakase.tired');
  assert.ok(!keysOf(res, 'keep').some((k) => k.startsWith('activity.')));
  const back = pick('activity.format_review', { args: {}, options: optionsOf(['keep', 'to_stream', 'pace_normal']) });
  assert.equal(keysOf(back, 'pace_normal')[0], 'activity.omakase.rested');
  // 行き先の形式はどれも同じ規則 to で、配信を中心にする to_stream だけ別の規則。
  const d = { ...flat(0.5), curiosity: 1, sociability: 0 };
  const many = pick('activity.format_review', { args: {}, options: optionsOf(['to_video', 'to_music', 'to_shorts', 'to_stream']) }, d);
  assert.equal(weightOf(many, 'to_video'), weightOf(many, 'to_music'));
  assert.equal(weightOf(many, 'to_video'), weightOf(many, 'to_shorts'));
  assert.notEqual(weightOf(many, 'to_stream'), weightOf(many, 'to_video'));
  assert.equal(render('activity.omakase.prepCost'), '準備の費用が今の資金を超える');
  assert.equal(render('activity.omakase.tired'), '疲れがたまっている');
  assert.equal(render('activity.omakase.rested'), '疲れが抜けている');
});

test('activity: おまかせを入れた人生では、活動の2つの選択は止まらずに決まり、記録に決めた人と理由の文が残る', () => {
  const params = paramsWith(choicesWith({ videoToLive: { monthlyChance: 1, renotifyMonths: 3 }, formatReview: { monthlyChance: 1, minMonthsSinceDebut: 3, minMonthsSinceChange: 3, renotifyMonths: 3 } }));
  let decided = 0;
  for (const seed of [1, 2, 3]) {
    const setup = activitySetup({ seed, format: 'video', distance: ['hobby', 'balanced', 'career'][seed - 1] });
    setup.person.coreDisposition = Object.fromEntries(DISPOSITION_AXES.map((a, i) => [a, ((seed * 7 + i * 3) % 10) / 10]));
    const game = makeGame({ setup, areas: AREAS, params });
    game.act('core.omakase', { on: true });
    const end = game.state.run.startDate + 4 * 365;
    for (let i = 0; i < 20000 && game.state.run.date < end && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
      assert.notEqual(game.status, 'CHOICE', `stopped at ${game.state.pending && game.state.pending.choiceId}`);
      game.advance();
    }
    const auto = game.state.events.filter((e) => e.choice && e.choice.by === 'omakase');
    const rows = game.view('events');
    for (const e of auto) {
      const row = rows.find((r) => r.id === e.id);
      assert.equal(row.decidedBy, 'omakase');
      assert.ok(row.because.length >= 1 && row.because.every((t) => typeof t === 'string' && t.length > 0), JSON.stringify(e.choice.because));
      if (e.choice.choiceId === 'activity.video_to_live' && e.args.affordable === false) assert.notEqual(e.choice.optionId, 'regular');
    }
    assert.ok(new Set(auto.map((e) => e.choice.choiceId)).size >= 1);
    decided += auto.length;
  }
  assert.ok(decided >= 6, `${decided} decisions`);
});

// AT106（一部）: 種族（SP<番号>）と一人称（CS01_<番号>）の候補 id は、活動・生活・夢・年代の調整値にない。
test('AT106（一部: 調整値の候補 id、設定を生かした企画の効果）: 活動・生活・夢・年代の調整値に種族と一人称の候補 id がなく、設定にちなむ企画の値を持たない', () => {
  for (const area of ['activity', 'life', 'dream', 'era']) {
    const text = readFileSync(new URL(`../../params/${area}.json`, import.meta.url), 'utf8');
    assert.ok(!/\bSP\d+\b/.test(text), `${area} has a species id`);
    assert.ok(!/\bCS01_\d+\b/.test(text), `${area} has a first-person id`);
  }
  assert.equal(P.occasions.motifGain, undefined, 'the motif project has no gain of its own');
});

test('AT106（一部: 調整値の候補 id、設定を生かした企画の効果）: 設定にちなむ企画は公開物・配信・台帳・技術を変えず、仲間の親しさをリレー企画と同じ値だけ足す', () => {
  const GAIN = 7;
  const params = paramsWith({
    ...choicesWith(),
    'occasions': { ...P.occasions, selfIntro: 0, motifProject: 1, fanArt: 0, endurance: 0, advice: 0 },
    'peers.relay': { ...P.peers.relay, monthly: 1, newPeer: 0.5, gain: GAIN },
    'peers.collab': { ...P.peers.collab, monthly: 0 },
    'peers.contest': { ...P.peers.contest, monthly: 0 },
    'peers.clip': { ...P.peers.clip, monthly: 0 },
    'peers.graduate': { ...P.peers.graduate, monthly: 0 },
  });
  const run = (profile) => {
    const setup = activitySetup({ format: 'video' });
    if (profile) setup.runSetup.characterProfile = profile;
    const game = makeGame({ setup, areas: AREAS, params });
    const end = game.state.run.startDate + 2 * 365;
    for (let i = 0; i < 20000 && game.state.run.date < end && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
      if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
      else game.advance();
    }
    return game;
  };
  const motif = run({ species: 'SP07', tags: 'CS09_00' });
  const plain = run(null);
  const recs = (game, key) => game.state.events.filter((e) => e.textKey === key);
  const withPeer = recs(motif, 'activity.motifProject').filter((e) => e.args.peerId);
  assert.ok(withPeer.length >= 3, `${withPeer.length} motif projects with a peer`);
  assert.equal(recs(plain, 'activity.motifProject').length, 0);
  // 親しさ = 出会ったときの値 + リレー企画と設定にちなむ企画の回数 × リレー企画の値（上限100）。
  const a = motif.state.areas.activity;
  for (const p of a.peers) {
    const touches = recs(motif, 'activity.peer.relay').filter((e) => e.args.peerId === p.id && e.args.newPeer === false).length
      + withPeer.filter((e) => e.args.peerId === p.id).length;
    assert.equal(p.closeness, Math.min(100, P.peers.relay.closeness + touches * GAIN), `${p.id} closeness`);
  }
  // 企画の処理は、選んだ仲間の親しさと最後に関わった日（疎遠なら活動中に戻す）のほか、公開物・配信・台帳・技術・
  // 登録者・週の数を変えない（数値が種族と一人称によらないことは AT105 の試験が確かめている）。
  const def = OCCASION_EVENTS.find((d) => d.id === 'activity.motifProject');
  const before = JSON.parse(JSON.stringify(motif.state));
  const state = JSON.parse(JSON.stringify(motif.state));
  const date = state.run.date;
  const res = def.apply({ state, params: loadParamSet(params).values.activity, date, rng: { uniform: () => 0.5 } });
  const id = res.args.peerId;
  assert.ok(id, 'a peer joined the motif project');
  const i = state.areas.activity.peers.findIndex((p) => p.id === id);
  const old = before.areas.activity.peers[i];
  assert.equal(state.areas.activity.peers[i].closeness, Math.min(100, old.closeness + GAIN));
  assert.equal(state.areas.activity.peers[i].lastDay, date);
  before.areas.activity.peers[i] = { ...old, closeness: state.areas.activity.peers[i].closeness, lastDay: date, state: 'active', stateSinceDay: old.state === 'distant' ? date : old.stateSinceDay };
  assert.deepEqual(state, before);
  assert.ok(plain.state.areas.activity.peers.length >= 1);
});
