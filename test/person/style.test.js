// 見せたいキャラ（EXPRESSION D3）: QS1は自然体、ランダム変更で引く、主1＋副1の選び方と組の規則、たねコード、検査、別年代。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { checkSetup } from '../../src/person/choices.js';
import { profile } from '../../src/person/describe.js';
import { FORMAT } from '../../src/person/seedcode.js';
import { relocate } from '../../src/person/relocate.js';
import { validateState } from '../../src/person/validate.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const VALUES = loadParams();
const PV = VALUES.values.person;
const qs = (m, choices) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m), choices });
const pick = (setup, key, id) => api.pickSetupItem({ params: PARAMS, setup, key, id });
const reroll = (setup, locks = []) => api.rerollSetup({ params: PARAMS, setup, locks });
const PRIMARY = 'v.personaStyle.primary';
const SECONDARY = 'v.personaStyle.secondary';
const IDS = PV.v.personaStyles.map((r) => r.id);
const refused = (fn, code) => assert.throws(fn, (e) => e.name === 'RefusedError' && (e.code === code || (e.errors ?? []).some((x) => x.code === code)), code);

test('AT75（一部）: QS1 の見せたいキャラは自然体（副なし）で、由来は既定値', () => {
  for (let m = 1; m <= 200; m += 1) {
    const s = qs(m);
    assert.deepEqual(s.runSetup.personaStyle, { primary: 'natural', secondary: null }, `master ${m}`);
    assert.equal(s.provenance.items[PRIMARY].method, 'default');
    assert.equal(s.provenance.items[SECONDARY].method, 'default');
  }
});

test('person: 見せたいキャラの候補は PT25 を除く35候補で、主の先頭は自然体、副の先頭はなし。意味の文と、3つの候補だけに言い換えの名前がある', () => {
  assert.equal(IDS.length, 35);
  assert.ok(!IDS.includes('PT25'));
  assert.deepEqual(IDS, [...IDS].sort());
  const items = Object.fromEntries(api.setupOptions({ params: PARAMS, setup: qs(3) }).items.map((i) => [i.key, i]));
  const primary = items[PRIMARY];
  const secondary = items[SECONDARY];
  assert.deepEqual(primary.candidates.map((c) => c.id), ['natural', ...IDS]);
  assert.deepEqual(secondary.candidates.map((c) => c.id), ['none', ...IDS]);
  assert.equal(primary.value, 'natural');
  assert.equal(secondary.value, 'none');
  assert.equal(primary.group, 'character');
  assert.equal(secondary.group, 'character');
  assert.equal(primary.free, null);
  // 主が自然体のときは副を選べない。
  assert.equal(secondary.applicable, false);
  for (const c of primary.candidates) assert.ok(typeof c.meaning === 'string' && c.meaning.length > 0, c.id);
  const withAlt = primary.candidates.filter((c) => c.altText !== undefined).map((c) => c.id);
  assert.deepEqual(withAlt, ['PT08', 'PT09', 'PT12']);
  // 中立的な意味: 病名・診断・性的な語・知能の語を書かない（30.4、AT84）。
  const text = JSON.stringify(primary.candidates);
  for (const word of ['病', '診断', '障害', '性的', '知能', '頭が悪', '交際']) assert.ok(!text.includes(word), word);
});

test('person: 主と副を選べ、矛盾する組合せも始められる。副を主と同じにしたり、自然体に副を足したりはできない', () => {
  let s = pick(qs(5), PRIMARY, 'PT03');
  assert.deepEqual(s.runSetup.personaStyle, { primary: 'PT03', secondary: null });
  s = pick(s, SECONDARY, 'PT02');
  assert.deepEqual(s.runSetup.personaStyle, { primary: 'PT03', secondary: 'PT02' });
  const check = checkSetup({ params: PV, setup: s });
  assert.deepEqual(check.errors, []);
  const card = api.describeSetup({ params: PARAMS, setup: s });
  assert.ok(card.card.v.some((row) => row.label === 'キャラ' && row.text === 'クール＋PON'));
  assert.equal(profile(PV, s).v.personaStyle, 'クール＋PON');
  // 真面目＋破天荒、清楚＋ギャルも始められる（30.5）。
  for (const [a, b] of [['PT06', 'PT11'], ['PT07', 'PT10'], ['PT04', 'PT16']]) {
    const t = pick(pick(qs(9), PRIMARY, a), SECONDARY, b);
    assert.deepEqual(t.runSetup.personaStyle, { primary: a, secondary: b });
  }
  refused(() => pick(s, SECONDARY, 'PT03'), 'style_same');
  refused(() => pick(qs(5), SECONDARY, 'PT02'), 'style_needs_primary');
  // 主を自然体か今の副にすると、副はなしになる。
  assert.deepEqual(pick(s, PRIMARY, 'natural').runSetup.personaStyle, { primary: 'natural', secondary: null });
  assert.deepEqual(pick(s, PRIMARY, 'PT02').runSetup.personaStyle, { primary: 'PT02', secondary: null });
  // 副をなしに戻せる。
  assert.deepEqual(pick(s, SECONDARY, 'none').runSetup.personaStyle, { primary: 'PT03', secondary: null });
  // 選んだ項目の由来はプレイヤー。
  assert.equal(s.provenance.items[PRIMARY].method, 'player');
  assert.equal(s.provenance.items[SECONDARY].method, 'player');
});

test('person: ランダム変更では、主はおよそ半分が自然体、ほかは候補から引き、副は主と違う候補かなし。ロックすれば変わらない', () => {
  let s = qs(11);
  let natural = 0;
  let withSecondary = 0;
  const primaries = new Set();
  const n = 400;
  for (let i = 0; i < n; i += 1) {
    s = reroll(s, ['look', 'policy']);
    const ps = s.runSetup.personaStyle;
    if (ps.primary === 'natural') {
      natural += 1;
      assert.equal(ps.secondary, null);
    } else {
      assert.ok(IDS.includes(ps.primary));
      primaries.add(ps.primary);
      if (ps.secondary !== null) {
        withSecondary += 1;
        assert.ok(IDS.includes(ps.secondary) && ps.secondary !== ps.primary);
      }
    }
    assert.equal(s.provenance.items[PRIMARY].method, 'weighted');
    assert.deepEqual(validateState({ setup: s, areas: { person: {} } }, PV), []);
  }
  assert.ok(natural > n * 0.4 && natural < n * 0.6, `natural ${natural}`);
  assert.ok(withSecondary > (n - natural) * 0.35 && withSecondary < (n - natural) * 0.65, `secondary ${withSecondary}`);
  assert.ok(primaries.size >= 30, `primaries ${primaries.size}`);
  // 「Vの設定」の組をロックすると、選んだ見せ方はランダム変更で変わらない。
  const chosen = pick(pick(qs(12), PRIMARY, 'PT22'), SECONDARY, 'PT16');
  let t = chosen;
  for (let i = 0; i < 20; i += 1) {
    t = reroll(t, ['character']);
    assert.deepEqual(t.runSetup.personaStyle, { primary: 'PT22', secondary: 'PT16' });
  }
});

test('person: 見せたいキャラはたねコード（書式2）で戻る', () => {
  assert.equal(FORMAT, 2);
  const cases = [
    pick(pick(qs(21), PRIMARY, 'PT09'), SECONDARY, 'PT36'),
    reroll(reroll(qs(22))),
    pick(qs(23), PRIMARY, 'PT12'),
  ];
  for (const s of cases) {
    const { code } = api.encodeSetupSeed({ params: PARAMS, setup: s });
    const back = api.decodeSetupSeed({ params: PARAMS, code });
    assert.equal(back.ok, true);
    assert.deepEqual(back.setup.runSetup.personaStyle, s.runSetup.personaStyle);
  }
});

test('person: 開始設定の検査は、見せたいキャラの組の誤りと知らない候補を見つける', () => {
  const s = pick(qs(31), PRIMARY, 'PT01');
  const bad = (personaStyle) => validateState({ setup: { ...s, runSetup: { ...s.runSetup, personaStyle } }, areas: { person: {} } }, PV);
  assert.deepEqual(bad({ primary: 'PT01', secondary: null }), []);
  assert.deepEqual(bad({ primary: 'PT01', secondary: 'PT02' }), []);
  for (const ps of [
    { primary: 'natural', secondary: 'PT02' },
    { primary: 'PT01', secondary: 'PT01' },
    { primary: 'PT25', secondary: null },
    { primary: 'PT01', secondary: 'none' },
    { primary: 'PT01' },
  ]) assert.ok(bad(ps).includes('personaStyle is invalid'), JSON.stringify(ps));
});

test('AT73（一部）: 別年代の開始設定は、最初の見せたいキャラを写す', () => {
  const s = pick(pick(qs(41), PRIMARY, 'PT03'), SECONDARY, 'PT02');
  const year = s.person.startYear === 2020 ? 2024 : 2020;
  const r = relocate({ params: PV, setup: s, startYear: year });
  assert.deepEqual(r.runSetup.personaStyle, { primary: 'PT03', secondary: 'PT02' });
  assert.equal(r.person.coreDispositionHash, s.person.coreDispositionHash);
});
