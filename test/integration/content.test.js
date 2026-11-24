// 内容の拡張の通し試験（CONTENT D1〜D8 の作業4）: 実際の人物・年代・活動・生活・夢で、仲間と関係の連鎖、活動の機会の出来事、
// 重い出来事、後日談の仲間のカード、結果の節「仲間との関係」が人生の中で起こり、同じ操作の列と保存・読込みで同じになる（AT14（一部））。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadGame, startRun as startRunEngine } from '../../src/core/engine.js';
import { answerKeyed, replayOps } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { AREAS, answerFor, runLife, runSetup, setupFor } from './support.js';

const PEER = (e) => e.area === 'activity' && e.args && typeof e.args.peerId === 'string';
const OCCASIONS = ['activity.costume', 'activity.anniversary', 'activity.birthday', 'activity.selfIntro', 'activity.motifProject', 'activity.fanArt', 'activity.endurance', 'activity.advice'];
const count = (s, key) => s.events.filter((e) => e.textKey === key).length;

// 仲間・機会の出来事（誕生日とファンアートを含む）・重い出来事のそろった人生（answerKeyed）。
function richSeed() {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = runLife(seed, 'keyed').game.state;
    const ok = s.events.filter(PEER).length >= 5 && count(s, 'activity.birthday') > 0 && count(s, 'activity.fanArt') > 0
      && s.decisions.some((d) => String(d.choiceId).startsWith('life.heavy.') && d.status === 'answered');
    if (ok) return seed;
  }
  throw new Error('no life with peers, occasions and heavy events');
}

test('AT14（一部）: 仲間と機会の出来事と重い出来事を含む人生が、同じ開始設定と操作の列から同じになり、途中の保存と読込みの後も同じ', () => {
  const seed = richSeed();
  const life = runLife(seed, 'keyed');
  const params = loadParamFiles();
  const again = replayOps({ setup: life.setup, opLog: life.game.state.opLog, areas: AREAS, params, options: { strict: false } });
  assert.equal(stateHash(again.state), stateHash(life.game.state));
  assert.deepEqual(again.state.events.filter(PEER), life.game.state.events.filter(PEER));
  assert.deepEqual(again.state.areas.activity.peers, life.game.state.areas.activity.peers);

  // 仲間の記録ができた後の重大選択（重い出来事を含む）と、週の途中で保存し、読み込んで続けても同じ結果になる。
  const answer = answerFor('keyed', seed);
  const game = startRunEngine({ params, setup: life.setup, areas: AREAS, options: { strict: false } });
  const savedAt = [];
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    const s = game.state;
    const peers = s.events.some(PEER);
    const heavy = game.status === 'CHOICE' && s.pending.choiceId.startsWith('life.heavy.');
    const midweek = game.status === 'RUNNING' && peers && s.week && s.run.date > s.week.startDate && s.run.stepCount > 400;
    const kind = (heavy && peers && !savedAt.includes('heavy') && 'heavy') || (midweek && !savedAt.includes('midweek') && 'midweek') || null;
    if (kind) {
      savedAt.push(kind);
      const loaded = loadGame({ params, text: game.save(), areas: AREAS });
      assert.equal(loaded.ok, true, loaded.detail);
      const g = loaded.game;
      for (let k = 0; k < 20000 && (g.status === 'RUNNING' || g.status === 'CHOICE'); k += 1) {
        if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answer(g.state.pending));
        else g.advance();
      }
      if (g.status === 'EPILOGUE') g.finishEpilogue();
      assert.equal(stateHash(g.state), stateHash(life.game.state), kind);
    }
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, answer(game.state.pending));
    else game.advance();
  }
  assert.deepEqual(savedAt.sort(), ['heavy', 'midweek']);
});

test('content: 通しの人生で仲間の出来事・機会の出来事・重い出来事が起こり、結果の節「仲間との関係」が仲間を1人1行で書く', (t) => {
  const seen = new Set();
  let heavy = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const life = runLife(seed, 'keyed');
    const s = life.game.state;
    for (const e of s.events) if (e.area === 'activity' && e.textKey) seen.add(e.textKey);
    heavy += s.decisions.filter((d) => String(d.choiceId).startsWith('life.heavy.') && d.status === 'answered').length;
    // 仲間の記録は生活に渡す引数を持ち、状態の仲間と同じ名前（LIFE D16）。
    for (const e of s.events.filter(PEER)) {
      const p = s.areas.activity.peers.find((x) => x.id === e.args.peerId);
      assert.ok(p && p.label === e.args.peer && p.kind === e.args.peerKind, `${e.id}`);
    }
    const section = life.game.view('summary').sections.find((x) => x.id === 'activity.peers');
    assert.equal(section.title, '仲間との関係');
    const rows = section.blocks.filter((b) => b.type === 'rows').reduce((n, b) => n + b.rows.length, 0);
    assert.equal(rows, s.areas.activity.peers.length, `seed ${seed}`);
  }
  for (const key of ['activity.peer.relay', 'activity.peer.collab', 'activity.peer.clip', ...OCCASIONS.filter((k) => k !== 'activity.endurance' && k !== 'activity.motifProject')]) {
    assert.ok(seen.has(key), `${key} occurs in the first 8 lives`);
  }
  assert.ok(heavy > 0, 'heavy events occur');
  t.diagnostic(`content keys seen: ${[...seen].filter((k) => k.startsWith('activity.peer.') || OCCASIONS.includes(k)).sort().join(', ')}; heavy choices ${heavy}`);
});

// 後日談は2〜4枚で、任意のカードは代表作（e3）・名義の交代（e6）・仲間（e7）の順に入る（LIFE D11）ので、4枚がすでに埋まって
// いれば仲間のカードは入らない。
test('content: 活動を終えて後日談になる人生では、仲間との記録が2件以上あれば（後日談の枚数に空きがあれば）仲間のカードが出て、その根拠は仲間の記録（CONTENT D6、LIFE D16）', (t) => {
  const params = loadParamFiles();
  const min = params.life.entries['epilogue.peerMinEvents'].value;
  let afterword = 0;
  let qualifying = 0;
  let shown = 0;
  for (let seed = 1; seed <= 30 && shown < 2; seed += 1) {
    const keyed = answerKeyed(seed);
    const answer = (p) => (p.choiceId === 'life.end.consider' && p.instance.options.some((o) => o.id === 'end') ? 'end' : keyed(p));
    const game = runSetup(setupFor(seed, params), answer, params);
    const s = game.state;
    if (s.epilogue.kind !== 'afterword') continue;
    afterword += 1;
    const byPeer = {};
    for (const e of s.events.filter(PEER)) (byPeer[e.args.peerId] ??= []).push(e);
    const top = Object.values(byPeer).sort((a, b) => b.length - a.length)[0] ?? [];
    const card = s.epilogue.cards.find((c) => c.id === 'e7');
    if (top.length >= min) {
      qualifying += 1;
      const others = s.epilogue.cards.filter((c) => c.id !== 'e7').length;
      assert.ok(card || others >= 4, `seed ${seed}: the peer card appears unless four cards are already there`);
    }
    if (card) {
      shown += 1;
      const ids = new Set(s.events.filter(PEER).map((e) => e.id));
      assert.ok(card.basis.length > 0 && card.basis.every((id) => ids.has(id)), 'the basis is peer records');
      const text = game.view('epilogue').cards.find((c) => c.id === 'e7').text;
      assert.ok(text.includes(top[0].args.peer), text);
    }
  }
  assert.ok(shown >= 2, `${shown} peer cards`);
  t.diagnostic(`afterword lives ${afterword}, with a peer of ${min}+ records ${qualifying}, peer cards ${shown}`);
});
