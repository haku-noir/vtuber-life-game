// 保存の置き場の手順の試験（UI D11）。「今」と「1つ前」の入れ替え、失敗で前の保存が残ること、
// 同じ人生の「1つ前」だけに戻ること、拒否された保存を消さないこと。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';

// 保存の文字列と読取りだけを持つ偽のゲーム。
function fakeGame(text, { runId = 'run-a', label = 'VT-01', ym = '2020-05', status = 'RUNNING', refuse = false } = {}) {
  return {
    save() {
      if (refuse) throw new Error('the game stopped after an error');
      return text;
    },
    view(name) {
      if (name === 'meta') return { runId };
      if (name === 'header') return { persona: { label }, ym, status };
      throw new RangeError(name);
    },
  };
}

const okLoad = (text) => (text.startsWith('good') ? { ok: true, game: { text } } : { ok: false, reason: 'corrupt', detail: 'x' });

test('画面: 保存は「今」を「1つ前」へ移して新しい保存を「今」に入れる', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  assert.equal(await store.peek(), null);
  assert.deepEqual(await store.save(fakeGame('good-1')), { ok: true, record: { runId: 'run-a', label: 'VT-01', ym: '2020-05', status: 'RUNNING' } });
  assert.equal(backend.slots.current.text, 'good-1');
  assert.equal(backend.slots.previous, null);
  await store.save(fakeGame('good-2', { ym: '2020-06' }));
  assert.equal(backend.slots.current.text, 'good-2');
  assert.equal(backend.slots.previous.text, 'good-1');
  assert.deepEqual(await store.peek(), { runId: 'run-a', label: 'VT-01', ym: '2020-06', status: 'RUNNING' });
  assert.equal(await store.latestText(), 'good-2');
});

test('画面: 保存は頼んだ順に1つずつ書く', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  await Promise.all([store.save(fakeGame('good-1')), store.save(fakeGame('good-2')), store.save(fakeGame('good-3'))]);
  assert.equal(backend.slots.current.text, 'good-3');
  assert.equal(backend.slots.previous.text, 'good-2');
});

test('画面: 書込みに失敗したら前の保存が残り、失敗を返す', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  await store.save(fakeGame('good-1'));
  backend.flags.failWrite = true;
  const r = await store.save(fakeGame('good-2'));
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'write');
  assert.equal(backend.slots.current.text, 'good-1');
});

test('画面: 読み返しが合わなければ「1つ前」を「今」へ戻し、失敗を返す', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  await store.save(fakeGame('good-1'));
  backend.flags.corruptReadBack = true;
  const r = await store.save(fakeGame('good-2'));
  assert.deepEqual(r, { ok: false, reason: 'verify' });
  assert.equal(backend.slots.current.text, 'good-1');
});

test('画面: 止まったゲームは保存しない（壊れた状態で原本を上書きしない）', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  await store.save(fakeGame('good-1'));
  const r = await store.save(fakeGame('bad', { refuse: true }));
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'refused');
  assert.equal(backend.slots.current.text, 'good-1');
});

test('画面: 読込みは「今」が拒否されたら同じ人生の「1つ前」だけを試し、拒否された保存を消さない', async () => {
  const backend = createMemoryBackend();
  const store = createSaveStore(backend);
  backend.slots.previous = { text: 'good-old', runId: 'run-a', label: 'VT-01', ym: '2020-05', status: 'RUNNING' };
  backend.slots.current = { text: 'broken', runId: 'run-a', label: 'VT-01', ym: '2020-06', status: 'RUNNING' };
  const r = await store.loadLatest(okLoad);
  assert.equal(r.ok, true);
  assert.equal(r.fallback, true);
  assert.equal(r.game.text, 'good-old');
  assert.equal(backend.slots.current.text, 'broken');

  backend.slots.previous = { ...backend.slots.previous, runId: 'run-other' };
  const r2 = await store.loadLatest(okLoad);
  assert.deepEqual(r2, { ok: false, reason: 'corrupt', detail: 'x' });
  assert.equal(backend.slots.current.text, 'broken');
  assert.equal(backend.slots.previous.text, 'good-old');
});

test('画面: 置き場がなければ保存も読込みも「使えない」を返す', async () => {
  const store = createSaveStore(null);
  assert.equal(store.available, false);
  assert.deepEqual(await store.save(fakeGame('good-1')), { ok: false, reason: 'unavailable' });
  assert.deepEqual(await store.loadLatest(okLoad), { ok: false, reason: 'unavailable' });
  assert.equal(await store.peek(), null);
  const empty = createSaveStore(createMemoryBackend());
  assert.deepEqual(await empty.loadLatest(okLoad), { ok: false, reason: 'none' });
});
