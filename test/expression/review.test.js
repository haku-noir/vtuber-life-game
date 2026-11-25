// キャラの続け方の見直し（EV65。EXPRESSION D10）: 対象の選択に畳んだ欄、操作の拒否、次の月初の反映、おまかせの規則。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindRng } from '../../src/core/rng.js';
import { currentPersonaOf } from '../../src/expression/common.js';
import { planReviews } from '../../src/expression/review.js';
import { XP, VALUES, numbersOf, records, runLife, setupWith, startLife, xOf } from './support.js';
import { answerKeyed } from '../helpers/game.js';

const TARGETS = XP.review.choiceIds;

// 人生を、最初の対象の選択まで進める（なければ null）。
function toFirstTarget(game, answer = answerKeyed(7)) {
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (TARGETS.includes(p.choiceId)) return p;
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  return null;
}

function findTargetLife(style) {
  for (let m = 1; m <= 30; m += 1) {
    const game = startLife(setupWith(m, style));
    const p = toFirstTarget(game);
    if (p) return { m, game, p };
  }
  throw new Error('no target choice in 30 lives');
}

test('expression: 見直しの欄は対象の選択にだけ出て、既定は「このまま続ける」。操作は形と対象を検査して拒む', () => {
  const { game, p } = findTargetLife('PT03+PT02');
  const view = game.view('expression.review');
  assert.equal(view.offered, true);
  assert.equal(view.decisionId, p.decisionId);
  assert.deepEqual(view.modes.map((m) => m.id), ['keep', 'blend', 'natural', 'restyle']);
  assert.equal(view.modes.find((m) => m.isDefault).id, 'keep');
  assert.equal(view.current.label, 'クール＋PON');
  assert.equal(view.candidates.length, 35);
  assert.equal(view.successorPossible, XP.review.successorChoiceIds.includes(p.choiceId));
  const act = (args) => game.act('expression.style.review', args);
  const code = (args) => {
    try {
      act(args);
      return null;
    } catch (e) {
      return e.code;
    }
  };
  assert.equal(code({ decisionId: 'x@1', mode: 'keep' }), 'NOT_TARGET');
  assert.equal(code({ decisionId: p.decisionId, mode: 'pause' }), 'BAD_MODE');
  assert.equal(code({ decisionId: p.decisionId, mode: 'restyle', primary: 'PT25' }), 'BAD_STYLE');
  assert.equal(code({ decisionId: p.decisionId, mode: 'restyle', primary: 'natural' }), 'BAD_STYLE');
  assert.equal(code({ decisionId: p.decisionId, mode: 'restyle', primary: 'PT05', secondary: 'PT05' }), 'BAD_STYLE');
  assert.equal(code({ decisionId: p.decisionId, mode: 'blend', primary: 'PT05' }), 'BAD_STYLE');
  assert.equal(code({ decisionId: p.decisionId, mode: 'restyle', primary: 'PT03', secondary: 'PT02' }), 'SAME_STYLE');
  // 対象の選択でないときは操作できない（選択待ちでなければ NOT_ALLOWED）。
  game.choose(p.decisionId, p.instance.options[0].id);
  if (game.status === 'RUNNING') assert.throws(() => act({ decisionId: p.decisionId, mode: 'keep' }), (e) => e.code === 'NOT_ALLOWED');
  assert.equal(game.view('expression.review').offered, false);
});

test('AT74（一部）、AT77（一部）: 見直しは次の月初に反映して履歴と記録だけを変え、能力・資格・職業・資金・週の記録を変えない', () => {
  const { m, game, p } = findTargetLife('PT03+PT02');
  const twin = startLife(setupWith(m, 'PT03+PT02'));
  const tp = toFirstTarget(twin);
  assert.equal(tp.decisionId, p.decisionId);
  game.act('expression.style.review', { decisionId: p.decisionId, mode: 'natural' });
  assert.equal(xOf(game).pending.length, 1);
  const decide = answerKeyed(7);
  game.choose(p.decisionId, decide(p));
  twin.choose(tp.decisionId, decide(tp));
  // 反映は次の月初（選択の日には履歴が変わらない）。
  const pid = currentPersonaOf(game.state).id;
  assert.equal(xOf(game).personas[pid].styles.length, 1);
  runLife(game, { answer: decide });
  runLife(twin, { answer: decide });
  const pid2 = Object.keys(xOf(game).personas).find((id) => xOf(game).personas[id].styles.some((s) => s.mode === 'natural'));
  assert.ok(pid2, 'natural review applied');
  const row = xOf(game).personas[pid2].styles.find((s) => s.mode === 'natural');
  assert.ok(row.day > p.date && new Date(row.day * 86400000).getUTCDate() === 1, 'applied at a month start');
  assert.equal(row.decidedBy, 'player');
  const changed = records(game, 'expression.style.changed');
  assert.equal(changed.length, 1);
  assert.equal(changed[0].visibility, 'public');
  assert.equal(game.view('expression.card', { personaId: pid2 }).stage, '自然体');
  // 見せ方だけが違う2つの人生で、数は一致する（AT74、AT84、AT85）。
  assert.deepEqual(numbersOf(game), numbersOf(twin));
});

// 仮の回答の記録で、見直しを月初に反映する（AT104（一部））。
function fakeCtx(state, date) {
  const events = state.events;
  let n = events.length;
  return {
    state,
    date,
    ym: '2030-05',
    params: XP,
    coreParams: VALUES.core,
    rng: bindRng('expression', state.run.seeds.world),
    persona: { current: () => currentPersonaOf(state), get: (id) => state.personas.find((p) => p.id === id) },
    events: {
      record(spec) {
        n += 1;
        const id = `ev${String(n).padStart(6, '0')}`;
        events.push({ ...spec, id, area: 'expression', ym: '2030-05', lineNo: spec.line ? n : null });
        return id;
      },
    },
  };
}

test('AT104（一部）: 勧めている見直しをおまかせが決めた状態と記録は、プレイヤーが同じ操作をしたときと「決めた人」と理由を除いて同じ', () => {
  const game = runLife(startLife(setupWith(2, 'PT03+PT02')), { maxSteps: 60 });
  const base = JSON.parse(JSON.stringify(game.state));
  const x0 = base.areas.expression;
  const day = base.run.date + 40;
  x0.suggestedSince = base.run.date;
  x0.scan.decisions = base.decisions.length;
  x0.pending = [];
  const row = { decisionId: 'activity.format_review@99999', choiceId: 'activity.format_review', optionId: 'keep', date: base.run.date + 3, status: 'answered', step: 1 };
  const modes = new Set();
  // 気質を変えて、keep・blend・natural のどれも選ばれ得ることと、どれでも一致することを確かめる。
  let k = 0;
  for (const fs of [0, 0.25, 0.5, 0.75, 1]) {
    for (const ex of [0, 0.5, 1]) {
      k += 1;
      const r = { ...row, decisionId: `activity.format_review@9999${k}` };
      const om = JSON.parse(JSON.stringify(base));
      om.setup.person.coreDisposition = { ...om.setup.person.coreDisposition, feedbackSensitivity: fs, expressiveness: ex };
      om.decisions.push({ ...r, by: 'omakase' });
      planReviews(fakeCtx(om, day));
      const xo = om.areas.expression;
      assert.equal(xo.suggestedSince, null);
      const decided = om.events.filter((e) => e.textKey === 'expression.style.changed' || e.textKey === 'expression.style.kept');
      assert.equal(decided.length, 1);
      const mode = decided[0].args.mode ?? 'keep';
      modes.add(mode);
      assert.notEqual(mode, 'restyle');
      assert.ok(decided[0].args.because.length >= 1);
      const pl = JSON.parse(JSON.stringify(base));
      pl.setup.person.coreDisposition = om.setup.person.coreDisposition;
      pl.decisions.push({ ...r, by: 'player' });
      pl.areas.expression.pending = [{ decisionId: r.decisionId, mode, primary: null, secondary: null, by: 'player', because: [], date: r.date }];
      planReviews(fakeCtx(pl, day));
      const strip = (s) => {
        const c = JSON.parse(JSON.stringify(s));
        for (const d of c.decisions) delete d.by;
        for (const e of Object.values(c.areas.expression.personas)) for (const st of e.styles) { delete st.decidedBy; delete st.because; }
        for (const e of c.events) if (e.args) { delete e.args.decidedBy; delete e.args.because; }
        return c;
      };
      assert.deepEqual(strip(om), strip(pl));
    }
  }
  assert.ok(modes.size >= 2, [...modes].join(','));
  // 勧めていなければ「このまま続ける」で、引きも記録もない。
  const quiet = JSON.parse(JSON.stringify(base));
  quiet.areas.expression.suggestedSince = null;
  quiet.decisions.push({ ...row, by: 'omakase' });
  const n = quiet.events.length;
  planReviews(fakeCtx(quiet, day));
  assert.equal(quiet.events.length, n);
});
