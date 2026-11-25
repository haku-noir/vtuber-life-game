// キャラの続け方の見直し（EV65。EXPRESSION D10）。転換期の重大な選択に畳んだ任意の欄で、止まる回数を増やさない。
// 操作 expression.style.review は見直しを保留にし、次の月初（段階1、番号60）に反映する。
// おまかせが対象の選択を決めたときは、月初に回答の by を読み、勧めているときだけ核の score で keep・blend・natural を決める。
// 状態と記録は、プレイヤーが同じ操作をしたときと「決めた人」と理由を除いて同じ（AT104）。

import { score } from '../core/omakase.js';
import { AREA, currentPersonaOf, currentStyle, round6, sliceOf } from './common.js';
import { record } from './scenes.js';
import { ensureEntries } from './state.js';
import { NATURAL, gapOf, isNatural, startStability, styleName, styleRow } from './styles.js';

export const REVIEW_OPERATION_ID = `${AREA}.style.review`;
export const MODES = Object.freeze(['keep', 'blend', 'natural', 'restyle']);
const MODE_LABELS = Object.freeze({
  keep: 'このまま続ける',
  blend: '少し素を混ぜる',
  natural: '自然な見せ方へ',
  restyle: '別の見せ方にする',
});

// 今の見せ方で選べる見直し（自然体なら少し素を混ぜる・自然な見せ方へはない。もう混ぜていれば少し素を混ぜるはない）。
export function availableModes(style) {
  if (isNatural(style)) return ['keep', 'restyle'];
  return style.blend ? ['keep', 'natural', 'restyle'] : ['keep', 'blend', 'natural', 'restyle'];
}

function isTarget(state, params) {
  const p = state.run.status === 'CHOICE' ? state.pending : null;
  return p && params.review.choiceIds.includes(p.choiceId) ? p : null;
}

function entryOfCurrent(state) {
  const x = sliceOf(state);
  const persona = currentPersonaOf(state);
  const own = x.personas[persona.id];
  if (own) return own;
  // まだ欄のない後継の名義（準備中）は、前の名義の欄の見せ方を使う。
  return persona.predecessorId ? x.personas[persona.predecessorId] ?? null : null;
}

function checkReview(view, args) {
  const { state, params } = view;
  const pending = isTarget(state, params);
  if (!pending) return 'NOT_TARGET';
  if (!args || typeof args !== 'object' || args.decisionId !== pending.decisionId) return 'NOT_TARGET';
  if (!MODES.includes(args.mode)) return 'BAD_MODE';
  const keys = Object.keys(args).filter((k) => !['decisionId', 'mode', 'primary', 'secondary'].includes(k));
  if (keys.length > 0) return 'BAD_MODE';
  const entry = entryOfCurrent(state);
  const cur = currentStyle(entry);
  if (args.mode !== 'restyle') {
    if (args.primary !== undefined || args.secondary !== undefined) return 'BAD_STYLE';
    if (!availableModes(cur).includes(args.mode)) return 'SAME_STYLE';
    return null;
  }
  const primary = args.primary;
  const secondary = args.secondary ?? null;
  if (typeof primary !== 'string' || primary === NATURAL || !styleRow(params, primary)) return 'BAD_STYLE';
  if (secondary !== null && (typeof secondary !== 'string' || !styleRow(params, secondary) || secondary === primary)) return 'BAD_STYLE';
  if (!cur.blend && cur.primary === primary && (cur.secondary ?? null) === secondary) return 'SAME_STYLE';
  return null;
}

export const REVIEW_OPERATION = Object.freeze({
  id: REVIEW_OPERATION_ID,
  states: ['CHOICE'],
  check: checkReview,
  apply(ctx, args) {
    const x = sliceOf(ctx.state);
    // 同じ選択への2回目の操作は前の操作を置き換える。
    x.pending = x.pending.filter((p) => p.decisionId !== args.decisionId);
    x.pending.push({
      decisionId: args.decisionId,
      mode: args.mode,
      primary: args.mode === 'restyle' ? args.primary : null,
      secondary: args.mode === 'restyle' ? args.secondary ?? null : null,
      by: 'player',
      because: [],
      date: ctx.state.pending ? ctx.state.pending.date : ctx.date,
    });
  },
});

// 見直しを1つ反映する（月初）。対象は今の名義（その選択で後継の名義ができていれば、その名義）。
function applyReview(ctx, x, r) {
  const P = ctx.params;
  const persona = ctx.persona.current();
  const entry = x.personas[persona.id];
  const cur = currentStyle(entry);
  const decided = { decidedBy: r.by, because: r.because, decisionId: r.decisionId };
  x.suggestedSince = null;
  if (r.mode === 'keep') {
    record(ctx, `${AREA}.style.kept`, { personaId: persona.id, style: styleName(cur, P), ...decided }, { visibility: 'private', line: false, track: 'life' });
    return;
  }
  const disposition = ctx.state.setup.person.coreDisposition;
  let next;
  if (r.mode === 'blend') next = { primary: cur.primary, secondary: cur.secondary, blend: true };
  else if (r.mode === 'natural') next = { primary: NATURAL, secondary: null, blend: false };
  else next = { primary: r.primary, secondary: r.secondary ?? null, blend: false };
  entry.styles.push({ day: ctx.date, ...next, origin: 'review', mode: r.mode, decidedBy: r.by, because: r.because });
  if (r.mode === 'blend') entry.s = round6(entry.s + 0.5 * (1 - entry.s));
  else if (r.mode === 'natural') entry.s = 1;
  else entry.s = round6(startStability(gapOf(next, disposition, P), x.acting.exp, P));
  if (r.mode !== 'blend') entry.settled = [];
  entry.months = 0;
  entry.announce = false;
  const family = isNatural(next) ? null : styleRow(P, next.primary).family;
  record(ctx, `${AREA}.style.changed`, {
    personaId: persona.id, mode: r.mode, from: styleName(cur, P), to: styleName(next, P), family, kind: 'style', variant: 0, ...decided,
  });
}

// おまかせが決めた対象の選択（回答の by が omakase）の見直し。勧めていなければ「このまま続ける」（引きなし、記録なし）。
function omakaseReviews(ctx, x) {
  const P = ctx.params;
  const rows = ctx.state.decisions;
  const out = [];
  for (let i = x.scan.decisions; i < rows.length; i += 1) {
    const d = rows[i];
    if (d.status !== 'answered' || d.by !== 'omakase' || !P.review.choiceIds.includes(d.choiceId)) continue;
    // 勧めていたか: 選択の日より前に負担に気づいていて、まだ見直していない（プレイヤーが欄を見たときと同じ）。
    const suggested = x.suggestedSince !== null && x.suggestedSince < d.date;
    if (!suggested) continue;
    const persona = currentPersonaOf(ctx.state);
    const entry = x.personas[persona.id];
    const modes = availableModes(currentStyle(entry)).filter((m) => m !== 'restyle');
    const scored = modes.map((m) => ({ mode: m, ...score(P.omakase.styleReview[m], {
      disposition: ctx.state.setup.person.coreDisposition,
      distance: ctx.state.setup.runSetup.policy.distance,
      params: ctx.coreParams.omakase,
    }) }));
    const i0 = ctx.rng.weighted(scored.map((s) => s.weight), 'omakaseReview', d.decisionId);
    const chosen = scored[i0];
    const because = (chosen.because.length > 0 ? chosen.because : [{ textKey: 'core.omakase.plain', args: {} }]).slice(0, ctx.coreParams.omakase.becauseMax);
    out.push({ decisionId: d.decisionId, mode: chosen.mode, primary: null, secondary: null, by: 'omakase', because, date: d.date });
  }
  x.scan.decisions = rows.length;
  return out;
}

export function planReviews(ctx) {
  const x = sliceOf(ctx.state);
  ensureEntries(ctx, x);
  const list = [...x.pending, ...omakaseReviews(ctx, x)].sort((a, b) => a.date - b.date);
  x.pending = [];
  for (const r of list) applyReview(ctx, x, r);
}

// 読取り expression.review（D10、D13）。
export function reviewView({ state, params }) {
  const pending = isTarget(state, params);
  const x = sliceOf(state);
  const entry = entryOfCurrent(state);
  const cur = entry ? currentStyle(entry) : null;
  const suggested = x.suggestedSince !== null;
  const offered = !!pending;
  return {
    offered,
    decisionId: offered ? pending.decisionId : null,
    choiceId: offered ? pending.choiceId : null,
    suggested: offered && suggested,
    note: offered && suggested ? '演じることの負担に気づいている' : null,
    successorPossible: offered && params.review.successorChoiceIds.includes(pending.choiceId),
    successorNote: offered && params.review.successorChoiceIds.includes(pending.choiceId) ? '名義が替わるときは、新しい名義に使います' : null,
    current: cur ? { primary: cur.primary, secondary: cur.secondary, blend: cur.blend, label: styleName(cur, params) } : null,
    modes: offered ? availableModes(cur).map((id) => ({ id, label: MODE_LABELS[id], isDefault: id === 'keep' })) : [],
    candidates: offered ? params.styles.map((r) => ({ id: r.id, label: r.label, meaning: r.meaning, altLabel: r.altLabel ?? null })) : [],
  };
}
