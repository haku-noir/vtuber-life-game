// 年代の選択のおまかせ（OMAKASE D1、D3、D4）: 小さな事務所からの声（era.agency.offer）だけが対象。
// 規則は調整値 omakase.agencyOffer。オーディション・独立・解散の後の選択は止まる（名義が替わり得るため）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISPOSITION_AXES, DISTANCES, score } from '../../src/core/omakase.js';
import { startRun } from '../../src/core/engine.js';
import { buildRegistry } from '../../src/core/registry.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import era from '../../src/era/index.js';
import person from '../../src/person/index.js';
import { sizeAt } from '../../src/era/common.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { channelActivity } from '../helpers/stubAreas.js';

const VALUES = loadParams().values;
const P = VALUES.era;
const CORE = VALUES.core.omakase;
const GAME_AREAS = [person, era, channelActivity];
const CHOICES = buildRegistry(GAME_AREAS).finalize().choices;
const OFFER = 'era.agency.offer';

const flat = (v) => Object.fromEntries(DISPOSITION_AXES.map((a) => [a, v]));
const DISPOSITIONS = [flat(0), flat(1), flat(0.5), ...DISPOSITION_AXES.flatMap((a) => [{ ...flat(0.5), [a]: 0 }, { ...flat(0.5), [a]: 1 }])];
const pick = (disposition, distance) => CHOICES.get(OFFER).omakase.pick(
  { params: P, omakase: { disposition, distance, score: (rule) => score(rule, { disposition, distance, params: CORE }) } },
  { args: {}, options: [{ id: 'join' }, { id: 'keep' }] },
);
const weightOf = (res, id) => res.options.find((o) => o.id === id).weight;

test('era: 事務所からの声のおまかせは、どの気質と距離感でも所属する・続けるの両方に正の重みを持ち、ほかの年代の選択は対象にしない', () => {
  for (const disposition of DISPOSITIONS) {
    for (const distance of DISTANCES) {
      const res = pick(disposition, distance);
      assert.deepEqual(res.options.map((o) => o.id), ['join', 'keep']);
      for (const o of res.options) assert.ok(Number.isFinite(o.weight) && o.weight > 0, `${o.id} ${distance}`);
    }
  }
  assert.deepEqual(Object.keys(P.omakase.agencyOffer).sort(), ['join', 'keep']);
  for (const id of ['era.audition', 'era.independence', 'era.agency.dissolve']) assert.equal(CHOICES.get(id).omakase, undefined, `${id} always stops`);
  // 傾向: 専業志向で上を目指し人と関わるのが好きな人は所属に、趣味で慎重な人は今のままに傾く。理由は気質と距離感の行。
  const eager = pick({ ...flat(0.5), competitiveness: 1, sociability: 1, caution: 0 }, 'career');
  const careful = pick({ ...flat(0.5), competitiveness: 0, sociability: 0, caution: 1 }, 'hobby');
  assert.ok(weightOf(eager, 'join') > weightOf(eager, 'keep') * 3);
  assert.ok(weightOf(careful, 'keep') > weightOf(careful, 'join') * 3);
  assert.deepEqual(eager.options[0].because.map((b) => b.textKey), ['core.omakase.axis', 'core.omakase.axis', 'core.omakase.distance']);
  assert.ok(careful.options[1].because.every((b) => b.textKey.startsWith('core.omakase.')));
});

test('era: おまかせを入れた人生では、小さな事務所からの声で止まらずに決まり、記録に決めた人と理由の文が残り、所属するなら支援の契約になる', () => {
  const f = loadParamFiles();
  Object.assign(f.era.entries['choices.offer'].value, { monthly: 1, minMonthsSinceDebut: 0, minReleases: 0 });
  const seen = new Map();
  for (let seed = 1; seed < 400 && seen.size < 6; seed += 1) {
    const s = quickStartWith({ params: f, seeds: seedsFromMaster(seed), areas: AREAS });
    if (!s.world.initial.affiliation && s.world.agencies.some((a) => sizeAt(a, s.person.startDate) === 'small')) seen.set(seed, s);
  }
  const options = new Set();
  for (const s of seen.values()) {
    const game = startRun({ params: f, setup: s, areas: GAME_AREAS, options: { strict: true } });
    game.act('core.omakase', { on: true });
    let decided = null;
    for (let i = 0; i < 3000 && !decided && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
      if (game.status === 'CHOICE') {
        assert.notEqual(game.state.pending.choiceId, OFFER, 'the offer does not stop while omakase is on');
        game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
      } else game.advance();
      decided = game.state.events.find((e) => e.choice && e.choice.choiceId === OFFER) ?? null;
    }
    assert.ok(decided, 'an offer came');
    assert.equal(decided.choice.by, 'omakase');
    const row = game.view('events').find((r) => r.id === decided.id);
    assert.equal(row.decidedBy, 'omakase');
    assert.ok(row.because.length >= 1 && row.because.every((t) => typeof t === 'string' && t.length > 0));
    // どちらの答えでも記録の文は事務所の名前を持つ。
    assert.equal(row.text, `${decided.args.agency}から所属の声がかかった`);
    assert.ok(typeof decided.args.agency === 'string' && decided.args.agency.length > 0);
    options.add(decided.choice.optionId);
    if (decided.choice.optionId === 'join') assert.equal(game.state.areas.era.careers.pn1.contract, 'support');
    else assert.equal(game.state.areas.era.careers.pn1.agencyId, null);
  }
  assert.ok(seen.size >= 4, `${seen.size} lives`);
  assert.deepEqual([...options].sort(), ['join', 'keep'], 'both options occur across the lives');
});
