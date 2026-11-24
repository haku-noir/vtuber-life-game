// 開始前のVの設定の画面の論理（CHARACTER D8、UI D14）。DOM を使わない。
// 項目名・候補の名前・注意・知らせは人物の領域の setupOptions・checkSetup が返す文だけを使う（UI D14）。
// 履歴は直前の開始設定を画面の状態に持つだけで、保存しない。人物の項目は出さない（AT96、AT127）。

// 設定の画面の主な項目（QS2）と、「詳しい設定」（QS3、初めは閉じる）の項目。並びは画面の順。
// ほかの項目（夢など）は、その項目を足す作業が置き場所を決める。
export const MAIN_KEYS = Object.freeze([
  'v.persona.label', 'v.appearance', 'world.avatar.mode', 'v.mainActivity', 'v.characterProfile.firstPerson',
  'v.characterProfile.species', 'v.characterProfile.occupation', 'v.characterProfile.status', 'v.characterProfile.formerTitle',
]);
export const DETAIL_KEYS = Object.freeze([
  'v.characterProfile.call', 'v.characterProfile.catchphrase', 'v.characterProfile.fanName', 'v.characterProfile.greeting',
  'v.characterProfile.speech', 'v.characterProfile.profile', 'v.characterProfile.motif', 'v.characterProfile.tags',
  'v.characterProfile.mark', 'v.characterProfile.world', 'v.characterProfile.family', 'v.policy',
]);
export const LOCK_GROUPS = Object.freeze(['look', 'character', 'policy']);

// たねコードを読めなかったときの文（CHARACTER D7）。
export const SEED_REASON = Object.freeze({
  unreadable: '読み込めないたねです。文字を確かめてください。',
  other_version: '別の版のたねです。この版では読み込めません。',
});

// 年代の領域の項目は項目名を持たないので、画面の表の名前を使う（UI D14 の核の値の名前の表と同じ扱い）。
const FALLBACK_LABELS = Object.freeze({ 'world.avatar.mode': 'モデルの方式' });

function itemsByKey(options) {
  return new Map((options && Array.isArray(options.items) ? options.items : []).map((i) => [i.key, i]));
}

// 項目の表示の形（値の文、候補、自由入力、空欄、別の候補を出せるか）。
function itemView(item, notes) {
  const current = item.candidates.find((c) => c.id === item.value) ?? null;
  let valueText;
  if (item.value === 'custom') valueText = typeof item.text === 'string' ? item.text : Object.values(item.text ?? {}).filter(Boolean).join('／');
  else if (current) valueText = current.text ?? current.label ?? current.id;
  else valueText = item.blank && item.value === null ? '空欄' : '';
  return {
    key: item.key,
    label: item.label ?? FALLBACK_LABELS[item.key] ?? item.key,
    group: item.group ?? null,
    value: item.value,
    valueText,
    candidates: item.candidates.map((c) => ({ id: c.id, text: c.text ?? c.label ?? c.id })),
    free: item.free ?? null,
    blank: Boolean(item.blank) && item.key === 'v.characterProfile.formerTitle',
    applicable: item.applicable !== false,
    canNext: item.candidates.length > 1,
    notes: notes.filter((n) => n.key === item.key).map((n) => n.text),
  };
}

// 設定の画面の中身。setup は今の開始設定、described は describeSetup の結果（人物の行に使う）。
export function buildSetupScreen({ api, params, setup, described, locks = [], history = [], detailsOpen = false, profileOpen = false, message = null, seedCode = null, focusKey = null }) {
  const options = api.setupOptions({ params, setup });
  const check = api.checkSetup({ params, setup });
  const byKey = itemsByKey(options);
  const notes = [...check.notes];
  const pick = (keys) => keys.filter((k) => byKey.has(k)).map((k) => itemView(byKey.get(k), notes));
  const groups = (options.groups ?? []).map((g) => ({ id: g.id, label: g.label, locked: locks.includes(g.id) }));
  return {
    name: 'setup',
    setup,
    person: described && described.card && Array.isArray(described.card.person) ? described.card.person : [],
    skills: described && Array.isArray(described.skills) ? described.skills : [],
    digest: described && Array.isArray(described.digest) ? described.digest : [],
    main: pick(MAIN_KEYS),
    details: pick(DETAIL_KEYS),
    groups,
    locks: [...locks],
    allLocked: LOCK_GROUPS.every((g) => locks.includes(g)),
    history,
    detailsOpen,
    profileOpen,
    radarOpen: false,
    errors: check.errors.map((e) => e.text),
    confirms: check.confirms,
    message,
    seedCode,
    // 描画の後にフォーカスを移す先（自由入力を受け付けた後は、その項目の選択の欄）。
    focusKey,
  };
}

// 「別の候補」: 候補の一覧で今の値の次（最後の次は最初）。
export function nextCandidate(item) {
  const ids = item.candidates.map((c) => c.id);
  if (ids.length === 0) return null;
  const at = ids.indexOf(item.value);
  return ids[(at + 1) % ids.length];
}

// 履歴に今の開始設定を足す（直前 size 件まで）。
export function pushHistory(history, setup, size) {
  const next = [...history, setup];
  while (next.length > size) next.shift();
  return next;
}

// 前の肩書きの空欄を「自動の候補を入れる」: 空欄の固定を外した choices で作り直す。
export function withoutBlankFormer(setup) {
  const vc = setup.provenance && setup.provenance.vChoices ? setup.provenance.vChoices : { entry: 'QS2', roll: 0, fixed: [] };
  const fixed = vc.fixed.filter((f) => !(f.key === 'v.characterProfile.formerTitle' && f.how === 'blank'));
  return { entry: vc.entry === 'QS1' ? 'QS2' : vc.entry, roll: vc.roll, fixed, worldFixed: fixed.filter((f) => f.key.startsWith('world.')) };
}

// 名前の台帳（names/ledger.json）から、名前の id → 確認の状態の表を作る（たねコードの読込みに渡す。CHARACTER D7）。
export function nameStatusOf(ledger) {
  if (!ledger || !Array.isArray(ledger.records)) return null;
  const out = {};
  for (const r of ledger.records) if (r && typeof r.id === 'string' && typeof r.status === 'string') out[r.id] = r.status;
  return out;
}

// 設定の画面で押せる操作。人物の引き直し・ロック・編集はない（AT127）。
export function setupActions(s) {
  const list = ['setupPick', 'setupNext', 'setupFree', 'toggleLock', 'toggleDetails', 'toggleSetupProfile', 'showSeed', 'startSetup', 'backToTitle'];
  if (!s.allLocked) list.push('reroll');
  if (s.history.length > 0) list.push('undo');
  if ([...s.main, ...s.details].some((i) => i.blank)) list.push('setupBlank');
  return list;
}
