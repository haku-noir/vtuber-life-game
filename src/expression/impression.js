// 視聴者の印象（EXPRESSION D8）。名義ごとに、公開表現の公開の記録の並びだけから札と呼び名を積む純粋な関数。
// 気質・見せたいキャラ・非公開の記録を引数に持たない（30.1、31.5、AT79、AT82）。領域は同じ関数で状態の印象を足していく。

// 札を持つ種類（D6 の表）。
export const KIND_TAGS = Object.freeze({
  slip: 'peeks',
  competitive: 'heated',
  favorite: 'fastTalk',
  care: 'kind',
  pon: 'pon',
  backstage: 'careful',
  peers: 'easy',
});

// 札の並び（同じ数のときの順）。
export const TAG_ORDER = Object.freeze(['heated', 'fastTalk', 'kind', 'pon', 'careful', 'easy', 'peeks', 'sincere', 'extraordinary']);

export function emptyImpression() {
  return { tags: {}, nicknames: [] };
}

function addTag(imp, tag, e, params, { evidence = true } = {}) {
  const t = imp.tags[tag] ?? { n: 0, months: [], first: e.date, last: e.date, staged: 0, spontaneous: 0, ids: [] };
  t.n += 1;
  if (!t.months.includes(e.ym)) {
    t.months.push(e.ym);
    if (t.months.length > params.impression.monthsKept) t.months.shift();
  }
  t.last = e.date;
  if (e.args.origin === 'staged') t.staged += 1;
  else if (e.args.origin === 'spontaneous') t.spontaneous += 1;
  if (evidence) {
    t.ids.push(e.id);
    if (t.ids.length > params.impression.shown) t.ids.shift();
  }
  imp.tags[tag] = t;
}

// 公開の記録1件を印象に足す（imp を書き換える）。札を持たない記録は何もしない。
export function applyRecord(imp, e, params) {
  if (e.visibility !== 'public') return imp;
  const a = e.args ?? {};
  switch (e.textKey) {
    case 'expression.nickname':
      imp.nicknames.push({ word: a.word, tag: a.tag, date: e.date, id: e.id });
      if (a.tag === 'extraordinary') addTag(imp, 'extraordinary', e, params);
      break;
    case 'expression.gap':
      // 印象差の記録は札を強めるが、札の根拠の記録（カードに出す文）には入れない。
      if (a.tag) addTag(imp, a.tag, e, params, { evidence: false });
      break;
    case 'expression.topic.repaired':
      if (a.tag) addTag(imp, a.tag, e, params);
      break;
    default: {
      const kind = e.textKey.startsWith('expression.') ? e.textKey.slice('expression.'.length) : null;
      const tag = kind ? KIND_TAGS[kind] : undefined;
      if (tag) addTag(imp, tag, e, params);
    }
  }
  return imp;
}

// 公開の記録の並び（古い順）から印象を作る。
export function impressionOf(records, params) {
  const imp = emptyImpression();
  for (const e of records) applyRecord(imp, e, params);
  return imp;
}

// 今の印象（カードと反応に使う札）: 最後の根拠が recentMonths か月以内の札を、数の多い順に shown つまで。
export function shownTags(imp, recentFrom, params) {
  return Object.entries(imp.tags)
    .filter(([, t]) => t.last >= recentFrom)
    .sort((a, b) => (b[1].n - a[1].n) || (TAG_ORDER.indexOf(a[0]) - TAG_ORDER.indexOf(b[0])))
    .slice(0, params.impression.shown)
    .map(([tag, t]) => ({ tag, ...t }));
}

// 呼び名にしてよい札か（D8）: 候補の語があり、根拠が minEvidence 以上で minMonths か月以上にまたがり、
// 名義の呼び名が max 未満で、その札の呼び名がまだない。
export function nicknameDue(imp, tag, params) {
  const N = params.nickname;
  if (imp.nicknames.length >= N.max) return false;
  if (imp.nicknames.some((x) => x.tag === tag)) return false;
  if (!N.words.some((w) => w.tag === tag)) return false;
  const t = imp.tags[tag];
  return !!t && t.n >= N.minEvidence && t.months.length >= N.minMonths;
}
