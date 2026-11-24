// 人物の開始設定の夢（DREAM D4、D5、PERSON D7）: 夢の項目の候補、項目ごとの変更・ランダム変更・たねコード、
// 開始設定の検査、確認カードの夢の行と、実際の領域で初期の夢から始まること（AT59の一部）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { startRun } from '../../src/core/engine.js';
import { RefusedError } from '../../src/core/engine.js';
import { AREAS } from '../../src/areas.js';
import { ROLE_INTENTS, SETUP_TARGET_RULES } from '../../src/dream/defs.js';
import { ROLE_INTENT_LABELS } from '../../src/dream/text.js';
import { SETUP_KEYS, UNGROUPED_KEYS } from '../../src/person/items.js';
import { validateSetupData } from '../../src/person/validate.js';
import { loadParamFiles } from '../helpers/params.js';

const PARAMS = loadParamFiles();
const V = (name) => PARAMS.person.entries[name].value;
const PERSON = (() => {
  const out = {};
  for (const [name, e] of Object.entries(PARAMS.person.entries)) {
    const parts = name.split('.');
    let node = out;
    for (let i = 0; i < parts.length - 1; i += 1) node = node[parts[i]] ??= {};
    node[parts[parts.length - 1]] = e.value;
  }
  return out;
})();
const qs = (m, choices) => api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(m), choices });
const pick = (setup, id) => api.pickSetupItem({ params: PARAMS, setup, key: 'v.dream', id });
const dreamItem = (setup) => api.setupOptions({ params: PARAMS, setup }).items.find((i) => i.key === 'v.dream');
const withoutDream = (setup) => ({ ...setup.runSetup, dream: null });
const cardDream = (setup) => api.describeSetup({ params: PARAMS, setup }).card.v.find((r) => r.label === '夢').text;

test('person: 夢の候補は夢の12候補と公演の役割の組で、夢の調整値と夢の領域の規則にそろっている（DREAM D2、D4）', () => {
  const expected = [];
  for (const def of PARAMS.dream.entries.dreams.value) {
    const target = SETUP_TARGET_RULES[def.kind];
    if (def.kind === 'performance') {
      for (const role of ROLE_INTENTS) {
        expected.push({ id: `${def.id}.${role}`, label: `${def.label}（${ROLE_INTENT_LABELS[role]}）`, dream: { definitionId: def.id, role, target } });
      }
    } else expected.push({ id: def.id, label: def.label, dream: { definitionId: def.id, role: null, target } });
  }
  assert.deepEqual(V('v.dreams'), expected);
  assert.deepEqual(Object.keys(PARAMS.dream.entries.roles.value), [...ROLE_INTENTS]);
  // 夢の項目はロックの組に入らず、たねコードの項目の番号（5ビット）に収まる。
  assert.deepEqual(UNGROUPED_KEYS, ['v.dream']);
  assert.ok(!V('v.groups').some((g) => g.items.includes('v.dream')));
  assert.ok(SETUP_KEYS.length <= 32);
});

test('person: QS1 の夢は未設定で、設定の項目の夢は組なし・空欄（未設定）にできる・候補は20件', () => {
  for (const m of [0, 1, 2, 3]) {
    const s = qs(m);
    assert.equal(s.runSetup.dream, null);
    assert.equal(s.provenance.items['v.dream'].method, 'default');
    assert.equal(cardDream(s), 'まだ決めていない');
  }
  const item = dreamItem(qs(4));
  assert.equal(item.label, '夢');
  assert.equal(item.group, null);
  assert.equal(item.value, null);
  assert.equal(item.free, null);
  assert.equal(item.blank, true);
  assert.equal(item.applicable, true);
  assert.deepEqual(item.candidates, V('v.dreams').map((r) => ({ id: r.id, text: r.label })));
});

test('person: 夢を選ぶと規則の形で runSetup.dream に写り、由来はプレイヤーの選択になり、ほかの項目は変わらない', () => {
  const s = qs(5);
  const t = pick(s, 'D06');
  assert.deepEqual(t.runSetup.dream, { definitionId: 'D06', role: null, target: { channel: 'first' } });
  assert.deepEqual(withoutDream(t), withoutDream(s));
  assert.deepEqual(t.person, s.person);
  assert.deepEqual(t.world, s.world);
  assert.equal(t.provenance.entry, 'QS2');
  assert.deepEqual(t.provenance.playerOverrides, ['v.dream']);
  assert.equal(t.provenance.items['v.dream'].method, 'player');
  assert.equal(t.provenance.items['v.dream'].override, true);
  assert.equal(dreamItem(t).value, 'D06');
  assert.equal(cardDream(t), '登録者10万人');
  assert.deepEqual(api.checkSetup({ params: PARAMS, setup: t }).errors, []);
  assert.deepEqual(validateSetupData(t, PERSON), []);

  const u = pick(t, 'D02.unit');
  assert.deepEqual(u.runSetup.dream, { definitionId: 'D02', role: 'unit', target: { performance: true } });
  assert.equal(cardDream(u), 'アリーナライブを開く（所属ユニットの主役の公演）');
  const song = pick(s, 'D10');
  assert.deepEqual(song.runSetup.dream, { definitionId: 'D10', role: null, target: { song: 'any_own_original' } });

  // 空欄は「未設定」に戻す。固定は残らず、由来も既定に戻る。
  const back = api.pickSetupItem({ params: PARAMS, setup: u, key: 'v.dream', blank: true });
  assert.equal(back.runSetup.dream, null);
  assert.ok(!back.provenance.vChoices.fixed.some((f) => f.key === 'v.dream'));
  assert.equal(back.provenance.items['v.dream'].override, false);
  assert.deepEqual(back.runSetup, s.runSetup);
});

test('person: ランダム変更とロックでは夢が変わらない（組に入らない項目）', () => {
  const s = pick(qs(6), 'D04.appear');
  for (const locks of [[], ['look'], ['character'], ['policy'], ['look', 'character']]) {
    let t = s;
    for (let i = 0; i < 3; i += 1) t = api.rerollSetup({ params: PARAMS, setup: t, locks });
    assert.deepEqual(t.runSetup.dream, s.runSetup.dream, locks.join(','));
    assert.deepEqual(t.provenance.vChoices.fixed.filter((f) => f.key === 'v.dream'), [{ key: 'v.dream', how: 'pick', id: 'D04.appear' }]);
    assert.equal(t.provenance.items['v.dream'].override, true);
  }
  // 未設定のままのランダム変更は、夢を決めない。
  let t = qs(6);
  for (let i = 0; i < 5; i += 1) {
    t = api.rerollSetup({ params: PARAMS, setup: t, locks: [] });
    assert.equal(t.runSetup.dream, null);
  }
});

test('person: 夢の項目の誤りは始める前に拒む（候補にない・自由入力・空欄の固定・残した値の固定）', () => {
  const s = qs(7);
  assert.throws(() => api.pickSetupItem({ params: PARAMS, setup: s, key: 'v.dream', text: '武道館' }), (e) => e instanceof RefusedError && e.code === 'free_not_allowed');
  const codes = (fixed) => {
    try {
      qs(7, { entry: 'QS3', roll: 0, fixed });
      return [];
    } catch (e) {
      assert.ok(e instanceof RefusedError);
      return e.errors.map((x) => x.code);
    }
  };
  assert.deepEqual(codes([{ key: 'v.dream', how: 'pick', id: 'D12' }]), ['not_candidate']);
  assert.deepEqual(codes([{ key: 'v.dream', how: 'pick', id: 'D01' }]), ['not_candidate']);
  assert.deepEqual(codes([{ key: 'v.dream', how: 'blank' }]), ['blank_not_allowed']);
  assert.deepEqual(codes([{ key: 'v.dream', how: 'kept', id: 'D06' }]), ['how']);
  assert.deepEqual(codes([{ key: 'v.dream', how: 'pick', id: 'D13' }]), []);
});

test('person: 夢はたねコードに入り、読み込むと同じ夢から始まる（33.5）', () => {
  for (const [m, id] of [[8, 'D06'], [9, 'D03.unit'], [10, 'D13']]) {
    const s = api.pickSetupItem({ params: PARAMS, setup: pick(qs(m), id), key: 'v.policy', id: V('v.policy')[0].id });
    const { code, notice } = api.encodeSetupSeed({ params: PARAMS, setup: s });
    assert.equal(notice, null);
    const r = api.decodeSetupSeed({ params: PARAMS, code });
    assert.equal(r.ok, true, code);
    assert.deepEqual(r.setup.runSetup, s.runSetup);
    assert.deepEqual(r.setup.person, s.person);
    assert.deepEqual(r.setup.world, s.world);
    assert.equal(r.setup.provenance.entry, 'SEED');
    assert.deepEqual(r.setup.provenance.playerOverrides, s.provenance.playerOverrides);
  }
  // 夢のないたねは夢のないまま。
  const plain = qs(11);
  const r = api.decodeSetupSeed({ params: PARAMS, code: api.encodeSetupSeed({ params: PARAMS, setup: plain }).code });
  assert.equal(r.setup.runSetup.dream, null);
});

test('person: 開始設定の検査は、選んだ夢と runSetup.dream が食い違う設定を拒む', () => {
  const s = pick(qs(12), 'D07');
  const tamper = (fn) => {
    const t = JSON.parse(JSON.stringify(s));
    fn(t);
    return validateSetupData(t, PERSON);
  };
  assert.deepEqual(tamper(() => {}), []);
  assert.ok(tamper((t) => { t.runSetup.dream = null; }).includes('dream is missing for the chosen dream'));
  assert.ok(tamper((t) => { t.runSetup.dream.definitionId = 'D08'; }).includes('dream does not match the chosen dream'));
  assert.ok(tamper((t) => { t.runSetup.dream.target = { channel: 'last' }; }).includes('dream does not match the chosen dream'));
  const q = JSON.parse(JSON.stringify(qs(12)));
  q.runSetup.dream = { definitionId: 'D06', role: null, target: { channel: 'first' } };
  assert.ok(validateSetupData(q, PERSON).includes('dream does not match the chosen dream'));
  q.runSetup.dream = null;
  q.runSetup.omakase = true;
  assert.ok(validateSetupData(q, PERSON).includes('omakase must keep its default'));
});

test('AT59（一部）: 実際の領域で、開始設定の夢から最初の夢を作り、別年代の開始設定も同じ規則の夢から始まる', () => {
  const s = pick(qs(13), 'D06');
  const game = startRun({ params: PARAMS, setup: s, areas: AREAS, options: { strict: true } });
  const d = game.state.areas.dream;
  const cur = d.dreams.find((m) => m.id === d.currentId);
  assert.equal(cur.definitionId, 'D06');
  assert.equal(cur.origin, 'initial');
  assert.equal(cur.status, 'ACTIVE');
  assert.deepEqual(cur.target, { kind: 'channel', channelId: game.state.channels[0].id });
  assert.equal(game.view('dream.card').state, 'active');

  const stage = startRun({ params: PARAMS, setup: pick(qs(14), 'D02.unit'), areas: AREAS, options: { strict: true } });
  const sd = stage.state.areas.dream;
  assert.deepEqual(sd.dreams.map((m) => [m.definitionId, m.role, m.origin]), [['D02', 'unit', 'initial']]);

  // 結果まで進めて別年代の開始設定を作る。夢は規則のまま写り、新しい人生の id に解かれる。
  for (let i = 0; i < 30; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  game.endObservation();
  game.finishEpilogue();
  const year = s.person.startYear === 2020 ? 2024 : 2020;
  const alt = game.alternateEraSetup({ startYear: year });
  assert.deepEqual(alt.runSetup.dream, s.runSetup.dream);
  const next = startRun({ params: PARAMS, setup: alt, areas: AREAS, options: { strict: true } });
  const nd = next.state.areas.dream;
  assert.deepEqual(nd.dreams.map((m) => [m.definitionId, m.origin, m.target.channelId]), [['D06', 'initial', next.state.channels[0].id]]);
});
