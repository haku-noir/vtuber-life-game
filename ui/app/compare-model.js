// 比較の画面の形（ERA D12、仕様5.1 UI07、16.3〜16.5）。2つの人生の読取りの写しから、前提の表、週グラフ2つ
// （横軸はデビューからの経過週、目盛りの上端は2つの大きい方）、経過月でそろえた年表、代表作と数を作る。
// DOM を使わない。総合点・勝ち負け・順位は作らない（15.5）。

import { buildGraphModel } from './graph-model.js';
import { CHANCE_NOTE, COMPARE_NOTE, SAME_ITEMS } from './labels.js';

export const SIDES = Object.freeze(['base', 'alt']);

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function partsOf(iso) {
  const m = ISO.exec(iso ?? '');
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}

// 経過の月の番号（開始の月を1とする。核の monthIndex と同じ数え方）。
export function monthIndexOf(startIso, iso) {
  const a = partsOf(startIso);
  const b = partsOf(iso);
  if (!a || !b) return null;
  return (b.y * 12 + b.m) - (a.y * 12 + a.m) + 1;
}

// 2つの日の間の満の月数。
export function monthsBetween(fromIso, toIso) {
  const a = partsOf(fromIso);
  const b = partsOf(toIso);
  if (!a || !b) return null;
  const months = (b.y * 12 + b.m) - (a.y * 12 + a.m) - (b.d < a.d ? 1 : 0);
  return Math.max(0, months);
}

// 年表に入れる出来事（ERA D12 の (3)）: 答えた重大選択（上京・仕事・形式の転換・所属・名義の交代の選択を含む）、
// 年代の節目（所属・モデル・Shorts の解禁）、生活の名義の状態の変化（休止・活動の終わり・転生。定義を持たない記録）。
export function isTimelineEvent(e) {
  if (!e) return false;
  if (e.category === 'major') return e.optionId !== null && e.optionId !== undefined;
  if (e.category !== 'milestone') return false;
  return e.area === 'era' || (e.area === 'life' && !e.defId);
}

// 1つの人生の読取りの写し。結果の状態のゲーム（窓口）から読む。領域の読取りがなければ空にする。
export function readLife(game, { topWorks = 3 } = {}) {
  const names = new Set(game.views());
  const tryView = (name, args) => {
    if (!names.has(name)) return null;
    try {
      return game.view(name, args);
    } catch {
      return null;
    }
  };
  const meta = game.view('meta');
  const header = game.view('header');
  const personas = game.view('personas');
  const channels = personas.filter((p) => p.channelId !== null).map((p) => {
    const w = game.view('weeks', { channelId: p.channelId });
    const works = tryView('activity.works', { channelId: p.channelId, sort: 'top', limit: topWorks });
    const items = works ? works.items.filter((c) => c.status !== 'in_production').slice(0, topWorks) : [];
    return {
      channelId: p.channelId,
      personaId: p.id,
      label: p.label,
      originName: p.originName,
      status: p.status,
      debutDate: p.debutDate,
      endedDate: p.endedDate,
      openedDate: w.openedDate,
      closedDate: w.closedDate,
      rows: w.rows,
      worksTotal: works ? works.total : null,
      topWorks: items.map((c) => ({ id: c.id, title: c.title, kindLabel: c.kindLabel, publishDate: c.publishDate, views: c.views })),
    };
  });
  const timeline = game.view('events', {}).filter(isTimelineEvent).reverse().map((e) => ({
    id: e.id, date: e.date, area: e.area, defId: e.defId, track: e.track, text: e.text, optionId: e.optionId, optionText: e.optionText,
  }));
  return {
    runId: meta.runId,
    link: meta.link,
    startYear: meta.startYear,
    startDate: header.startDate,
    lastDate: header.date,
    end: meta.end,
    premise: tryView('era.premise'),
    // 最初の名義の見せ方の歩み（始めの見せ方と見直し。EXPRESSION D12、D13）。
    expression: (() => {
      const first = personas[0];
      const card = first ? tryView('expression.card', { personaId: first.id }) : null;
      return card ? card.history.map((x) => ({ date: x.date, text: x.text })) : null;
    })(),
    personas: personas.map((p) => ({ id: p.id, label: p.label, originName: p.originName, channelId: p.channelId, debutDate: p.debutDate, plannedDebutDate: p.plannedDebutDate })),
    channels,
    timeline,
  };
}

// 比べられるか: 今の人生が別年代の人生で、元の人生の id が比較の元と同じとき（ERA D13）。
export function canCompare(base, alt) {
  return Boolean(base && alt && alt.link && alt.link.kind === 'alternate_era' && alt.link.baseRunId === base.runId);
}

export function sideTitle(life, side) {
  return `${life.startYear}年に始めた人生（${side === 'base' ? '元の人生' : '今の人生'}）`;
}

function pickChannel(life, channelId) {
  return life.channels.find((c) => c.channelId === channelId) ?? life.channels[0] ?? null;
}

// チャンネルの週の行を、デビューからの経過週（チャンネルの最初の週を1）に付け替える。元の週の番号は runWeekIndex に残す。
function relativeRows(channel) {
  if (!channel || channel.rows.length === 0) return [];
  const first = channel.rows[0].weekIndex;
  return channel.rows.map((r) => ({ ...r, runWeekIndex: r.weekIndex, weekIndex: r.weekIndex - first + 1 }));
}

function premiseOf(base, alt) {
  const a = base.premise ? base.premise.rows : [];
  const b = alt.premise ? alt.premise.rows : [];
  const labels = [];
  for (const r of a.concat(b)) if (!labels.includes(r.label)) labels.push(r.label);
  const valueOf = (rows, label) => {
    const r = rows.find((x) => x.label === label);
    return r ? r.value : null;
  };
  // 始めの見せ方と見直し（別年代の人生は最初の見せ方を写すので、違えば人生の中の見直しの違い。AT73）。
  const styleRows = [];
  if (base.expression || alt.expression) {
    const start = (life) => (life.expression && life.expression[0] ? life.expression[0].text : null);
    const reviews = (life) => {
      if (!life.expression) return null;
      const rest = life.expression.slice(1).map((x) => `${x.date.slice(0, 7).replace('-', '年')}月 ${x.text}`);
      return rest.length ? rest.join('／') : 'なし';
    };
    styleRows.push({ label: '始めの見せ方', base: start(base), alt: start(alt) }, { label: '見せ方の見直し', base: reviews(base), alt: reviews(alt) });
  }
  return {
    same: SAME_ITEMS,
    rows: labels.map((label) => {
      const va = valueOf(a, label);
      const vb = valueOf(b, label);
      return { label, base: va, alt: vb, changed: va !== vb };
    }).concat(styleRows.map((r) => ({ ...r, changed: r.base !== r.alt }))),
    changed: alt.premise && Array.isArray(alt.premise.replacements) ? alt.premise.replacements.slice() : [],
  };
}

function personaText(p) {
  return p.debutDate === null
    ? `新しい名義「${p.label}」のデビューを準備中（${p.originName}）`
    : `新しい名義「${p.label}」でデビュー（${p.originName}）`;
}

// 年表の行。選択は「同じ選択の何回目か」の鍵で2つの人生を対にし、違う選択肢なら differs、片方にしかなければ only の印。
function entriesOf(life) {
  const seen = new Map();
  const out = life.timeline.map((e) => {
    let key = null;
    if (e.optionId) {
      const k = (seen.get(e.defId) ?? 0) + 1;
      seen.set(e.defId, k);
      key = `${e.defId}#${k}`;
    }
    return { kind: e.optionId ? 'choice' : 'event', date: e.date, monthIndex: monthIndexOf(life.startDate, e.date), text: e.text, optionText: e.optionText ?? null, optionId: e.optionId ?? null, key, mark: null };
  });
  for (const p of life.personas.slice(1)) {
    const date = p.debutDate ?? p.plannedDebutDate;
    out.push({ kind: 'persona', date, monthIndex: monthIndexOf(life.startDate, date), text: personaText(p), optionText: null, optionId: null, key: null, mark: null });
  }
  out.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return out;
}

function timelineOf(base, alt) {
  const entries = { base: entriesOf(base), alt: entriesOf(alt) };
  const keys = {};
  for (const side of SIDES) keys[side] = new Map(entries[side].filter((e) => e.key).map((e) => [e.key, e]));
  for (const [side, other] of [['base', 'alt'], ['alt', 'base']]) {
    for (const e of entries[side]) {
      if (!e.key) continue;
      const o = keys[other].get(e.key);
      e.mark = !o ? 'only' : o.optionId !== e.optionId ? 'differs' : null;
    }
  }
  const months = [...new Set(entries.base.concat(entries.alt).map((e) => e.monthIndex))].filter(Number.isInteger).sort((x, y) => x - y);
  return months.map((m) => ({ monthIndex: m, base: entries.base.filter((e) => e.monthIndex === m), alt: entries.alt.filter((e) => e.monthIndex === m) }));
}

function figuresOf(channel, life) {
  if (!channel) return null;
  let peak = null;
  for (const r of channel.rows) {
    for (const v of [r.averageConcurrent, r.specialPeakConcurrent]) if (typeof v === 'number') peak = Math.max(peak ?? 0, v);
  }
  const last = channel.rows.length ? channel.rows[channel.rows.length - 1].subscribers : null;
  return {
    lastSubscribers: last,
    peakConcurrent: peak,
    works: channel.worksTotal,
    activeMonths: monthsBetween(channel.debutDate ?? channel.openedDate, channel.endedDate ?? life.lastDate),
    topWorks: channel.topWorks,
  };
}

// 比較の画面の形。channel は { base, alt } の表示するチャンネルの id（省けば最初の名義のチャンネル）。
// 登録者を名義の間で合算しない。終わった後と観察の後を0で埋めない（行のない週は描かない）。
export function buildCompare({ base, alt, channel = {}, futureFrom = null, niceSteps = [1, 2, 5] }) {
  const lives = { base, alt };
  const chosen = {};
  const rows = {};
  for (const side of SIDES) {
    chosen[side] = pickChannel(lives[side], channel[side]);
    rows[side] = relativeRows(chosen[side]);
  }
  const span = Math.max(1, ...SIDES.map((side) => (rows[side].length ? rows[side][rows[side].length - 1].weekIndex : 0)));
  const window = { startIdx: 1, span };
  const draft = {};
  for (const side of SIDES) {
    draft[side] = buildGraphModel({ weeks: rows[side], range: span, window, closedDate: chosen[side] ? chosen[side].closedDate : null, niceSteps, futureFrom });
  }
  const fixedAxis = {
    left: Math.max(draft.base.axis.left, draft.alt.axis.left),
    right: Math.max(draft.base.axis.right, draft.alt.axis.right),
  };
  const sides = {};
  for (const side of SIDES) {
    const life = lives[side];
    sides[side] = {
      title: sideTitle(life, side),
      startYear: life.startYear,
      channels: life.channels.map((c) => ({ channelId: c.channelId, label: c.label, originName: c.originName })),
      channelId: chosen[side] ? chosen[side].channelId : null,
      channelLabel: chosen[side] ? chosen[side].label : null,
      graph: buildGraphModel({ weeks: rows[side], range: span, window, closedDate: chosen[side] ? chosen[side].closedDate : null, niceSteps, futureFrom, fixedAxis }),
      rows: rows[side],
      figures: figuresOf(chosen[side], life),
    };
  }
  return {
    premise: premiseOf(base, alt),
    sides,
    span,
    timeline: timelineOf(base, alt),
    notes: [COMPARE_NOTE, CHANCE_NOTE],
  };
}
