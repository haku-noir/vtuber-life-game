// 提供名の正規化と台帳の照合（ERA D14、仕様24.3〜24.4）。純粋な関数で、検査の道具 tools/check-names.js と試験が使う。
// 実際の Web・SNS・商標の検索は人の作業で、ここでは行わない。

import { parseIso } from '../core/calendar.js';

export const NAME_STATES = Object.freeze(['DRAFT', 'CHECKING', 'CONDITIONAL', 'APPROVED_FOR_RELEASE', 'REJECTED_COLLISION', 'RECHECK_REQUIRED']);
const NEVER_IN_DATA = Object.freeze(['REJECTED_COLLISION', 'RECHECK_REQUIRED']);
const HELD = Object.freeze(['CHECKING', 'CONDITIONAL']);

// 半角カタカナ → 全角カタカナ（濁点・半濁点の付く組を含む）。
const HALF = 'ｦｧｨｩｪｫｬｭｮｯｰｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ';
const FULL = 'ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
const DAKUTEN = { カ: 'ガ', キ: 'ギ', ク: 'グ', ケ: 'ゲ', コ: 'ゴ', サ: 'ザ', シ: 'ジ', ス: 'ズ', セ: 'ゼ', ソ: 'ゾ', タ: 'ダ', チ: 'ヂ', ツ: 'ヅ', テ: 'デ', ト: 'ド', ハ: 'バ', ヒ: 'ビ', フ: 'ブ', ヘ: 'ベ', ホ: 'ボ', ウ: 'ヴ' };
const HANDAKUTEN = { ハ: 'パ', ヒ: 'ピ', フ: 'プ', ヘ: 'ペ', ホ: 'ポ' };

function widen(text) {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code >= 0xff01 && code <= 0xff5e) out += String.fromCodePoint(code - 0xfee0);
    else if (code === 0x3000) out += ' ';
    else if (ch === 'ﾞ' && out.length && DAKUTEN[out[out.length - 1]]) out = out.slice(0, -1) + DAKUTEN[out[out.length - 1]];
    else if (ch === 'ﾟ' && out.length && HANDAKUTEN[out[out.length - 1]]) out = out.slice(0, -1) + HANDAKUTEN[out[out.length - 1]];
    else if (HALF.includes(ch)) out += FULL[HALF.indexOf(ch)];
    else out += ch;
  }
  return out;
}

// 正規化（24.3の工程1）: 全角半角、空白・記号、ひらがな・カタカナ、英字の大小をそろえる。
export function normalizeName(text) {
  if (typeof text !== 'string') return '';
  let out = '';
  for (const ch of widen(text)) {
    const code = ch.codePointAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) out += String.fromCodePoint(code - 0x60); // カタカナ → ひらがな
    else if (/[A-Z]/.test(ch)) out += ch.toLowerCase();
    else if (/[a-z0-9]/.test(ch) || (code >= 0x3041 && code <= 0x3096) || code === 0x30fc || (code >= 0x4e00 && code <= 0x9fff)) out += ch;
  }
  return out;
}

const KANA = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: 'ha', ひ: 'hi', ふ: 'fu', へ: 'he', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: 'o', ん: 'n', ゔ: 'vu',
  ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o',
};
const SMALL_Y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };

// 読みのローマ字（ヘボン式の簡単な版）。比べるためだけに使う。
export function romaji(reading) {
  const h = normalizeName(reading);
  let out = '';
  for (let i = 0; i < h.length; i += 1) {
    const ch = h[i];
    const next = h[i + 1];
    if (ch === 'っ') {
      const r = KANA[next];
      if (r) out += r[0];
      continue;
    }
    if (ch === 'ー') continue;
    const r = KANA[ch];
    if (!r) {
      out += ch;
      continue;
    }
    if (next && SMALL_Y[next] && r.endsWith('i') && r.length > 1) {
      out += (['shi', 'chi', 'ji'].includes(r) ? r.slice(0, -1) : r.slice(0, -1) + 'y') + SMALL_Y[next];
      i += 1;
    } else out += r;
  }
  return out;
}

// 編集距離が1以内で、どちらかが4文字以上（類似として保留する目安。24.1、AT38）。
export function similar(a, b) {
  if (!a || !b || a === b || Math.max(a.length, b.length) < 4) return false;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length > b.length) i += 1;
    else if (b.length > a.length) j += 1;
    else {
      i += 1;
      j += 1;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

function keysOf(record) {
  const keys = new Set();
  const t = normalizeName(record.text);
  if (t) keys.add(`t:${t}`);
  if (record.reading) {
    const r = normalizeName(record.reading);
    if (r) keys.add(`t:${r}`);
    const ro = romaji(record.reading);
    if (ro) keys.add(`r:${ro}`);
  }
  if (/^[a-z]+$/.test(t)) keys.add(`r:${t}`);
  return keys;
}

// 台帳と調整値を照らす。files は { '<repo の相対パス>': JSON の中身 }。mode は 'dev'（下書きを許して警告）か 'release'。
// 返す { errors, warnings, used }。errors が空なら通る。
export function checkLedger({ ledger, files, mode = 'dev', today = null }) {
  const errors = [];
  const warnings = [];
  if (!ledger || ledger.schema !== 'vtl-names-1' || !Array.isArray(ledger.records) || !Array.isArray(ledger.sources)) {
    return { errors: ['the ledger must have schema vtl-names-1, sources and records'], warnings, used: [] };
  }
  const byId = new Map();
  for (const r of ledger.records) {
    if (!r || typeof r.id !== 'string' || typeof r.text !== 'string' || !NAME_STATES.includes(r.status)) {
      errors.push(`record ${r && r.id} has a wrong shape or status`);
      continue;
    }
    if (byId.has(r.id)) errors.push(`duplicate record id ${r.id}`);
    byId.set(r.id, r);
  }
  // 調整値の中の提供名（sources の各行）。
  const used = [];
  for (const src of ledger.sources) {
    const file = files[src.file];
    const entry = file && file.entries && file.entries[src.entry];
    if (!entry || !Array.isArray(entry.value)) {
      errors.push(`source ${src.file}#${src.entry} is missing`);
      continue;
    }
    for (const row of entry.value) {
      const id = row[src.idKey];
      const text = row[src.textKey];
      const record = byId.get(id);
      if (!record) {
        errors.push(`${src.file}#${src.entry}: ${id} (${text}) is not in the ledger`);
        continue;
      }
      if (record.text !== text) errors.push(`${src.file}#${src.entry}: ${id} is "${text}" but the ledger says "${record.text}"`);
      if (record.kind !== src.kind) errors.push(`${id}: kind ${record.kind} differs from the source kind ${src.kind}`);
      used.push(record);
    }
  }
  const rejected = [...byId.values()].filter((r) => r.status === 'REJECTED_COLLISION');
  const usedKeys = new Map();
  for (const r of used) {
    if (NEVER_IN_DATA.includes(r.status)) errors.push(`${r.id} (${r.text}) is ${r.status} and must not be in the game data`);
    const keys = keysOf(r);
    for (const k of keys) {
      const other = usedKeys.get(k);
      if (other && other.id !== r.id) errors.push(`${r.id} (${r.text}) collides with ${other.id} (${other.text})`);
      usedKeys.set(k, r);
    }
    for (const bad of rejected) {
      if (bad.id === r.id) continue;
      const badKeys = keysOf(bad);
      if ([...keys].some((k) => badKeys.has(k))) {
        errors.push(`${r.id} (${r.text}) is the same as the rejected name ${bad.id}`);
        continue;
      }
      const near = [...keys].some((k) => [...badKeys].some((b) => k[0] === b[0] && similar(k.slice(2), b.slice(2))));
      if (near && !HELD.includes(r.status)) errors.push(`${r.id} (${r.text}) is similar to the rejected name ${bad.id} and must be held (CHECKING or CONDITIONAL)`);
    }
    if (mode === 'release') {
      if (r.status !== 'APPROVED_FOR_RELEASE') errors.push(`${r.id} (${r.text}) is ${r.status}${r.testId ? ' (test ID)' : ''}, not approved for release`);
      else if (!Number.isSafeInteger(ledger.recheckDays)) errors.push(`${r.id}: the recheck period (recheckDays) is not decided`);
      else {
        const last = (r.checks ?? []).map((c) => c.at).sort().pop();
        if (!last || !today) errors.push(`${r.id}: no dated check`);
        else if (parseIso(today) - parseIso(last) > ledger.recheckDays) {
          errors.push(`${r.id}: the last check ${last} is older than ${ledger.recheckDays} days`);
        }
      }
    } else if (r.status !== 'APPROVED_FOR_RELEASE') warnings.push(`${r.id} (${r.text}) is ${r.status}${r.testId ? ' (test ID)' : ''}`);
  }
  return { errors, warnings, used: used.map((r) => r.id) };
}
