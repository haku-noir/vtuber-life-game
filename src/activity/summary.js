// 結果の振り返りの「VTuberとしての活動」の節（ACTIVITY D13。核の形 { titleKey, args, blocks }、番号の帯 10〜19）。

import { KIND_ORDER, SKILL_AXES, slice } from './common.js';
import { formatLabel, kindLabel, liveModeLabel } from './text.js';

const ROW_LIMIT = 12;

export function buildSummary(ctx) {
  const a = slice(ctx);
  const state = ctx.state;
  const persona = state.personas.find((p) => p.id === a.personaId);
  const counts = KIND_ORDER.map((kind) => [kind, a.works.filter((w) => w.kind === kind).length]).filter(([, n]) => n > 0);
  const worksText = counts.length ? counts.map(([kind, n]) => `${kindLabel(kind)} ${n}本`).join('、') : 'なし';
  const weeks = state.weeks.filter((w) => w.channelId === a.channelId);
  let peak = 0;
  let views = 0;
  for (const w of weeks) {
    peak = Math.max(peak, w.subscribersEnd);
    views += w.videoViews;
  }
  let sales = 0;
  let receipts = 0;
  let costs = 0;
  for (const name of Object.keys(state.ledger.months).sort()) {
    for (const e of state.ledger.months[name].entries) {
      if (e.area !== 'activity') continue;
      if (e.kind === 'sales') sales += e.amountYen;
      if (e.kind === 'receipt') receipts += e.amountYen;
      if (e.kind === 'activityCost') costs += e.paidYen ?? e.amountYen;
    }
  }
  const blocks = [
    {
      type: 'pairs',
      items: [
        { labelKey: 'activity.summary.format', value: `${formatLabel(persona.format)}（${liveModeLabel(persona.liveMode)}）` },
        { labelKey: 'activity.summary.works', value: worksText },
        { labelKey: 'activity.summary.streams', value: a.streams.count },
        { labelKey: 'activity.summary.peakSubscribers', value: peak },
        { labelKey: 'activity.summary.subscribers', value: a.audience.subscribers },
        { labelKey: 'activity.summary.views', value: views },
        { labelKey: 'activity.summary.sales', value: sales },
        { labelKey: 'activity.summary.receipts', value: receipts },
        { labelKey: 'activity.summary.costs', value: costs },
        { labelKey: 'activity.summary.profit', value: receipts - costs },
      ],
    },
  ];
  if (a.streams.count === 0) blocks.push({ type: 'text', textKey: 'activity.summary.noStream', args: {} });
  const now = state.skills.current;
  const debut = state.skills.atDebut;
  let best = null;
  for (const axis of SKILL_AXES) {
    const grow = now[axis] - debut[axis];
    if (grow > 0.5 && (!best || grow > best.grow)) best = { axis, grow };
  }
  if (best) blocks.push({ type: 'text', textKey: 'activity.summary.skillGrowth', args: { axis: best.axis, from: Math.round(debut[best.axis]), to: Math.round(now[best.axis]) } });
  const top = a.works.slice().sort((x, y) => (y.vx - x.vx) || (x.id < y.id ? -1 : 1)).slice(0, 3).map((w) => w.id);
  if (top.length) blocks.push({ type: 'releases', ids: top });
  // 節目の出来事（デビュー、登録者の節目、試しの配信）と、話題になった作品を、日付の順に ROW_LIMIT 件まで。
  const mine = state.events.filter((e) => e.area === 'activity');
  const fixed = mine.filter((e) => ['activity.debut', 'activity.milestone.subscribers', 'activity.stream.trial'].includes(e.textKey));
  const buzz = mine.filter((e) => e.textKey === 'activity.buzz').slice(0, Math.max(0, ROW_LIMIT - fixed.length));
  const rows = [...fixed, ...buzz]
    .sort((x, y) => (x.date - y.date) || (x.id < y.id ? -1 : 1))
    .slice(0, ROW_LIMIT)
    .map((e) => ({ date: e.date, textKey: e.textKey, args: { ...e.args } }));
  if (rows.length) blocks.push({ type: 'rows', rows });
  return { titleKey: 'activity.summary', args: {}, blocks };
}
