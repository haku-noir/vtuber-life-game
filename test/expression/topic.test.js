// 話題化・誤解・修復（EV14。EXPRESSION D11）と、文面の禁止語（AT84）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS } from '../../src/areas.js';
import { buildRegistry } from '../../src/core/registry.js';
import { allLineTexts } from '../../src/expression/lines.js';
import { allReactionTexts } from '../../src/expression/reactions.js';
import { allNarrationSamples, render } from '../../src/expression/text.js';
import { answerKeyed } from '../helpers/game.js';
import { BANNED, XP, numbersOf, paramsWith, records, runLife, setupWith, startLife, xOf } from './support.js';

const HEAVY = 'expression.topic.heavy';

// 重い局面の選択が出るまで進める（出なければ null）。
function toHeavy(setup) {
  const game = startLife(setup);
  const answer = answerKeyed(11);
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (p.choiceId === HEAVY) return game;
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  return null;
}

test('expression: 話題化の重い局面は生活の重い出来事と同じ扱いで止まり（おまかせなし）、事実と対処だけを短く書く', () => {
  const t = buildRegistry(AREAS).finalize();
  const c = t.choices.get(HEAVY);
  assert.equal(c.omakase ?? null, null);
  assert.equal(c.priority, 3);
  assert.equal(c.visibility, 'private');
  // 話題化は公開表現の月初の計画が月の確率で引いて週の始まりに予定し、核の月ごとの抽選では起こらない（重み0）。
  const topic = t.eventDefs.get('expression.topic');
  assert.equal(topic.weight, 0);
  assert.ok(t.steps.monthOpen.some((s) => s.area === 'expression'));
  assert.equal(XP.topic.monthly, 0.01);
  assert.equal(XP.topic.cooldownMonths, 12);
  for (const k of ['situation', 'explain', 'quiet', 'consult']) assert.ok(render(`${HEAVY}.${k}`, {}).length > 0, k);
  assert.equal(render('expression.topic.fact.publicOnly', {}), '公開した場面についての受け取り方の違いで、私生活は関係しない');
  assert.equal(render('expression.topic.fact.noNumbers', {}), 'どの対処を選んでも、登録者や再生は変わらない');
});

test('expression: 重い局面の対処は数を変えず、説明を選ぶと受け取り方が落ち着いた後に札「誠実」の根拠になる', () => {
  let setup = null;
  let game = null;
  for (let m = 1; m <= 60 && !game; m += 1) {
    setup = setupWith(m, 'PT11');
    game = toHeavy(setup);
  }
  assert.ok(game, 'a heavy topic within 60 lives');
  const twin = toHeavy(setup);
  const p = game.state.pending;
  const view = game.view('pending');
  assert.equal(view.supportCard, true);
  assert.deepEqual(view.options.map((o) => o.id), ['explain', 'quiet', 'consult']);
  assert.ok(view.facts.includes('公開した場面についての受け取り方の違いで、私生活は関係しない'));
  assert.ok(view.facts.includes('どの対処を選んでも、登録者や再生は変わらない'));
  // おまかせを入れても止まる（omakase を持たない）。
  game.act('core.omakase', { on: true });
  assert.equal(game.view('pending').omakaseNote !== null, true);
  game.act('core.omakase', { on: false });
  game.choose(p.decisionId, 'explain');
  twin.choose(twin.state.pending.decisionId, 'quiet');
  runLife(game, { answer: answerKeyed(11) });
  runLife(twin, { answer: answerKeyed(11) });
  assert.deepEqual(numbersOf(game), numbersOf(twin));
  const repaired = records(game, 'expression.topic.repaired');
  assert.ok(repaired.some((e) => e.args.tag === 'sincere'));
  const pid = repaired[0].args.personaId;
  assert.ok(xOf(game).personas[pid].impression.tags.sincere.n >= 1);
  assert.ok(records(twin, 'expression.topic.repaired').every((e) => e.args.tag === undefined));
  // 重い局面の記録には反応を作らない。
  const ids = repaired.map((e) => e.id);
  assert.deepEqual(game.view('expression.reactions', { ids }), {});
});

// 最初の選択肢で結果まで進める。
const firstOption = (p) => p.instance.options[0].id;

test('expression: 話題化を起こした人生と起こさない人生で、週の記録・台帳・登録者・能力が同じ（起こる日と予定の日は週の始まり）', () => {
  const none = paramsWith({ 'topic.monthly': 0 });
  const light = paramsWith({ 'topic.monthly': 1, 'topic.heavyShare': 0 });
  const heavy = paramsWith({ 'topic.monthly': 1, 'topic.heavyShare': 1 });
  for (const [m, forced] of [[3, light], [8, light], [3, heavy]]) {
    const setup = setupWith(m);
    const a = runLife(startLife(setup, forced), { answer: firstOption });
    const b = runLife(startLife(setup, none), { answer: firstOption });
    const topics = records(a, 'expression.topic');
    assert.ok(topics.length >= 3, `seed ${m}: ${topics.length} topics`);
    assert.equal(records(b, 'expression.topic').length, 0);
    for (const e of [...topics, ...records(a, 'expression.topic.settled'), ...records(a, 'expression.topic.repaired')]) {
      assert.equal((e.date - a.state.run.startDate) % 7, 0, `${e.textKey} on a week start`);
    }
    assert.deepEqual(numbersOf(a), numbersOf(b), `seed ${m}`);
  }
});

test('AT84（一部）: 発言・出来事の文・反応・選択の文に、私生活・中の人の推測・病名・障害・性的な語・知能の語・本性の断定の語がない', () => {
  const texts = [...allLineTexts(), ...allNarrationSamples(), ...allReactionTexts()];
  const found = [];
  for (const t of texts) for (const w of BANNED) if (t.includes(w)) found.push(`${w}: ${t}`);
  assert.deepEqual(found, []);
  // 候補の名前と意味（30.4）も病名・診断・障害の語を使わない。
  for (const r of XP.styles) for (const w of ['病', '診断', '障害', '依存', '自傷', '性的', '知能']) assert.ok(!`${r.label}${r.meaning}`.includes(w), `${r.id} ${w}`);
  // 呼び名の語も同じ。
  for (const w of XP.nickname.words) for (const b of BANNED) assert.ok(!w.value.includes(b), w.value);
});
