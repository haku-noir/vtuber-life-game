// 前の肩書き（ST09「元○○」の formerTitle。PERSON D8）。今の職業と同じ語を引かず、ほかの項目の引き方は変えない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARAMS } from './support.js';
import { bindRng, rolledSeed, seedsFromMaster } from '../../src/core/rng.js';
import { quickStart } from '../../src/person/quickstart.js';
import { generateV } from '../../src/person/vsetup.js';
import { titleOf } from '../../src/person/voice.js';

const V = PARAMS.v;
const KEY = 'v.characterProfile.formerTitle';
const wordOf = (id) => (V.occupations.find((r) => r.id === id) ?? V.statuses.find((r) => r.id === id)).word;
const requiresFormer = (statusId) => Boolean((V.statuses.find((s) => s.id === statusId) ?? {}).requiresFormerTitle);

test('person: 5,000のシードで、前の肩書きは今の職業と同じ語にならず、肩書きの文に同じ語が「元○○の○○」と並ばない', () => {
  let former = 0;
  for (let m = 0; m < 5000; m += 1) {
    const cp = quickStart({ params: PARAMS, seeds: seedsFromMaster(m) }).runSetup.characterProfile;
    if (cp.formerTitle === null) continue;
    former += 1;
    const occupation = wordOf(cp.occupation);
    const before = wordOf(cp.formerTitle);
    assert.notEqual(before, occupation, `seed ${m}`);
    assert.ok(!titleOf(PARAMS, cp).includes(`元${occupation}の${occupation}`), `seed ${m}: ${titleOf(PARAMS, cp)}`);
  }
  assert.ok(former > 200, `lives with a former title: ${former}`);
});

test('person: 候補を絞っても、変わるのは前の肩書きだけ（2,000のシードで、前の候補の表から引いた値を固定した開始設定と、ほかの欄がすべて同じ）', () => {
  let former = 0;
  let changed = 0;
  for (let m = 0; m < 2000; m += 1) {
    const seeds = seedsFromMaster(m);
    const now = quickStart({ params: PARAMS, seeds });
    const cp = now.runSetup.characterProfile;
    if (!requiresFormer(cp.status)) {
      assert.equal(cp.formerTitle, null);
      continue;
    }
    former += 1;
    const vSeed = rolledSeed(seeds.v, 0);
    const rng = bindRng('person', vSeed);
    const all = [...V.occupations, ...V.statuses.filter((s) => s.id !== cp.status)];
    const oldPool = all.map((r) => r.id);
    const newPool = all.filter((r) => r.word !== wordOf(cp.occupation)).map((r) => r.id);
    // 同じ鍵（vFormerTitle）の一様な引き方で、候補の表だけが違う。
    assert.equal(cp.formerTitle, newPool[rng.weighted(newPool.map(() => 1), 'vFormerTitle')], `seed ${m}`);
    const oldFormer = oldPool[rng.weighted(oldPool.map(() => 1), 'vFormerTitle')];
    const old = generateV(PARAMS, vSeed, now.person, new Map([[KEY, { key: KEY, how: 'pick', id: oldFormer }]]));
    assert.equal(old.characterProfile.formerTitle, oldFormer);
    const strip = (rs) => ({ ...rs, characterProfile: { ...rs.characterProfile, formerTitle: null } });
    assert.deepEqual(strip(now.runSetup), strip(old), `seed ${m}`);
    if (oldFormer !== cp.formerTitle) changed += 1;
  }
  assert.ok(former > 50 && changed > 0 && changed <= former, `former ${former}, changed ${changed}`);
});

test('person: 自由入力の職業でも、その文と同じ語の前の肩書きを引かない', () => {
  const word = V.occupations[0].word;
  const former = V.statuses.find((s) => s.requiresFormerTitle);
  const fixed = new Map([
    ['v.characterProfile.occupation', { key: 'v.characterProfile.occupation', how: 'free', text: word }],
    ['v.characterProfile.status', { key: 'v.characterProfile.status', how: 'pick', id: former.id }],
  ]);
  const seen = new Set();
  for (let m = 0; m < 300; m += 1) {
    const seeds = seedsFromMaster(m);
    const person = quickStart({ params: PARAMS, seeds }).person;
    const cp = generateV(PARAMS, rolledSeed(seeds.v, 0), person, fixed).characterProfile;
    assert.notEqual(wordOf(cp.formerTitle), word, `seed ${m}`);
    seen.add(cp.formerTitle);
  }
  assert.ok(seen.size > 10);
});
