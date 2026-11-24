// 設定上の誕生日・年齢・身長（CS07）の候補（CHARACTER D12、PERSON D8）。誕生日が1年に散らばり、ほかの項目の引き方は変えない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS } from './support.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStart } from '../../src/person/quickstart.js';
import { validateSetupData } from '../../src/person/validate.js';

const SEEDS = 2000;
// 候補を足す前の形（最初の2つだけ）。ほかの項目の引き方が同じことを比べる。
const TWO = { ...PARAMS, v: { ...PARAMS.v, profile: PARAMS.v.profile.slice(0, 2) } };
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

test('person: 設定上の誕生日・年齢・身長の候補は36の組で、誕生日は正しい月日、年齢は上限の内、身長は140〜190cm', () => {
  const rows = PARAMS.v.profile;
  assert.equal(rows.length, 36);
  assert.equal(new Set(rows.map((r) => r.id)).size, 36);
  assert.equal(new Set(rows.map((r) => r.value.birthday)).size, 36);
  const months = new Map();
  for (const r of rows) {
    const m = /^(\d\d)-(\d\d)$/.exec(r.value.birthday);
    assert.ok(m, r.id);
    const [mm, dd] = [Number(m[1]), Number(m[2])];
    assert.ok(mm >= 1 && mm <= 12 && dd >= 1 && dd <= DAYS_IN_MONTH[mm - 1], r.id);
    months.set(mm, (months.get(mm) ?? 0) + 1);
    assert.ok(typeof r.value.age === 'string' && r.value.age.length > 0 && [...r.value.age].length <= PARAMS.v.limits.profile, r.id);
    assert.ok(Number.isInteger(r.value.heightCm) && r.value.heightCm >= 140 && r.value.heightCm <= 190, r.id);
    assert.equal(r.weight, 1);
  }
  assert.deepEqual([...months.values()], new Array(12).fill(3));
});

test('person: 候補を足しても、ほかの項目の引き方は変わらない（2,000のシードで、変わるのは設定上の誕生日の組と、そこから決まる誕生日だけ）', () => {
  let changed = 0;
  for (let m = 0; m < SEEDS; m += 1) {
    const seeds = seedsFromMaster(m);
    const now = quickStart({ params: PARAMS, seeds });
    const before = quickStart({ params: TWO, seeds });
    assert.deepEqual(now.person, before.person);
    const strip = (rs) => ({ ...rs, characterProfile: { ...rs.characterProfile, profile: null }, characterFacts: { ...rs.characterFacts, birthday: null } });
    assert.deepEqual(strip(now.runSetup), strip(before.runSetup), `seed ${m}`);
    if (now.runSetup.characterProfile.profile !== before.runSetup.characterProfile.profile) changed += 1;
  }
  assert.ok(changed > SEEDS / 2);
});

test('person: 2,000のシードで誕生日は12か月に散らばり、どの月日も1割を超えず、キャラ設定から決まる誕生日と一致する', () => {
  const byDate = new Map();
  const byMonth = new Map();
  for (let m = 0; m < SEEDS; m += 1) {
    const s = quickStart({ params: PARAMS, seeds: seedsFromMaster(m) });
    const row = PARAMS.v.profile.find((r) => r.id === s.runSetup.characterProfile.profile);
    assert.equal(s.runSetup.characterFacts.birthday, row.value.birthday);
    const b = s.runSetup.characterFacts.birthday;
    byDate.set(b, (byDate.get(b) ?? 0) + 1);
    byMonth.set(b.slice(0, 2), (byMonth.get(b.slice(0, 2)) ?? 0) + 1);
    if (m < 200) assert.deepEqual(validateSetupData({ ...s, seeds: undefined }, PARAMS), []);
  }
  assert.equal(byMonth.size, 12);
  assert.equal(byDate.size, 36);
  for (const [date, n] of byDate) assert.ok(n / SEEDS < 0.1, `${date} ${n}`);
  for (const [month, n] of byMonth) assert.ok(n / SEEDS > 0.04 && n / SEEDS < 0.14, `${month} ${n}`);
});
