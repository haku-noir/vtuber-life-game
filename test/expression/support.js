// 公開表現の試験の補助: 見せたいキャラを選んだ開始設定と、実際の領域で人生を動かす関数。

import * as api from '../../src/api.js';
import { AREAS } from '../../src/areas.js';
import { startRun } from '../../src/core/engine.js';
import { answerKeyed } from '../helpers/game.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

export const PARAMS = loadParamFiles();
export const VALUES = loadParams().values;
export const XP = VALUES.expression;

// QS1 の開始設定に、見せたいキャラの主と副を選ぶ（style は 'PT03' か 'PT03+PT02'。省けば自然体）。
export function setupWith(master, style = null) {
  let setup = api.quickStart({ params: PARAMS, seeds: api.seedsFromMaster(master) });
  if (style) {
    const [a, b] = style.split('+');
    setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.primary', id: a });
    if (b) setup = api.pickSetupItem({ params: PARAMS, setup, key: 'v.personaStyle.secondary', id: b });
  }
  return setup;
}

export function startLife(setup, params = PARAMS) {
  return startRun({ params, setup, areas: AREAS, options: { strict: false } });
}

// 公開表現の調整値だけを変えた調整値のファイル一式（値は { 名前: 値 }）。
export function paramsWith(values) {
  const p = JSON.parse(JSON.stringify(PARAMS));
  for (const [name, value] of Object.entries(values)) p.expression.entries[name].value = value;
  return p;
}

// 結果まで進める。onChoice(game, pending) が true を返したら、その選択は onChoice の中で答えたことにする。
export function runLife(game, { answer = answerKeyed(7), onChoice = null, maxSteps = 20000 } = {}) {
  for (let i = 0; i < maxSteps && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (onChoice && onChoice(game, p)) continue;
      game.choose(p.decisionId, answer(p));
    } else game.advance();
  }
  if (game.status === 'EPILOGUE') game.finishEpilogue();
  return game;
}

export const xOf = (game) => game.state.areas.expression;
export const records = (game, prefix = 'expression.') => game.state.events.filter((e) => e.textKey.startsWith(prefix));

// 数の比べ方（AT74、AT85）: 能力、週の記録の数、台帳、資格と気質、名義の状態、活動・生活・年代・夢の領域の状態。
// 記録の id は番号を比べない（表現の記録の数でずれる）。
export function numbersOf(game) {
  const s = JSON.parse(JSON.stringify(game.state).replace(/"ev\d+"/g, '"ev"'));
  return {
    skills: s.skills,
    weeks: s.weeks.map(({ eventIds, ...w }) => w),
    ledger: s.ledger,
    channels: s.channels,
    releases: s.releases,
    personas: s.personas.map((p) => ({ id: p.id, status: p.status, liveMode: p.liveMode, format: p.format, history: p.history })),
    qualifications: s.setup.person.career.qualifications,
    disposition: s.setup.person.coreDisposition,
    dispositionHash: s.setup.person.coreDispositionHash,
    naturalSpeech: s.setup.person.naturalSpeech,
    activity: s.areas.activity,
    life: s.areas.life,
    era: s.areas.era,
    dream: s.areas.dream,
  };
}

// 私生活・中の人の推測を指す語（ACTIVITY D7 の一覧に、前世・中の人・性別と年齢の推測の語を足す。EXPRESSION D9）と、
// 見せたいキャラの語を病名・障害・技能・性的な言及にしない語（30.4、AT84）、演出を本性と断定する語（31.5、AT83）。
export const BANNED = Object.freeze([
  '交際', '恋人', '彼氏', '彼女', '結婚', '婚約', '夫', '妻', '子供', '子ども', '出産', '妊娠', '育児', '別れ', '離婚', '破局',
  '住所', '住まい', '自宅', '実家', '上京', '引越', '引っ越', '地元', '東京', '勤務', '会社', '職場', '本名', '素顔',
  '前世', '中の人', '中身', '男性', '女性', '男の子', '女の子', '年齢', '歳',
  '病', '診断', '障害', '依存', '自傷', '性的', '知能', '頭が悪', '天才', '本当は', '本性', '正体',
]);
