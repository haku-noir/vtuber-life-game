// 名義ごとの表示用の「声」（CHARACTER D2）。差込口 voice の build の中身。
// 声は文に使う語だけを持つ値で、計算には使わない。最初の名義は開始設定の runSetup、後継の名義は名義の器の settings から作る。
// 中の人の普段の言い回し・基本気質・経歴・家族は入れない（34.7、AT110）。性別・年齢を表す語を作らない（34.5、AT107）。

import { CUSTOM } from './items.js';

const NONE = 'なし';
export const STYLES = Object.freeze(['polite', 'soft', 'casual']);
export const ENDINGS = Object.freeze(['polite', 'soft', 'casual', 'dayo', 'noja', 'desuwa', 'ssu', 'custom']);

function rowOf(list, id) {
  return list.find((r) => r.id === id) ?? null;
}

// 自由入力なら語、候補なら欄 field の値。
function wordOf(cp, name, list, field) {
  if (cp[name] === CUSTOM) return cp.custom[name];
  const row = rowOf(list, cp[name]);
  return row ? row[field] ?? null : null;
}

function noneToNull(text) {
  return text === null || text === undefined || text === NONE ? null : text;
}

// 自己紹介の肩書き: 種族の語＋「の」、地位の前置きの語（元○○なら「元」＋前の肩書き＋「の」）、職業の語。
// 人間（SP01）は種族を省き、前置きの語を持たない地位は肩書きに入れない。
export function titleOf(params, cp) {
  const v = params.v;
  const species = cp.species === 'SP01' ? null : wordOf(cp, 'species', v.species, 'word');
  const occupation = wordOf(cp, 'occupation', v.occupations, 'word');
  let status = '';
  if (cp.status === CUSTOM) status = `${cp.custom.status}の`;
  else {
    const row = rowOf(v.statuses, cp.status);
    if (row && row.requiresFormerTitle) {
      let former = null;
      if (cp.formerTitle === CUSTOM) former = cp.custom.formerTitle;
      else if (cp.formerTitle !== null) former = (rowOf(v.occupations, cp.formerTitle) ?? rowOf(v.statuses, cp.formerTitle)).word;
      status = former ? `元${former}の` : '';
    } else if (row && row.prefix) status = row.prefix;
  }
  return `${species ? `${species}の` : ''}${status}${occupation ?? ''}` || null;
}

// 視聴者からの呼び方: 地位の表、なければ職業の表（性別によらない語）。自由入力の地位・職業には付けない。
export function viewerCallOf(params, cp) {
  const find = (id) => (typeof id === 'string' && id !== CUSTOM ? params.v.viewerCall.find((r) => r.for.includes(id)) : undefined);
  const row = find(cp.status) ?? find(cp.occupation);
  return row ? row.value : null;
}

// 口癖 { kind, text }。「なし」と「です・ます」は null（です・ますは口調を丁寧にする）。
function catchphraseOf(params, cp) {
  if (cp.catchphrase === CUSTOM) return { kind: 'custom', text: cp.custom.catchphrase };
  const row = rowOf(params.v.catchphrase, cp.catchphrase);
  return row && row.kind ? { kind: row.kind, text: null } : null;
}

function styleOf(params, cp) {
  const preset = cp.catchphrase === CUSTOM ? null : rowOf(params.v.catchphrase, cp.catchphrase);
  if (preset && preset.style) return preset.style;
  const speech = rowOf(params.v.speech, cp.speech);
  return speech && STYLES.includes(speech.style) ? speech.style : 'soft';
}

function greetingOf(params, cp) {
  if (cp.greeting === CUSTOM) return { opening: cp.custom.greeting.opening, closing: cp.custom.greeting.closing };
  const row = rowOf(params.v.greeting, cp.greeting);
  return row ? { opening: row.value.opening, closing: row.value.closing } : { opening: null, closing: null };
}

// 声を作る。name は名義の名前、cp は名義のキャラ設定。
export function voiceFrom(params, name, cp) {
  const v = params.v;
  const fanName = noneToNull(cp.fanName === CUSTOM ? cp.custom.fanName : wordOf(cp, 'fanName', v.fanName, 'value'));
  let call = cp.call === CUSTOM ? cp.custom.call : wordOf(cp, 'call', [...v.call, v.callFanName], 'value');
  if (cp.call === v.callFanName.id) call = fanName;
  return {
    name,
    firstPerson: wordOf(cp, 'firstPerson', v.firstPerson, 'word'),
    call: noneToNull(call),
    fanName,
    mark: noneToNull(cp.mark === CUSTOM ? cp.custom.mark : wordOf(cp, 'mark', v.mark, 'value')),
    title: titleOf(params, cp),
    speciesId: cp.species,
    occupationId: cp.occupation,
    statusId: cp.status,
    viewerCall: viewerCallOf(params, cp),
    greeting: greetingOf(params, cp),
    style: styleOf(params, cp),
    catchphrase: catchphraseOf(params, cp),
  };
}

// 差込口 voice.build({ params, setup, persona })。persona は名義の器の、作ったときに決まる欄。
export function buildVoice({ params, setup, persona }) {
  const settings = persona.settings;
  const cp = settings && settings.characterProfile ? settings.characterProfile : setup.runSetup.characterProfile;
  return voiceFrom(params, persona.label, cp);
}
