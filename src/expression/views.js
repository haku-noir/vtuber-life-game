// 公開表現の読取り（EXPRESSION D13）。どれも状態を書かない。
// expression.card: 演じたい像・安定の段階・負担・初見と常連の印象・呼び名・見せ方の履歴。
// expression.styles（setupView）: 候補表（ゲームを作る前にも読める）。

import { addMonths, toIso } from '../core/calendar.js';
import { currentPersonaOf, personaById, sliceOf } from './common.js';
import { shownTags } from './impression.js';
import { isNatural, styleName, styleRow } from './styles.js';
import { TAG_TEXTS, becauseTexts, render } from './text.js';

function stageText(entry, style, params) {
  if (isNatural(style)) return '自然体';
  const [a, b] = params.stability.settledAt;
  if (entry.s >= b) return '板についた';
  if (entry.s >= a) return '馴染んできた';
  return 'まだ慣れない';
}

function strengthText(n) {
  if (n >= 10) return 'よく知られている';
  if (n >= 5) return '知られてきた';
  return '少しずつ';
}

function styleInfo(style, params) {
  const row = (id) => {
    if (!id || id === 'natural') return null;
    const r = styleRow(params, id);
    return { id, label: r.label, meaning: r.meaning, altLabel: r.altLabel ?? null };
  };
  return { primary: style.primary === 'natural' ? { id: 'natural', label: '自然体', meaning: '演じ分けず、普段の自分のまま見せる', altLabel: null } : row(style.primary), secondary: row(style.secondary), blend: !!style.blend, label: styleName(style, params) };
}

function historyRows(entry, params) {
  return entry.styles.map((st, i) => {
    let text;
    if (i === 0) text = st.origin === 'successor' ? `前の名義から${styleName(st, params)}の見せ方を引き継いだ` : `${styleName(st, params)}で始めた`;
    else if (st.mode === 'blend') text = `少し素を混ぜることにした（${styleName(st, params)}）`;
    else if (st.mode === 'natural') text = '自然な見せ方にした';
    else text = `${styleName(st, params)}に見せ方を変えた`;
    if (st.decidedBy === 'omakase') text += '（おまかせ）';
    return { date: toIso(st.day), text, because: becauseTexts(st.because) };
  });
}

function recordText(state, id) {
  const e = state.events.find((x) => x.id === id);
  return e ? { id, date: toIso(e.date), text: render(e.textKey, e.args) } : null;
}

export function cardView({ state, params, args }) {
  const x = sliceOf(state);
  if (args.personaId !== undefined && typeof args.personaId !== 'string') throw new RangeError('personaId must be a string');
  const persona = args.personaId === undefined ? currentPersonaOf(state) : personaById(state, args.personaId);
  if (!persona) throw new RangeError(`no persona ${args.personaId}`);
  const entry = x.personas[persona.id];
  if (!entry) return null;
  const style = entry.styles[entry.styles.length - 1];
  const imp = entry.impression;
  const recentFrom = addMonths(state.run.date, -params.impression.recentMonths);
  const tags = shownTags(imp, recentFrom, params);
  const seen = entry.months >= params.impression.styleMonths;
  let firstTime;
  if (isNatural(style)) firstTime = seen ? '自然体の人として見られている' : 'まだ見られ方は決まっていない';
  else firstTime = seen ? (style.blend ? `素も見せる${styleName({ ...style, blend: false }, params)}として見られている` : `${styleName(style, params)}として見られている`) : 'まだ見られ方は決まっていない';
  return {
    personaId: persona.id,
    label: persona.label,
    style: { ...styleInfo(style, params), since: toIso(style.day) },
    stage: stageText(entry, style, params),
    strained: x.suggestedSince !== null && persona.id === currentPersonaOf(state).id,
    firstTime,
    regulars: tags.map((t) => ({
      tag: t.tag,
      text: TAG_TEXTS[t.tag] ?? t.tag,
      strength: strengthText(t.n),
      count: t.n,
      staged: t.staged,
      spontaneous: t.spontaneous,
      evidence: t.ids.map((id) => recordText(state, id)).filter(Boolean),
    })),
    nicknames: imp.nicknames.map((n) => ({ word: n.word, date: toIso(n.date) })),
    history: historyRows(entry, params),
  };
}

export function stylesSetupView({ params }) {
  return {
    natural: { id: 'natural', label: '自然体', meaning: '演じ分けず、普段の自分のまま見せる' },
    styles: params.styles.map((r) => ({ id: r.id, label: r.label, meaning: r.meaning, altLabel: r.altLabel ?? null, family: r.family })),
  };
}
