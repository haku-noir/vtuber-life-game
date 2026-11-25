// 開始前のVの設定の操作（CHARACTER D5、D6）。開始設定の入力 choices = { entry, roll, fixed } を作り、確かめる。
// 人物（中の人）の項目は操作の対象にしない（AT127、AT138）。開始設定を作るのは核（choices を quickStart に渡す）。
// 世界の項目（world.avatar.mode）は核が年代に渡す。人物は choices.worldFixed に写しを持ち、由来の vChoices に残す。

import { RefusedError } from '../core/engine.js';
import {
  CUSTOM, SETUP_ITEMS, STYLE_NATURAL, STYLE_NONE, STYLE_PRIMARY, STYLE_SECONDARY, UNGROUPED_KEYS, WORLD_PREFIX, setupItem,
} from './items.js';
import { ITEM_LABELS, appearanceLine, distanceLabel, formatLine } from './text.js';
import { activityCandidates, fixedId, neverPair } from './vsetup.js';

export const ENTRIES = Object.freeze(['QS1', 'QS2', 'QS3', 'SEED']);
export const HOWS = Object.freeze(['pick', 'free', 'blank', 'kept']);
// 学園系の職業・地位（CHARACTER D6、仕様34.3）。設定の年齢と並べるときに注意を添える。
export const SCHOOL_TITLES = Object.freeze(['JB17', 'JB18', 'JB19', 'ST13']);
// 前の肩書きを要る地位で空欄のとき、始める前に聞く選択肢（AT133）。
export const BLANK_FORMER_OPTIONS = Object.freeze([
  Object.freeze({ id: 'auto', label: '自動の候補を入れる' }),
  Object.freeze({ id: 'blank', label: '空欄のまま始める' }),
]);

export function itemLabel(key) {
  if (key === 'world.avatar.mode') return 'モデルの方式';
  return ITEM_LABELS[key] ?? key;
}

// 自由入力の整え（AT108）。前後の空白、改行・制御文字・書字方向の制御、URL（:// を含む語、www. で始まる語）を除き、
// 符号位置の数で上限を確かめる。上限を越える入力と、整えると空になる入力は受け付けない（黙って切らない）。
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g;
export function sanitizeFree(text, limit) {
  if (typeof text !== 'string') return { ok: false, reason: 'not_text' };
  const cleaned = text.replace(CONTROL, '').replace(/\S*:\/\/\S*/g, '').replace(/(^|\s)www\.\S*/gi, '$1').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return { ok: false, reason: 'empty' };
  if ([...cleaned].length > limit) return { ok: false, reason: 'too_long' };
  return { ok: true, value: cleaned };
}

const REASON_TEXT = Object.freeze({ not_text: '文字を入れてください', empty: '空欄か、使えない文字だけです', too_long: '長すぎます' });

// 項目の自由入力を整える。欄を分けて書く項目（挨拶・タグ・設定の年齢）は { 欄: 文字 }。
export function sanitizeItem(params, item, text) {
  const limit = params.v.limits[item.limit];
  if (!item.parts) {
    const r = sanitizeFree(text, limit);
    if (r.ok && item.key === 'v.persona.label' && r.value.length > limit) return { ok: false, reason: 'too_long' };
    return r;
  }
  if (text === null || typeof text !== 'object' || Array.isArray(text)) return { ok: false, reason: 'not_text' };
  const out = {};
  let filled = 0;
  for (const part of item.parts) {
    const raw = text[part];
    if (raw === undefined || raw === null || raw === '') {
      out[part] = null;
      continue;
    }
    const r = sanitizeFree(raw, limit);
    if (!r.ok) return r;
    out[part] = r.value;
    filled += 1;
  }
  if (Object.keys(text).some((k) => !item.parts.includes(k))) return { ok: false, reason: 'not_text' };
  // 挨拶は両方、ほかは1つ以上。
  if (item.key === 'v.characterProfile.greeting' ? filled !== item.parts.length : filled === 0) return { ok: false, reason: 'empty' };
  return { ok: true, value: out };
}

// 項目の候補（id と表示の文字）。世界の項目は v.seedWorldItems の順の id だけ（表示名は年代の項目にある）。
// 組の値の候補の表示名（見た目、モチーフ、主活動、挨拶、設定の誕生日、タグ、活動の方針）。
function objectText(key, value) {
  if (!value || typeof value !== 'object') return null;
  switch (key) {
    case 'v.appearance': return appearanceLine(value);
    case 'v.characterProfile.motif': return `${value.motif}・${value.color}`;
    case 'v.mainActivity': return formatLine(value);
    case 'v.characterProfile.greeting': return `「${value.opening}」「${value.closing}」`;
    case 'v.characterProfile.profile': {
      const [mm, dd] = String(value.birthday).split('-').map(Number);
      return `${mm}月${dd}日・${value.age}・${value.heightCm}cm`;
    }
    case 'v.characterProfile.tags': return value.activity || value.fanArt ? [value.activity, value.fanArt].filter(Boolean).join('、') : 'なし';
    case 'v.policy': return `${distanceLabel(value.distance)}${value.voiceTraining ? '、ボイトレを続ける' : ''}`;
    default: return null;
  }
}

export function candidatesOf(params, item, person = null) {
  const v = params.v;
  // 候補の表示名（設定の画面に出す。値が組のときは組から文を作る。CHARACTER D8）。
  const text = (row) => {
    if (typeof row.label === 'string') return row.label;
    if (typeof row.text === 'string') return row.text;
    if (typeof row.value === 'string') return row.value;
    return objectText(item.key, row.value);
  };
  let rows;
  switch (item.key) {
    case 'world.avatar.mode': return v.seedWorldItems['world.avatar.mode'].map((id) => ({ id, text: null }));
    // 見せたいキャラ（EXPRESSION D3）: 主は「自然体」、副は「なし」が先頭。候補には中立的な意味と、言い換えの名前（ある候補だけ）を添える。
    case STYLE_PRIMARY:
    case STYLE_SECONDARY: {
      const first = item.key === STYLE_PRIMARY
        ? { id: STYLE_NATURAL, text: '自然体', meaning: '演じ分けず、普段の自分のまま見せる' }
        : { id: STYLE_NONE, text: 'なし', meaning: null };
      return [first, ...v.personaStyles.map((r) => ({ id: r.id, text: r.label, meaning: r.meaning, ...(r.altLabel ? { altText: r.altLabel } : {}) }))];
    }
    case 'v.characterProfile.call': rows = [...v.call, v.callFanName]; break;
    case 'v.characterProfile.formerTitle': rows = [...v.occupations, ...v.statuses.filter((s) => !s.requiresFormerTitle)]; break;
    case 'v.mainActivity': rows = person ? activityCandidates(params, person) : v.mainActivity; break;
    default: rows = v[item.list.slice(2)];
  }
  return rows.map((row) => ({ id: row.id, text: text(row) }));
}

// たねコードの候補の番号に使う一覧（開始年で絞らない。並びは調整値の順）。
export function seedCandidates(params, item) {
  return candidatesOf(params, item, null).map((c) => c.id);
}

// choices の形をそろえる（省けば QS1）。
export function normalizeChoices(choices) {
  if (choices === undefined || choices === null) return { entry: 'QS1', roll: 0, fixed: [], worldFixed: [] };
  const fixed = Array.isArray(choices.fixed) ? choices.fixed.map((f) => ({ ...f })) : [];
  const worldFixed = Array.isArray(choices.worldFixed) ? choices.worldFixed.map((f) => ({ ...f })) : [];
  return { entry: choices.entry ?? 'QS1', roll: choices.roll ?? 0, fixed, worldFixed };
}

// 開始設定に残した choices（由来の vChoices）。
export function choicesOfSetup(setup) {
  const vc = setup && setup.provenance ? setup.provenance.vChoices : null;
  if (!vc) return normalizeChoices(null);
  const all = vc.fixed ?? [];
  return {
    entry: vc.entry ?? 'QS1',
    roll: vc.roll ?? 0,
    fixed: all.filter((f) => !f.key.startsWith(WORLD_PREFIX)).map((f) => ({ ...f })),
    worldFixed: all.filter((f) => f.key.startsWith(WORLD_PREFIX)).map((f) => ({ ...f })),
  };
}

const err = (key, code, text) => ({ key, code, text });

// 固定した項目の検査（値を作る前に分かる誤り）。person は人物（主活動の候補を開始年で絞る）。
export function fixedErrors(params, person, choices) {
  const out = [];
  if (!ENTRIES.includes(choices.entry)) out.push(err(null, 'entry', `入口が正しくありません: ${choices.entry}`));
  if (!Number.isSafeInteger(choices.roll) || choices.roll < 0) out.push(err(null, 'roll', '引き直しの回数が正しくありません'));
  const seen = new Set();
  for (const f of [...choices.fixed, ...choices.worldFixed]) {
    const item = f && typeof f.key === 'string' ? setupItem(f.key) : null;
    if (!item) {
      out.push(err(f && f.key, 'unknown_item', `変えられない項目です: ${f && f.key}`));
      continue;
    }
    const label = itemLabel(item.key);
    if (seen.has(item.key)) out.push(err(item.key, 'duplicate', `${label}が2回あります`));
    seen.add(item.key);
    if (!HOWS.includes(f.how)) {
      out.push(err(item.key, 'how', `${label}の決め方が正しくありません`));
      continue;
    }
    if (f.how === 'blank') {
      if (item.key !== 'v.characterProfile.formerTitle') out.push(err(item.key, 'blank_not_allowed', `${label}は空欄にできません`));
      continue;
    }
    // 夢はいつも利用者が選んだ項目（未設定に戻すときは固定を消す）。
    if (item.key === 'v.dream' && f.how === 'kept') {
      out.push(err(item.key, 'how', `${label}の決め方が正しくありません`));
      continue;
    }
    if (f.text !== undefined) {
      if (!item.limit) {
        out.push(err(item.key, 'free_not_allowed', `${label}は候補から選んでください`));
        continue;
      }
      const r = sanitizeItem(params, item, f.text);
      if (!r.ok) out.push(err(item.key, 'free_invalid', `${label}: ${REASON_TEXT[r.reason]}（${params.v.limits[item.limit]}文字まで。改行・URLは使えません）`));
      else if (JSON.stringify(r.value) !== JSON.stringify(f.text)) out.push(err(item.key, 'free_invalid', `${label}: 整えていない文字です`));
      continue;
    }
    if (f.how === 'free') {
      out.push(err(item.key, 'free_invalid', `${label}: ${REASON_TEXT.empty}`));
      continue;
    }
    const all = candidatesOf(params, item, null).map((c) => c.id);
    if (!all.includes(f.id)) {
      out.push(err(item.key, 'not_candidate', `${label}の候補にありません: ${f.id}`));
      continue;
    }
    if (item.key === 'v.mainActivity' && person && !activityCandidates(params, person).some((a) => a.id === f.id)) {
      out.push(err(item.key, 'not_available', `${label}は、この開始年ではまだ選べません`));
    }
  }
  return out;
}

const NO_FAN_NAME = (params, cp) => cp.fanName !== CUSTOM && (params.v.fanName.find((r) => r.id === cp.fanName) ?? { value: 'なし' }).value === 'なし';

// 作ったVの設定と一緒に分かる誤り（呼びかけとファンネームの組など）。
export function setupErrors(params, runSetup) {
  const out = [];
  const cp = runSetup.characterProfile;
  if (cp.call === params.v.callFanName.id && NO_FAN_NAME(params, cp)) {
    out.push(err('v.characterProfile.call', 'call_needs_fan_name', '呼びかけが「ファンネームで呼ぶ」ですが、ファンネームがありません'));
  }
  out.push(...styleErrors(runSetup.personaStyle));
  return out;
}

// 見せたいキャラの組の誤り（EXPRESSION D3）。矛盾する見せ方の組（クール＋PON など）は誤りにしない。
export function styleErrors(style) {
  const out = [];
  if (style.secondary !== null && style.primary === STYLE_NATURAL) {
    out.push(err(STYLE_SECONDARY, 'style_needs_primary', '見せたいキャラの主が自然体のときは、副を選べません'));
  }
  if (style.secondary !== null && style.secondary === style.primary) {
    out.push(err(STYLE_SECONDARY, 'style_same', '見せたいキャラの副が主と同じです'));
  }
  return out;
}

// 差込口 setup.check: 開始前の確認 { errors, confirms, notes }（CHARACTER D6）。
export function checkSetup({ params, setup }) {
  const choices = choicesOfSetup(setup);
  const errors = [...fixedErrors(params, setup.person, choices), ...setupErrors(params, setup.runSetup)];
  const confirms = [];
  const notes = [];
  const cp = setup.runSetup.characterProfile;
  const status = params.v.statuses.find((s) => s.id === cp.status);
  if (status && status.requiresFormerTitle && cp.formerTitle === null) {
    confirms.push({ key: 'v.characterProfile.formerTitle', code: 'former_title_blank', text: '前の肩書きが空欄です。自動の候補を入れるか、空欄のまま始めるかを選んでください。', options: BLANK_FORMER_OPTIONS.map((o) => ({ ...o })) });
  }
  if (SCHOOL_TITLES.includes(cp.occupation) || SCHOOL_TITLES.includes(cp.status)) {
    notes.push({ key: 'v.characterProfile.profile', code: 'school_age', text: '設定上の年齢は、中の人の実年齢（18歳以上）とは関係ありません。' });
  }
  if (neverPair(params, cp)) {
    notes.push({ key: 'v.characterProfile.species', code: 'gap', text: 'おまかせでは選ばない組合せです。ギャップの設定として扱います。' });
  }
  return { errors, confirms, notes };
}

// 開始設定の項目の今の値（固定するときの id か text）。値がない項目（空欄でない前の肩書きの不要な地位）は null。
export function currentValue(setup, key) {
  const rs = setup.runSetup;
  const cp = rs.characterProfile;
  if (key === 'world.avatar.mode') return setup.world && setup.world.avatar ? { id: setup.world.avatar.mode } : null;
  if (key === 'v.appearance') return { id: rs.appearance.id };
  if (key === 'v.mainActivity') return { id: rs.mainActivityId };
  if (key === 'v.policy') return { id: rs.policy.id };
  if (key === STYLE_PRIMARY) return { id: rs.personaStyle.primary };
  if (key === STYLE_SECONDARY) return { id: rs.personaStyle.secondary ?? STYLE_NONE };
  if (key === 'v.persona.label') return rs.persona.nameId === null || rs.persona.nameId === undefined ? { text: rs.persona.label } : { id: rs.persona.nameId };
  if (key === 'v.dream') {
    // 夢は固定した項目からだけ決まる（未設定なら固定はない）。
    const f = choicesOfSetup(setup).fixed.find((x) => x.key === key);
    return f && rs.dream !== null ? { id: f.id } : null;
  }
  const item = setupItem(key);
  const value = cp[item.field];
  if (value === CUSTOM) return { text: cp.custom[item.field] };
  if (value === null) {
    if (key !== 'v.characterProfile.formerTitle') return null;
    const choices = choicesOfSetup(setup);
    return choices.fixed.some((f) => f.key === key && f.how === 'blank') ? { blank: true } : null;
  }
  return { id: value };
}

function keptEntry(setup, key) {
  const value = currentValue(setup, key);
  if (value === null) return null;
  if (value.blank) return { key, how: 'blank' };
  return { key, how: 'kept', ...value };
}

const nextEntry = (entry) => (entry === 'QS1' ? 'QS2' : entry);

function withWorld(choices) {
  const worldFixed = choices.fixed.filter((f) => f.key.startsWith(WORLD_PREFIX));
  return { entry: choices.entry, roll: choices.roll, fixed: choices.fixed, worldFixed };
}

// ロックの組の項目（v.groups）。
export function groupOf(params, key) {
  const g = params.v.groups.find((x) => x.items.includes(key));
  return g ? g.id : null;
}

// 差込口 setup.reroll: Vの設定をランダムに変える（rerollSetup）。roll を1増やし、ロックした組の項目を固定に残す。
export function rerollSetup({ params, setup, locks = [] }) {
  const groups = params.v.groups.map((g) => g.id);
  if (!Array.isArray(locks) || locks.some((l) => !groups.includes(l))) throw new RangeError(`locks must be a list of ${groups.join('/')}`);
  if (groups.every((g) => locks.includes(g))) throw new RefusedError('all_locked', '3つの組がすべてロックされているので、ランダムに変えられません');
  const c = choicesOfSetup(setup);
  const all = [...c.fixed, ...c.worldFixed];
  // ロックした組の項目と、組に入らない項目（夢）はそのまま残す。
  const fixed = all.filter((f) => locks.includes(groupOf(params, f.key)) || UNGROUPED_KEYS.includes(f.key));
  for (const item of SETUP_ITEMS) {
    if (!locks.includes(groupOf(params, item.key)) || fixed.some((f) => f.key === item.key)) continue;
    const kept = keptEntry(setup, item.key);
    if (kept) fixed.push(kept);
  }
  return withWorld({ entry: nextEntry(c.entry), roll: c.roll + 1, fixed: order(fixed) });
}

// 項目に依存する項目（その候補の倍率が変わる項目。CHARACTER D5）。固定した相手の倍率は先に引く項目にも掛かるので
// （職業・地位を固定すると種族の倍率が、地位を固定すると職業の倍率が変わる）、その項目も今の値で残し、押した項目だけを変える。
const DEPENDENTS = Object.freeze({
  'v.characterProfile.species': ['v.characterProfile.occupation', 'v.characterProfile.status', 'v.characterProfile.formerTitle', 'v.characterProfile.firstPerson'],
  'v.characterProfile.occupation': ['v.characterProfile.species', 'v.characterProfile.status', 'v.characterProfile.firstPerson'],
  'v.characterProfile.status': ['v.characterProfile.species', 'v.characterProfile.occupation', 'v.characterProfile.formerTitle', 'v.characterProfile.firstPerson'],
  // 見せたいキャラの主と副は、引くときに互いを除くので、片方を変えたらもう片方を今の値で残す（EXPRESSION D3）。
  [STYLE_PRIMARY]: [STYLE_SECONDARY],
  [STYLE_SECONDARY]: [STYLE_PRIMARY],
});

function order(fixed) {
  const index = (key) => SETUP_ITEMS.findIndex((i) => i.key === key);
  return [...fixed].sort((a, b) => index(a.key) - index(b.key));
}

// 差込口 setup.pick: 項目ごとの変更（pickSetupItem）。その項目を固定し、依存する項目を今の値で残す。
export function pickSetupItem({ params, setup, key, id, text, blank }) {
  const item = setupItem(key);
  if (!item) throw new RefusedError('unknown_item', `変えられない項目です: ${key}`);
  const given = [id !== undefined, text !== undefined, blank === true].filter(Boolean).length;
  if (given !== 1) throw new TypeError('pickSetupItem needs exactly one of id, text or blank');
  let entry;
  if (id !== undefined) entry = { key, how: 'pick', id };
  else if (blank === true) entry = { key, how: 'blank' };
  else {
    if (!item.limit) throw new RefusedError('free_not_allowed', `${itemLabel(key)}は候補から選んでください`);
    const r = sanitizeItem(params, item, text);
    if (!r.ok) throw new RefusedError('free_invalid', `${itemLabel(key)}: ${REASON_TEXT[r.reason]}`);
    entry = { key, how: 'free', text: r.value };
  }
  const style = setup.runSetup.personaStyle;
  if (key === STYLE_SECONDARY && id !== undefined && id !== STYLE_NONE) {
    if (style.primary === STYLE_NATURAL) throw new RefusedError('style_needs_primary', '見せたいキャラの主が自然体のときは、副を選べません');
    if (id === style.primary) throw new RefusedError('style_same', '見せたいキャラの副は、主と違う見せ方にしてください');
  }
  const c = choicesOfSetup(setup);
  const fixed = [...c.fixed, ...c.worldFixed].filter((f) => f.key !== key);
  // 夢の空欄は「未設定」に戻すこと（自動の値なので固定を残さない）。
  if (!(key === 'v.dream' && entry.how === 'blank')) fixed.push(entry);
  for (const dep of DEPENDENTS[key] ?? []) {
    if (fixed.some((f) => f.key === dep)) continue;
    const kept = keptEntry(setup, dep);
    if (kept) fixed.push(kept);
  }
  // 主を自然体か今の副と同じ見せ方にしたら、副は「なし」にする（主と副の組を成り立たせる。EXPRESSION D3）。
  if (key === STYLE_PRIMARY && (id === STYLE_NATURAL || id === style.secondary)) {
    const at = fixed.findIndex((f) => f.key === STYLE_SECONDARY);
    const none = { key: STYLE_SECONDARY, how: 'kept', id: STYLE_NONE };
    if (at >= 0) fixed[at] = none;
    else fixed.push(none);
  }
  return withWorld({ entry: nextEntry(c.entry), roll: c.roll, fixed: order(fixed) });
}

// 差込口 setup.options: 開始前の設定の項目（人物の項目は返さない。AT96、AT127）。世界の項目は核が年代から足す。
export function setupOptions({ params, setup }) {
  const cp = setup.runSetup.characterProfile;
  const status = params.v.statuses.find((s) => s.id === cp.status);
  const items = [];
  for (const item of SETUP_ITEMS) {
    if (item.key.startsWith(WORLD_PREFIX)) continue;
    const value = currentValue(setup, item.key);
    items.push({
      key: item.key,
      label: itemLabel(item.key),
      group: groupOf(params, item.key),
      value: value === null ? null : value.blank ? null : value.id ?? CUSTOM,
      text: value && value.text !== undefined ? value.text : null,
      candidates: candidatesOf(params, item, setup.person),
      free: item.limit ? { limit: params.v.limits[item.limit], parts: item.parts ? [...item.parts] : null } : null,
      blank: item.key === 'v.characterProfile.formerTitle' || item.key === 'v.dream',
      applicable: item.key === 'v.characterProfile.formerTitle' ? Boolean(status && status.requiresFormerTitle)
        : item.key === STYLE_SECONDARY ? setup.runSetup.personaStyle.primary !== STYLE_NATURAL : true,
    });
  }
  return { groups: params.v.groups.map((g) => ({ id: g.id, label: g.label, items: [...g.items] })), items };
}

// 固定した項目の Map（generateV に渡す形）。
export function fixedMap(choices) {
  const map = new Map();
  for (const f of choices.fixed) {
    if (f.how === 'blank') map.set(f.key, { how: 'blank' });
    else if (f.text !== undefined) map.set(f.key, { how: f.how, text: f.text });
    else map.set(f.key, { how: f.how, id: f.id });
  }
  return map;
}

export { fixedId };
