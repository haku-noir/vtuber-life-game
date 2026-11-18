// Vの設定（RunSetupTemplate、CharacterProfile）の試験（PERSON D7、D8）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindRng, seedsFromMaster } from '../../src/core/rng.js';
import { quickStart } from '../../src/person/quickstart.js';
import { validateSetupData } from '../../src/person/validate.js';
import { drawTitles, generateV, speciesLevel, statusOccupationLevel } from '../../src/person/vsetup.js';
import { PARAMS, sample } from './support.js';

test('AT130: Vの職業（JB）を選んでも中の人の就業・資格の記録はできず、BGとJBは別々に保存される', () => {
  const seeds = seedsFromMaster(7);
  const base = quickStart({ params: PARAMS, seeds });
  const seenJobs = new Set();
  for (let i = 0; i < 2000; i += 1) {
    const s = quickStart({ params: PARAMS, seeds: { ...seeds, v: seedsFromMaster(100000 + i).v } });
    seenJobs.add(s.runSetup.characterProfile.occupation);
    assert.deepEqual(s.person, base.person);
  }
  assert.ok(seenJobs.has('JB11'), 'JB11 (医師・看護師の設定) appears among the V settings');
  assert.equal(seenJobs.size, 30);
  for (const s of sample(2000)) {
    const ids = [...s.person.career.employment, ...s.person.career.education, ...s.person.career.experience].map((r) => r.backgroundId);
    assert.ok(ids.every((id) => id === null || /^BG\d\d$/.test(id)));
    assert.match(s.person.background.id, /^BG\d\d$/);
    assert.match(s.runSetup.characterProfile.occupation, /^JB\d\d$/);
    assert.deepEqual(s.person.career.qualifications, []);
  }
});

test('AT131: おまかせの抽選は整合表の「おまかせでは選ばない」組合せを出さない（10万回）', () => {
  const never = [];
  for (const [sp, row] of Object.entries(PARAMS.v.compat.species)) for (const id of row.never) never.push(`${sp}:${id}`);
  for (const p of PARAMS.v.compat.statusOccupation) if (p.level === 'never') never.push(`${p.status}:${p.occupation}`);
  assert.equal(never.length, 8);
  let natural = 0;
  for (let i = 0; i < 100000; i += 1) {
    const t = drawTitles(PARAMS, bindRng('person', i));
    assert.ok(speciesLevel(PARAMS, t.species, t.occupation) > 0, `${t.species}:${t.occupation}`);
    assert.ok(speciesLevel(PARAMS, t.species, t.status) > 0, `${t.species}:${t.status}`);
    assert.ok(statusOccupationLevel(PARAMS, t.status, t.occupation) > 0, `${t.status}:${t.occupation}`);
    if (speciesLevel(PARAMS, t.species, t.occupation) > 1) natural += 1;
    if (t.status === 'ST09') assert.ok(t.formerTitle && t.formerTitle !== 'ST09');
    else assert.equal(t.formerTitle, null);
  }
  assert.ok(natural > 0);
});

test('person: プレイヤーは整合表で選ばない組合せも選べる（検査は止めない）', () => {
  const s = quickStart({ params: PARAMS, seeds: seedsFromMaster(3) });
  const cp = { ...s.runSetup.characterProfile, species: 'SP06', occupation: 'JB11', status: 'ST03', formerTitle: null };
  assert.deepEqual(validateSetupData({ ...s, runSetup: { ...s.runSetup, characterProfile: cp } }, PARAMS), []);
});

test('person: Vの設定の全項目に有効な初期値が入り、名前はテスト用のID、見せたいキャラは自然体、夢は未設定', () => {
  for (const s of sample(2000)) {
    const rs = s.runSetup;
    assert.match(rs.persona.label, /^VT-\d\d$/);
    assert.equal(rs.personaStyle.primary, 'natural');
    assert.deepEqual(rs.topics, { main: 'broad', secondary: null });
    assert.equal(rs.dream, null);
    assert.equal(rs.omakase, false);
    assert.ok(['hobby', 'balanced'].includes(rs.policy.distance));
    for (const [key, value] of Object.entries(rs.characterProfile)) {
      if (key !== 'formerTitle') assert.ok(typeof value === 'string' && value.length > 0, key);
    }
  }
});

test('person: 活動との距離感は4.1の3つを受け付け、QS1は趣味と両立だけを作る', () => {
  assert.deepEqual(PARAMS.v.policyDistances, ['hobby', 'balanced', 'career']);
  const s = quickStart({ params: PARAMS, seeds: seedsFromMaster(5) });
  const withCareer = { ...s, runSetup: { ...s.runSetup, policy: { ...s.runSetup.policy, distance: 'career' } } };
  assert.deepEqual(validateSetupData(withCareer, PARAMS), []);
  const bad = { ...s, runSetup: { ...s.runSetup, policy: { ...s.runSetup.policy, distance: 'fulltime' } } };
  assert.ok(validateSetupData(bad, PARAMS).length > 0);
});

test('person: 主活動は経歴で重みが変わり、音楽系の経歴では音楽が多い', () => {
  const person = { startYear: 2022, background: { id: 'BG24' } };
  const other = { startYear: 2022, background: { id: 'BG18' } };
  let musicBg = 0;
  let musicOther = 0;
  for (let i = 0; i < 4000; i += 1) {
    if (generateV(PARAMS, i, person).persona.format === 'music') musicBg += 1;
    if (generateV(PARAMS, i, other).persona.format === 'music') musicOther += 1;
  }
  assert.ok(musicBg > musicOther * 1.5, `${musicBg} vs ${musicOther}`);
});
