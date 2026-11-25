// 実際の領域で動かした人生の公開表現（EXPRESSION D4〜D9、D12）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from '../../src/areas.js';
import { buildRegistry } from '../../src/core/registry.js';
import { answerWith, answerKeyed } from '../helpers/game.js';
import { PARAMS, XP, records, runLife, setupWith, startLife, xOf } from './support.js';
import * as api from '../../src/api.js';
import { gapOf, startStability } from '../../src/expression/styles.js';

const VIDEO_ONLY = answerWith({
  'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back', 'activity.video_to_live': 'keep', 'activity.format_review': 'keep',
}, answerKeyed(3));
const CAREERS = answerWith({
  'era.agency.offer': 'join', 'era.audition': 'apply', 'era.independence': 'leave', 'era.agency.dissolve': 'reborn',
  'life.end.consider': 'reborn', 'life.rest.return': 'back', 'life.family.return': 'back',
}, answerKeyed(5));

function findSeed(test, from = 1, to = 200) {
  for (let m = from; m <= to; m += 1) if (test(setupWith(m))) return m;
  throw new Error('no seed');
}

test('AT78（一部）: 表現の出来事は日常の記録で止まらない。公開表現が登録する重大な選択は話題化の重い局面だけ', () => {
  const t = buildRegistry(AREAS).finalize();
  const own = [...t.choices.values()].filter((c) => c.area === 'expression').map((c) => c.id);
  assert.deepEqual(own, ['expression.topic.heavy']);
  assert.ok([...t.eventDefs.values()].filter((d) => d.area === 'expression').every((d) => d.category === 'daily'));
  const game = runLife(startLife(setupWith(9, 'PT08+PT16')));
  const mine = records(game);
  assert.ok(mine.length > 0);
  for (const e of mine) {
    assert.notEqual(e.category, 'major', e.textKey);
    assert.equal(e.choice, null);
  }
  const stops = game.state.decisions.filter((d) => d.status === 'answered' && d.choiceId.startsWith('expression.'));
  assert.ok(stops.every((d) => d.choiceId === 'expression.topic.heavy'));
});

test('AT80（一部）: 配信しない動画だけの人生でも、作品の公開の場面で印象が変わり、liveMode は off のまま', () => {
  const m = findSeed((s) => s.runSetup.persona.format === 'video' && s.runSetup.persona.liveMode === 'off');
  const setup = api.pickSetupItem({ params: PARAMS, setup: setupWith(m), key: 'v.personaStyle.primary', id: 'PT17' });
  const game = runLife(startLife(setup), { answer: VIDEO_ONLY });
  const p = game.state.personas[0];
  assert.equal(p.liveMode, 'off');
  const entry = xOf(game).personas[p.id];
  assert.ok(Object.keys(entry.impression.tags).length > 0);
  // 生の場面（配信・PON・素の一人称）は作らない。
  for (const e of records(game)) {
    if (!e.args || e.args.personaId !== p.id) continue;
    assert.ok(!['debut', 'trial', 'special', 'week', 'endurance'].includes(e.args.scene), e.args.scene);
    assert.notEqual(e.args.form, 'firstPerson');
  }
});

test('AT77（一部）、AT83: 対照的な見せ方は公開の月の積み重ねで安定に向かい、演出と自然な反応を分けて記録し、本性と断定しない', () => {
  const setup = setupWith(12, 'PT03+PT02');
  const game = runLife(startLife(setup));
  const x = xOf(game);
  const entry = x.personas[game.state.personas[0].id];
  const style = entry.styles[0];
  const s0 = startStability(gapOf(style, setup.person.coreDisposition, XP), 0, XP);
  assert.ok(s0 < 1 && entry.s > s0, `${s0} -> ${entry.s}`);
  const settled = records(game, 'expression.settled');
  assert.ok(settled.length >= 1, 'settled at least once');
  assert.ok(settled.every((e) => e.visibility === 'private' && e.track === 'life'));
  assert.ok(x.acting.exp > 0);
  const pub = records(game).filter((e) => e.visibility === 'public' && ['staged', 'spontaneous'].includes(e.args.origin));
  assert.ok(pub.some((e) => e.args.origin === 'staged') && pub.some((e) => e.args.origin === 'spontaneous'));
  const card = game.view('expression.card');
  assert.ok(['まだ慣れない', '馴染んできた', '板についた'].includes(card.stage));
  for (const r of card.regulars) assert.equal(r.staged + r.spontaneous <= r.count, true);
});

test('AT110（一部）: 普段の一人称（EV69）は公開の生の場面の記録の引数だけに入り、普段の言い回しは全期間で変わらない', () => {
  const m = findSeed((s) => s.runSetup.persona.liveMode !== 'off');
  const setup = setupWith(m, 'PT19');
  const game = runLife(startLife(setup));
  assert.deepEqual(game.state.setup.person.naturalSpeech, setup.person.naturalSpeech);
  for (const e of game.state.events) {
    if (e.args && e.args.natural) {
      assert.equal(e.textKey, 'expression.slip');
      assert.equal(e.visibility, 'public');
      assert.deepEqual(e.args.natural, setup.person.naturalSpeech);
    }
  }
});

test('AT85（一部）: 読取り（カード・反応・見直し）を何度呼んでも、呼ばなくても、人生は同じ', () => {
  const setup = setupWith(8, 'PT05');
  const a = startLife(setup);
  const b = startLife(setup);
  for (let i = 0; i < 400 && a.status !== 'RESULT'; i += 1) {
    for (const g of [a, b]) {
      if (g.status === 'CHOICE') g.choose(g.state.pending.decisionId, answerKeyed(1)(g.state.pending));
      else if (g.status === 'RUNNING') g.advance();
    }
    const ids = a.state.events.slice(-20).map((e) => e.id);
    a.view('expression.reactions', { ids });
    a.view('expression.card');
    a.view('expression.review');
  }
  assert.equal(a.save(), b.save());
});

test('expression: 後継の名義は前の名義の見せ方を引き継ぎ、空の印象で始まり、経験は人物ごとに続く。結果の節「キャラと印象の歩み」', () => {
  let game = null;
  for (let m = 1; m <= 40 && !game; m += 1) {
    const g = runLife(startLife(setupWith(m, 'PT13')), { answer: CAREERS });
    if (g.state.personas.length >= 2) game = g;
  }
  assert.ok(game, 'a life with a successor persona');
  const x = xOf(game);
  const [first, second] = game.state.personas;
  const e2 = x.personas[second.id];
  assert.equal(e2.styles[0].origin, 'successor');
  assert.equal(e2.styles[0].primary, x.personas[first.id].styles.at(-1).primary);
  // 後継の印象は、その名義の公開の記録だけ（前の名義の呼び名を使わない）。
  const firstWords = x.personas[first.id].impression.nicknames.map((n) => n.word);
  for (const n of e2.impression.nicknames) assert.ok(!firstWords.includes(n.word) || records(game, 'expression.nickname').some((e) => e.args.personaId === second.id && e.args.word === n.word));
  if (second.debutDay !== null && second.debutDay < game.state.run.endDate) {
    assert.ok(records(game, 'expression.style.successor').some((e) => e.args.personaId === second.id));
  }
  const summary = game.view('summary').sections.find((s) => s.area === 'expression');
  assert.equal(summary.title, 'キャラと印象の歩み');
  assert.ok(summary.blocks.some((b) => b.type === 'rows' && b.rows.some((r) => r.text.startsWith('始めの見せ方: 元気・熱血'))));
});

test('expression: 候補表の読取りはゲームを作る前にも読め、見せ方の候補と言い換えの名前を返す', () => {
  const v = api.setupView('expression.styles', { params: PARAMS });
  assert.equal(v.styles.length, 35);
  assert.equal(v.natural.label, '自然体');
  assert.equal(v.styles.find((r) => r.id === 'PT09').altLabel, XP.styles.find((r) => r.id === 'PT09').altLabel);
});
