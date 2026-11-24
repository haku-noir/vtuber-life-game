// 人生の位置（computeLifePosition。CHARACTER D9〜D11、仕様36章）。補助の閲覧専用の計算で、領域ではない。
// 入力はゲームの読取り（開始日、今の日、週の記録）と、画面が読み込んだ同梱のデータ（統計 data/stats.json、
// 周回の分布 data/lifepos-runs.json）だけ。乱数・時計・ゲームの状態を使わず、何も書かない（AT125）。

import { parseIso, fromDay } from '../core/calendar.js';
import { CLASSES, CLASS_LABELS, combineClass, describeShare, formatInt, intervalShare, oneInN, thresholdShare } from './share.js';
import { MAX_MONTHS, elapsedFullMonths, lifeValue, monthlyPeaks, peakUpTo } from './metric.js';
import {
  BIN_COUNT, EDGES, HISTOGRAM_LABELS, RUNS_SCHEMA, YEARS, answerFor, binOf, binsFromCounts, checkRuns, countsFor,
  histogram, packCounts, runsStatus, unpackCounts,
} from './runs.js';

export {
  CLASSES, CLASS_LABELS, combineClass, describeShare, intervalShare, oneInN, thresholdShare,
  MAX_MONTHS, elapsedFullMonths, lifeValue, monthlyPeaks, peakUpTo,
  BIN_COUNT, EDGES, HISTOGRAM_LABELS, RUNS_SCHEMA, YEARS, answerFor, binOf, binsFromCounts, checkRuns, countsFor,
  histogram, packCounts, runsStatus, unpackCounts,
};

export const STATS_SCHEMA = 'vtl-stats-dataset/1';
// 同梱してよい指標（36.3の同梱候補）と、画面に欄を出さない範囲外の指標。
export const BUNDLE_SERIES = Object.freeze(['LP03', 'LP05', 'LP08', 'LP10']);
export const OUT_OF_SCOPE_SERIES = Object.freeze(['LP01', 'LP02', 'LP04', 'LP06', 'LP07', 'LP09']);

// 36.2の免責（常に出す）。
export const DISCLAIMER = 'ここに示す数字は、活動の成功や、人としての価値・優劣を示すものではありません。架空の人生と現実の統計は、同じ条件で測ったものでもありません。';

function isObj(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

function isText(x, max = 400) {
  return typeof x === 'string' && x.length > 0 && x.length <= max;
}

// 統計のファイルの形の検査。誤りの一覧（空なら正しい）。数値の系列は、引用条件を確かめた出典だけを使う（D10）。
export function checkStats(stats) {
  const out = [];
  if (!isObj(stats)) return ['stats is not an object'];
  if (stats.schema !== STATS_SCHEMA) out.push('schema');
  if (!isText(stats.statsVersion, 40)) out.push('statsVersion');
  if (!Array.isArray(stats.sources)) return [...out, 'sources'];
  if (!Array.isArray(stats.series)) return [...out, 'series'];
  const checked = new Set();
  const ids = new Set();
  for (const s of stats.sources) {
    if (!isObj(s) || !isText(s.sourceId, 16) || ids.has(s.sourceId)) { out.push('sources: id'); continue; }
    ids.add(s.sourceId);
    for (const key of ['title', 'url', 'definition']) if (!isText(s[key])) out.push(`sources.${s.sourceId}.${key}`);
    if (typeof s.citationTermsChecked !== 'boolean') out.push(`sources.${s.sourceId}.citationTermsChecked`);
    if (s.citationTermsChecked && s.bundled !== false) checked.add(s.sourceId);
  }
  for (const series of stats.series) {
    if (!isObj(series) || !BUNDLE_SERIES.includes(series.seriesId)) { out.push(`series: ${series && series.seriesId}`); continue; }
    if (!CLASSES.includes(series.evidenceClass)) out.push(`series.${series.seriesId}.evidenceClass`);
    if (!isText(series.label)) out.push(`series.${series.seriesId}.label`);
    const sourceIds = series.sourceIds ?? [];
    if (!Array.isArray(sourceIds) || sourceIds.length === 0 || sourceIds.some((id) => !checked.has(id))) out.push(`series.${series.seriesId}.sourceIds`);
    if (series.formula !== undefined) {
      if (series.formula !== 'threshold_share_with_lower_bound_denominator' && series.formula !== 'threshold_share') out.push(`series.${series.seriesId}.formula`);
      const inp = series.inputs;
      if (!isObj(inp) || !Number.isFinite(inp.count) || !Number.isFinite(inp.denominator) || !(inp.count > 0) || inp.denominator < inp.count) out.push(`series.${series.seriesId}.inputs`);
    } else if (!Number.isFinite(series.value) && !Array.isArray(series.range)) {
      out.push(`series.${series.seriesId}.value`);
    }
  }
  return out;
}

// 統計の1つの系列の表示（区分の印、文、出典ID）。推定は式と入力から計算し直す（36.7のUP7）。
function realItem(series) {
  if (series.formula !== undefined) {
    const inp = series.inputs;
    const share = thresholdShare({ count: inp.count, denominator: inp.denominator, denominatorIsLowerBound: series.formula === 'threshold_share_with_lower_bound_denominator' });
    const evidenceClass = combineClass([{ class: 'estimate' }, ...(series.inputClasses ?? []).map((c) => ({ class: c }))]);
    const shown = describeShare(share, { evidenceClass });
    return { seriesId: series.seriesId, label: series.label, text: shown.text, evidenceClass, sourceIds: [...series.sourceIds], period: series.period ?? null, note: series.note ?? null };
  }
  const approx = series.evidenceClass === 'estimate' ? '≈' : series.approximate ? '約' : '';
  const unit = series.unitLabel ?? '';
  const valueText = Array.isArray(series.range)
    ? `${approx}${formatInt(series.range[0])}〜${formatInt(series.range[1])}${unit}`
    : `${approx}${formatInt(series.value)}${unit}`;
  return { seriesId: series.seriesId, label: series.label, text: valueText, evidenceClass: series.evidenceClass, sourceIds: [...series.sourceIds], period: series.period ?? null, note: series.note ?? null };
}

function realPart(stats) {
  if (stats === null || stats === undefined || checkStats(stats).length > 0) {
    return { status: 'unavailable', statsVersion: null, items: [], sources: [] };
  }
  const sources = stats.sources.map((s) => ({
    sourceId: s.sourceId, title: s.title, url: s.url, publishedDate: s.publishedDate ?? null, retrievedDate: s.retrievedDate ?? null,
    definition: s.definition, sourceType: s.sourceType ?? null, reliability: s.reliability ?? null,
    bundled: s.citationTermsChecked === true && s.bundled !== false, credit: s.credit ?? null, license: s.license ?? null, notes: s.notes ?? null,
  }));
  return { status: 'ok', statsVersion: stats.statsVersion, items: stats.series.map(realItem), sources };
}

function inGamePart(runs, versions, year, months, value) {
  const status = runsStatus(runs, versions);
  const base = { evidenceClass: 'placeholder', year, months, runsPerYear: status === 'ok' ? runs.runsPerYear : null };
  if (status !== 'ok') return { ...base, status };
  if (!YEARS.includes(year)) return { ...base, status: 'missing' };
  if (months < 1) return { ...base, status: 'too_early' };
  const counts = countsFor(runs, year, months);
  const total = counts.reduce((a, b) => a + b, 0);
  let share = intervalShare(binsFromCounts(counts), value);
  // 周回の数より細かい割合は言えないので、1周回分（1／周回の数）に届かなければ「それより少ない」とする。
  // どの周回もこの値に届いていないとき（割合0）も同じ。
  if (!share.lowest && share.p < 1 / total) share = { ...share, p: 1 / total, bound: 'upper' };
  const shown = describeShare(share, { evidenceClass: 'placeholder' });
  const h = histogram(counts, value);
  return { ...base, status: 'ok', share: shown, histogram: { bars: h.bars, marker: h.marker, labels: HISTOGRAM_LABELS } };
}

// 人生の位置の表示の中身。life は { startDate, date, rowsList }（YYYY-MM-DD と、名義ごとの読取り weeks の rows の並び）。
// versions は今のゲームの読取り meta の versions。runs・stats は読めなければ null。
export function computeLifePosition({ runs = null, stats = null, versions, life }) {
  if (!isObj(life)) throw new TypeError('life is required');
  const { months, value } = lifeValue({ startDate: life.startDate, date: life.date, rowsList: life.rowsList });
  const start = fromDay(parseIso(life.startDate));
  return {
    disclaimer: DISCLAIMER,
    life: { startYear: start.y, startMonth: start.m, months, value, valueText: `${formatInt(value)}人` },
    inGame: inGamePart(runs, versions, start.y, months, value),
    real: realPart(stats),
    method: runs && checkRuns(runs).length === 0
      ? { game: runs.versions.game ?? null, runsPerYear: runs.runsPerYear, seedRule: runs.seedRule ?? null, answerRule: runs.answerRule ?? null, metric: runs.metric ?? null }
      : null,
  };
}
