// 結果の振り返りの節（LIFE D12。15.5）: 活動の区切り（50）、暮らしの年表（51）、人との関係（52）。
// 形は核の決まり（titleKey、blocks: text / pairs / rows / releases）。総合点や勝敗を付けない。

import { ageOn, ym } from '../core/calendar.js';
import { lifeOf, mainPersona } from './common.js';
import { personLabel, relationLabel, ymJa } from './text.js';

const daysToMonths = (days) => Math.round((days * 12) / 365.25);

// 休止の区間（年表の行から）。終わっていない区間は観察の終わりまで。
export function hiatusSpans(life, endDay) {
  const spans = [];
  let open = null;
  for (const h of life.history) {
    if (h.kind !== 'hiatus') continue;
    if (h.data.start) open = { kind: h.data.kind, from: h.day };
    else if (open) {
      spans.push({ ...open, to: h.day });
      open = null;
    }
  }
  if (open) spans.push({ ...open, to: endDay, ongoing: true });
  return spans;
}

export function endingSection(ctx) {
  const state = ctx.state;
  const life = lifeOf(ctx);
  const end = state.run.end;
  const months = daysToMonths(end.date - state.run.startDate);
  const blocks = [];
  if (end.reason === 'final_end' && life.ending) {
    blocks.push({ type: 'text', textKey: 'life.summary.ending.final', args: { ym: ym(life.ending.day), reason: life.ending.reason, months } });
  } else {
    blocks.push({ type: 'text', textKey: 'life.summary.ending.snapshot', args: { status: mainPersona(state).status, observer: end.reason === 'observer_end', months } });
  }
  // 名義の交代（ERA D8、D9）。年表の行の順に1行ずつ。
  for (const h of life.history.filter((x) => x.kind === 'persona')) {
    blocks.push({ type: 'text', textKey: 'life.summary.ending.persona', args: { ym: ym(h.day), origin: h.data.origin, label: h.data.label } });
  }
  const spans = hiatusSpans(life, end.date);
  const items = [];
  for (const kind of ['rest', 'family', 'consider']) {
    const list = spans.filter((s) => s.kind === kind);
    if (list.length === 0) continue;
    items.push({ labelKey: 'life.summary.label.hiatusCount', args: { kind }, value: list.length });
    items.push({ labelKey: 'life.summary.label.hiatusMonths', args: { kind }, value: daysToMonths(list.reduce((a, s) => a + (s.to - s.from), 0)) });
  }
  if (items.length > 0) blocks.push({ type: 'pairs', items });
  else blocks.push({ type: 'text', textKey: 'life.summary.ending.noHiatus', args: {} });
  return { titleKey: 'life.summary.ending', args: {}, blocks };
}

export function chronicleSection(ctx) {
  const life = lifeOf(ctx);
  const rows = life.history.map((h) => ({ date: h.day, textKey: 'life.history', args: { row: h.kind, ...h.data } }));
  const blocks = rows.length > 0 ? [{ type: 'rows', rows }] : [{ type: 'text', textKey: 'life.summary.chronicle.none', args: {} }];
  return { titleKey: 'life.summary.chronicle', args: {}, blocks };
}

export function peopleSection(ctx) {
  const state = ctx.state;
  const life = lifeOf(ctx);
  const day = Math.min(state.run.date, state.run.endDate - 1);
  const items = [];
  for (const x of life.people) {
    if (x.kind === 'acquaintance' && x.state === 'ended') continue;
    const shared = state.events.filter((e) => e.area === 'life' && e.targetIds.includes(x.id)).length;
    items.push({
      labelKey: 'life.summary.person',
      args: { kind: x.kind, origin: x.origin, state: x.state },
      value: `${ymJa(ym(x.sinceDay))}から。共にした出来事${shared}件。${relationLabel(x)}`,
    });
  }
  const kids = life.household.children.filter((c) => c.birthDay <= day);
  if (kids.length > 0) {
    const ages = kids.slice().sort((a, b) => a.birthDay - b.birthDay).map((c) => `${ageOn(c.birthDay, day)}歳`);
    items.push({ labelKey: 'life.summary.children', args: {}, value: `${kids.length}人（${ages.join('、')}）` });
  }
  const blocks = items.length > 0 ? [{ type: 'pairs', items }] : [{ type: 'text', textKey: 'life.summary.people.none', args: {} }];
  return { titleKey: 'life.summary.people', args: {}, blocks };
}

export { personLabel };
