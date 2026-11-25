// 生活の選択のおまかせ（OMAKASE D1、D3、D4）: 最初の仕事、資金不足、休むか、休止明け、育児休業からの復帰の5つが対象。
// 活動を終える（休止明けの end）と卒業を考える（復帰の consider_end）は重み0で、おまかせでは選ばない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISPOSITION_AXES, DISTANCES, score } from '../../src/core/omakase.js';
import { startRun } from '../../src/core/engine.js';
import { buildRegistry } from '../../src/core/registry.js';
import { keyedUniform, seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import { render } from '../../src/life/text.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';

const VALUES = loadParams().values;
const P = VALUES.life;
const CORE = VALUES.core.omakase;
const CHOICES = buildRegistry(AREAS).finalize().choices;
const TARGETS = {
  'life.job.first': ['salary', 'shift', 'parttime'],
  'life.money.shortfall': ['extra_work', 'less_activity', 'continue'],
  'life.rest.consider': ['rest', 'reduce', 'continue'],
  'life.rest.return': ['back', 'back_slow', 'extend', 'end'],
  'life.family.return': ['back', 'back_changed', 'extend', 'consider_end'],
};
const NEVER = { 'life.rest.return': 'end', 'life.family.return': 'consider_end' };

const flat = (v) => Object.fromEntries(DISPOSITION_AXES.map((a) => [a, v]));
const DISPOSITIONS = [flat(0), flat(1), flat(0.5), ...DISPOSITION_AXES.flatMap((a) => [{ ...flat(0.5), [a]: 0 }, { ...flat(0.5), [a]: 1 }])];
const lifeState = (hours) => ({ areas: { life: { recentWeeks: Array.from({ length: 12 }, () => ({ activityHours: hours })) } } });
const pick = (choiceId, { disposition = flat(0.5), distance = 'balanced', hours = 0 } = {}) => CHOICES.get(choiceId).omakase.pick(
  { state: lifeState(hours), params: P, omakase: { disposition, distance, score: (rule) => score(rule, { disposition, distance, params: CORE }) } },
  { args: {}, options: TARGETS[choiceId].map((id) => ({ id })) },
);
const keysOf = (res, id) => res.options.find((o) => o.id === id).because.map((b) => b.textKey);

test('life: 生活のおまかせの規則は、どの気質と距離感でも選択肢に正の重みを持ち、活動を終える・卒業を考えるは重み0にする', () => {
  for (const choiceId of Object.keys(TARGETS)) {
    for (const disposition of DISPOSITIONS) {
      for (const distance of DISTANCES) {
        const res = pick(choiceId, { disposition, distance });
        assert.deepEqual(res.options.map((o) => o.id), TARGETS[choiceId]);
        for (const o of res.options) {
          if (o.id === NEVER[choiceId]) assert.deepEqual([o.weight, o.because], [0, []], `${choiceId} ${o.id}`);
          else assert.ok(Number.isFinite(o.weight) && o.weight > 0, `${choiceId} ${o.id} ${distance}`);
        }
      }
    }
  }
  assert.deepEqual(P.omakase.restReturn.end, { base: 0 });
  assert.deepEqual(P.omakase.familyReturn.consider_end, { base: 0 });
  // 止まる生活の選択は omakase を持たない（OMAKASE D1）。
  for (const id of ['life.job.fulltime', 'life.love.confess', 'life.love.future', 'life.home.move', 'life.family.child_wish', 'life.rel.crisis', 'life.end.consider', 'life.heavy.comments', 'life.heavy.stalking', 'life.heavy.health']) {
    assert.ok(CHOICES.has(id), id);
    assert.equal(CHOICES.get(id).omakase, undefined, `${id} always stops`);
  }
});

test('life: 資金不足ではどの選択肢にも「生活費が足りない月が続いた」を先に置き、休むかでは活動の長い週が続くときだけ休む選択肢にその理由を置く', () => {
  const short = pick('life.money.shortfall');
  for (const o of short.options) assert.equal(o.because[0].textKey, 'life.omakase.shortfall');
  const c = P.choices.restConsider;
  const busy = pick('life.rest.consider', { hours: c.busyHours });
  assert.equal(keysOf(busy, 'rest')[0], 'life.omakase.busy');
  for (const id of ['reduce', 'continue']) assert.ok(!keysOf(busy, id).includes('life.omakase.busy'));
  const calm = pick('life.rest.consider', { hours: c.busyHours - 1 });
  assert.ok(!keysOf(calm, 'rest').includes('life.omakase.busy'));
  assert.equal(render('life.omakase.shortfall'), '生活費が足りない月が続いた');
  assert.equal(render('life.omakase.busy'), '活動の時間が長い週が続いている');
  // 傾向: 慎重で計画的な人は会社勤めに、専業志向で上を目指す人はアルバイトを続けて活動に時間を使う方に傾く。
  const careful = pick('life.job.first', { disposition: { ...flat(0.5), caution: 1, planning: 1 }, distance: 'hobby' });
  const eager = pick('life.job.first', { disposition: { ...flat(0.5), caution: 0, competitiveness: 1, expressiveness: 1 }, distance: 'career' });
  const w = (res, id) => res.options.find((o) => o.id === id).weight;
  assert.ok(w(careful, 'salary') > w(careful, 'parttime') * 3);
  assert.ok(w(eager, 'parttime') > w(eager, 'salary') * 3);
});

test('life: おまかせを入れた人生では、生活の5つの選択は止まらずに決まり、活動を終える・卒業を考えるを選ばず、記録に理由の文が残る', () => {
  const params = loadParamFiles();
  const decided = new Map();
  for (let seed = 1; seed <= 10; seed += 1) {
    const setup = quickStartWith({ params, seeds: seedsFromMaster(seed), areas: AREAS });
    const game = startRun({ params, setup, areas: AREAS, options: { strict: false } });
    game.act('core.omakase', { on: true });
    for (let i = 0; i < 200000 && game.status !== 'RESULT'; i += 1) {
      if (game.status === 'CHOICE') {
        const p = game.state.pending;
        assert.ok(!(p.choiceId in TARGETS), `${p.choiceId} stopped`);
        game.choose(p.decisionId, p.instance.options[Math.floor(keyedUniform(seed, 'answer', p.decisionId) * p.instance.options.length)].id);
      } else if (game.status === 'EPILOGUE') game.finishEpilogue();
      else game.advance();
    }
    const rows = game.view('events');
    for (const e of game.state.events.filter((x) => x.choice && x.choice.choiceId in TARGETS)) {
      assert.equal(e.choice.by, 'omakase');
      assert.notEqual(e.choice.optionId, NEVER[e.choice.choiceId]);
      const row = rows.find((r) => r.id === e.id);
      assert.ok(row.because.length >= 1 && row.because.every((t) => typeof t === 'string' && t.length > 0 && !t.includes('undefined')));
      // 休むかの選択は対話で支援の案内を出す。おまかせで決めても記録の行に案内の印が残る。
      if (e.choice.choiceId === 'life.rest.consider') assert.equal(row.supportCard, true);
      decided.set(e.choice.choiceId, (decided.get(e.choice.choiceId) ?? 0) + 1);
    }
  }
  assert.ok(decided.size >= 2, [...decided].join(' '));
});
