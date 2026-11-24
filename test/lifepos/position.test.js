// 人生の位置で比べる値、周回の分布、同梱のデータ、ゲームへの影響のなさ（CHARACTER D9〜D11）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as api from '../../src/api.js';
import { loadParamFiles, repoRoot } from '../helpers/params.js';

const L = api.lifePosition;

function row(endDate, subscribers) {
  return { endDate, subscribers };
}

function fakeRuns(versions, countsForAll) {
  const years = {};
  for (const y of L.YEARS) years[String(y)] = { masters: [1, 1], months: Array.from({ length: L.MAX_MONTHS }, () => L.packCounts(countsForAll)) };
  return { schema: L.RUNS_SCHEMA, versions, runsPerYear: countsForAll.reduce((a, b) => a + b, 0), edges: [...L.EDGES], years };
}

test('lifepos: 満ちた月の数と、その月までに終わった週の最多の登録者（名義が複数なら全部の最多）', () => {
  assert.equal(L.elapsedFullMonths('2019-05-10', '2019-06-09'), 0);
  assert.equal(L.elapsedFullMonths('2019-05-10', '2019-06-10'), 1);
  assert.equal(L.elapsedFullMonths('2019-01-31', '2019-03-01'), 1);
  const a = [row('2019-05-16', 10), row('2019-06-06', 40), row('2019-06-13', 30)];
  const b = [row('2019-06-01', 55)];
  assert.equal(L.peakUpTo('2019-05-10', [a], 1), 40);
  assert.equal(L.peakUpTo('2019-05-10', [a, b], 1), 55);
  assert.equal(L.peakUpTo('2019-05-10', [a], 0), 0);
  const peaks = L.monthlyPeaks('2019-05-10', [a, b], 3);
  assert.deepEqual(peaks, [55, 55, 55]);
  assert.deepEqual(L.lifeValue({ startDate: '2019-05-10', date: '2019-06-20', rowsList: [a] }), { months: 1, value: 40 });
});

test('lifepos: 区間の番号と、詰めた人数の列の往復', () => {
  assert.equal(L.binOf(0), 0);
  assert.equal(L.binOf(1), 1);
  assert.equal(L.binOf(9), 4);
  assert.equal(L.binOf(10), 5);
  assert.equal(L.binOf(12300), 17);
  assert.equal(L.binOf(2e8), L.BIN_COUNT - 1);
  const counts = new Array(L.BIN_COUNT).fill(0);
  counts[5] = 3;
  counts[9] = 2;
  assert.deepEqual(L.packCounts(counts), [5, 3, 0, 0, 0, 2]);
  assert.deepEqual(L.unpackCounts(L.packCounts(counts)), counts);
  const h = L.histogram(counts, 120);
  assert.equal(h.bars.length, 10);
  assert.equal(h.bars[2], 3);
  assert.equal(h.bars[3], 2);
  assert.equal(h.marker, 3);
});

test('lifepos: 周回の答えは元の値と選択のidだけで決まる', () => {
  const pending = { decisionId: 'life.end.consider@18000', options: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  assert.equal(L.answerFor(7, pending), L.answerFor(7, pending));
  const seen = new Set();
  for (let s = 1; s <= 40; s += 1) seen.add(L.answerFor(s, pending));
  assert.equal(seen.size, 3);
});

test('lifepos: 分布の版が今のゲームと違えば比較を出さず、形が違えば invalid', () => {
  const versions = { game: '0.2.0', paramsHash: 'x' };
  const counts = new Array(L.BIN_COUNT).fill(0);
  counts[0] = 600;
  counts[13] = 250;
  counts[17] = 120;
  counts[21] = 30;
  const runs = fakeRuns(versions, counts);
  assert.deepEqual(L.checkRuns(runs), []);
  assert.equal(L.runsStatus(runs, versions), 'ok');
  assert.equal(L.runsStatus(runs, { ...versions, paramsHash: 'y' }), 'other_version');
  assert.equal(L.runsStatus(null, versions), 'missing');
  assert.equal(L.runsStatus({ ...runs, runsPerYear: 3 }, versions), 'invalid');
  const life = { startDate: '2019-05-10', date: '2021-11-12', rowsList: [[row('2021-11-04', 12300)]] };
  const pos = L.computeLifePosition({ runs, stats: null, versions, life });
  assert.equal(pos.inGame.status, 'ok');
  assert.equal(pos.inGame.evidenceClass, 'placeholder');
  assert.equal(pos.life.months, 30);
  assert.equal(pos.life.value, 12300);
  assert.equal(pos.inGame.share.kind, 'top');
  assert.equal(pos.inGame.histogram.marker, 5);
  assert.equal(pos.real.status, 'unavailable');
  const stale = L.computeLifePosition({ runs, stats: null, versions: { ...versions, paramsHash: 'y' }, life });
  assert.equal(stale.inGame.status, 'other_version');
  assert.equal(stale.inGame.share, undefined);
  const early = L.computeLifePosition({ runs, stats: null, versions, life: { ...life, date: '2019-05-20' } });
  assert.equal(early.inGame.status, 'too_early');
  assert.equal(pos.disclaimer, L.DISCLAIMER);
  // どの周回も届いていない値は「最も多い範囲」ではなく、周回の数の分解能の上限で示す。
  const beyond = L.computeLifePosition({ runs, stats: null, versions, life: { ...life, rowsList: [[row('2021-11-04', 5000000)]] } });
  assert.equal(beyond.inGame.share.kind, 'top');
  assert.equal(beyond.inGame.share.bound, 'upper');
  assert.equal(beyond.inGame.share.text, '上位0.1%未満（約1,000人に1人より少ない）');
  assert.throws(() => L.describeShare({ p: 0, bound: null }, { evidenceClass: 'placeholder' }), RangeError);
});

test('lifepos: 統計の系列は引用条件を確かめた出典だけを使い、推定は式から計算し直す', () => {
  const stats = {
    schema: L.STATS_SCHEMA,
    statsVersion: 'test.1',
    sources: [
      { sourceId: 'S1', title: '試験の出典1', url: 'about:blank', definition: '試験', citationTermsChecked: true },
      { sourceId: 'S2', title: '試験の出典2', url: 'about:blank', definition: '試験', citationTermsChecked: false },
    ],
    series: [{ seriesId: 'LP05', label: '試験の割合', evidenceClass: 'estimate', formula: 'threshold_share_with_lower_bound_denominator', inputs: { count: 35, denominator: 6000 }, inputClasses: ['statistic'], sourceIds: ['S1'] }],
  };
  assert.deepEqual(L.checkStats(stats), []);
  const pos = L.computeLifePosition({ runs: null, stats, versions: {}, life: { startDate: '2019-05-10', date: '2019-08-10', rowsList: [] } });
  assert.equal(pos.real.status, 'ok');
  assert.equal(pos.real.items[0].text, '≈上位0.6%未満（約170人に1人より少ない）');
  assert.equal(pos.real.items[0].evidenceClass, 'estimate');
  assert.deepEqual(pos.real.sources.map((s) => s.bundled), [true, false]);
  assert.ok(L.checkStats({ ...stats, series: [{ ...stats.series[0], sourceIds: ['S2'] }] }).length > 0);
  assert.ok(L.checkStats({ ...stats, series: [{ ...stats.series[0], seriesId: 'LP04' }] }).length > 0);
  assert.ok(L.checkStats({ ...stats, series: [{ ...stats.series[0], inputs: { count: 0, denominator: 6000 } }] }).length > 0);
  assert.ok(L.checkStats({ ...stats, series: [{ ...stats.series[0], inputs: { count: 35, denominator: 10 } }] }).length > 0);
});

test('AT121: 同梱のデータに範囲外の指標と参考調査の出典がなく、試験用の区間も置かない', () => {
  const stats = JSON.parse(readFileSync(join(repoRoot, 'data', 'stats.json'), 'utf8'));
  assert.deepEqual(L.checkStats(stats), []);
  const text = readdirSync(join(repoRoot, 'data')).map((f) => readFileSync(join(repoRoot, 'data', f), 'utf8')).join('\n');
  for (const id of L.OUT_OF_SCOPE_SERIES) assert.ok(!text.includes(`"${id}"`), id);
  for (const id of ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M12', 'M13', 'M14', 'M15', 'M19', 'M20', 'M21', 'M22', 'M26', 'M27']) {
    assert.ok(!text.includes(`"${id}"`), id);
  }
  assert.ok(!/ユーザーローカル|userlocal/i.test(text));
  assert.ok(stats.series.every((s) => L.BUNDLE_SERIES.includes(s.seriesId) && !('bins' in s)));
  assert.deepEqual(readdirSync(join(repoRoot, 'data')).sort(), ['lifepos-runs.json', 'stats.json']);
});

test('lifepos: 同梱の数値は論文M24のLP05だけで、「≈上位0.6%未満（約170人に1人より少ない）」と推定の印で出る', () => {
  const stats = JSON.parse(readFileSync(join(repoRoot, 'data', 'stats.json'), 'utf8'));
  assert.deepEqual(stats.series.map((s) => s.seriesId), ['LP05']);
  const pos = L.computeLifePosition({ runs: null, stats, versions: {}, life: { startDate: '2019-05-10', date: '2019-08-10', rowsList: [] } });
  assert.equal(pos.real.status, 'ok');
  assert.equal(pos.real.items[0].text, '≈上位0.6%未満（約170人に1人より少ない）');
  assert.equal(pos.real.items[0].evidenceClass, 'estimate');
  assert.deepEqual(pos.real.items[0].sourceIds, ['M24']);
  assert.deepEqual(pos.real.sources.filter((s) => s.bundled).map((s) => s.sourceId), ['M24']);
  const m24 = pos.real.sources.find((s) => s.sourceId === 'M24');
  assert.ok(m24.license.startsWith('CC BY-SA 4.0'));
  assert.ok(m24.credit.includes('arXiv:2502.01553'));
  for (const s of pos.real.sources.filter((x) => !x.bundled)) assert.ok(s.notes.startsWith('同梱しない'), s.sourceId);
});

test('lifepos: 置いてある周回の分布は形が正しい（版の一致は tools/lifepos-build.js --check で確かめる）', () => {
  const runs = JSON.parse(readFileSync(join(repoRoot, 'data', 'lifepos-runs.json'), 'utf8'));
  assert.deepEqual(L.checkRuns(runs), []);
  assert.equal(runs.runsPerYear, 1000);
});

test('AT124（一部）・AT125（一部）: 人生の位置の計算はゲームの状態・保存・乱数を変えず、統計の値は保存に入らない', () => {
  const params = loadParamFiles();
  const setup = api.quickStart({ params, seeds: api.seedsFromMaster(3) });
  const a = api.startRun({ params, setup });
  const b = api.startRun({ params, setup });
  for (let i = 0; i < 120 && a.status === 'RUNNING'; i += 1) { a.advance(); b.advance(); }
  const stats = JSON.parse(readFileSync(join(repoRoot, 'data', 'stats.json'), 'utf8'));
  const before = a.save();
  for (let k = 0; k < 3; k += 1) {
    const header = a.view('header');
    const rowsList = a.view('personas').filter((p) => p.channelId !== null).map((p) => a.view('weeks', { channelId: p.channelId }).rows);
    const pos = L.computeLifePosition({ runs: null, stats, versions: a.view('meta').versions, life: { startDate: header.startDate, date: header.date, rowsList } });
    assert.ok(pos.life.months >= 0);
  }
  assert.equal(a.save(), before);
  for (let i = 0; i < 60 && a.status === 'RUNNING'; i += 1) { a.advance(); b.advance(); }
  if (a.status === 'RUNNING' && b.status === 'RUNNING') assert.equal(a.save(), b.save());
  assert.ok(!a.save().includes('statsVersion'));
  assert.ok(!a.save().includes(stats.statsVersion));
});

test('AT124（一部）: 人生の位置の計算と道具は外から統計を取得しない（通信・取り込み・定期更新の処理がない）', () => {
  const files = [...readdirSync(join(repoRoot, 'src', 'lifepos')).map((f) => join('src', 'lifepos', f)), join('tools', 'lifepos-build.js')];
  for (const f of files) {
    const code = readFileSync(join(repoRoot, f), 'utf8');
    assert.ok(!/\bfetch\b|XMLHttpRequest|WebSocket|node:https?|https?:\/\/|setInterval|setTimeout/.test(code), f);
  }
});
