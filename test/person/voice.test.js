// 名義ごとの声（CHARACTER D2）、語の表と名前の台帳（D12）、結果の節「Vとしての設定」。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { SETUP_KEYS, UNGROUPED_KEYS } from '../../src/person/items.js';
import { buildVoice, ENDINGS, titleOf, viewerCallOf } from '../../src/person/voice.js';
import { runCheck } from '../../tools/check-names.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const P = PARAMS.person.entries;
const value = (name) => P[name].value;
const v = Object.fromEntries(Object.entries(P).filter(([k]) => k.startsWith('v.')).map(([k, e]) => [k.slice(2), e.value]));
v.compat = { levels: value('v.compat.levels'), species: value('v.compat.species'), statusOccupation: value('v.compat.statusOccupation'), firstPerson: value('v.compat.firstPerson') };
const params = { v };
const qs = (m) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m) });
const voiceOf = (setup) => buildVoice({ params, setup, persona: { id: 'pn1', label: setup.runSetup.persona.label, nameId: setup.runSetup.persona.nameId, settings: null, origin: 'initial', predecessorId: null } });
const cp = (over) => ({ ...qs(1).runSetup.characterProfile, ...over });

// 性別・年齢を推定する語（34.5、AT107）。実在の宗教・民族・病気・障害の語（34.3、AT111）。実在の団体・学校の形（AT132）。
const GENDER_AGE = ['彼', '男', '女', '姫', '娘', '令嬢', '執事', 'メイド', 'シスター', '聖女', '巫女', 'お兄', 'お姉', '少年', '少女', 'おじ', 'おば', '坊', '嬢', '翁', '婆'];
const REAL = ['キリスト', '仏教', 'イスラム', 'ユダヤ', '神道', '民族', '病', '障害', '株式会社', '有限会社', '学園', '大学', '高校', '中学', '小学', '幼稚園', '協会', '財団'];

function voiceWords() {
  return [
    ...v.species.map((r) => r.word), ...v.occupations.map((r) => r.word), ...v.statuses.map((r) => r.word),
    ...v.statuses.map((r) => r.prefix).filter(Boolean), ...v.viewerCall.map((r) => r.value), ...v.mark.map((r) => r.value),
  ];
}

test('AT107（一部）・AT111（一部）・AT132（一部）: 肩書きの語・視聴者からの呼び方に、性別・年齢・実在の宗教や団体を表す語がない', () => {
  for (const word of voiceWords()) {
    for (const bad of [...GENDER_AGE, ...REAL]) assert.ok(!word.includes(bad), `${word} has ${bad}`);
  }
  // どの一人称と見た目の組合せも選べる（一人称は性別で絞らない）。
  const s = qs(2);
  for (const fp of v.firstPerson) {
    for (const look of v.appearance) {
      let t = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.firstPerson', id: fp.id });
      t = api.pickSetupItem({ params: PARAMS, setup: t, key: 'v.appearance', id: look.id });
      assert.deepEqual(api.checkSetup({ params: PARAMS, setup: t }).errors, []);
    }
  }
});

test('AT132（一部）: 提供する語（推しマーク、肩書きの語、視聴者からの呼び方）が名前の台帳に記録され、名前の検査が通る', () => {
  const r = runCheck({ mode: 'dev' });
  assert.deepEqual(r.errors, []);
  for (const row of [...v.mark, ...v.species, ...v.occupations, ...v.statuses, ...v.viewerCall]) assert.ok(r.used.includes(row.id), row.id);
});

test('person: 肩書きは種族の語＋地位の前置き＋職業の語で、人間は種族を省き、元○○は「元」＋前の肩書き', () => {
  assert.equal(titleOf(params, cp({ species: 'SP07', status: 'ST04', occupation: 'JB01', formerTitle: null })), '竜の見習い騎士');
  assert.equal(titleOf(params, cp({ species: 'SP01', status: 'ST15', occupation: 'JB10', formerTitle: null })), '教師');
  assert.equal(titleOf(params, cp({ species: 'SP03', status: 'ST01', occupation: 'JB05', formerTitle: null })), 'エルフの吟遊詩人');
  assert.equal(titleOf(params, cp({ species: 'SP01', status: 'ST09', occupation: 'JB08', formerTitle: 'ST08' })), '元魔王のカフェ店員');
  assert.equal(titleOf(params, cp({ species: 'SP01', status: 'ST09', occupation: 'JB08', formerTitle: null })), 'カフェ店員');
  assert.equal(titleOf(params, cp({ species: 'custom', occupation: 'custom', status: 'ST05', formerTitle: null, custom: { species: '雲の民', occupation: '星読み' } })), '雲の民の新人星読み');
  assert.equal(viewerCallOf(params, cp({ status: 'ST01', occupation: 'JB10' })), '陛下');
  assert.equal(viewerCallOf(params, cp({ status: 'ST15', occupation: 'JB10' })), '先生');
  assert.equal(viewerCallOf(params, cp({ status: 'ST15', occupation: 'JB14' })), null);
});

test('person: 声は文に使う語だけを持ち、中の人の言い回し・気質・経歴・家族を持たない', () => {
  for (const m of [1, 5, 9, 33]) {
    const s = qs(m);
    const voice = voiceOf(s);
    assert.deepEqual(Object.keys(voice).sort(), ['call', 'catchphrase', 'fanName', 'firstPerson', 'greeting', 'mark', 'name', 'occupationId', 'speciesId', 'statusId', 'style', 'title', 'viewerCall']);
    assert.ok(['polite', 'soft', 'casual'].includes(voice.style));
    const text = JSON.stringify(voice);
    assert.ok(!text.includes(s.person.naturalSpeech.acknowledgement));
    assert.ok(!text.includes('coreDisposition') && !text.includes('household'));
    assert.equal(voice.name, s.runSetup.persona.label);
  }
  // 口癖と「ファンネームで呼ぶ」と自由入力。
  let s = api.pickSetupItem({ params: PARAMS, setup: qs(3), key: 'v.characterProfile.fanName', text: 'ほしぞら組' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.call', id: 'CS02_90' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.catchphrase', id: 'CS05_03' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.firstPerson', id: 'CS01_10' });
  let voice = voiceOf(s);
  assert.equal(voice.call, 'ほしぞら組');
  assert.equal(voice.fanName, 'ほしぞら組');
  assert.deepEqual(voice.catchphrase, { kind: 'noja', text: null });
  assert.equal(voice.firstPerson, '我');
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.catchphrase', id: 'CS05_01' });
  voice = voiceOf(s);
  assert.equal(voice.catchphrase, null);
  assert.equal(voice.style, 'polite');
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.catchphrase', text: 'にゃ' });
  assert.deepEqual(voiceOf(s).catchphrase, { kind: 'custom', text: 'にゃ' });
  assert.ok(ENDINGS.includes('custom'));
  assert.equal(voiceOf(qs(3)).mark, null);
  assert.equal(voiceOf(api.pickSetupItem({ params: PARAMS, setup: qs(3), key: 'v.characterProfile.mark', id: 'CS10_01' })).mark, '★');
});

test('person: 語の表とロックの組とたねの世界の項目の候補が、項目の一覧と年代の候補にそろっている', () => {
  const grouped = value('v.groups').flatMap((g) => g.items);
  assert.deepEqual([...grouped, ...UNGROUPED_KEYS].sort(), [...SETUP_KEYS].sort());
  assert.equal(new Set(grouped).size, grouped.length);
  for (const row of [...v.species, ...v.occupations, ...v.statuses, ...v.firstPerson]) assert.ok(typeof row.word === 'string' && row.word.length > 0, row.id);
  for (const row of v.statuses) assert.ok(row.prefix === null || row.prefix === row.word, row.id);
  for (const row of v.speech) assert.ok(['polite', 'soft', 'casual'].includes(row.style), row.id);
  const world = api.setupOptions({ params: PARAMS, setup: qs(1) }).items.find((i) => i.key === 'world.avatar.mode');
  assert.deepEqual(world.candidates.map((c) => c.id), value('v.seedWorldItems')['world.avatar.mode']);
  // 標準の記号の推しマークは重み0で、QS1とランダム変更は「なし」のまま。
  assert.deepEqual(v.mark.map((r) => r.weight), [1, ...v.mark.slice(1).map(() => 0)]);
  for (let m = 0; m < 30; m += 1) assert.equal(qs(m).runSetup.characterProfile.mark, 'CS10_00');
});

test('person: 結果の節「Vとしての設定」に名義の名前・肩書き・一人称が出る', () => {
  let setup = api.pickSetupItem({ params: PARAMS, setup: qs(6), key: 'v.persona.label', text: '星のしずく' });
  setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.characterProfile.species', id: 'SP07' });
  const game = api.startRun({ params: PARAMS, setup });
  for (let i = 0; i < 100000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const pending = game.view('pending');
      game.choose(pending.decisionId, pending.options[0].id);
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  assert.equal(game.status, 'RESULT');
  const sections = game.view('summary').sections;
  const section = sections.find((s) => s.title === 'Vとしての設定');
  assert.ok(section, sections.map((s) => s.title).join(','));
  const text = JSON.stringify(section);
  assert.ok(text.includes('星のしずく（竜の'), text.slice(0, 200));
  assert.ok(text.includes('一人称'));
});
