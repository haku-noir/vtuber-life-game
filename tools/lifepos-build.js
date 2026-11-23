#!/usr/bin/env node
// 人生の位置のゲーム内の周回分布（LP11、仮置き）を作る開発用の道具（CHARACTER D9）。Node の標準の機能だけを使う。
// 元の値 1、2、3… の順に開始設定を作り、開始年ごとに最初の N 周回（既定 1,000）を結果まで動かして、
// デビューから m か月（1〜180）までの最多の登録者を区間の人数にまとめ、data/lifepos-runs.json に書く。
//
//   node tools/lifepos-build.js                 分布を作り直す（既定 1,000周回×11年。並列はCPUの数から）
//   node tools/lifepos-build.js --check         置いてある分布が今のゲームと同じ版かだけを確かめる（違えば終了コード1）
//   オプション: --runs-per-year N、--workers N（0 なら並列にしない）、--out パス

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as api from '../src/api.js';

const L = api.lifePosition;
const here = fileURLToPath(import.meta.url);
export const repoRoot = join(dirname(here), '..');
export const DEFAULT_OUT = join(repoRoot, 'data', 'lifepos-runs.json');

export const SEED_RULE = '元の値1、2、3…の順に開始設定を作り、開始年ごとに最初の周回を使う（3つのシードは元の値から seedsFromMaster で作る）';
export const ANSWER_RULE = '重大選択は、周回の元の値と選択のidから決まる一様な乱数で選ぶ';
export const METRIC = 'デビューから m か月までの最多の登録者（全部の名義のチャンネル。m は1〜180）';

export function loadParamFiles(root = repoRoot) {
  return Object.fromEntries(api.PARAM_FILES.map((area) => [area, JSON.parse(readFileSync(join(root, 'params', `${area}.json`), 'utf8'))]));
}

// 1つの周回を結果まで動かし、各 m の区間の番号の列と版を返す。
export function runOne(params, master) {
  const setup = api.quickStart({ params, seeds: api.seedsFromMaster(master) });
  const game = api.startRun({ params, setup });
  for (let i = 0; i < 100000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const pending = game.view('pending');
      game.choose(pending.decisionId, L.answerFor(master, pending));
    } else {
      game.advance();
    }
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  if (game.status !== 'RESULT') throw new Error(`run ${master} did not reach the result: ${game.status} ${game.error ?? ''}`);
  const header = game.view('header');
  const rowsList = game.view('personas').filter((p) => p.channelId !== null).map((p) => game.view('weeks', { channelId: p.channelId }).rows);
  const peaks = L.monthlyPeaks(header.startDate, rowsList);
  return { master, year: setup.person.startYear, bins: peaks.map((v) => L.binOf(v)), versions: game.view('meta').versions };
}

// 開始年ごとに最初の runsPerYear 個の元の値を選ぶ（開始設定だけを作るので速い）。
export function pickMasters(params, runsPerYear) {
  const byYear = Object.fromEntries(L.YEARS.map((y) => [y, []]));
  let master = 0;
  while (L.YEARS.some((y) => byYear[y].length < runsPerYear)) {
    master += 1;
    if (master > runsPerYear * 1000) throw new Error('could not find enough start years');
    const year = api.quickStart({ params, seeds: api.seedsFromMaster(master) }).person.startYear;
    if (byYear[year] && byYear[year].length < runsPerYear) byYear[year].push(master);
  }
  return { byYear, maxMaster: master };
}

function runInWorkers(masters, workers) {
  const chunks = Array.from({ length: workers }, () => []);
  masters.forEach((m, i) => chunks[i % workers].push(m));
  return Promise.all(chunks.filter((c) => c.length > 0).map((chunk) => new Promise((ok, fail) => {
    const w = new Worker(here, { workerData: { masters: chunk } });
    w.on('message', ok);
    w.on('error', fail);
    w.on('exit', (code) => { if (code !== 0) fail(new Error(`worker exited with ${code}`)); });
  }))).then((parts) => parts.flat());
}

// 分布を作る。workers が0なら同じスレッドで動かす（試験用）。
export async function buildRuns({ runsPerYear = 1000, workers = 0, params = loadParamFiles(), log = () => {} } = {}) {
  const t0 = Date.now();
  const { byYear, maxMaster } = pickMasters(params, runsPerYear);
  const masters = L.YEARS.flatMap((y) => byYear[y]);
  log(`${masters.length} runs (masters 1..${maxMaster}), workers ${workers}`);
  const results = workers > 0 ? await runInWorkers(masters, workers) : masters.map((m) => runOne(params, m));
  const versions = results[0].versions;
  const same = JSON.stringify(versions);
  if (results.some((r) => JSON.stringify(r.versions) !== same)) throw new Error('runs disagree on versions');
  const counts = Object.fromEntries(L.YEARS.map((y) => [y, Array.from({ length: L.MAX_MONTHS }, () => new Array(L.BIN_COUNT).fill(0))]));
  for (const r of results) r.bins.forEach((bin, i) => { counts[r.year][i][bin] += 1; });
  const years = {};
  for (const y of L.YEARS) years[String(y)] = { masters: byYear[y].length > 0 ? [byYear[y][0], byYear[y][byYear[y].length - 1]] : null, months: counts[y].map(L.packCounts) };
  const runs = {
    schema: L.RUNS_SCHEMA,
    versions,
    runsPerYear,
    edges: [...L.EDGES],
    seedRule: SEED_RULE,
    answerRule: ANSWER_RULE,
    metric: METRIC,
    years,
  };
  log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return runs;
}

// 1か月の分を1行にした JSON（差分を読みやすくする）。
export function formatRuns(runs) {
  const head = { ...runs, years: undefined };
  const lines = ['{'];
  for (const [k, v] of Object.entries(head)) if (v !== undefined) lines.push(`  ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  lines.push('  "years": {');
  const years = Object.entries(runs.years);
  years.forEach(([y, data], yi) => {
    lines.push(`    ${JSON.stringify(y)}: {`);
    lines.push(`      "masters": ${JSON.stringify(data.masters)},`);
    lines.push('      "months": [');
    data.months.forEach((m, i) => lines.push(`        ${JSON.stringify(m)}${i + 1 < data.months.length ? ',' : ''}`));
    lines.push('      ]');
    lines.push(`    }${yi + 1 < years.length ? ',' : ''}`);
  });
  lines.push('  }');
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

// 今のゲームの版（元の値1の開始設定で作ったゲームの読取り meta）。
export function currentVersions(params = loadParamFiles()) {
  const game = api.startRun({ params, setup: api.quickStart({ params, seeds: api.seedsFromMaster(1) }) });
  return game.view('meta').versions;
}

function argValue(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main(args) {
  const out = resolve(argValue(args, '--out') ?? DEFAULT_OUT);
  if (args.includes('--check')) {
    let runs = null;
    try { runs = JSON.parse(readFileSync(out, 'utf8')); } catch { runs = null; }
    const status = L.runsStatus(runs, currentVersions());
    if (status === 'invalid') console.error(L.checkRuns(runs).slice(0, 10).join('\n'));
    console.log(`lifepos runs: ${status}`);
    process.exitCode = status === 'ok' ? 0 : 1;
    return;
  }
  const runsPerYear = Number(argValue(args, '--runs-per-year') ?? 1000);
  const workers = Number(argValue(args, '--workers') ?? Math.max(1, Math.min(16, availableParallelism() - 2)));
  const runs = await buildRuns({ runsPerYear, workers, log: (t) => console.error(t) });
  writeFileSync(out, formatRuns(runs));
  console.log(`wrote ${out}`);
}

if (!isMainThread) {
  const params = loadParamFiles();
  parentPort.postMessage(workerData.masters.map((m) => runOne(params, m)));
} else if (process.argv[1] && resolve(process.argv[1]) === here) {
  main(process.argv.slice(2)).catch((e) => { console.error(e); process.exitCode = 1; });
}
