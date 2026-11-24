// 周回の分布を作る道具（tools/lifepos-build.js。CHARACTER D9）。全部の周回は動かさず、1つの周回と書き出しの形を確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { currentVersions, formatRuns, loadParamFiles, pickMasters, runOne } from '../../tools/lifepos-build.js';

const L = api.lifePosition;

test('lifepos: 道具の1つの周回は結果まで動き、各月の区間の番号は下がらない', () => {
  const params = loadParamFiles();
  const r = runOne(params, 1);
  assert.equal(r.bins.length, L.MAX_MONTHS);
  for (let i = 1; i < r.bins.length; i += 1) assert.ok(r.bins[i] >= r.bins[i - 1]);
  assert.deepEqual(r.versions, currentVersions(params));
  assert.equal(r.year, api.quickStart({ params, seeds: api.seedsFromMaster(1) }).person.startYear);
});

test('lifepos: 元の値は開始年ごとに1から順に選び、書き出した分布は形の検査を通る', () => {
  const params = loadParamFiles();
  const { byYear } = pickMasters(params, 2);
  for (const y of L.YEARS) {
    assert.equal(byYear[y].length, 2);
    assert.ok(byYear[y][0] < byYear[y][1]);
  }
  const counts = new Array(L.BIN_COUNT).fill(0);
  counts[3] = 2;
  const years = Object.fromEntries(L.YEARS.map((y) => [String(y), { masters: byYear[y], months: Array.from({ length: L.MAX_MONTHS }, () => L.packCounts(counts)) }]));
  const runs = { schema: L.RUNS_SCHEMA, versions: { game: '0.2.0' }, runsPerYear: 2, edges: [...L.EDGES], seedRule: 's', answerRule: 'a', metric: 'm', years };
  const back = JSON.parse(formatRuns(runs));
  assert.deepEqual(back, runs);
  assert.deepEqual(L.checkRuns(back), []);
});
