// キャラ設定から決まる値 characterFacts（PERSON D8、CONTENT D4）: 設定上の誕生日とファンアートのタグを人物が解いて
// 開始設定と後継の名義の settings に置き、活動は人物の調整値を読まずに使う。候補を足しても、ほかの項目の抽選は変わらない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { generateV, characterFactsOf } from '../../src/person/vsetup.js';
import { validateSetupData } from '../../src/person/validate.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const V = loadParams().values.person;
const qs = (m) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m) });

test('person: 開始設定の characterFacts は、選んだ設定の誕生日とタグの候補の値で、自由入力の設定の年齢なら誕生日を持たない', () => {
  let tagged = 0;
  for (let m = 1; m <= 200; m += 1) {
    const rs = qs(m).runSetup;
    const cp = rs.characterProfile;
    const profile = V.v.profile.find((x) => x.id === cp.profile);
    const tags = V.v.tags.find((x) => x.id === cp.tags);
    assert.deepEqual(rs.characterFacts, { birthday: profile.value.birthday, fanArtTag: tags.value.fanArt });
    assert.match(rs.characterFacts.birthday, /^\d\d-\d\d$/);
    if (rs.characterFacts.fanArtTag !== null) tagged += 1;
  }
  // ファンアートのタグの候補は重み 3:1:1:1 なので、おまかせの人生のおよそ半分がタグを持つ。
  assert.ok(tagged > 60 && tagged < 140, `${tagged} of 200 with a fan-art tag`);
  let s = api.pickSetupItem({ params: PARAMS, setup: qs(1), key: 'v.characterProfile.profile', text: { age: 'ひみつ' } });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.tags', text: { activity: null, fanArt: '#テスト絵' } });
  assert.deepEqual(s.runSetup.characterFacts, { birthday: null, fanArtTag: '#テスト絵' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.tags', id: 'CS09_00' });
  assert.equal(s.runSetup.characterFacts.fanArtTag, null);
});

test('person: characterFacts がキャラ設定と食い違う開始設定は検査で止まる', () => {
  const s = qs(3);
  assert.deepEqual(validateSetupData(s, V), []);
  const bad = structuredClone(s);
  bad.runSetup.characterFacts = { birthday: '01-01', fanArtTag: null };
  assert.ok(validateSetupData(bad, V).includes('characterFacts do not match the characterProfile'));
  delete bad.runSetup.characterFacts;
  assert.ok(validateSetupData(bad, V).includes('characterFacts do not match the characterProfile'));
});

test('person: ファンアートのタグの候補を足しても、タグ以外の項目の抽選は変わらない（項目ごとに鍵の付いた乱数）', () => {
  const before = { ...V, v: { ...V.v, tags: [{ id: 'CS09_00', value: { activity: null, fanArt: null }, weight: 1 }] } };
  const person = qs(1).person;
  for (let seed = 1; seed <= 300; seed += 1) {
    const now = generateV(V, seed, person);
    const old = generateV(before, seed, person);
    const strip = (rs) => ({ ...rs, characterProfile: { ...rs.characterProfile, tags: null }, characterFacts: { ...rs.characterFacts, fanArtTag: null } });
    assert.deepEqual(strip(now), strip(old), `seed ${seed}`);
  }
});

test('person: タグの候補のファンアートの語は、名前の台帳に載る v.fanArtTags のどれか', () => {
  const words = new Set(V.v.fanArtTags.map((x) => x.value));
  for (const row of V.v.tags) assert.ok(row.value.fanArt === null || words.has(row.value.fanArt), row.id);
  assert.ok(V.v.tags.some((row) => row.value.fanArt !== null));
  assert.deepEqual(characterFactsOf(V, { profile: 'custom', tags: 'custom', custom: { profile: { age: 'x' }, tags: { activity: null, fanArt: null } } }), { birthday: null, fanArtTag: null });
});
