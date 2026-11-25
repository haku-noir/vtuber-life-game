// 公開表現の通し試験（核の統合。EXPRESSION D15）: 実際の領域で、見せたいキャラを選んだ人生と選ばない人生を結果まで動かし、
// 見せ方だけを変えた人生で数が一致すること（AT74）、見直しと転生の前後で気質が変わらないこと（AT72（一部））、
// 別年代の人生が最初の見せ方を写すこと（AT73）、自然体で入力なしに完走すること（AT75）、止まるのは話題化の重い局面だけ（AT78）、
// 非公開の記録から印象と反応を作らないこと（AT79）、動画だけの人生で印象が変わること（AT80）、画面の前提（AT90）、
// 見直しの操作を含む操作の列からのやり直しと、保留中の見直しのある保存と読込み（AT14（一部））を確かめる。
// おまかせが決めた見直しをプレイヤーの操作でなぞった人生との一致（AT104（一部））は omakase.test.js が確かめる。

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as api from '../../src/api.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { impressionOf } from '../../src/expression/impression.js';
import { answerKeyed, replayOps } from '../helpers/game.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { stateHash } from '../helpers/state.js';
import { AREAS, answerFor, findSeed, setupFor } from './support.js';

const PARAMS = loadParamFiles();
const XP = loadParams().values.expression;
const TARGETS = XP.review.choiceIds;

function styled(seed, style) {
  let setup = setupFor(seed, PARAMS);
  if (!style) return setup;
  const [a, b] = style.split('+');
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.primary', id: a });
  if (b) setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.secondary', id: b });
  return setup;
}

function start(setup) {
  return startRun({ params: PARAMS, setup, areas: AREAS, options: { strict: false } });
}

// 結果まで進める。onChoice が true を返した選択は onChoice の中で答えたことにする。
function drive(game, answer, onChoice = null) {
  for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (onChoice && onChoice(game, p)) continue;
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  return game;
}

// 数（AT74）: 週の記録・台帳・能力・チャンネル・公開物・資格・仕事（生活の状態）・気質・夢の到達の日。記録の id は比べない。
function numbers(game) {
  const s = JSON.parse(JSON.stringify(game.state).replace(/"ev\d+"/g, '"ev"'));
  return {
    weeks: s.weeks.map(({ eventIds, ...w }) => w),
    ledger: s.ledger,
    skills: s.skills,
    channels: s.channels,
    releases: s.releases,
    qualifications: s.setup.person.career.qualifications,
    life: s.areas.life,
    disposition: [s.setup.person.coreDisposition, s.setup.person.coreDispositionHash],
    dream: s.areas.dream.achievements.map((a) => [a.date, a.kind ?? null, a.value ?? null]),
    decisions: s.decisions.map((d) => [d.choiceId, d.optionId, d.date, d.status]),
  };
}

test('AT74: 見せ方だけを変えた人生で、週の記録・台帳・能力・資格・仕事・気質・夢の到達の日と重大な選択が一致する', () => {
  let differ = 0;
  for (const [seed, style] of [[3, 'PT03+PT02'], [8, 'PT22'], [12, 'PT09+PT16']]) {
    const answer = answerFor('keyed', seed);
    const a = drive(start(styled(seed, null)), answer);
    const b = drive(start(styled(seed, style)), answer);
    assert.equal(b.status, 'RESULT');
    assert.deepEqual(numbers(b), numbers(a), `seed ${seed} ${style}`);
    // 見せ方は記録と文面だけを変える。
    const texts = (g) => JSON.stringify(g.state.events.filter((e) => e.area === 'expression').map((e) => [e.textKey, e.args.relation ?? null]));
    if (texts(a) !== texts(b)) differ += 1;
  }
  assert.ok(differ >= 1, 'the style changes the expression records');
});

test('AT75: 自然体の初期値（QS1）のまま、見せ方の入力も毎週の操作もなしに結果まで進み、素の言い回しや負担の記録は出ない', () => {
  const g = drive(start(setupFor(5, PARAMS)), answerKeyed(5));
  assert.equal(g.status, 'RESULT');
  const x = g.state.areas.expression;
  assert.deepEqual(Object.values(x.personas).map((e) => e.styles[0].primary), Object.values(x.personas).map(() => 'natural'));
  assert.equal(g.state.opLog.filter((op) => op.op === 'act').length, 0);
  assert.ok(!g.state.events.some((e) => ['expression.slip', 'expression.strain', 'expression.settled', 'expression.peers'].includes(e.textKey)));
});

test('AT72（一部）、AT73: 見直しと転生の前後で基本気質の値とハッシュが変わらず、別年代の人生は最初の見せ方を写す', () => {
  const seed = 9;
  const setup = styled(seed, 'PT13+PT21');
  const before = [setup.person.coreDisposition, setup.person.coreDispositionHash];
  let reviewed = false;
  const game = drive(start(setup), answerFor('reborn', seed), (g, p) => {
    if (!reviewed && TARGETS.includes(p.choiceId)) {
      g.act('expression.style.review', { decisionId: p.decisionId, mode: 'natural' });
      reviewed = true;
    }
    return false;
  });
  assert.ok(reviewed, 'a turning-point choice with a review');
  assert.deepEqual([game.state.setup.person.coreDisposition, game.state.setup.person.coreDispositionHash], before);
  const x = game.state.areas.expression;
  assert.ok(Object.values(x.personas).some((e) => e.styles.some((s) => s.mode === 'natural')));
  // 別年代の人生（ERA D10）: 開始設定の見せ方を写し、履歴はその人生の中だけで積む。
  const year = setup.person.startYear === 2020 ? 2024 : 2020;
  const alt = start(game.alternateEraSetup({ startYear: year }));
  assert.deepEqual(alt.state.setup.runSetup.personaStyle, setup.runSetup.personaStyle);
  const first = Object.values(alt.state.areas.expression.personas)[0].styles;
  assert.deepEqual([first.length, first[0].primary, first[0].secondary], [1, 'PT13', 'PT21']);
  assert.deepEqual([alt.state.setup.person.coreDisposition, alt.state.setup.person.coreDispositionHash], before);
});

test('AT78: 一周で公開表現が止めるのは話題化の重い局面だけで、表現の出来事は日常の記録として止まらない', () => {
  let stops = 0;
  let exprRecords = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const g = drive(start(styled(seed, seed % 2 ? 'PT05' : null)), answerKeyed(seed));
    const mine = g.state.decisions.filter((d) => d.status === 'answered' && d.choiceId && d.choiceId.startsWith('expression.'));
    assert.ok(mine.every((d) => d.choiceId === 'expression.topic.heavy'));
    stops += mine.length;
    const recs = g.state.events.filter((e) => e.area === 'expression');
    exprRecords += recs.length;
    assert.ok(recs.every((e) => e.category !== 'major' || e.textKey.startsWith('expression.topic.heavy')));
  }
  assert.ok(exprRecords > stops * 10, `${exprRecords} records, ${stops} stops`);
});

test('AT79、AT80: 動画だけの人生でも作品の公開で印象が変わり、liveMode は off のまま。印象と反応は公開の記録だけから作る', () => {
  const seed = findSeed((s) => s.runSetup.persona.format === 'video' && s.runSetup.persona.liveMode === 'off');
  const setup = styled(seed, 'PT17');
  const g = drive(start(setup), answerFor('videoOnly', seed));
  const p = g.state.personas[0];
  assert.equal(p.liveMode, 'off');
  const entry = g.state.areas.expression.personas[p.id];
  assert.ok(Object.keys(entry.impression.tags).length > 0);
  const pub = g.state.events.filter((e) => e.area === 'expression' && e.visibility === 'public' && e.args.personaId === p.id);
  assert.deepEqual(impressionOf(pub, XP), entry.impression);
  const priv = g.state.events.filter((e) => e.area === 'expression' && e.visibility === 'private');
  assert.ok(priv.length > 0);
  const view = g.view('expression.reactions', { ids: priv.slice(0, 50).map((e) => e.id) });
  assert.deepEqual(view, {});
  // 撮り直し（未公開の収録）は印象の根拠にならない。
  const evidence = Object.values(entry.impression.tags).flatMap((t) => t.ids);
  assert.ok(!evidence.some((id) => priv.some((e) => e.id === id)));
});

test('AT90: キャラと印象を足しても、週グラフ・8軸の能力・夢の未設定・後日談はそのままで、公開表現のソースは通信・時計・乱数の外部を使わない', () => {
  const g = drive(start(styled(2, 'PT03+PT02')), answerFor('keepGoing', 2));
  assert.equal(g.view('skills').axes.length, 8);
  assert.ok(g.view('weeks').rows.length > 0);
  assert.equal(g.state.setup.runSetup.dream ?? null, null);
  assert.ok(g.view('epilogue'));
  assert.ok(g.view('summary').sections.some((s) => s.area === 'expression'));
  const dir = new URL('../../src/expression/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const text = readFileSync(new URL(f, dir), 'utf8');
    for (const bad of ['fetch(', 'XMLHttpRequest', 'WebSocket', 'Date.now', 'new Date', 'Math.random', 'localStorage', 'import(']) {
      assert.ok(!text.includes(bad), `${f}: ${bad}`);
    }
  }
});

test('AT14（一部）: 見直しの操作を含む操作の列から同じ人生にやり直せ、保留中の見直しのある保存と読込みの後の続きも同じになる', () => {
  const seed = 13;
  const setup = styled(seed, 'PT03+PT02');
  const answer = answerFor('keyed', seed);
  let target = null;
  const review = (g, p) => {
    if (!target && TARGETS.includes(p.choiceId)) {
      target = p.decisionId;
      g.act('expression.style.review', { decisionId: p.decisionId, mode: 'restyle', primary: 'PT22', secondary: null });
    }
    return false;
  };
  const full = drive(start(setup), answer, review);
  assert.ok(target, 'a turning-point choice');
  assert.ok(full.state.opLog.some((op) => op.op === 'act' && op.id === 'expression.style.review'));
  const replay = replayOps({ setup, opLog: full.state.opLog, areas: AREAS, params: PARAMS, options: { strict: false } });
  assert.equal(replay.status, 'RESULT');
  assert.equal(stateHash(replay.state), stateHash(full.state));
  // 見直しを送って答えた直後（反映の前の月初まで保留）で保存し、読み込んで同じ回答で続ける。
  const g = start(setup);
  let saved = null;
  for (let i = 0; i < 20000 && (g.status === 'RUNNING' || g.status === 'CHOICE') && !saved; i += 1) {
    if (g.status === 'CHOICE') {
      const p = g.state.pending;
      if (p.decisionId === target) {
        g.act('expression.style.review', { decisionId: p.decisionId, mode: 'restyle', primary: 'PT22', secondary: null });
        g.choose(p.decisionId, answer(p));
        assert.equal(g.state.areas.expression.pending.length, 1);
        saved = g.save();
      } else g.choose(p.decisionId, answer(p));
    } else g.advance();
  }
  const loaded = loadGame({ params: PARAMS, text: saved, areas: AREAS, options: { strict: false } });
  assert.equal(loaded.ok, true, loaded.detail);
  assert.equal(loaded.game.state.areas.expression.pending.length, 1);
  const rest = drive(loaded.game, answer);
  assert.equal(stateHash(rest.state), stateHash(full.state));
});
