// 重い出来事（EV86〜EV88。LIFE D15、CONTENT D7、仕様12.9）: AT116（具体的な描写なしに対処の選択と支援の案内を示し、
// 応援・反応を強制しない。実在の人物に結び付かず、自傷・自死の場面を作らない）、AT135（定義があり、同じ条件・重みで起こり、
// 表示・発生を変える設定がない）、対処の効果。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../../src/core/calendar.js';
import { HEAVY_CHOICES, HEAVY_EVENTS, HEAVY_IDS } from '../../src/life/heavy.js';
import { SUPPORT_CARD, render } from '../../src/life/text.js';
import { loadParams, readJson } from '../helpers/params.js';
import { advanceToChoice, familyHousehold, lifeGame, lifeSetup, paramsWith } from './fixtures.js';

const ALWAYS = {
  'heavy.comments': { monthly: 1, minSubscribers: 0 },
  'heavy.stalking': { monthly: 1 },
  'heavy.health': { monthly: 1 },
};
const only = (kind) => paramsWith(Object.fromEntries(Object.entries(ALWAYS).map(([k, v]) => [k, k === `heavy.${kind}` ? v : { monthly: 0 }])));
const SPEC_OPTIONS = { comments: ['hide', 'report', 'rest', 'consult'], stalking: ['consult', 'safety', 'pause'], health: ['rest', 'reduce'] };

// 選択の題・状況・選択肢・分かっていること・記録の文を全部作る。
function allTexts(kind, pending) {
  const key = `life.c.heavy.${kind}`;
  const inst = pending.instance;
  const out = [render(inst.textKey, inst.args), render(inst.situation.textKey, inst.situation.args)];
  for (const f of inst.facts) out.push(render(f.textKey, f.args));
  for (const o of inst.options) {
    out.push(render(o.textKey, o.args), render(`${key}.done`, { optionId: o.id }));
    for (const f of o.facts) out.push(render(f.textKey, f.args));
  }
  return out;
}

const NOT_ALLOWED = [
  '自傷', '自殺', '自死', '死', '命', '血', '病名', '警察', '事件', '犯人', '住所', '駅', '電話', 'http', 'www', '@',
  '正解', '不正解', 'おすすめ', '推奨', 'べき', 'がんばれ', '頑張', '応援して', '負けない', '強い', '弱い', '失敗', '甘え',
];

test('AT116: 重い出来事は場面を描かずに対処の選択と支援の案内を示し、評価・応援の強制・実在の結び付き・自傷の場面の言葉がない', () => {
  for (const kind of Object.keys(HEAVY_IDS)) {
    const game = lifeGame({ setup: lifeSetup({ seed: 3 }), params: only(kind) });
    const p = advanceToChoice(game, HEAVY_IDS[kind]);
    assert.ok(p, `${kind} comes`);
    assert.deepEqual(p.instance.options.map((o) => o.id), SPEC_OPTIONS[kind], `${kind}: the coping options of P-11`);
    assert.equal(p.instance.supportCard, true);
    const view = game.view('pending');
    assert.equal(view.supportCard, true);
    assert.deepEqual(game.view('life.supportCard'), { title: SUPPORT_CARD.title, body: SUPPORT_CARD.body });
    assert.ok(view.facts.includes(render('life.fact.heavyNoEffect', {})));
    const texts = allTexts(kind, p);
    for (const t of texts) {
      assert.equal(typeof t, 'string', `${kind} renders`);
      assert.ok(t.length <= 60, `${kind}: short text: ${t}`);
      for (const w of NOT_ALLOWED) assert.ok(!t.includes(w), `${kind}: "${w}" in ${t}`);
      assert.ok(!/[「」『』]/.test(t), `${kind}: no quoted words or comments: ${t}`);
      assert.ok(!/[0-9０-９]{3,}/.test(t), `${kind}: no numbers like phone numbers: ${t}`);
    }
  }
  // 支援の案内は一般的な案内だけ（実在の団体名・電話番号・URLを書かない）。
  const card = `${SUPPORT_CARD.title}${SUPPORT_CARD.body}`;
  assert.ok(!/[0-9０-９]/.test(card) && !card.includes('http') && !/協会|財団|センター|省|庁|株式会社/.test(card), card);
});

test('AT135: EV86〜EV88 は定義にあり、条件を満たせば人物によらず同じ確率で起こり、減らす・除く設定がない', () => {
  assert.deepEqual(HEAVY_EVENTS.map((d) => d.id).sort(), Object.values(HEAVY_IDS).sort());
  for (const def of HEAVY_EVENTS) {
    assert.deepEqual([def.category, def.trigger, def.visibility, def.choice], ['major', 'monthly', 'private', def.id]);
  }
  assert.deepEqual(HEAVY_CHOICES.map((c) => c.id).sort(), Object.values(HEAVY_IDS).sort());
  // 重みは調整値の月の確率（P-18）だけで決まり、人物の気質・世帯・仕事で変わらない。
  const values = loadParams().values.life;
  const params = paramsWith({});
  const expected = { 'life.heavy.comments': 0.015, 'life.heavy.stalking': 0.005, 'life.heavy.health': 0.015 };
  for (const setup of [lifeSetup({ seed: 1, sociability: 0 }), lifeSetup({ seed: 2, sociability: 1, profile: 'shift', household: familyHousehold([30]) })]) {
    const game = lifeGame({ setup, params });
    game.advance();
    for (const def of HEAVY_EVENTS) assert.equal(def.weight({ params: values, state: game.state, date: game.state.run.date }), expected[def.id], def.id);
  }
  // 表示・発生を変える設定がない（画面の設定と調整値に、重い出来事を止める・減らす名前がない）。
  const ui = readJson('params/ui.json');
  assert.ok(!Object.keys(ui.entries).some((k) => /heavy|harsh|trigger|sensitive/i.test(k)), 'no UI setting for heavy events');
  for (const k of Object.keys(params.life.entries).filter((x) => x.startsWith('heavy.'))) {
    const v = params.life.entries[k].value;
    assert.ok(!(v && typeof v === 'object' && ('enabled' in v || 'off' in v || 'skip' in v)), `${k} has no switch`);
  }
  // 条件を満たせばどの人生でも起こる（確率1の試験の値で、3つの人生のそれぞれに3種類とも出る）。
  for (const seed of [1, 5, 9]) {
    const game = lifeGame({ setup: lifeSetup({ seed }), params: paramsWith(ALWAYS) });
    const seen = new Set();
    for (let i = 0; i < 3000 && seen.size < 3; i += 1) {
      if (game.status === 'CHOICE') {
        const p = game.state.pending;
        if (p.choiceId.startsWith('life.heavy.')) seen.add(p.choiceId);
        game.choose(p.decisionId, p.instance.options[0].id);
      } else if (game.status === 'RUNNING') game.advance();
      else break;
    }
    assert.equal(seen.size, 3, `seed ${seed}: ${[...seen].join(', ')}`);
  }
});

test('life: 重い出来事の対処の効果は時間と休止だけで、登録者は変わらず、記録は非公開', () => {
  // EV86 休む: 1か月の健康休養（ペースの調整）。
  let game = lifeGame({ setup: lifeSetup({ seed: 4 }), params: only('comments') });
  let p = advanceToChoice(game, HEAVY_IDS.comments);
  const subs = game.state.channels.map((c) => c.subscribers);
  game.choose(p.decisionId, 'rest');
  let life = game.state.areas.life;
  const leave = life.modifiers.find((m) => m.kind === 'pace' && m.fromDay === p.date);
  assert.ok(leave, 'a pace modifier');
  assert.deepEqual([leave.factor, leave.untilDay], [0.2, addMonths(p.date, 1)]);
  assert.deepEqual(game.state.channels.map((c) => c.subscribers), subs, 'no subscriber change');
  const rec = game.state.events.filter((e) => e.defId === HEAVY_IDS.comments || (e.choice && e.choice.choiceId === HEAVY_IDS.comments));
  assert.ok(rec.length > 0 && rec.every((e) => e.visibility === 'private'), 'private records');

  // EV86 非表示・報告・相談は記録だけ。
  for (const optionId of ['hide', 'report', 'consult']) {
    game = lifeGame({ setup: lifeSetup({ seed: 4 }), params: only('comments') });
    p = advanceToChoice(game, HEAVY_IDS.comments);
    const before = JSON.stringify({ m: game.state.areas.life.modifiers, h: game.state.areas.life.hiatus });
    game.choose(p.decisionId, optionId);
    assert.equal(JSON.stringify({ m: game.state.areas.life.modifiers, h: game.state.areas.life.hiatus }), before, optionId);
  }

  // EV87 休止: 休養の休止に入り、3か月後に休止明けの選択。休止中は「休止する」を出さない。
  game = lifeGame({ setup: lifeSetup({ seed: 6 }), params: only('stalking') });
  p = advanceToChoice(game, HEAVY_IDS.stalking);
  game.choose(p.decisionId, 'pause');
  life = game.state.areas.life;
  assert.deepEqual([life.hiatus.kind, life.hiatus.returnDay], ['rest', addMonths(p.date, 3)]);
  assert.equal(game.state.personas[0].status, 'hiatus');
  assert.ok(game.state.schedule.some((s) => s.kind === 'choice' && s.defId === 'life.rest.return' && s.date === addMonths(p.date, 3)));
  const again = advanceToChoice(game, HEAVY_IDS.stalking, { answer: (x) => (x.choiceId === 'life.rest.return' ? 'extend' : x.instance.options[0].id) });
  if (again && game.state.personas[0].status === 'hiatus') {
    assert.ok(!again.instance.options.some((o) => o.id === 'pause'), 'no pause while on hiatus');
  }

  // EV88 予定を減らす: 2か月、倍率0.6。
  game = lifeGame({ setup: lifeSetup({ seed: 7 }), params: only('health') });
  p = advanceToChoice(game, HEAVY_IDS.health);
  game.choose(p.decisionId, 'reduce');
  const reduce = game.state.areas.life.modifiers.find((m) => m.kind === 'pace' && m.fromDay === p.date);
  assert.deepEqual([reduce.factor, reduce.untilDay], [0.6, addMonths(p.date, 2)]);
});

test('life: 重い出来事は再発間隔の間は同じ種類が出ない（EV86 12か月、EV87 24か月、EV88 6か月）', () => {
  const months = { comments: 12, stalking: 24, health: 6 };
  for (const kind of Object.keys(months)) {
    const game = lifeGame({ setup: lifeSetup({ seed: 2 }), params: only(kind) });
    const days = [];
    for (let i = 0; i < 6000 && days.length < 3; i += 1) {
      if (game.status === 'CHOICE') {
        const p = game.state.pending;
        if (p.choiceId === HEAVY_IDS[kind]) days.push(p.date);
        const safe = p.instance.options.find((o) => !['pause', 'rest'].includes(o.id)) ?? p.instance.options[0];
        game.choose(p.decisionId, safe.id);
      } else if (game.status === 'RUNNING') game.advance();
      else break;
    }
    assert.ok(days.length >= 2, `${kind}: ${days.length}`);
    for (let k = 1; k < days.length; k += 1) assert.ok(days[k] >= addMonths(days[k - 1], months[kind]), `${kind}: ${days[k - 1]} -> ${days[k]}`);
  }
});
