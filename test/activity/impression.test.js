// 作品・配信コメントの呼び名（EXPRESSION D9。ACTIVITY D7）と、配信コメントの量（AT81）。
// 呼び名は公開表現の記録 expression.nickname から、その名義でその日より前に定着した語だけを使う。総数と表示の上限は変えない。

import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { AREAS } from '../../src/areas.js';
import { startRun } from '../../src/core/engine.js';
import { bindRng } from '../../src/core/rng.js';
import { impressionCandidates, releaseComments, streamComments } from '../../src/activity/comments.js';
import { expectedChat } from '../../src/activity/streams.js';
import { answerKeyed } from '../helpers/game.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

const P = loadParams().values.activity;
const FILES = loadParamFiles();
const rng = bindRng('display', 12345);
const work = (id, extra = {}) => ({ id, kind: 'video', vx: 1000, pub: 100, rd: { start: null }, buzz: null, ...extra });

test('AT82（一部）: 作品・配信コメントの呼び名の候補は渡された呼び名だけで、表示する数と総数は呼び名のない場合と同じ。話題・再発見中の作品には混ぜない', () => {
  const words = ['勝負師', '早口の人'];
  const cands = impressionCandidates(words, 'stream');
  assert.ok(cands.length > 0 && cands.every((t) => words.some((w) => t.includes(w))));
  assert.deepEqual(impressionCandidates([], 'release'), []);
  let used = 0;
  for (let i = 0; i < 200; i += 1) {
    const w = work(`rl${String(i).padStart(4, '0')}`);
    const a = releaseComments({ params: P, displayRng: rng }, w, '雑談', 300, null, words);
    const b = releaseComments({ params: P, displayRng: rng }, w, '雑談', 300, null, []);
    assert.equal(a.total, b.total);
    assert.equal(a.shown.length, b.shown.length);
    const nick = a.shown.filter((t) => words.some((x) => t.includes(x)));
    assert.ok(nick.length <= P.comments.impressionMax);
    if (nick.length > 0) used += 1;
    for (const t of a.shown) if (!nick.includes(t)) assert.ok(b.shown.includes(t) || !words.some((x) => t.includes(x)));
    const s = { day: 500 + i, kind: 'regular', minutes: 60, average: 20, chat: 30 };
    const sa = streamComments({ params: P, displayRng: rng }, s, i, null, words);
    const sb = streamComments({ params: P, displayRng: rng }, s, i, null, []);
    assert.equal(sa.total, sb.total);
    assert.equal(sa.shown.length, sb.shown.length);
  }
  // 表示用の乱数で impressionShare（0.3）の割合ほど混ざる。
  assert.ok(used > 200 * P.comments.impressionShare * 0.6 && used < 200 * P.comments.impressionShare * 1.4, `${used}`);
  for (const situation of [{ buzz: { start: 290, eventId: 'ev000001' } }, { rd: { start: 280 } }]) {
    for (let i = 0; i < 50; i += 1) {
      const c = releaseComments({ params: P, displayRng: rng }, work(`rb${i}`, situation), '雑談', 300, null, words);
      assert.ok(c.shown.every((t) => !words.some((x) => t.includes(x))), JSON.stringify(c.shown));
    }
  }
});

test('activity: 旧作と再発見中の作品のコメントには、声の候補（視聴者からの呼び方）にも呼び名の候補にも「新作」が出ない', () => {
  const voice = { viewerCall: '先生', fanName: null, mark: null, speciesId: null };
  const words = ['勝負師'];
  let voiced = 0;
  for (const situation of [{ pub: -10000 }, { pub: -10000, rd: { start: 280 } }]) {
    for (let i = 0; i < 300; i += 1) {
      const c = releaseComments({ params: P, displayRng: rng }, work(`ro${i}`, situation), '雑談', 300, voice, words);
      for (const t of c.shown) assert.ok(!t.includes('新作'), t);
      if (c.shown.some((t) => t.includes('先生'))) voiced += 1;
    }
  }
  assert.ok(voiced > 0);
  // 新作には「新作」の形の声が出る。
  const fresh = [];
  for (let i = 0; i < 300; i += 1) fresh.push(...releaseComments({ params: P, displayRng: rng }, work(`rn${i}`, { pub: 290 }), '雑談', 300, voice, words).shown);
  assert.ok(fresh.includes('先生の新作だ'));
});

test('AT81: 同接0・配信なしならライブチャットがなく、同じ条件で同接が増えると配信コメントの期待量が増える。コメントの文は総数を超えない', () => {
  assert.equal(expectedChat(P, 0, 90), 0);
  assert.ok(expectedChat(P, 30, 90) > expectedChat(P, 10, 90));
  const none = streamComments({ params: P, displayRng: rng }, { day: 1, kind: 'regular', minutes: 60, average: 0, chat: 0 }, 1, null, ['勝負師']);
  assert.deepEqual([none.total, none.shown.length], [0, 0]);
  const few = streamComments({ params: P, displayRng: rng }, { day: 2, kind: 'regular', minutes: 60, average: 1, chat: 2 }, 2, null, ['勝負師']);
  assert.ok(few.shown.length <= 2);
});

// 見せたいキャラを選んだ実際の人生（呼び名が定着しやすい）。
function life(master) {
  let setup = api.quickStart({ params: FILES, seeds: api.seedsFromMaster(master) });
  setup = api.pickSetupItem({ params: FILES, setup, key: 'v.personaStyle.primary', id: 'PT22' });
  return startRun({ params: FILES, setup, areas: AREAS, options: { strict: false } });
}

function nicknamesBefore(state, personaId, day) {
  return state.events.filter((e) => e.textKey === 'expression.nickname' && e.args.personaId === personaId && e.date < day).map((e) => e.args.word);
}

test('AT82（一部）、AT85（一部）: 実際の人生の作品・配信コメントは、その名義でその日より前に定着した呼び名だけを使い、コメントを読んでも読まなくても人生は同じ', () => {
  let found = false;
  for (let m = 1; m <= 12 && !found; m += 1) {
    const a = life(m);
    const b = life(m);
    const answer = answerKeyed(m);
    for (let i = 0; i < 20000 && (a.status === 'RUNNING' || a.status === 'CHOICE'); i += 1) {
      for (const g of [a, b]) {
        if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answer(g.state.pending));
        else if (g.status === 'RUNNING') g.advance();
      }
      if (i % 40 !== 0) continue;
      const streams = a.view('activity.streams').items;
      for (const s of streams.slice(0, 3)) {
        const c = a.view('activity.comments', { target: 'stream', index: s.index ?? 0 });
        assert.ok(c.shown.length <= c.total);
      }
      for (const w of a.view('activity.works', { sort: 'recent', limit: 3 }).items) a.view('activity.comments', { target: 'release', id: w.id });
    }
    assert.equal(a.save(), b.save());
    const state = a.state;
    const all = state.events.filter((e) => e.textKey === 'expression.nickname');
    if (all.length === 0) continue;
    found = true;
    const words = new Set(all.map((e) => e.args.word));
    const pid = state.personas[0].id;
    for (const w of a.view('activity.works', { sort: 'top', limit: 30 }).items) {
      const c = a.view('activity.comments', { target: 'release', id: w.id });
      const allowed = nicknamesBefore(state, pid, state.run.date);
      for (const t of c.shown) for (const x of words) if (t.includes(x)) assert.ok(allowed.includes(x), `${x} in ${t}`);
    }
  }
  assert.ok(found, 'a life with nicknames');
});
