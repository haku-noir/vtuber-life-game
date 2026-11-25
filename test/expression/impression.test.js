// 視聴者の印象と呼び名（EXPRESSION D8）、表現の反応（D9）。印象は公開の記録の並びだけを受け取る純粋な関数。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyRecord, emptyImpression, impressionOf, nicknameDue } from '../../src/expression/impression.js';
import { XP, records, runLife, setupWith, startLife, xOf } from './support.js';

const rec = (id, textKey, date, ym, args, visibility = 'public') => ({ id, textKey, date, ym, args, visibility, area: 'expression' });

test('AT79（一部）: 印象は公開の記録だけから積み、撮り直しと非公開の記録を使わない。印象を作る関数は気質を引数に持たない', () => {
  assert.equal(impressionOf.length, 2);
  const list = [
    rec('ev1', 'expression.competitive', 100, '2020-01', { origin: 'spontaneous', personaId: 'pn1' }),
    rec('ev2', 'expression.take', 101, '2020-01', { personaId: 'pn1' }, 'private'),
    rec('ev3', 'expression.competitive', 140, '2020-02', { origin: 'staged', personaId: 'pn1' }),
    rec('ev4', 'expression.strain', 150, '2020-02', { personaId: 'pn1' }, 'private'),
    rec('ev5', 'expression.pon', 160, '2020-02', { origin: 'spontaneous', personaId: 'pn1' }, 'private'),
  ];
  const imp = impressionOf(list, XP);
  assert.deepEqual(Object.keys(imp.tags), ['heated']);
  assert.equal(imp.tags.heated.n, 2);
  assert.deepEqual([imp.tags.heated.staged, imp.tags.heated.spontaneous], [1, 1]);
  assert.deepEqual(imp.tags.heated.months, ['2020-01', '2020-02']);
});

test('AT109（一部）: 呼び名は札の根拠が3件以上で2か月以上にまたがったら候補にでき、名義に2つまで。口癖と別の記録で、候補の語は名前の台帳にある', () => {
  const imp = emptyImpression();
  applyRecord(imp, rec('ev1', 'expression.pon', 10, '2020-01', { origin: 'spontaneous' }), XP);
  applyRecord(imp, rec('ev2', 'expression.pon', 12, '2020-01', { origin: 'spontaneous' }), XP);
  applyRecord(imp, rec('ev3', 'expression.pon', 14, '2020-01', { origin: 'spontaneous' }), XP);
  assert.equal(nicknameDue(imp, 'pon', XP), false);
  applyRecord(imp, rec('ev4', 'expression.pon', 50, '2020-02', { origin: 'spontaneous' }), XP);
  assert.equal(nicknameDue(imp, 'pon', XP), true);
  applyRecord(imp, rec('ev5', 'expression.nickname', 50, '2020-02', { tag: 'pon', word: 'うっかりさん' }), XP);
  assert.equal(nicknameDue(imp, 'pon', XP), false);
  applyRecord(imp, rec('ev6', 'expression.nickname', 60, '2020-03', { tag: 'extraordinary', word: '規格外' }), XP);
  assert.equal(imp.nicknames.length, 2);
  assert.equal(nicknameDue(imp, 'heated', XP), false);
  // 名前の台帳（kind nickname）に全部の候補の語がある。
  const ledger = JSON.parse(readFileSync(new URL('../../names/ledger.json', import.meta.url), 'utf8'));
  for (const w of XP.nickname.words) {
    const r = ledger.records.find((x) => x.id === w.id);
    assert.ok(r && r.text === w.value && r.kind === 'nickname', w.id);
  }
  assert.ok(ledger.sources.some((s) => s.file === 'params/expression.json' && s.entry === 'nickname.words'));
});

test('expression: 人生の終わりの印象は、名義ごとの公開表現の公開の記録から作り直した印象と同じ', () => {
  const game = runLife(startLife(setupWith(4, 'PT13+PT15')));
  const x = xOf(game);
  for (const [pid, entry] of Object.entries(x.personas)) {
    const list = game.state.events.filter((e) => e.area === 'expression' && e.visibility === 'public' && e.args.personaId === pid);
    assert.deepEqual(impressionOf(list, XP), entry.impression, pid);
  }
  // 呼び名の記録は口癖・キャラ設定を変えない。
  const nick = records(game, 'expression.nickname');
  for (const e of nick) assert.ok(!JSON.stringify(game.state.setup.runSetup.characterProfile).includes(e.args.word));
});

test('AT82（一部）: 反応は公開表現の公開の記録だけに付き、常連はその日より前の札と呼び名だけに触れる。読取りで状態は変わらない', () => {
  const game = runLife(startLife(setupWith(6, 'PT22')));
  const before = JSON.stringify(game.state);
  const pub = game.state.events.filter((e) => e.area === 'expression' && e.visibility === 'public').slice(0, 40);
  const priv = game.state.events.filter((e) => e.area === 'expression' && e.visibility === 'private').slice(0, 5);
  const other = game.state.events.filter((e) => e.area === 'activity').slice(0, 5);
  const ids = [...pub, ...priv, ...other].map((e) => e.id).slice(0, XP.reactions.max);
  const view = game.view('expression.reactions', { ids });
  for (const e of [...priv, ...other]) assert.ok(!(e.id in view), e.id);
  const nickAt = new Map();
  for (const e of game.state.events) if (e.textKey === 'expression.nickname') nickAt.set(e.args.word, e.date);
  for (const e of pub) {
    const r = view[e.id];
    if (['expression.topic.settled', 'expression.topic.repaired', 'expression.style.successor'].includes(e.textKey)) {
      assert.equal(r, undefined);
      continue;
    }
    assert.equal(r.label, '架空のコメント');
    assert.ok(r.shown.length <= 3);
    for (const t of r.shown) {
      for (const [word, day] of nickAt) if (t.includes(word)) assert.ok(day < e.date || (day === e.date && e.textKey !== 'expression.nickname'), `${t} @${e.date}`);
    }
  }
  // 同じ読取りは同じ答えで、状態を書かない（AT85（一部））。
  assert.deepEqual(game.view('expression.reactions', { ids }), view);
  assert.equal(JSON.stringify(game.state), before);
  assert.throws(() => game.view('expression.reactions', { ids: 'ev1' }), RangeError);
});
