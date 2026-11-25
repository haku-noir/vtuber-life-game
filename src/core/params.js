// 調整値（ARCHITECTURE D11）。ファイルは画面または試験が読み込み、ここには中身のオブジェクトを渡す。
// src/ はファイルを読まない（D9）。

import { canonicalJson, deepFreeze, hashJson } from './hash.js';

export const PARAMS_SCHEMA = 'vtl-params-1';

// 計算が使う調整値のファイル（params/<名前>.json）。画面の params/ui.json は画面が自分で読み、計算には渡さない。
export const PARAM_FILES = Object.freeze(['core', 'person', 'era', 'activity', 'life', 'dream', 'expression']);

// 根拠区分（パラメータ集0.2）。
export const EVIDENCE_CLASSES = Object.freeze(['統計', '推定', '仮置き', '調査由来', 'ゲーム独自', 'ゲーム設定']);

const NAME = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/;
const ENTRY_FIELDS = new Set(['value', 'from', 'class', 'provisional', 'note']);

// ファイルの形を検査し、誤りの一覧を返す（空なら正しい）。
export function validateParamsFile(file, expectedArea) {
  const errors = [];
  if (!file || typeof file !== 'object' || Array.isArray(file)) return ['not an object'];
  for (const key of Object.keys(file)) {
    if (!['schema', 'area', 'entries'].includes(key)) errors.push(`unknown top-level field: ${key}`);
  }
  if (file.schema !== PARAMS_SCHEMA) errors.push(`schema must be ${PARAMS_SCHEMA}`);
  if (typeof file.area !== 'string' || (expectedArea !== undefined && file.area !== expectedArea)) {
    errors.push(`area must be ${expectedArea}`);
  }
  const entries = file.entries;
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) {
    errors.push('entries must be an object');
    return errors;
  }
  const names = Object.keys(entries).sort();
  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    const entry = entries[name];
    if (!NAME.test(name)) errors.push(`bad name: ${name}`);
    if (i + 1 < names.length && names[i + 1].startsWith(`${name}.`)) errors.push(`name ${name} is also a prefix of ${names[i + 1]}`);
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${name}: entry must be an object`);
      continue;
    }
    for (const field of Object.keys(entry)) {
      if (!ENTRY_FIELDS.has(field)) errors.push(`${name}: unknown field ${field}`);
    }
    if (!('value' in entry)) errors.push(`${name}: value is missing`);
    else {
      try {
        canonicalJson(entry.value);
      } catch (error) {
        errors.push(`${name}: value is not JSON data (${error.message})`);
      }
    }
    if (typeof entry.from !== 'string' || entry.from.trim() === '') errors.push(`${name}: from is missing`);
    if (!EVIDENCE_CLASSES.includes(entry.class)) errors.push(`${name}: class must be one of ${EVIDENCE_CLASSES.join('/')}`);
    if (typeof entry.provisional !== 'boolean') errors.push(`${name}: provisional must be true or false`);
    if ('note' in entry && typeof entry.note !== 'string') errors.push(`${name}: note must be a string`);
  }
  return errors;
}

// 点区切りの名前を入れ子の値にする。
export function unwrap(file) {
  const values = {};
  for (const name of Object.keys(file.entries).sort()) {
    const parts = name.split('.');
    let node = values;
    for (const part of parts.slice(0, -1)) {
      if (!(part in node)) node[part] = {};
      node = node[part];
    }
    node[parts[parts.length - 1]] = structuredCloneJson(file.entries[name].value);
  }
  return values;
}

function structuredCloneJson(value) {
  return JSON.parse(canonicalJson(value));
}

// 計算用の調整値の組。files は { core: <core.json の中身>, person: …, era: …, activity: …, life: …, dream: … }。
// 返す values は凍結した入れ子の値、hash は値だけの正規化JSONのハッシュ（保存の paramsHash。D10）。
export function loadParamSet(files) {
  if (!files || typeof files !== 'object') throw new TypeError('params files are missing');
  const problems = [];
  for (const area of PARAM_FILES) {
    if (!(area in files)) problems.push(`missing params file: ${area}`);
    else problems.push(...validateParamsFile(files[area], area).map((e) => `${area}: ${e}`));
  }
  for (const area of Object.keys(files)) {
    if (!PARAM_FILES.includes(area)) problems.push(`unexpected params file: ${area}`);
  }
  if (problems.length > 0) throw new Error(`invalid params:\n${problems.join('\n')}`);
  const values = {};
  for (const area of PARAM_FILES) values[area] = unwrap(files[area]);
  const coreProblems = checkCoreValues(values.core);
  if (coreProblems.length > 0) throw new Error(`invalid params:\n${coreProblems.map((e) => `core: ${e}`).join('\n')}`);
  return deepFreeze({ values, hash: hashJson(values) });
}

// 核が計算に使う値の検査（形の検査の後）。誤りの一覧を返す。
export function checkCoreValues(core) {
  const problems = [];
  const every = core && core.lines ? core.lines.catchphraseEvery : undefined;
  if (!Number.isSafeInteger(every) || every < 1) problems.push('lines.catchphraseEvery must be an integer >= 1');
  // おまかせの重みと理由の行（OMAKASE D3）。
  const o = core && core.omakase;
  if (!o || typeof o !== 'object') problems.push('omakase params are missing');
  else {
    if (!(Number.isFinite(o.leanMax) && o.leanMax > 0 && o.leanMax < 1)) problems.push('omakase.leanMax must be in (0, 1)');
    if (!(Number.isFinite(o.reasonMin) && o.reasonMin > 0)) problems.push('omakase.reasonMin must be a positive number');
    if (!(Number.isSafeInteger(o.reasonAxes) && o.reasonAxes >= 1)) problems.push('omakase.reasonAxes must be an integer >= 1');
    if (!(Number.isFinite(o.distanceReason) && o.distanceReason > 1)) problems.push('omakase.distanceReason must be a number > 1');
    if (!(Number.isSafeInteger(o.becauseMax) && o.becauseMax >= 1)) problems.push('omakase.becauseMax must be an integer >= 1');
  }
  return problems;
}

// 名前の値を取り出す（試験や検査用）。なければ例外。
export function paramValue(values, dottedName) {
  let node = values;
  for (const part of dottedName.split('.')) {
    if (!node || typeof node !== 'object' || !(part in node)) throw new RangeError(`unknown param: ${dottedName}`);
    node = node[part];
  }
  return node;
}
