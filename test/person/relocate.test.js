// 別年代の人物（setup.relocate）と、後継の名義のVの設定（personaInit）の試験（ERA D8、D10、PERSON D2、D11）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromDay } from '../../src/core/calendar.js';
import { startRun } from '../../src/core/engine.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import person from '../../src/person/index.js';
import { relocate } from '../../src/person/relocate.js';
import { validateSetupData } from '../../src/person/validate.js';
import { answerWith, runToEnd } from '../helpers/game.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { channelActivity, successorLife } from '../helpers/stubAreas.js';

const PARAMS = loadParams().values.person;
const FILES = loadParamFiles();
const setupOf = (seed) => quickStartWith({ params: FILES, seeds: seedsFromMaster(seed), areas: AREAS });

test('AT12（一部）・AT13（一部）・AT146: 別年代の人物は開始年だけが変わり、年齢・経歴・能力・気質・暮らし・世帯・Vの設定は同じ', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = setupOf(seed);
    for (const year of PARAMS.start.years) {
      if (year === s.person.startYear) continue;
      const r = relocate({ params: PARAMS, setup: s, startYear: year });
      const moved = { ...s, ...r };
      assert.deepEqual(validateSetupData(moved, PARAMS), [], `seed ${seed} year ${year}`);
      assert.equal(r.person.startYear, year);
      assert.equal(fromDay(r.person.startDate).y, year);
      const a = fromDay(s.person.startDate);
      const b = fromDay(r.person.startDate);
      assert.equal(b.m, a.m);
      assert.ok(b.d === a.d || (a.m === 2 && a.d === 29 && b.d === 28));
      for (const key of ['ageAtStart', 'ageMonthsAtStart', 'skillsInitial', 'aptitude', 'coreDisposition', 'coreDispositionHash', 'naturalSpeech', 'career', 'background', 'work', 'life', 'household']) {
        assert.deepEqual(r.person[key], s.person[key], `${key} stays`);
      }
      assert.deepEqual(r.runSetup, s.runSetup, 'the V settings stay');
      assert.deepEqual(r.provenance.relocated, { fromYear: s.person.startYear, toYear: year });
    }
  }
  const s = setupOf(1);
  assert.throws(() => relocate({ params: PARAMS, setup: s, startYear: s.person.startYear }), /differ/);
  assert.throws(() => relocate({ params: PARAMS, setup: s, startYear: 2015 }), /startYear must be one of/);
});

test('AT88（一部）: 経歴の候補の表示名に年代で変わるサービスの名前がなく、別年代で経歴の文を置き換えずに済む', () => {
  const words = ['Shorts', 'ショート', 'YouTube', 'TikTok', 'ニコニコ', 'Live2D', 'ツイキャス'];
  for (const cat of PARAMS.background.categories) {
    for (const c of cat.candidates) for (const w of words) assert.ok(!String(c.label).includes(w), `${c.id} ${c.label}`);
  }
});

test('core 経由: 結果の状態の人生から別年代の開始設定を作り、能力の初期値から始まる（ERA D10）', () => {
  const s = setupOf(2);
  const game = startRun({ params: FILES, setup: s, areas: AREAS, options: {} });
  for (let i = 0; i < 30; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  game.endObservation();
  game.finishEpilogue();
  const year = s.person.startYear === 2020 ? 2024 : 2020;
  const alt = game.alternateEraSetup({ startYear: year });
  assert.equal(alt.person.startYear, year);
  assert.deepEqual(alt.link, { kind: 'alternate_era', baseRunId: game.state.run.runId, baseStartYear: s.person.startYear });
  const next = startRun({ params: FILES, setup: alt, areas: AREAS, options: { strict: true } });
  assert.deepEqual(next.state.skills.current, s.person.skillsInitial);
  assert.equal(next.view('meta').startYear, year);
});

test('person: 後継の名義は使っていない台帳の名前と、前と違う見た目を持ち、キャラ設定は候補の中から引く（ERA D8）', () => {
  const s = setupOf(4);
  const areas = [person, channelActivity, successorLife({ day: s.person.startDate + 90, prepDays: 30 })];
  const game = startRun({ params: FILES, setup: s, areas, options: { strict: true } });
  runToEnd(game, answerWith({ 'life.reborn': 'reborn' }), { finish: false });
  const p2 = game.state.personas[1];
  assert.notEqual(p2.label, s.runSetup.persona.label);
  assert.ok(PARAMS.v.nameLedger.some((n) => n.id === p2.nameId && n.value === p2.label));
  assert.equal(p2.settings.nameId, p2.nameId);
  assert.notEqual(p2.settings.appearance.id, s.runSetup.appearance.id);
  // 後継の名義の見せ方は公開表現の領域の履歴が持つので、名義の設定には入れない（EXPRESSION D10）。
  assert.equal(p2.settings.personaStyle, undefined);
  const cp = p2.settings.characterProfile;
  assert.ok(PARAMS.v.species.some((x) => x.id === cp.species) && PARAMS.v.firstPerson.some((x) => x.id === cp.firstPerson));
  // キャラ設定から決まる値（設定上の誕生日とファンアートのタグ）も、後継の名義の settings に持つ（PERSON D8、CONTENT D4）。
  const profile = PARAMS.v.profile.find((x) => x.id === cp.profile);
  const tags = PARAMS.v.tags.find((x) => x.id === cp.tags);
  assert.deepEqual(p2.settings.characterFacts, { birthday: profile.value.birthday, fanArtTag: tags.value.fanArt });
  assert.deepEqual(game.state.setup.person, s.person, 'the person does not change');
});
