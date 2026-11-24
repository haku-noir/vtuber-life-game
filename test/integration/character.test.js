// キャラ設定は文面だけを変え、計算を変えない（CHARACTER D2〜D4、仕様34.4、34.12）。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { SPECIES_REACTIONS, allTemplates } from '../../src/activity/comments.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const qs = (m) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m) });

function runToResult(game) {
  for (let i = 0; i < 100000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const pending = game.view('pending');
      game.choose(pending.decisionId, pending.options[0].id);
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  assert.equal(game.status, 'RESULT');
  return game;
}

// 開始設定（キャラ設定と由来）と、それを写した結果の節を除いた状態。週の記録・台帳・能力・出来事の記録・名義・
// 年代と夢の領域の状態はすべて残る。
function stateWithoutCharacter(game) {
  const save = JSON.parse(game.save());
  const s = save.state;
  delete s.setup;
  s.summary = s.summary ? { ...s.summary, sections: s.summary.sections.filter((x) => x.id !== 'person.v') } : s.summary;
  return s;
}

// 今の値と違う候補を選ぶ。
function pickOther(setup, key) {
  const item = api.setupOptions({ params: PARAMS, setup }).items.find((i) => i.key === key);
  const other = item.candidates.find((c) => c.id !== item.value);
  return other ? api.pickSetupItem({ params: PARAMS, setup, key, id: other.id }) : setup;
}

test('AT105: 固定のseedで CS01〜CS15・SP だけを変えた人生どうしで、キャラ設定と由来を除く状態が一致する', () => {
  for (const m of [3, 8]) {
    const base = qs(m);
    let changed = base;
    for (const key of ['v.characterProfile.firstPerson', 'v.characterProfile.call', 'v.characterProfile.species', 'v.characterProfile.catchphrase', 'v.characterProfile.greeting',
      'v.characterProfile.profile', 'v.characterProfile.motif', 'v.characterProfile.mark', 'v.characterProfile.speech', 'v.characterProfile.world', 'v.characterProfile.family']) {
      changed = pickOther(changed, key);
    }
    changed = api.pickSetupItem({ params: PARAMS, setup: changed, key: 'v.characterProfile.fanName', text: 'ほしぞら組' });
    changed = api.pickSetupItem({ params: PARAMS, setup: changed, key: 'v.characterProfile.tags', text: { activity: '#ほしぞら' } });
    assert.notDeepEqual(changed.runSetup.characterProfile, base.runSetup.characterProfile);
    const a = runToResult(api.startRun({ params: PARAMS, setup: base }));
    const b = runToResult(api.startRun({ params: PARAMS, setup: changed }));
    assert.deepEqual(stateWithoutCharacter(b), stateWithoutCharacter(a));
    // 文面は変わる（発言の数は同じ）。
    const la = a.view('events').filter((e) => e.line !== null);
    const lb = b.view('events').filter((e) => e.line !== null);
    assert.equal(la.length, lb.length);
    assert.ok(la.some((e, i) => e.line !== lb[i].line));
  }
});

test('AT129: 固定のseedで JB・ST だけを変えた人生どうしで、AT105と同じ状態が一致する', () => {
  const base = qs(5);
  let changed = api.pickSetupItem({ params: PARAMS, setup: base, key: 'v.characterProfile.occupation', id: base.runSetup.characterProfile.occupation === 'JB12' ? 'JB13' : 'JB12' });
  changed = api.pickSetupItem({ params: PARAMS, setup: changed, key: 'v.characterProfile.status', id: base.runSetup.characterProfile.status === 'ST09' ? 'ST04' : 'ST09' });
  const a = runToResult(api.startRun({ params: PARAMS, setup: base }));
  const b = runToResult(api.startRun({ params: PARAMS, setup: changed }));
  assert.deepEqual(stateWithoutCharacter(b), stateWithoutCharacter(a));
});

test('AT109（一部）・AT110（一部）: 本人が書いた口癖は開始設定にだけあり、普段の言い回しは全期間で変わらず、発言・コメント・声に出ない', () => {
  const setup = api.pickSetupItem({ params: PARAMS, setup: qs(14), key: 'v.characterProfile.catchphrase', text: 'ぴょん' });
  const game = runToResult(api.startRun({ params: PARAMS, setup }));
  const s = stateWithoutCharacter(game);
  const lines = game.view('events').map((e) => e.line).filter(Boolean);
  assert.ok(lines.some((l) => l.endsWith('ぴょん。')));
  // 記録（出来事の引数・名義・領域の状態）に口癖の語は入らない（受け止めの記録 EV64 は後の版）。
  assert.ok(!JSON.stringify(s).includes('ぴょん'));
  const save = JSON.parse(game.save());
  assert.deepEqual(save.state.setup.person.naturalSpeech, setup.person.naturalSpeech);
  const ack = setup.person.naturalSpeech.acknowledgement;
  for (const l of lines) assert.ok(!l.includes(ack), `${l} has ${ack}`);
  const comments = [];
  const streams = game.view('activity.streams').items.length;
  for (let index = 0; index < streams; index += 1) comments.push(...game.view('activity.comments', { target: 'stream', index }).shown);
  for (const c of comments) assert.ok(!c.includes(ack) || allTemplates().some((t) => t.includes(ack)), c);
});

test('AT111（一部）・AT107（一部）: 種族の反応に実在の宗教・民族・病気の語、流血・死の描写、性別・年齢の語がない', () => {
  const BAD = ['キリスト', '仏', 'イスラム', '民族', '病', '障害', '血', '死', '殺', '彼', '男', '女', '姫', '少年', '少女', 'お兄', 'お姉', 'おじ', 'おば', '歳'];
  for (const text of Object.values(SPECIES_REACTIONS)) for (const w of BAD) assert.ok(!text.includes(w), `${text} has ${w}`);
});

test('AT112: キャラ設定を足した後も、QS1の人生が入力0回で始まり、毎週の入力なしに結果まで進み、1つの人生が10秒以内', () => {
  for (const m of [1, 2]) {
    const setup = qs(m);
    assert.equal(setup.provenance.entry, 'QS1');
    assert.deepEqual(setup.provenance.playerOverrides, []);
    const game = api.startRun({ params: PARAMS, setup });
    const t0 = process.hrtime.bigint();
    runToResult(game);
    const seconds = Number(process.hrtime.bigint() - t0) / 1e9;
    assert.ok(seconds < 10, `${seconds} s`);
  }
});
