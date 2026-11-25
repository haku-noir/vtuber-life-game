// 夢の企画の話のおまかせ（OMAKASE D1、D3、D4）: 5つの企画の話（dream.<種類>.offer）が対象。
// 規則は調整値 omakase.offer（5つで共通）。今の夢がその企画の種類に当たれば、受ける選択肢の重みに omakase.dreamFactor を掛け、
// 理由の先頭に「夢に近い話」を置く。払えない規模は build が出さないので、pick は費用を見ない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISPOSITION_AXES, DISTANCES, score } from '../../src/core/omakase.js';
import { startRun } from '../../src/core/engine.js';
import { buildRegistry } from '../../src/core/registry.js';
import dream from '../../src/dream/index.js';
import { render } from '../../src/dream/text.js';
import { loadParamFiles, loadParams } from '../helpers/params.js';
import { stubPerson, stubSetup } from '../helpers/stubAreas.js';
import { quietLife } from './support.js';

const KINDS = ['live', 'song', 'anime', 'voice', 'game'];
const VALUES = loadParams().values;
const P = VALUES.dream;
const CORE = VALUES.core.omakase;
const CHOICES = buildRegistry([stubPerson, quietLife(), dream]).finalize().choices;

const flat = (v) => Object.fromEntries(DISPOSITION_AXES.map((a) => [a, v]));
const DISPOSITIONS = [flat(0), flat(1), flat(0.5), ...DISPOSITION_AXES.flatMap((a) => [{ ...flat(0.5), [a]: 0 }, { ...flat(0.5), [a]: 1 }])];
const withDream = (definitionId) => ({ areas: { dream: definitionId === null ? { currentId: null, dreams: [] } : { currentId: 'dm1', dreams: [{ id: 'dm1', status: 'ACTIVE', definitionId }] } } });
const pick = (kind, ids, { dreamId = null, disposition = flat(0.5), distance = 'balanced' } = {}) => CHOICES.get(`dream.${kind}.offer`).omakase.pick(
  { state: withDream(dreamId), params: P, omakase: { disposition, distance, score: (rule) => score(rule, { disposition, distance, params: CORE }) } },
  { args: {}, options: ids.map((id) => ({ id })) },
);
const optionOf = (res, id) => res.options.find((o) => o.id === id);
const IDS = { live: ['accept', 'smaller', 'decline'], song: ['accept', 'cheaper', 'decline'], anime: ['accept', 'decline'], voice: ['accept', 'decline'], game: ['accept', 'decline'] };

test('dream: 企画の話のおまかせは、どの気質と距離感でも、出せる選択肢のすべてに正の重みを持つ', () => {
  for (const kind of KINDS) {
    for (const disposition of DISPOSITIONS) {
      for (const distance of DISTANCES) {
        for (const dreamId of [null, 'D01', 'D09']) {
          const res = pick(kind, IDS[kind], { dreamId, disposition, distance });
          for (const o of res.options) assert.ok(Number.isFinite(o.weight) && o.weight > 0, `${kind} ${o.id} ${distance}`);
        }
      }
    }
  }
  assert.deepEqual(Object.keys(P.omakase.offer).sort(), ['accept', 'cheaper', 'decline', 'smaller']);
  assert.deepEqual(P.omakase.offer.smaller, P.omakase.offer.cheaper);
});

test('dream: 今の夢がその企画の種類に当たると、受ける選択肢だけ重みが倍率だけ増え、理由の先頭に「夢に近い話」が付く', () => {
  const F = P.omakase.dreamFactor;
  // 今の夢の種類と企画の種類の対応（offers.dreamKinds）: ステージは live、歌は song と anime、ゲームは game、登録者は無し。
  const cases = [['D01', ['live']], ['D05', ['anime']], ['D09', ['song', 'anime']], ['D13', ['game']], ['D06', []], [null, []]];
  for (const [dreamId, near] of cases) {
    for (const kind of KINDS) {
      const base = pick(kind, IDS[kind]);
      const res = pick(kind, IDS[kind], { dreamId });
      for (const id of IDS[kind]) {
        const o = optionOf(res, id);
        const b = optionOf(base, id);
        const boosted = near.includes(kind) && id !== 'decline';
        assert.equal(o.weight, boosted ? b.weight * F : b.weight, `${dreamId} ${kind} ${id}`);
        assert.equal(o.because[0]?.textKey === 'dream.omakase.near', boosted, `${dreamId} ${kind} ${id} reason`);
      }
    }
  }
  assert.equal(render('dream.omakase.near'), '夢に近い話');
  // 気質と距離感の傾向: 専業志向で新しいことを試したい人は受けやすく、趣味で慎重な人は断りやすい。
  const eager = pick('anime', IDS.anime, { disposition: { ...flat(0.5), curiosity: 1, expressiveness: 1, caution: 0 }, distance: 'career' });
  const careful = pick('anime', IDS.anime, { disposition: { ...flat(0.5), curiosity: 0, expressiveness: 0, caution: 1 }, distance: 'hobby' });
  assert.ok(optionOf(eager, 'accept').weight > optionOf(eager, 'decline').weight * 3);
  assert.ok(optionOf(careful, 'decline').weight > optionOf(careful, 'accept').weight * 3);
});

// 決まった登録者を書き、夢が求めた企画の時間を全部回す仮の活動（projects.test.js と同じ作り）。
function workActivity() {
  return {
    id: 'activity',
    version: 'work-1',
    register(reg) {
      reg.slice({ init: () => ({}), validate: () => [] });
      reg.processor({
        id: 'work',
        phase: 'period',
        order: 20,
        run: (ctx) => {
          const p = ctx.persona.current();
          if (p.channelId !== null && ctx.channel.get(p.channelId).closedDate === null) {
            const ch = ctx.channel.get(p.channelId);
            if (ch.subscribers < 5000) ctx.metrics.add(ch.id, 'newSubscribers', 5000 - ch.subscribers);
          }
          const d = ctx.period.projectDemand;
          const project = d && p.status === 'active' ? d.hours : 0;
          ctx.period.activityHours = { total: project, project };
        },
      });
    },
  };
}

// kind の提案だけを毎月起こす調整値（条件の月数・人数は0）。
function paramsFor(kind) {
  const files = loadParamFiles();
  const e = { ...files.dream.entries };
  for (const k of [...KINDS, 'guest', 'fangame']) {
    const v = { ...e[`offers.${k}`].value, chance: k === kind ? 1 : 0 };
    for (const f of ['minMonths', 'minSubscribers', 'minSongs', 'minSinging', 'minTalk', 'minCovers']) if (f in v) v[f] = 0;
    e[`offers.${k}`] = { ...e[`offers.${k}`], value: v };
  }
  const core = { ...files.core.entries, 'run.periodMonths': { ...files.core.entries['run.periodMonths'], value: 30 } };
  return { ...files, dream: { ...files.dream, entries: e }, core: { ...files.core, entries: core } };
}

test('dream: おまかせを入れた人生では、5つの企画の話は止まらずに決まり、記録に決めた人と理由の文が残り、夢に近い話にはその理由が付く', () => {
  const initial = { live: { definitionId: 'D01', role: 'solo', target: { performance: true } }, song: { definitionId: 'D09', target: { song: 'any_own_original' } } };
  const answered = new Set();
  for (const kind of KINDS) {
    const setup = stubSetup({ seed: 2, openingBalanceYen: 50000000 });
    setup.runSetup.dream = initial[kind] ?? null;
    setup.person.coreDisposition = flat(0.6);
    setup.runSetup.policy = { id: 'stub', distance: 'career', voiceTraining: false };
    const game = startRun({ params: paramsFor(kind), setup, areas: [stubPerson, workActivity(), quietLife(), dream], options: { strict: true } });
    game.act('core.omakase', { on: true });
    for (let i = 0; i < 20000 && (game.status === 'RUNNING' || game.status === 'CHOICE'); i += 1) {
      if (game.status === 'CHOICE') {
        assert.ok(!/^dream\.\w+\.offer$/.test(game.state.pending.choiceId), `${game.state.pending.choiceId} stopped`);
        game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
      } else game.advance();
    }
    const auto = game.state.events.filter((e) => e.choice && e.choice.choiceId === `dream.${kind}.offer`);
    assert.ok(auto.length >= 1, `${kind} offers came`);
    const rows = game.view('events', { limit: 5000 });
    for (const e of auto) {
      assert.equal(e.choice.by, 'omakase');
      answered.add(`${kind}:${e.choice.optionId}`);
      const row = rows.find((r) => r.id === e.id);
      assert.ok(row.because.length >= 1 && row.because.every((t) => typeof t === 'string' && t.length > 0 && !t.includes('undefined')));
      if (initial[kind] && e.choice.optionId !== 'decline') assert.equal(row.because[0], '夢に近い話');
    }
  }
  assert.ok([...answered].some((k) => k.endsWith(':decline')) && [...answered].some((k) => !k.endsWith(':decline')), [...answered].join(' '));
});
