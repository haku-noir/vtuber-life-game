// たねコード（CHARACTER D7）: 書出しと読込み、不正・改ざん・別の版、名前の台帳による置き換え。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { ALPHABET, checkChar } from '../../src/person/seedcode.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const qs = (m) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m) });
const encode = (setup) => api.encodeSetupSeed({ params: PARAMS, setup });
const decode = (code, nameStatus) => api.decodeSetupSeed({ params: PARAMS, code, nameStatus });
const same = (a, b) => assert.deepEqual({ person: a.person, runSetup: a.runSetup, world: a.world, seeds: a.seeds }, { person: b.person, runSetup: b.runSetup, world: b.world, seeds: b.seeds });

test('AT98（一部）: たねコードの書出し→読込みで同じ開始設定になり、QS1の人生は区切りを除いて33文字', () => {
  for (const m of [1, 2, 3, 50, 999]) {
    const s = qs(m);
    const { code, notice } = encode(s);
    assert.equal(notice, null);
    assert.match(code, /^VTL5(-[2-9A-HJKMNP-Z]{4}){7}-[2-9A-HJKMNP-Z]$/);
    assert.equal(code.replace(/-/g, '').length, 33);
    const back = decode(code);
    assert.equal(back.ok, true);
    same(back.setup, s);
    assert.deepEqual(back.notices, []);
  }
  // 引き直し・固定・モデルの方式の固定・空欄の前の肩書きも戻る。
  let s = api.rerollSetup({ params: PARAMS, setup: qs(7), locks: ['policy'] });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'world.avatar.mode', id: '3d' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.status', id: 'ST09' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.formerTitle', blank: true });
  const back = decode(encode(s).code);
  same(back.setup, s);
  assert.equal(back.setup.world.avatar.mode, '3d');
  assert.equal(back.setup.provenance.vChoices.roll, s.provenance.vChoices.roll);
  // 読み込んだ開始設定から作り直したたねコードも同じ。
  assert.equal(encode(back.setup).code, encode(s).code);
});

test('AT98（一部）: 自由入力はたねコードに入らず、読込み側で自動の候補に戻り、知らせが出る', () => {
  let s = api.pickSetupItem({ params: PARAMS, setup: qs(4), key: 'v.persona.label', text: '星のしずく' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.firstPerson', text: 'ぼくら' });
  s = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.characterProfile.species', id: 'SP03' });
  const { code, notice } = encode(s);
  assert.equal(notice, '自由入力の項目は共有されません（Vの名前、一人称）');
  assert.ok(!code.includes('星'));
  const back = decode(code);
  assert.equal(back.ok, true);
  assert.equal(back.setup.runSetup.persona.label, qs(4).runSetup.persona.label);
  assert.notEqual(back.setup.runSetup.characterProfile.firstPerson, 'custom');
  assert.equal(back.setup.runSetup.characterProfile.species, 'SP03');
  assert.ok(back.notices[0].startsWith('自由入力の項目は共有されません（Vの名前、一人称）'));
});

test('AT99: 不正・改ざん・検査文字の不一致・別の版のたねから何も作らず、理由（unreadable か other_version）を返す。大文字・小文字と空白・区切りの違いは許す', () => {
  const code = encode(qs(12)).code;
  assert.equal(decode(code.toLowerCase().replace(/-/g, ' ')).ok, true);
  assert.equal(decode(` ${code.replace(/-/g, '')} `).ok, true);
  const chars = code.replace(/-/g, '').slice(4);
  const rebuild = (body) => `VTL5-${body}`;
  // 1文字の誤り（どの位置でも、どの文字でも）。
  for (let i = 0; i < chars.length; i += 1) {
    const other = ALPHABET[(ALPHABET.indexOf(chars[i]) + 7) % 31];
    assert.equal(decode(rebuild(chars.slice(0, i) + other + chars.slice(i + 1))).ok, false, `position ${i}`);
  }
  // 隣どうしの入れ替え。
  for (let i = 0; i + 1 < chars.length; i += 1) {
    if (chars[i] === chars[i + 1]) continue;
    const swapped = chars.slice(0, i) + chars[i + 1] + chars[i] + chars.slice(i + 2);
    assert.equal(decode(rebuild(swapped)).ok, false, `swap ${i}`);
  }
  for (const bad of ['', 'VTL5', 'VTL4-' + chars, 'VTL5-' + chars.slice(0, -2), 'VTL5-' + chars + 'A', 'VTL5-OOOO-0', null, 12]) {
    const r = decode(bad);
    assert.equal(r.ok, false, String(bad));
    assert.equal(r.reason, 'unreadable');
  }
  // 中身の組を足した（検査文字は合わせた）コードも読まない。
  const body = chars.slice(0, -1) + 'ZZZZ';
  assert.equal(decode(rebuild(body + checkChar(body))).reason, 'unreadable');
  // 生成器の印が違う（調整値が違う版の）たねは「別の版」。
  const other = JSON.parse(JSON.stringify(PARAMS));
  other.person.entries['v.world'].value[0].value = '別の版の世界観';
  const r = api.decodeSetupSeed({ params: other, code });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'other_version');
});

test('AT100: たねの名前の候補が、名前の台帳の状態で REJECTED_COLLISION か RECHECK_REQUIRED なら置き換えて知らせる', () => {
  const s = qs(15);
  const code = encode(s).code;
  const nameId = s.runSetup.persona.nameId;
  for (const status of ['REJECTED_COLLISION', 'RECHECK_REQUIRED']) {
    const r = decode(code, { [nameId]: status });
    assert.equal(r.ok, true);
    assert.notEqual(r.setup.runSetup.persona.nameId, nameId);
    assert.ok(r.notices.some((n) => n.startsWith('名前の候補を置き換えました')));
    // 名前のほかは同じ。
    const a = { ...r.setup.runSetup, persona: null, nameCandidateId: null };
    const b = { ...s.runSetup, persona: null, nameCandidateId: null };
    assert.deepEqual(a, b);
    assert.deepEqual(decode(code, { [nameId]: status }).setup, r.setup);
  }
  for (const status of ['DRAFT', 'APPROVED_FOR_RELEASE', 'CHECKING']) {
    const r = decode(code, { [nameId]: status });
    assert.equal(r.setup.runSetup.persona.nameId, nameId);
    assert.deepEqual(r.notices, []);
  }
  // 選んで固定した名前の候補も置き換える。
  const picked = api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.persona.label', id: 'NM_T03' });
  const r = decode(encode(picked).code, { NM_T03: 'REJECTED_COLLISION' });
  assert.notEqual(r.setup.runSetup.persona.nameId, 'NM_T03');
});
