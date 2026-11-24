// 人生の位置（UI12）と出典と方法（UI13）の画面の論理（CHARACTER D11、仕様36.2、36.4、36.8〜36.10、UI D14）。DOM を使わない。
// 計算は src/api.js の lifePosition.computeLifePosition に任せ、ここでは画面の形（区分の印、読み上げの文、棒）にするだけ。
// ゲームの状態・乱数・保存には何も書かない（AT124、AT125）。

import { formatInt } from './format.js';

// 区分の印（36.4）。色だけに頼らず、文字（label）と形（style: 実線・破線・斜線）でも区別する。
export const CLASS_BADGES = Object.freeze({
  statistic: Object.freeze({ label: '統計', style: 'solid', meaning: '出典が集計・公表した値、またはその単純な差分。' }),
  estimate: Object.freeze({ label: '推定', style: 'dashed', meaning: '計算・補間・下限からの換算、出典自身の予測。数値の前に「≈」を付けます。' }),
  placeholder: Object.freeze({ label: '仮置き', style: 'hatched', meaning: 'ゲームが設定した値と、ゲーム内の周回分布。' }),
});

// 36.2・36.9(1) の詳しい注意。
export const DETAILED_NOTES = Object.freeze([
  '現実の数字は、特定の調査・レポートが対象にした範囲だけを数えています。',
  '登録者の多寡は、活動の目的・形式・時代で意味が変わります。',
  'ゲーム内の人物は、架空の世界の数字です。',
  '夢を持たない人・動画だけの人・休止した人も、等しく一つの人生です。',
]);

export const NO_RUNS_TEXT = 'この版の周回分布はまだありません';
export const TOO_EARLY_TEXT = '1か月たつと比べられます';
export const NO_REAL_TEXT = '引用条件を確かめた数値はまだありません';
export const REAL_UNAVAILABLE_TEXT = '現実の数値を読み込めませんでした（未取得）';
export const OPEN_URL_TEXT = '外部のサイトをブラウザで開きます';

function badgeOf(cls) {
  const b = CLASS_BADGES[cls] ?? CLASS_BADGES.placeholder;
  return { cls, label: b.label, style: b.style };
}

// 読み上げでは区分の語を値の前に読む（36.8）。
function spoken(cls, text) {
  return `${(CLASS_BADGES[cls] ?? CLASS_BADGES.placeholder).label}、${text}`;
}

// 名義のチャンネルの週の記録（全部の名義。人生の位置の値は全部の名義の最多）。
function lifeOf(game) {
  const header = game.view('header');
  const rowsList = game.view('personas').filter((p) => p.channelId !== null).map((p) => game.view('weeks', { channelId: p.channelId }).rows);
  return { startDate: header.startDate, date: header.date, rowsList };
}

function inGameView(ig, histogramLabels) {
  const head = ig.runsPerYear ? `ゲーム内の${ig.year}年に始めた人生（${formatInt(ig.runsPerYear)}周回）` : `ゲーム内の${ig.year}年に始めた人生`;
  const out = { title: head, badge: badgeOf('placeholder'), status: ig.status, text: null, spoken: null, bars: [] };
  if (ig.status === 'too_early') out.text = TOO_EARLY_TEXT;
  else if (ig.status !== 'ok') out.text = NO_RUNS_TEXT;
  else {
    out.text = ig.share.kind === 'top' ? `この人は ${ig.share.text}` : `この人は ${ig.share.text}`;
    out.spoken = spoken('placeholder', out.text);
    const total = ig.histogram.bars.reduce((a, b) => a + b, 0) || 1;
    out.bars = ig.histogram.bars.map((count, i) => ({ label: histogramLabels[i] ?? String(i), count, share: count / total, here: i === ig.histogram.marker }));
  }
  return out;
}

// 同梱の数値がいつの値か（StatsDataset の period）。人生の位置の行と、出典と方法の計算式の欄に出す。
export const PERIOD_LABEL = '数値の時点';

function realView(real) {
  if (real.status !== 'ok') return { status: 'unavailable', items: [], empty: REAL_UNAVAILABLE_TEXT };
  const items = real.items.map((it) => ({
    seriesId: it.seriesId,
    label: it.label,
    text: it.text,
    badge: badgeOf(it.evidenceClass),
    sourceIds: [...it.sourceIds],
    period: it.period,
    periodText: it.period ? `${PERIOD_LABEL}: ${it.period}` : null,
    note: it.note,
    spoken: spoken(it.evidenceClass, `${it.label} ${it.text}`),
  }));
  return { status: 'ok', items, empty: items.length ? null : NO_REAL_TEXT };
}

// 出典と方法（UI13。36.9 の(1)〜(6)の順）。
function sourcesView(pos, stats, runs) {
  const real = pos.real;
  const sources = real.status === 'ok' ? real.sources.map((s) => ({
    sourceId: s.sourceId,
    title: s.title,
    url: s.url,
    publishedDate: s.publishedDate,
    retrievedDate: s.retrievedDate,
    definition: s.definition,
    reliability: s.reliability,
    bundled: s.bundled,
    credit: s.credit,
    license: s.license,
    notes: s.notes || null,
  })) : [];
  const formulas = stats && Array.isArray(stats.series)
    ? stats.series.filter((s) => s.formula).map((s) => ({
      seriesId: s.seriesId,
      label: s.label,
      period: s.period ?? null,
      formula: s.formula === 'threshold_share_with_lower_bound_denominator'
        ? '上位の割合 ＝ 閾値を超えた数 ÷ 分母（分母は下限なので、割合は上限として「未満」で示す）'
        : '上位の割合 ＝ 閾値を超えた数 ÷ 分母',
      inputs: Object.entries(s.inputs ?? {}).map(([k, v]) => ({ key: k, value: v, id: s.inputIds && s.inputIds[k] ? s.inputIds[k] : null })),
    }))
    : [];
  const m = pos.method;
  return {
    notes: [...DETAILED_NOTES],
    classes: Object.entries(CLASS_BADGES).map(([cls, b]) => ({ cls, label: b.label, style: b.style, meaning: b.meaning })),
    sources,
    formulas,
    method: m ? [
      { label: '作ったゲームの版', text: String(m.game ?? '—') },
      { label: '周回数', text: `開始年ごとに${formatInt(Number(m.runsPerYear))}周回` },
      { label: 'シードの決め方', text: m.seedRule ?? '—' },
      { label: '選択の決め方', text: m.answerRule ?? '—' },
      { label: '比べる値', text: m.metric ?? '—' },
      { label: '今の版との一致', text: pos.inGame.status === 'other_version' ? 'この版の分布ではありません（比べていません）' : pos.inGame.status === 'ok' ? '今の版の分布です' : '—' },
    ] : [{ label: 'ゲーム内の周回分布', text: runs ? '読み込めましたが、形が正しくありません' : '読み込めませんでした' }],
    statsVersion: real.status === 'ok' ? real.statsVersion : null,
  };
}

// 人生の位置の画面の中身。data は画面が読み込んだ同梱のデータ { runs, stats }（読めなければ null）。
export function buildLifePosition({ api, game, data }) {
  const L = api.lifePosition;
  const runs = data && data.runs ? data.runs : null;
  const stats = data && data.stats ? data.stats : null;
  const pos = L.computeLifePosition({ runs, stats, versions: game.view('meta').versions, life: lifeOf(game) });
  const y = pos.life.startYear;
  return {
    disclaimer: pos.disclaimer,
    person: {
      text: `${y}年${pos.life.startMonth}月に始めた／デビューから${pos.life.months}か月までの最多の登録者 ${pos.life.valueText}（ゲーム内）`,
      months: pos.life.months,
      value: pos.life.value,
    },
    inGame: inGameView(pos.inGame, L.HISTOGRAM_LABELS),
    real: realView(pos.real),
    sources: sourcesView(pos, stats, runs),
  };
}

// URL は文字で示し、開くときは確かめる（36.9）。http・https だけを開く。
// 外部のアドレスは、出典の表（同梱のデータ）にあるものだけを開く。形は「名前:」で始まり、空白を含まないこと。
export function openableUrl(url, allowed) {
  if (typeof url !== 'string' || /\s/.test(url) || !/^[a-z]+:/.test(url)) return null;
  const scheme = url.slice(0, url.indexOf(':'));
  if (scheme !== 'http' && scheme !== 'https') return null;
  return Array.isArray(allowed) && allowed.includes(url) ? url : null;
}
