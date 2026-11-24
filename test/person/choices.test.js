// 開始前のVの設定の操作（CHARACTER D5、D6）: 入口ごとの一致、ランダム変更とロック、項目ごとの変更、開始前の確認。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { hashJson } from '../../src/core/hash.js';
import { sanitizeFree } from '../../src/person/choices.js';
import { SETUP_KEYS } from '../../src/person/items.js';
import { drawTitles, neverPair } from '../../src/person/vsetup.js';
import { bindRng } from '../../src/core/rng.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const P = PARAMS.person.entries;
const value = (name) => P[name].value;
const seedsOf = (m) => api.seedsFromMaster(m);
const qs = (m, choices) => api.quickStart({ params: PARAMS, seeds: seedsOf(m), choices });
const cpOf = (setup) => setup.runSetup.characterProfile;
const groupItems = (id) => value('v.groups').find((g) => g.id === id).items;

// 項目の今の値（比べるため）。
function itemValue(setup, key) {
  const rs = setup.runSetup;
  if (key === 'world.avatar.mode') return setup.world.avatar.mode;
  if (key === 'v.appearance') return rs.appearance.id;
  if (key === 'v.mainActivity') return rs.mainActivityId;
  if (key === 'v.policy') return rs.policy.id;
  if (key === 'v.persona.label') return rs.persona.label;
  if (key === 'v.dream') return JSON.stringify(rs.dream);
  if (key === 'v.personaStyle.primary') return rs.personaStyle.primary;
  if (key === 'v.personaStyle.secondary') return String(rs.personaStyle.secondary);
  const field = key.slice('v.characterProfile.'.length);
  return JSON.stringify([rs.characterProfile[field], (rs.characterProfile.custom ?? {})[field] ?? null]);
}

function withoutEntry(setup) {
  const prov = JSON.parse(JSON.stringify(setup.provenance));
  delete prov.entry;
  delete prov.vChoices.entry;
  return { person: setup.person, runSetup: setup.runSetup, world: setup.world, seeds: setup.seeds, prov };
}

test('AT93: 同じシードと同じ choices なら、QS1・QS2・QS3・たねのどこからでも同じ人物・Vの設定・世界の部分（違うのは入口だけ）', () => {
  const base = qs(11);
  const picked = api.pickSetupItem({ params: PARAMS, setup: api.rerollSetup({ params: PARAMS, setup: base, locks: [] }), key: 'v.characterProfile.occupation', id: 'JB05' });
  const choices = picked.provenance.vChoices;
  assert.equal(choices.roll, 1);
  const byEntry = ['QS2', 'QS3'].map((entry) => qs(11, { ...choices, entry }));
  const code = api.encodeSetupSeed({ params: PARAMS, setup: picked }).code;
  const seed = api.decodeSetupSeed({ params: PARAMS, code });
  assert.equal(seed.ok, true);
  assert.equal(seed.setup.provenance.entry, 'SEED');
  for (const s of [...byEntry, seed.setup]) assert.deepEqual(withoutEntry(s), withoutEntry(picked));
  assert.deepEqual(byEntry.map((s) => s.provenance.entry), ['QS2', 'QS3']);
  // choices を省けば QS1（v0.1.0 と同じ引き方）で、人物は choices に依らない。
  assert.equal(base.provenance.entry, 'QS1');
  assert.deepEqual(base.provenance.vChoices, { entry: 'QS1', roll: 0, fixed: [] });
  assert.equal(hashJson(picked.person), hashJson(base.person));
});

test('AT94: 固定した項目を含めて、全項目の由来に決め方・根拠区分・上書きの有無がある', () => {
  let s = qs(5);
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.persona.label', text: '星のしずく' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.species', id: 'SP07' });
  const items = s.provenance.items;
  for (const [key, p] of Object.entries(items)) {
    assert.ok(typeof p.method === 'string' && typeof p.class === 'string' && typeof p.override === 'boolean', key);
  }
  assert.equal(items['v.persona.label'].method, 'player');
  assert.equal(items['v.persona.label'].override, true);
  assert.equal(items['v.characterProfile.species'].override, true);
  // 種族に依存する項目は今の値のまま残り（kept）、元の決め方を保つ。
  assert.equal(items['v.characterProfile.occupation'].kept, true);
  assert.equal(items['v.characterProfile.occupation'].override, false);
  assert.notEqual(items['v.characterProfile.occupation'].method, 'player');
  assert.deepEqual([...s.provenance.playerOverrides].sort(), ['v.characterProfile.species', 'v.persona.label']);
  assert.equal(s.provenance.entry, 'QS2');
  assert.equal(s.world.provenance['world.avatar.mode'].method, 'era_weights');
});

test('AT95: ランダム変更を100回続けても、ロックした組と人物は変わらず、ロックしていない項目（モデルの方式を含む）は変わる', () => {
  const start = qs(21);
  const personHash = hashJson(start.person);
  for (const locks of [['character', 'policy'], ['look']]) {
    let s = start;
    const changed = new Set();
    for (let i = 0; i < 100; i += 1) {
      const next = api.rerollSetup({ params: PARAMS, setup: s, locks });
      assert.equal(next.provenance.vChoices.roll, s.provenance.vChoices.roll + 1);
      for (const key of SETUP_KEYS) if (itemValue(next, key) !== itemValue(s, key)) changed.add(key);
      s = next;
      assert.equal(hashJson(s.person), personHash);
    }
    for (const g of locks) for (const key of groupItems(g)) assert.equal(itemValue(s, key), itemValue(start, key), `${key} is locked`);
    const free = value('v.groups').filter((g) => !locks.includes(g.id)).flatMap((g) => g.items);
    // 候補が1つしかない項目（ファンネーム・タグ・口癖の既定）と、地位によっては出ない前の肩書きを除き、すべて変わったことがある。
    const varying = free.filter((key) => !['v.characterProfile.fanName', 'v.characterProfile.tags', 'v.characterProfile.mark', 'v.characterProfile.catchphrase', 'v.characterProfile.formerTitle'].includes(key));
    for (const key of varying) assert.ok(changed.has(key), `${key} never changed`);
    assert.equal(s.person.coreDispositionHash, start.person.coreDispositionHash);
    assert.deepEqual(s.person.naturalSpeech, start.person.naturalSpeech);
    assert.deepEqual(s.person.household, start.person.household);
  }
  assert.ok(qs(21).world.avatar.mode !== undefined);
  assert.throws(() => api.rerollSetup({ params: PARAMS, setup: start, locks: ['look', 'character', 'policy'] }), (e) => e.name === 'RefusedError');
});

test('AT96（一部）・AT127（一部）: 設定の項目に人物の項目と、希少度・点数・確率・予想の値がない', () => {
  const o = api.setupOptions({ params: PARAMS, setup: qs(3) });
  assert.deepEqual(o.groups.map((g) => g.id), ['look', 'character', 'policy']);
  assert.deepEqual(o.items.map((i) => i.key).sort(), [...SETUP_KEYS].sort());
  assert.ok(o.items.every((i) => !i.key.startsWith('person.')));
  const text = JSON.stringify(o);
  for (const word of ['rarity', 'score', 'probability', 'chance', 'expected', 'subscribers', '希少', '確率', '予想', '点数']) assert.ok(!text.includes(word), word);
  // 開始年に成り立たない主活動は候補に出ない。
  const s = qs(3);
  const year = s.person.startYear;
  const items = Object.fromEntries(o.items.map((i) => [i.key, i]));
  for (const c of items['v.mainActivity'].candidates) {
    const row = value('v.mainActivity').find((a) => a.id === c.id);
    assert.ok(year >= row.minYear && year <= row.maxYear);
  }
  assert.throws(() => api.pickSetupItem({ params: PARAMS, setup: s, key: 'person.startYear', id: 2020 }), (e) => e.name === 'RefusedError');
});

test('AT97（一部）: 成り立たない組合せと誤った入力は、理由つきで拒み、開始設定を作らない', () => {
  const s = qs(8);
  const refuses = (choices, code) => assert.throws(() => qs(8, choices), (e) => e.name === 'RefusedError' && e.errors.some((x) => x.code === code), code);
  refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'v.characterProfile.call', how: 'pick', id: 'CS02_90' }] }, 'call_needs_fan_name');
  refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'v.characterProfile.species', how: 'pick', id: 'SP99' }] }, 'not_candidate');
  refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'v.persona.label', how: 'free', text: 'あ'.repeat(25) }] }, 'free_invalid');
  refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'v.characterProfile.speech', how: 'free', text: '穏やか' }] }, 'free_not_allowed');
  refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'person.household', how: 'pick', id: 'x' }] }, 'unknown_item');
  const later = value('v.mainActivity').find((a) => a.minYear > s.person.startYear);
  if (later) refuses({ entry: 'QS3', roll: 0, fixed: [{ key: 'v.mainActivity', how: 'pick', id: later.id }] }, 'not_available');
  // ファンネームを書けば「ファンネームで呼ぶ」で始められ、確認にも誤りがない。
  let t = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.fanName', text: 'ほしぞら組' });
  t = api.pickSetupItem({ params: PARAMS, setup: t, key: 'v.characterProfile.call', id: 'CS02_90' });
  assert.deepEqual(api.checkSetup({ params: PARAMS, setup: t }).errors, []);
  assert.throws(() => api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.world', text: '\n\n' }), (e) => e.name === 'RefusedError');
});

test('AT108（一部）: 自由入力から改行・制御文字・URLを除き、上限を越える入力と空の入力を拒む', () => {
  assert.deepEqual(sanitizeFree('  星の\nしずく\t ', 24), { ok: true, value: '星のしずく' });
  assert.deepEqual(sanitizeFree('見て https://example.invalid/x と www.example.invalid', 24), { ok: true, value: '見て と' });
  assert.equal(sanitizeFree('a'.repeat(25), 24).reason, 'too_long');
  assert.equal(sanitizeFree('🌙'.repeat(8), 8).ok, true);
  assert.equal(sanitizeFree('\u0007‮', 8).reason, 'empty');
  assert.equal(sanitizeFree(3, 8).reason, 'not_text');
  // 名前は核の上限（24）に合わせ、符号位置が2つ分の文字も数える。
  assert.throws(() => api.pickSetupItem({ params: PARAMS, setup: qs(1), key: 'v.persona.label', text: '🌙'.repeat(13) }), (e) => e.name === 'RefusedError');
  const s = api.pickSetupItem({ params: PARAMS, setup: qs(1), key: 'v.characterProfile.greeting', text: { opening: 'やあ  みんな', closing: 'またね' } });
  assert.deepEqual(cpOf(s).custom.greeting, { opening: 'やあ みんな', closing: 'またね' });
  assert.equal(cpOf(s).greeting, 'custom');
});

test('AT128: Vの職業・地位は、全体・項目ごとのランダム変更、ロック、たねコードの対象', () => {
  const s = qs(31);
  const seen = new Set();
  let r = s;
  for (let i = 0; i < 30; i += 1) {
    r = api.rerollSetup({ params: PARAMS, setup: r, locks: ['look', 'policy'] });
    seen.add(`${cpOf(r).occupation}/${cpOf(r).status}`);
  }
  assert.ok(seen.size > 5);
  const locked = api.rerollSetup({ params: PARAMS, setup: s, locks: ['character'] });
  assert.equal(cpOf(locked).occupation, cpOf(s).occupation);
  assert.equal(cpOf(locked).status, cpOf(s).status);
  const picked = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.status', id: 'ST04' });
  assert.equal(cpOf(picked).status, 'ST04');
  const back = api.decodeSetupSeed({ params: PARAMS, code: api.encodeSetupSeed({ params: PARAMS, setup: picked }).code });
  assert.equal(cpOf(back.setup).status, 'ST04');
  assert.equal(cpOf(back.setup).occupation, cpOf(picked).occupation);
});

test('AT131: 固定した相手がある引き直しでも「おまかせでは選ばない」組合せを引かず、プレイヤーはどの組合せも選んで始められる', () => {
  const compat = value('v.compat.species');
  const [speciesId, row] = Object.entries(compat).find(([, r]) => r.never.some((id) => id.startsWith('JB')));
  const neverJob = row.never.find((id) => id.startsWith('JB'));
  // 職業だけを固定して何度引き直しても、その職業と選ばない種族は出ない。
  const species = new Set();
  for (let roll = 0; roll < 200; roll += 1) {
    const s = qs(41, { entry: 'QS3', roll, fixed: [{ key: 'v.characterProfile.occupation', how: 'pick', id: neverJob }] });
    species.add(cpOf(s).species);
    assert.equal(neverPair(paramsValues(), cpOf(s)), false, `roll ${roll}`);
  }
  assert.ok(!species.has(speciesId));
  assert.ok(species.size > 3);
  // プレイヤーが両方を選べば、止めずにギャップの注意を添える。
  let g = api.pickSetupItem({ params: PARAMS, setup: qs(41), key: 'v.characterProfile.species', id: speciesId });
  g = api.pickSetupItem({ params: PARAMS, setup: g, key: 'v.characterProfile.occupation', id: neverJob });
  const check = api.checkSetup({ params: PARAMS, setup: g });
  assert.deepEqual(check.errors, []);
  assert.ok(check.notes.some((n) => n.code === 'gap'));
  assert.equal(cpOf(g).species, speciesId);
});

test('AT131（後継の名義）: 固定なしの引き方は、何度引いても選ばない組合せを作らない', () => {
  const params = paramsValues();
  for (let seed = 1; seed <= 3000; seed += 1) {
    const t = drawTitles(params, bindRng('person', seed));
    assert.equal(neverPair(params, t), false, `seed ${seed}`);
  }
});

test('person: 項目ごとの変更では、押した項目だけが変わる（前の肩書きが要る地位にしたときの前の肩書きを除く）', () => {
  for (const m of [2, 7, 13]) {
    const s = qs(m);
    const options = api.setupOptions({ params: PARAMS, setup: s }).items;
    for (const item of options) {
      if (!item.applicable) continue;
      const other = item.candidates.find((c) => c.id !== item.value);
      if (!other) continue;
      const t = api.pickSetupItem({ params: PARAMS, setup: s, key: item.key, id: other.id });
      const changed = SETUP_KEYS.filter((key) => itemValue(t, key) !== itemValue(s, key));
      const allowed = [item.key];
      if (item.key === 'v.characterProfile.status') allowed.push('v.characterProfile.formerTitle');
      assert.ok(changed.every((key) => allowed.includes(key)), `${m} ${item.key}: ${changed.join(', ')}`);
      assert.ok(changed.includes(item.key), `${m} ${item.key}`);
    }
  }
});

function paramsValues() {
  const out = {};
  for (const [name, e] of Object.entries(P)) {
    const parts = name.split('.');
    let node = out;
    for (let i = 0; i < parts.length - 1; i += 1) node = node[parts[i]] ??= {};
    node[parts[parts.length - 1]] = e.value;
  }
  return out;
}

test('AT133（一部）: 元○○（ST09）で前の肩書きが空欄なら、始める前に確かめる', () => {
  let s = api.pickSetupItem({ params: PARAMS, setup: qs(2), key: 'v.characterProfile.status', id: 'ST09' });
  assert.ok(cpOf(s).formerTitle !== null);
  assert.deepEqual(api.checkSetup({ params: PARAMS, setup: s }).confirms, []);
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.formerTitle', blank: true });
  assert.equal(cpOf(s).formerTitle, null);
  const c = api.checkSetup({ params: PARAMS, setup: s });
  assert.equal(c.confirms.length, 1);
  assert.deepEqual(c.confirms[0].options.map((o) => o.label), ['自動の候補を入れる', '空欄のまま始める']);
  assert.ok(s.provenance.playerOverrides.includes('v.characterProfile.formerTitle'));
  assert.throws(() => qs(2, { entry: 'QS3', roll: 0, fixed: [{ key: 'v.characterProfile.species', how: 'blank' }] }), (e) => e.name === 'RefusedError' && e.errors[0].code === 'blank_not_allowed');
});

test('AT138: ランダム変更・項目ごとの変更・たねコードで、開始時の婚姻・家族と人物が変わらない', () => {
  for (const m of [4, 9, 16]) {
    const s = qs(m);
    const r = api.rerollSetup({ params: PARAMS, setup: s, locks: [] });
    const p = api.pickSetupItem({ params: PARAMS, setup: r, key: 'v.characterProfile.family', id: value('v.family')[1].id });
    const d = api.decodeSetupSeed({ params: PARAMS, code: api.encodeSetupSeed({ params: PARAMS, setup: p }).code }).setup;
    for (const x of [r, p, d]) {
      assert.deepEqual(x.person.household, s.person.household);
      assert.equal(hashJson(x.person), hashJson(s.person));
    }
  }
});

test('person: 学園系の職業・地位には設定の年齢の注意を添え、値は変えない', () => {
  const s = api.pickSetupItem({ params: PARAMS, setup: qs(6), key: 'v.characterProfile.occupation', id: 'JB17' });
  const c = api.checkSetup({ params: PARAMS, setup: s });
  assert.ok(c.notes.some((n) => n.code === 'school_age' && n.text.includes('18歳以上')));
  assert.equal(cpOf(s).occupation, 'JB17');
});

test('person: 開始設定の検査は、自由入力の値・空欄の前の肩書き・由来の vChoices を受け付け、壊れた値を見つける', () => {
  let s = api.pickSetupItem({ params: PARAMS, setup: qs(12), key: 'v.persona.label', text: '星のしずく' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.mark', id: 'CS10_01' });
  const game = api.startRun({ params: PARAMS, setup: s });
  assert.equal(game.status === 'RUNNING' || game.status === 'CHOICE', true);
  const bad = JSON.parse(JSON.stringify(s));
  bad.runSetup.characterProfile.custom = { world: 'x' };
  assert.throws(() => api.startRun({ params: PARAMS, setup: bad }));
});
