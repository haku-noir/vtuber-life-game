// 開発用のサーバーの試験（UI D12）。許した3つの場所だけを読むだけで配り、外は見せない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve, sep } from 'node:path';
import { ALLOWED_DIRS, contentTypeFor, createServer, DEFAULT_PORT, HOST, parseArgs, repoRoot, resolveSafe } from '../../tools/serve.js';

const root = resolve(repoRoot);

test('画面: サーバーは自分のPCの決まったポートで待ち受け、ui・src・params・data・names だけを配る', () => {
  assert.equal(HOST, '127.0.0.1');
  assert.equal(DEFAULT_PORT, 48160);
  assert.deepEqual([...ALLOWED_DIRS], ['ui', 'src', 'params', 'data', 'names']);
  assert.equal(resolveSafe(root, '/names/ledger.json'), join(root, 'names', 'ledger.json'));
  assert.equal(resolveSafe(root, '/data/stats.json'), join(root, 'data', 'stats.json'));
});

test('画面: サーバーのパスの解決は許した場所の外を null にする', () => {
  assert.equal(resolveSafe(root, '/ui/index.html'), join(root, 'ui', 'index.html'));
  assert.equal(resolveSafe(root, '/ui/'), join(root, 'ui', 'index.html'));
  assert.equal(resolveSafe(root, '/src/api.js?x=1'), join(root, 'src', 'api.js'));
  assert.equal(resolveSafe(root, '/params/core.json'), join(root, 'params', 'core.json'));
  for (const bad of ['/docs/spec/research-data.md', '/README.md', '/ui/../docs/spec/spec-main.md', '/ui/%2e%2e/AGENTS.md',
    '/ui/..%2f..%2fAGENTS.md', '/ui\\..\\AGENTS.md', '/X:/x.json', '/ui/%00x', '/%E0%A4%A', 'ui/index.html', '/', '/test/ui/serve.test.js', '/tools/serve.js']) {
    assert.equal(resolveSafe(root, bad), null, bad);
  }
  assert.ok(resolveSafe(root, '/ui/app/controller.js').startsWith(root + sep));
});

test('画面: サーバーは決まった種類のファイルだけに種類を付ける', () => {
  assert.equal(contentTypeFor('a.js'), 'text/javascript; charset=utf-8');
  assert.equal(contentTypeFor('a.JSON'), 'application/json; charset=utf-8');
  assert.equal(contentTypeFor('a.html'), 'text/html; charset=utf-8');
  assert.equal(contentTypeFor('a.css'), 'text/css; charset=utf-8');
  assert.equal(contentTypeFor('a.md'), null);
  assert.equal(contentTypeFor('a'), null);
});

test('画面: サーバーの起動の指定を読む', () => {
  assert.deepEqual(parseArgs([]), { open: false, port: 48160 });
  assert.deepEqual(parseArgs(['--open', '--port', '50000']), { open: true, port: 50000 });
  assert.throws(() => parseArgs(['--port', 'x']), RangeError);
  assert.throws(() => parseArgs(['--lan']), RangeError);
});

test('画面: サーバーは読むだけで、配らないものは404、書く要求は405', async () => {
  const server = createServer({ root });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const top = await fetch(`${base}/`, { redirect: 'manual' });
    assert.equal(top.status, 302);
    assert.equal(top.headers.get('location'), '/ui/');
    const page = await fetch(`${base}/ui/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.match(await page.text(), /VTuberの一生/);
    const js = await fetch(`${base}/src/api.js`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-type'), /text\/javascript/);
    await js.text();
    for (const path of ['/docs/spec/research-data.md', '/AGENTS.md', '/ui/nothing.js', '/ui/app']) {
      const r = await fetch(`${base}${path}`);
      assert.equal(r.status, 404, path);
      await r.text();
    }
    const post = await fetch(`${base}/ui/index.html`, { method: 'POST', body: 'x' });
    assert.equal(post.status, 405);
    await post.text();
  } finally {
    await new Promise((ok) => server.close(ok));
  }
});
