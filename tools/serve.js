// 開発用のローカルサーバー（UI D12）。Node の標準の機能だけで、自分のPC（127.0.0.1）からだけ開ける。
// 配るのは ui/、src/、params/ の下のファイルだけ（調査資料や docs/ は配らない）。
// 使い方: node tools/serve.js [--open] [--port <番号>]

import { createServer as createHttpServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

export const HOST = '127.0.0.1';
export const DEFAULT_PORT = 48160;
// data（人生の位置の同梱のデータ）と names（名前の台帳。たねコードの読込みで名前の状態を見る）も配る（CHARACTER D7、D9）。
export const ALLOWED_DIRS = Object.freeze(['ui', 'src', 'params', 'data', 'names']);

export const CONTENT_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
});

export const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

// URLのパスを、許した場所の中のファイルのパスにする。外を指すもの・読めない書き方は null。
export function resolveSafe(root, urlPath) {
  if (typeof urlPath !== 'string' || !urlPath.startsWith('/')) return null;
  const pathOnly = urlPath.split(/[?#]/)[0];
  let decoded;
  try {
    decoded = decodeURIComponent(pathOnly);
  } catch {
    return null;
  }
  if (/[\\\0:]/.test(decoded)) return null;
  const parts = decoded.split('/').filter((p) => p.length > 0);
  if (parts.length === 0) return null;
  if (parts.some((p) => p === '.' || p === '..')) return null;
  if (!ALLOWED_DIRS.includes(parts[0])) return null;
  if (decoded.endsWith('/')) parts.push('index.html');
  const base = resolve(root);
  const full = resolve(base, ...parts);
  if (!full.startsWith(base + sep)) return null;
  return full;
}

export function contentTypeFor(file) {
  return CONTENT_TYPES[extname(file).toLowerCase()] ?? null;
}

export function createServer({ root = repoRoot } = {}) {
  return createHttpServer(async (req, res) => {
    const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { ...headers, Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    const urlPath = req.url ?? '/';
    if (urlPath === '/' || urlPath === '/ui') {
      res.writeHead(302, { ...headers, Location: '/ui/' });
      res.end();
      return;
    }
    const file = resolveSafe(root, urlPath);
    const type = file ? contentTypeFor(file) : null;
    if (!file || !type) {
      res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'not found');
      return;
    }
    try {
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      const body = await readFile(file);
      res.writeHead(200, { ...headers, 'Content-Type': type, 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(404, { ...headers, 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : 'not found');
    }
  });
}

export function parseArgs(argv) {
  const out = { open: false, port: DEFAULT_PORT };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--open') out.open = true;
    else if (a === '--port') {
      const n = Number(argv[i + 1]);
      if (!Number.isInteger(n) || n < 1 || n > 65535) throw new RangeError('--port には 1〜65535 の番号を書いてください');
      out.port = n;
      i += 1;
    } else throw new RangeError(`知らない指定です: ${a}`);
  }
  return out;
}

function openBrowser(url) {
  const command = process.platform === 'win32' ? ['cmd.exe', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    const child = spawn(command[0], command[1], { detached: true, stdio: 'ignore' });
    child.on('error', () => console.log(`ブラウザを開けませんでした。${url} を開いてください。`));
    child.unref();
  } catch {
    console.log(`ブラウザを開けませんでした。${url} を開いてください。`);
  }
}

function main() {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  const server = createServer();
  const url = `http://${HOST}:${options.port}/ui/`;
  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(`ポート ${options.port} はほかのプログラムが使っています。前に起動したサーバーの窓が残っていれば閉じてから、もう一度起動してください。`);
      console.error('（--port で番号を変えられますが、ブラウザの保存は開いたアドレスごとに分かれます）');
    } else {
      console.error(`サーバーを起動できませんでした: ${error.message}`);
    }
    process.exit(1);
  });
  server.listen(options.port, HOST, () => {
    console.log(`VTuberの一生: ${url}`);
    console.log('止めるときは、この窓を閉じるか Ctrl+C を押してください。');
    if (options.port !== DEFAULT_PORT) console.log('ポートを変えています。ブラウザの保存は開いたアドレスごとに分かれます。');
    if (options.open) openBrowser(url);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
