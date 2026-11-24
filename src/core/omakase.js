// 重大な選択のおまかせ（OMAKASE.md）。核の操作 core.omakase、選択肢の重みと理由の行を作る score、引き。
// 選択を登録した領域が omakase.pick で選択肢ごとの重みと理由を返し、核がキー core|omakase|<decisionId> の
// 一様乱数で1つを選ぶ（OMAKASE D3）。score は領域が import してよい純粋な関数（EXPRESSION D10）。

import { keyedUniform, pickWeighted } from './rng.js';

// 基本気質の8軸（PERSON D6）。理由の行の並びが同じ寄与のときの順にも使う。
export const DISPOSITION_AXES = Object.freeze([
  'sociability', 'caution', 'planning', 'expressiveness', 'competitiveness', 'curiosity', 'careOrientation', 'feedbackSensitivity',
]);
// 活動との距離感（runSetup.policy.distance。PERSON の表）。
export const DISTANCES = Object.freeze(['hobby', 'balanced', 'career']);

export const OMAKASE_OPERATION_ID = 'core.omakase';
export const DECIDERS = Object.freeze(['player', 'omakase']);

// 理由の文（核の文。決めつけず、よい・悪いを言わない。OMAKASE D3）。
const AXIS_TEXTS = Object.freeze({
  sociability: { high: '人と関わるのが好き', low: 'ひとりで進めるのが好き' },
  caution: { high: '慎重なほう', low: '思い切りがいい' },
  planning: { high: '計画を立てて進めたい', low: 'その場で決めるほう' },
  expressiveness: { high: '表に出して伝えたい', low: '控えめに伝えるほう' },
  competitiveness: { high: '上を目指したい', low: '自分のペースを大事にしたい' },
  curiosity: { high: '新しいことを試したい', low: '慣れたやり方が好き' },
  careOrientation: { high: 'まわりの人を大事にしたい', low: '自分の時間を大事にしたい' },
  feedbackSensitivity: { high: '反応を気にしやすい', low: '反応をあまり気にしない' },
});
const DISTANCE_TEXTS = Object.freeze({ hobby: '活動は趣味の距離感', balanced: '本業と両立する方針', career: '将来は専業を目指す方針' });

export const OMAKASE_TEXTS = Object.freeze({
  'core.omakase.axis': (a) => (AXIS_TEXTS[a.axis] && AXIS_TEXTS[a.axis][a.side]) || '',
  'core.omakase.distance': (a) => DISTANCE_TEXTS[a.distance] ?? '',
  'core.omakase.plain': () => '気質と方針からは決め手がなく、成り行きで選んだ',
  'core.omakase.note.outside': () => 'この選択は、おまかせでも自分で決めます',
  'core.omakase.note.before': () => 'おまかせを入れる前に来た選択です',
  'core.omakase.note.undecided': () => 'おまかせでは決めきれない選択です',
});

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

// 選択肢1つの重みと理由の行（OMAKASE D3）。rule = { base, lean: { 軸: 強さ }, distance: { 距離感: 倍率 } }。
// 重み = base × Π(1 + s × (2d − 1)) × distance[今の距離感]。範囲の外の値は例外（領域の試験で調整値を確かめる）。
export function score(rule, { disposition, distance, params }) {
  if (!isObj(rule)) throw new TypeError('omakase rule must be an object');
  if (!isObj(params)) throw new TypeError('score needs the core omakase params');
  const { base } = rule;
  if (!(Number.isFinite(base) && base > 0)) throw new RangeError(`omakase rule base must be a positive number: ${base}`);
  const lean = rule.lean ?? {};
  if (!isObj(lean)) throw new TypeError('omakase rule lean must be an object');
  const dist = rule.distance ?? {};
  if (!isObj(dist)) throw new TypeError('omakase rule distance must be an object');
  let weight = base;
  const parts = [];
  for (const [axis, s] of Object.entries(lean)) {
    const index = DISPOSITION_AXES.indexOf(axis);
    if (index < 0) throw new RangeError(`unknown disposition axis: ${axis}`);
    if (!(Number.isFinite(s) && Math.abs(s) <= params.leanMax)) throw new RangeError(`lean of ${axis} must be within ±${params.leanMax}: ${s}`);
    const d = isObj(disposition) ? disposition[axis] : undefined;
    if (!(Number.isFinite(d) && d >= 0 && d <= 1)) throw new RangeError(`disposition ${axis} must be in [0, 1]`);
    const c = s * (2 * d - 1);
    weight *= 1 + c;
    if (c >= params.reasonMin) parts.push({ axis, index, c, side: d >= 0.5 ? 'high' : 'low' });
  }
  for (const [key, m] of Object.entries(dist)) {
    if (!DISTANCES.includes(key)) throw new RangeError(`unknown distance: ${key}`);
    if (!(Number.isFinite(m) && m > 0)) throw new RangeError(`distance factor of ${key} must be a positive number`);
  }
  const factor = Object.hasOwn(dist, distance) ? dist[distance] : 1;
  weight *= factor;
  parts.sort((x, y) => (y.c - x.c) || (x.index - y.index));
  const because = parts.slice(0, params.reasonAxes).map((x) => ({ textKey: 'core.omakase.axis', args: { axis: x.axis, side: x.side } }));
  if (factor >= params.distanceReason) because.push({ textKey: 'core.omakase.distance', args: { distance } });
  return { weight, because };
}

// pick の返り値を検査し、選択待ちの選択肢の並びで重みを並べて1つを引く。重みの合計が0なら null（止める）。
export function drawOption({ seed, decisionId, instance, picked, area, params }) {
  if (!isObj(picked) || !Array.isArray(picked.options)) throw new TypeError('omakase.pick must return { options: [...] }');
  const known = new Map(instance.options.map((o, i) => [o.id, i]));
  const weights = instance.options.map(() => 0);
  const reasons = instance.options.map(() => []);
  const seen = new Set();
  for (const o of picked.options) {
    if (!isObj(o) || !known.has(o.id)) throw new RangeError(`omakase.pick returned an unknown option: ${o && o.id}`);
    if (seen.has(o.id)) throw new RangeError(`omakase.pick returned option ${o.id} twice`);
    seen.add(o.id);
    if (!(Number.isFinite(o.weight) && o.weight >= 0)) throw new RangeError(`omakase weight of ${o.id} must be a non-negative number`);
    const because = o.because ?? [];
    if (!Array.isArray(because)) throw new TypeError(`omakase because of ${o.id} must be a list`);
    for (const b of because) {
      if (!isObj(b) || typeof b.textKey !== 'string' || !(b.textKey.startsWith('core.omakase.') || b.textKey.startsWith(`${area}.`))) {
        throw new TypeError(`omakase reason of ${o.id} needs a textKey of core.omakase. or ${area}.`);
      }
      if (b.args !== undefined && !isObj(b.args)) throw new TypeError(`omakase reason args of ${o.id} must be an object`);
    }
    const i = known.get(o.id);
    weights[i] = o.weight;
    reasons[i] = because.slice(0, params.becauseMax).map((b) => ({ textKey: b.textKey, args: JSON.parse(JSON.stringify(b.args ?? {})) }));
  }
  let total = 0;
  for (const w of weights) total += w;
  if (!(total > 0)) return null;
  const index = pickWeighted(keyedUniform(seed, 'core', 'omakase', decisionId), weights);
  const because = reasons[index].length > 0 ? reasons[index] : [{ textKey: 'core.omakase.plain', args: {} }];
  return { optionId: instance.options[index].id, because };
}

// 核が持つ利用者の操作（OMAKASE D2）。入り切りは操作の列に残り、やり直しで同じ時点に再生される。
export const OMAKASE_OPERATION = Object.freeze({
  area: 'core',
  id: OMAKASE_OPERATION_ID,
  states: Object.freeze(['RUNNING', 'CHOICE']),
  check(view, args) {
    if (!isObj(args) || Object.keys(args).length !== 1 || typeof args.on !== 'boolean') return 'BAD_ARGS';
    if (view.state.omakase.on === args.on) return 'NO_CHANGE';
    return null;
  },
  apply(ctx, args) {
    ctx.state.omakase.on = args.on;
    ctx.state.omakase.since = args.on ? ctx.date : null;
  },
});

// 操作の列の入り切り（step の順）。
export function omakaseToggles(opLog) {
  return opLog.filter((op) => op.op === 'act' && op.id === OMAKASE_OPERATION_ID).map((op) => ({ step: op.step, date: op.date, on: isObj(op.args) ? op.args.on : undefined }));
}

// その step の回答をしたときにおまかせが入っていたか: step がその回答の step より小さい最後の入り切りが「入」。
// （入り切りは進行の前に呼ばれ、その後の進行で step が1増えてから回答する。OMAKASE D7）
export function omakaseOnAt(toggles, step) {
  let on = false;
  for (const t of toggles) if (t.step < step) on = t.on === true;
  return on;
}
