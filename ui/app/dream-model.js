// 夢の画面の論理（DREAM D5、D7、D15、UI D14）。DOM を使わない。夢の操作は game.act で送り、断られた理由の符号を文にする。
// 演出（夢に届いたこと）は、観察の間に新しく来た分だけを、約3秒の帯にまとめて出す。見たかどうかは画面だけが覚え、保存しない。

// 夢の操作が断られた理由（夢の領域の拒否の符号と、核の NOT_ALLOWED）。
export const DREAM_REFUSED = Object.freeze({
  BAD_ARGS: '夢を選んでください。',
  NO_SUCH_DREAM: 'その夢は候補にありません。',
  LIMIT: '夢の記録がいっぱいなので、新しく決められません。',
  BAD_ROLE: '公演の役割を選び直してください。',
  BAD_SONG: '選んだ曲は、夢の対象にできるオリジナル曲ではありません。',
  NO_CHANNEL: '今はチャンネルがないので、登録者の夢は決められません。',
  SAME_DREAM: '今の夢と同じです。',
  NO_DREAM: '今は夢がありません。',
  NOT_ACTIVE: '今の夢は目指している状態ではありません。',
  NOT_ON_HOLD: '今の夢は保留していません。',
  ALREADY_PUBLIC: 'この夢は、もう言葉にして伝えています。',
  NOT_CHANNEL_DREAM: 'この夢はチャンネルの夢ではありません。',
  ALREADY_FOLLOWING: 'もう新しいチャンネルで目指すことにしています。',
  NOT_ALLOWED: '今はこの操作ができません。',
});

export function refusedText(error) {
  const code = error && typeof error.code === 'string' ? error.code : null;
  return (code && DREAM_REFUSED[code]) || 'この操作はできませんでした。';
}

// 週グラフの夢の印（決めた・伝えた・届いた）。出来事の印と形を変えて描く（色だけで区別しない）。
const MARK_TEXT = Object.freeze({
  set: (t) => `夢を決めた: 「${t}」`,
  declared: (t) => `夢を言葉にして伝えた: 「${t}」`,
  reached: (t) => `夢に届いた: 「${t}」`,
});

export function dreamMarkers(view) {
  const marks = view && Array.isArray(view.marks) ? view.marks : [];
  return marks.map((m, i) => ({
    id: `dream-mark-${i}`, weekIndex: m.weekIndex, track: 'v', category: 'dream', kind: m.kind, date: m.date,
    text: (MARK_TEXT[m.kind] ?? MARK_TEXT.set)(m.title), releaseId: null,
  }));
}

// 演出の帯: 新しく来た演出を今の帯にまとめる（1つずつ続けて出さない）。
export function mergeBand(band, items) {
  if (!items || items.length === 0) return band;
  const merged = band ? [...band.items, ...items] : [...items];
  return { items: merged, elapsed: 0 };
}

// 帯の見出しと本文（まとめた到達を添える）。
export function bandText(band) {
  const titles = band.items.map((p) => `「${p.title}」`);
  const first = band.items[0];
  return {
    title: band.items.length > 1 ? `夢に届きました: ${titles.join('、')}` : `夢に届きました: ${titles[0]}`,
    lines: [
      `${first.setText}夢に、${first.reachedText}`,
      ...first.recall.map((r) => r.text),
      ...band.items.flatMap((p) => p.also),
    ].slice(0, 5),
  };
}

// 夢を決める操作の引数（公演の夢は役割、曲の夢は対象の曲）。夢を選んでいなければ null。
export function setArgs(catalog, pick) {
  if (!pick || !pick.id) return null;
  const item = catalog && Array.isArray(catalog.items) ? catalog.items.find((x) => x.id === pick.id) : null;
  if (!item) return null;
  const args = { definitionId: item.id };
  if (item.roles) args.role = pick.role ?? item.roles[0].id;
  if (item.targets && pick.song) args.song = pick.song;
  return args;
}

// 夢の画面で今の夢に使える操作（夢の領域の操作の名前と画面の文）。
export function dreamOps(card) {
  if (!card || card.state === 'unset' || card.state === 'reached') return [];
  if (card.state === 'on_hold') return [{ op: 'dream.resume', label: 'また目指す' }, { op: 'dream.clear', label: '夢を決めずに、今の活動を楽しむ' }];
  const ops = [{ op: 'dream.hold', label: 'いったん保留にする' }, { op: 'dream.clear', label: '夢を決めずに、今の活動を楽しむ' }];
  if (!card.declared) ops.push({ op: 'dream.declare', label: '言葉にして伝える（ファンにも知られます）' });
  return ops;
}

export const DREAM_TABS = Object.freeze([['now', '今の夢'], ['pick', '夢を決める'], ['history', 'これまで']]);

// 選びかけの夢を、候補の一覧に合わせて直す（候補にない夢・役割・曲は外す）。
export function normalizePick(catalog, pick) {
  const items = catalog && Array.isArray(catalog.items) ? catalog.items : [];
  const item = pick && pick.id ? items.find((x) => x.id === pick.id) : null;
  if (!item) return { id: null, role: null, song: null };
  const role = item.roles ? (item.roles.some((r) => r.id === pick.role) ? pick.role : item.roles[0].id) : null;
  const song = item.targets && item.targets.some((t) => t.id === pick.song) ? pick.song : null;
  return { id: item.id, role, song };
}
