// 年代の選択の記録の文（ERA D7、D15）: どの選択肢を答えても、記録の文と選んだ選択肢の文が事務所の名前を持ち、
// 「undefined」を含まない。断った答えと独立の答えの記録が事務所の名前を持たず「undefined」と出ていた不具合の直し。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../../src/core/calendar.js';
import { loadGame, startRun } from '../../src/core/engine.js';
import { seedsFromMaster } from '../../src/core/rng.js';
import { quickStartWith } from '../../src/core/setup.js';
import { AREAS } from '../../src/areas.js';
import era from '../../src/era/index.js';
import person from '../../src/person/index.js';
import { sizeAt } from '../../src/era/common.js';
import { loadParamFiles } from '../helpers/params.js';
import { channelActivity } from '../helpers/stubAreas.js';

const GAME_AREAS = [person, era, channelActivity];

function files(edit) {
  const f = loadParamFiles();
  if (edit) edit(f.era.entries);
  return f;
}

const setupFor = (seed, f) => quickStartWith({ params: f, seeds: seedsFromMaster(seed), areas: AREAS });

// 選択待ちがその選択になるまで進める（ほかの選択は最初の選択肢で答える）。
function untilChoice(setup, f, choiceId) {
  const game = startRun({ params: f, setup, areas: GAME_AREAS, options: { strict: true } });
  for (let i = 0; i < 6000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
    if (game.status === 'CHOICE') {
      if (game.state.pending.choiceId === choiceId) return game;
      game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    } else game.advance();
  }
  throw new Error(`${choiceId} did not come`);
}

function affiliatedSetup(seed, f, { size = 'small', contract = 'support', rights = 'return', dissolveAfterDays = null }) {
  const s = setupFor(seed, f);
  const start = s.person.startDate;
  const ag = s.world.agencies[0];
  ag.foundedDay = start - 400;
  ag.stages = [{ size, fromDay: start - 400 }];
  ag.dissolvedDay = dissolveAfterDays === null ? null : addMonths(start, Math.ceil(dissolveAfterDays / 30));
  ag.rights = rights;
  s.world.initial.affiliation = { agencyId: ag.id, contract };
  return s;
}

function independentWithSmall(f) {
  for (let seed = 1; seed < 400; seed += 1) {
    const s = setupFor(seed, f);
    if (!s.world.initial.affiliation && s.world.agencies.some((a) => sizeAt(a, s.person.startDate) === 'small')) return s;
  }
  throw new Error('no seed');
}

test('era: 年代の選択の記録の文は、どの選択肢を答えても事務所の名前を持ち、undefined を含まない（断った答えと独立の記録の直し）', () => {
  const offer = files((e) => { Object.assign(e['choices.offer'].value, { monthly: 1, minMonthsSinceDebut: 0, minReleases: 0 }); });
  const audition = files((e) => { Object.assign(e['choices.audition'].value, { monthly: 1, minMonthsSinceDebut: 0 }); });
  const independence = files((e) => { Object.assign(e['choices.independence'].value, { monthly: 1, minMonthsInAgency: 0 }); });
  const plain = loadParamFiles();
  const cases = [
    { choiceId: 'era.agency.offer', f: offer, setup: independentWithSmall(offer), options: ['join', 'keep'] },
    { choiceId: 'era.audition', f: audition, setup: setupFor(3, audition), options: ['apply', 'keep'] },
    { choiceId: 'era.independence', f: independence, setup: affiliatedSetup(7, independence, {}), options: ['stay', 'leave', 'leave_seek'] },
    { choiceId: 'era.independence', f: independence, setup: affiliatedSetup(7, independence, { size: 'large', contract: 'talent', rights: 'retained' }), options: ['stay', 'leave'] },
    { choiceId: 'era.agency.dissolve', f: plain, setup: affiliatedSetup(4, plain, { dissolveAfterDays: 90 }), options: ['continue', 'continue_seek', 'reborn'] },
    { choiceId: 'era.agency.dissolve', f: plain, setup: affiliatedSetup(4, plain, { size: 'mid', contract: 'talent', rights: 'retained', dissolveAfterDays: 90 }), options: ['prep_quick', 'prep_slow'] },
  ];
  for (const c of cases) {
    const game = untilChoice(c.setup, c.f, c.choiceId);
    const pending = game.state.pending;
    assert.deepEqual(pending.instance.options.map((o) => o.id), c.options);
    const agency = pending.instance.args.agency;
    assert.ok(typeof agency === 'string' && agency.length > 0);
    const saved = game.save();
    for (const optionId of c.options) {
      const r = loadGame({ params: c.f, text: saved, areas: GAME_AREAS, options: { strict: true } });
      assert.ok(r.ok, r.detail);
      r.game.choose(pending.decisionId, optionId);
      const e = r.game.state.events.find((x) => x.choice && x.choice.decisionId === pending.decisionId);
      assert.ok(e, `${c.choiceId} ${optionId} has a record`);
      assert.equal(e.args.agency, agency, `${c.choiceId} ${optionId}`);
      const row = r.game.view('events').find((x) => x.id === e.id);
      assert.ok(row.text.includes(agency) && !row.text.includes('undefined'), `${c.choiceId} ${optionId}: ${row.text}`);
      assert.ok(typeof row.optionText === 'string' && !row.optionText.includes('undefined'), `${c.choiceId} ${optionId}: ${row.optionText}`);
    }
  }
});
