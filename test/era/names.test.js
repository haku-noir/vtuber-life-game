// 提供名の台帳と公開前の検査（ERA D14、仕様24.3〜24.5、AT37、AT38）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLedger, normalizeName, romaji, similar } from '../../src/era/names.js';
import { runCheck } from '../../tools/check-names.js';
import { readJson } from '../helpers/params.js';

const ledger = readJson('names/ledger.json');

function fixture(records, rows) {
  const l = {
    schema: 'vtl-names-1',
    recheckDays: 365,
    sources: [{ file: 'params/x.json', entry: 'names', idKey: 'id', textKey: 'value', kind: 'v_name' }],
    records: records.map((r) => ({ kind: 'v_name', reading: null, checks: [], ...r })),
  };
  const files = { 'params/x.json': { entries: { names: { value: rows } } } };
  return { ledger: l, files };
}

test('era: 名前の正規化は全角半角・空白と記号・ひらがなとカタカナ・英字の大小をそろえ、読みのローマ字を作る（24.3の工程1）', () => {
  assert.equal(normalizeName('ｺﾞｼﾞﾛｸｼﾞ'), 'ごじろくじ');
  assert.equal(normalizeName(' ゴジロクジ・'), 'ごじろくじ');
  assert.equal(normalizeName('ＶＴ－０１'), 'vt01');
  assert.equal(romaji('ごじろくじ'), 'gojirokuji');
  assert.equal(romaji('じゃっく'), 'jakku');
  assert.equal(similar('ごじろくじ', 'ごじろくし'), true);
  assert.equal(similar('vt01', 'vt02'), true);
  assert.equal(similar('あいう', 'あいえ'), false, 'short names are not compared for similarity');
});

test('AT37: 全提供名に台帳の記録があり、普段の検査は通り、公開して配る版の検査はテスト用のIDを除いて通さない', () => {
  const dev = runCheck({ mode: 'dev', today: '2026-11-24' });
  assert.deepEqual(dev.errors, []);
  // 提供名は種類ごとに数える（年代の後に、ほかの設計も自分の提供する語を台帳に足す）。
  const byId = new Map(ledger.records.map((r) => [r.id, r]));
  const count = (kind) => dev.used.filter((id) => byId.get(id).kind === kind).length;
  assert.equal(count('v_name'), 12, 'twelve V names');
  assert.equal(count('agency'), 9, 'nine agency names');
  assert.ok(dev.used.every((id) => byId.get(id).status === 'DRAFT'));
  assert.ok(dev.warnings.every((w) => w.includes('DRAFT')));
  const release = runCheck({ mode: 'release', today: '2026-11-24' });
  assert.equal(release.errors.length, dev.used.length);
  assert.ok(release.errors.every((e) => e.includes('not approved for release')));
  // 台帳にない名前、表記の違い、要再確認・同名衝突の名前は、どの検査でも誤り。
  const missing = fixture([{ id: 'A', text: 'みずはら', status: 'APPROVED_FOR_RELEASE', checks: [{ at: '2026-11-01' }] }], [{ id: 'A', value: 'みずはら' }, { id: 'B', value: 'ほかの名前' }]);
  assert.ok(checkLedger(missing).errors.some((e) => e.includes('B (ほかの名前) is not in the ledger')));
  const differs = fixture([{ id: 'A', text: 'みずはら', status: 'DRAFT' }], [{ id: 'A', value: 'みずはら2' }]);
  assert.ok(checkLedger(differs).errors.some((e) => e.includes('the ledger says')));
  const recheck = fixture([{ id: 'A', text: 'みずはら', status: 'RECHECK_REQUIRED' }], [{ id: 'A', value: 'みずはら' }]);
  assert.ok(checkLedger(recheck).errors.some((e) => e.includes('must not be in the game data')));
  // 承認済みでも、確認から期限を過ぎていれば公開して配る版では通さない。期限内なら通る。
  const approved = fixture([{ id: 'A', text: 'みずはら', status: 'APPROVED_FOR_RELEASE', checks: [{ at: '2026-01-01' }] }], [{ id: 'A', value: 'みずはら' }]);
  assert.deepEqual(checkLedger({ ...approved, mode: 'release', today: '2026-06-01' }).errors, []);
  assert.ok(checkLedger({ ...approved, mode: 'release', today: '2027-06-01' }).errors.some((e) => e.includes('older than')));
  const undecided = fixture([{ id: 'A', text: 'みずはら', status: 'APPROVED_FOR_RELEASE', checks: [{ at: '2026-01-01' }] }], [{ id: 'A', value: 'みずはら' }]);
  undecided.ledger.recheckDays = null;
  assert.ok(checkLedger({ ...undecided, mode: 'release', today: '2026-06-01' }).errors.some((e) => e.includes('not decided')));
});

test('AT38: 候補「ごじろくじ」は不採用の記録があり、表記ゆれでも採用できず、1文字違いの候補は保留でなければ誤りになる', () => {
  const rejected = ledger.records.find((r) => r.text === 'ごじろくじ');
  assert.equal(rejected.status, 'REJECTED_COLLISION');
  assert.equal(rejected.checks[0].at, '2026-10-18');
  assert.ok(rejected.unchecked.length > 0, 'the unchecked range is recorded');
  const base = { id: 'X', text: 'ごじろくじ', reading: 'ごじろくじ', status: 'REJECTED_COLLISION' };
  const katakana = fixture([base, { id: 'A', text: 'ゴジロクジ', status: 'DRAFT' }], [{ id: 'A', value: 'ゴジロクジ' }]);
  assert.ok(checkLedger(katakana).errors.some((e) => e.includes('same as the rejected name')));
  const latin = fixture([base, { id: 'A', text: 'GOJIROKUJI', status: 'DRAFT' }], [{ id: 'A', value: 'GOJIROKUJI' }]);
  assert.ok(checkLedger(latin).errors.some((e) => e.includes('same as the rejected name')));
  const near = fixture([base, { id: 'A', text: 'ごじろくし', reading: 'ごじろくし', status: 'DRAFT' }], [{ id: 'A', value: 'ごじろくし' }]);
  assert.ok(checkLedger(near).errors.some((e) => e.includes('must be held')));
  const held = fixture([base, { id: 'A', text: 'ごじろくし', reading: 'ごじろくし', status: 'CONDITIONAL' }], [{ id: 'A', value: 'ごじろくし' }]);
  assert.deepEqual(checkLedger(held).errors, [], 'a similar name can be held as CONDITIONAL');
  assert.ok(checkLedger({ ...held, mode: 'release', today: '2026-11-24' }).errors.some((e) => e.includes('CONDITIONAL')), 'a held name is not released');
});
