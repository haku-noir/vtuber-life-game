// QS1の開始設定と由来、検査、ゲームへの組込みの試験（PERSON D9、D11）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashJson } from '../../src/core/hash.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStart } from '../../src/person/quickstart.js';
import { makeGame } from '../helpers/game.js';
import { stubActivity, stubLife } from '../helpers/stubAreas.js';
import person from '../../src/person/index.js';
import { DERIVED_FIELDS, FIXED_FIELDS, ITEMS, METHODS } from '../../src/person/items.js';
import { validateSetupData } from '../../src/person/validate.js';
import { PARAMS, sample, setupFor } from './support.js';

const AREAS = [person, stubActivity, stubLife];

// 由来の項目が受け持つ欄のパス（person と runSetup で、life・persona・personaStyle・characterProfile は1段下まで）。
function fieldPaths(obj, expand) {
  const out = [];
  for (const key of Object.keys(obj)) {
    if (expand.includes(key)) for (const sub of Object.keys(obj[key])) out.push(`${key}.${sub}`);
    else out.push(key);
  }
  return out.sort();
}

test('AT94: 全初期項目にSetupProvenance（決め方・根拠区分・上書きの有無）が保存される', () => {
  for (const s of sample(500)) {
    const covered = { person: [...FIXED_FIELDS.person, ...DERIVED_FIELDS.person], v: [...FIXED_FIELDS.v, ...DERIVED_FIELDS.v] };
    for (const it of ITEMS) covered[it.layer].push(...it.fields);
    assert.deepEqual(fieldPaths(s.person, ['life']), covered.person.sort());
    assert.deepEqual(fieldPaths(s.runSetup, ['persona', 'personaStyle', 'characterProfile']), covered.v.sort());
    assert.deepEqual(Object.keys(s.provenance.items), ITEMS.map((i) => i.key));
    for (const it of ITEMS) {
      const p = s.provenance.items[it.key];
      assert.ok(METHODS.includes(p.method), it.key);
      assert.ok(['統計', '推定', '仮置き', 'ゲーム設定'].includes(p.class), it.key);
      assert.equal(p.override, false);
      assert.equal(p.layer, it.layer);
    }
    assert.equal(s.provenance.entry, 'QS1');
    assert.equal(s.provenance.personFixedAtStart, true);
    assert.deepEqual(s.provenance.playerOverrides, []);
  }
});

test('person: 婚姻・家族の由来は年齢帯と職業の補正で推定か仮置きになり、参照した統計を持つ', () => {
  let estimated = 0;
  for (const s of sample(2000)) {
    const p = s.provenance.items['person.household'];
    const age = s.person.ageAtStart;
    const adjusted = s.person.background.id in PARAMS.household.occupation;
    if (!adjusted && age >= 25 && age <= 39) {
      estimated += 1;
      assert.equal(p.class, '推定');
      assert.deepEqual(p.stats, ['M31']);
    } else {
      assert.equal(p.class, '仮置き');
    }
    if (s.person.background.id === 'BG31') assert.deepEqual(p.stats, ['M32']);
  }
  assert.ok(estimated > 0);
});

test('AT02（一部）: QS1の開始設定を上書きなしにゲームへ渡し、そのまま進められる', () => {
  for (const master of [1, 2, 3]) {
    const setup = setupFor(master);
    const game = makeGame({ areas: AREAS, setup });
    assert.equal(game.status, 'RUNNING');
    assert.equal(game.state.run.startDate, setup.person.startDate);
    assert.deepEqual(game.state.skills.current, setup.person.skillsInitial);
    assert.equal(game.state.personas[0].label, setup.runSetup.persona.label);
    for (let i = 0; i < 40 && game.status === 'RUNNING'; i += 1) game.advance();
    assert.ok(['RUNNING', 'CHOICE'].includes(game.status));
  }
});

test('AT72（一部）: 基本気質の値とハッシュが自動進行の前後で一致し、書き換えは検査で見つかる', () => {
  const setup = setupFor(11);
  const game = makeGame({ areas: AREAS, setup });
  const before = structuredClone(game.state.setup.person.coreDisposition);
  for (let i = 0; i < 60 && game.status === 'RUNNING'; i += 1) game.advance();
  assert.deepEqual(game.state.setup.person.coreDisposition, before);
  assert.equal(game.state.setup.person.coreDispositionHash, hashJson(before));
  assert.ok(Object.isFrozen(game.state.setup.person.coreDisposition));
  const tampered = structuredClone(setup);
  tampered.person.coreDisposition.caution = 0.5 + (tampered.person.coreDisposition.caution > 0.5 ? -0.25 : 0.25);
  assert.ok(validateSetupData(tampered, PARAMS).includes('coreDisposition does not match its hash'));
});

test('AT138（一部）: 開始時の婚姻状態・パートナー・子供は人物の値で、Vの設定を変えても変わらず、開始後は凍結される', () => {
  const setup = setupFor(4);
  const labels = new Set();
  for (let i = 0; i < 200; i += 1) {
    const seeds = { ...setup.seeds, v: seedsFromMaster(5000 + i).v };
    const other = quickStart({ params: PARAMS, seeds });
    labels.add(`${other.runSetup.persona.label}/${other.runSetup.characterProfile.species}`);
    assert.deepEqual(other.person.household, setup.person.household);
  }
  assert.ok(labels.size > 50, 'the V settings do change');
  assert.ok(!('overrides' in quickStart({ params: PARAMS, seeds: setup.seeds })));
  const game = makeGame({ areas: AREAS, setup });
  assert.ok(Object.isFrozen(game.state.setup.person.household));
  assert.throws(() => { game.state.setup.person.household.status = 'married'; });
});

test('person: 検査は開始設定の矛盾を見つける', () => {
  const base = setupFor(9);
  const cases = [
    (s) => { s.person.ageAtStart += 1; },
    (s) => { s.person.background.id = 'BG07'; },
    (s) => { s.person.career.qualifications.push({ id: 'pq1' }); },
    (s) => { s.person.skillsInitial.singing = 101; },
    (s) => { delete s.person.aptitude.dance; },
    (s) => { s.person.household.children.push({ id: 'nc9', ageMonthsAtStart: 5 }); },
    (s) => { s.runSetup.persona.format = 'stream'; s.runSetup.persona.liveMode = 'off'; },
    (s) => { s.runSetup.characterProfile.species = 'SP17'; },
    (s) => { s.runSetup.dream = 'D01'; },
    (s) => { delete s.provenance.items['person.startYear']; },
    (s) => { s.runSetup.persona.nameId = 'NM_T99'; },
    (s) => { s.provenance.relocated = { fromYear: 2020, toYear: 2020 }; },
    (s) => { s.provenance.items['v.appearance'].override = true; },
  ];
  assert.deepEqual(validateSetupData(base, PARAMS), []);
  cases.forEach((change, i) => {
    const s = structuredClone(base);
    change(s);
    assert.ok(validateSetupData(s, PARAMS).length > 0, `case ${i}`);
  });
});
