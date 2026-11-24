// 生活の出来事（LIFE D5、D6）: 登録者の増減を伴わない出来事が残ること（AT10）、情報の境界、文面の決まり。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANNED_WORDS, TEXT_KEYS, render } from '../../src/life/text.js';
import { CHOICES } from '../../src/life/choices.js';
import { moveChoice } from '../../src/life/move.js';
import { restConsider, restReturn } from '../../src/life/rest.js';
import { EVENT_DEFS } from '../../src/life/events.js';
import { advanceMonths, familyHousehold, lifeGame, lifeSetup } from './fixtures.js';

const PUBLIC_LIFE = ['life.hiatus.start', 'life.hiatus.end', 'life.end.final'];

test('AT10: 登録者増減を伴わない本業・友人・交際などの出来事が残る', () => {
  const dating = { status: 'dating', singleParent: false, partner: { id: 'np1', cohabiting: false, incomeBand: null, careShare: null, goodness: 70 }, children: [], birthRole: 'partner' };
  const game = lifeGame({ setup: lifeSetup({ seed: 4, sociability: 1, household: dating }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.5 });
  advanceMonths(game, 120);
  const records = game.state.events.filter((e) => e.track === 'life');
  const kinds = new Set(records.map((e) => (e.defId ?? e.textKey).split('.').slice(0, 2).join('.')));
  for (const k of ['life.job', 'life.friend', 'life.love', 'life.home']) assert.ok(kinds.has(k), `${k} in ${[...kinds].join(',')}`);
  // 生活の出来事は登録者・再生を変えない（この試験の活動は何も公開しない）。
  assert.ok(game.state.weeks.every((w) => w.newSubscribers === 0 && w.unsubscribers === 0 && w.videoViews === 0));
  assert.equal(game.state.channels[0].subscribers, 0);
  // 出来事には日付と週があり、文は日本語で作られる。
  const view = game.view('events', { track: 'life', limit: 20 });
  assert.ok(view.length > 0);
  for (const e of view) {
    assert.ok(/[぀-ヿ一-鿿]/.test(e.text), e.text);
    assert.notEqual(e.text, e.defId);
  }
});

test('life: 生活の記録は既定で非公開で、公開は休止と活動の終わりの告知だけ（LIFE D5、10.3、31.5）', () => {
  const game = lifeGame({ setup: lifeSetup({ seed: 9, household: familyHousehold([40]) }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.6 });
  // 重大選択（重い出来事を含む）には最初の選択肢で答えながら96か月進める。
  const target = game.state.run.startDate + 96 * 30;
  for (let i = 0; i < 5000 && (game.status === 'RUNNING' || game.status === 'CHOICE') && game.state.run.date < target; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else game.advance();
  }
  const life = game.state.events.filter((e) => e.area === 'life');
  assert.ok(life.length > 20);
  for (const e of life) {
    if (PUBLIC_LIFE.includes(e.textKey)) assert.equal(e.visibility, 'public');
    else assert.equal(e.visibility, 'private', `${e.textKey}`);
  }
  for (const def of EVENT_DEFS) assert.equal(def.visibility, 'private', def.id);
});

test('life: 出来事の文は名前・地名・性別を決め付ける語・評価の言葉を使わない（LIFE D5、12.4、37.1）', () => {
  const optionIds = ['keep', 'reduce', 'quit', 'extra_work', 'less_activity', 'continue', 'start', 'friends', 'marry', 'live_together', 'as_is',
    'move', 'move_family', 'move_alone', 'commute', 'stay', 'rest', 'back', 'back_slow', 'end', 'leave', 'not_now', 'keep_going', 'later',
    'back_changed', 'extend', 'talk', 'time_apart', 'accept', 'consult', 'think', 'consider_end', 'reborn', 'hide', 'report', 'safety', 'pause'];
  const variants = [];
  for (const optionId of optionIds) {
    for (const who of ['old', 'work', 'hobby', 'met']) {
      for (const [outcome, isPartner] of [['continue', true], ['distance', false], ['end', true]]) {
        variants.push({
          optionId, who, outcome, isPartner, wasMarried: isPartner, kind: isPartner ? 'partner' : 'friend', role: isPartner ? 'partner' : 'own', short: !isPartner,
          weeks: 4, months: 3, yen: 120000, shortYen: 30000, hours: 8, hoursPerWeek: 40, incomeYen: 230000, from: 0.6, to: 0.8,
          profile: 'parttime', region: 'regional_city', band: 'mid', up: true, variant: 1, withPartner: true, kids: 1, count: 2, onHiatus: true,
          ym: '2030-04', reason: 'family', motivation: 'hobby', axis: 'singing', year: 2025, status: 'hiatus', hiatusKind: 'rest', observer: true,
          apart: false, row: 'job', cause: 'move', partner: true, married: true, dating: false, friend: 'old', origin: 'old', state: 'normal',
        });
      }
    }
  }
  const all = [];
  for (const key of TEXT_KEYS) {
    const outs = variants.map((a) => render(key, a)).filter((t) => typeof t === 'string');
    assert.ok(outs.length > 0, `${key} renders`);
    all.push(...outs);
  }
  for (const t of all) {
    for (const w of BANNED_WORDS) assert.ok(!t.includes(w), `"${w}" in ${t}`);
    assert.ok(!/[0-9]+\s*[%％]/.test(t), `no percentage in ${t}`);
    assert.ok(!t.includes('確率'), t);
    assert.ok(!t.includes('NaN') && !t.includes('undefined'), t);
  }
  assert.equal(render('life.unknown.key', {}), undefined);
});

test('life: 生活の重大選択は track が life で非公開、題の文が作れる（12.4、ARCHITECTURE D6）', () => {
  for (const c of [...CHOICES, moveChoice, restConsider, restReturn]) {
    assert.equal(c.track, 'life');
    assert.ok(typeof render(c.textKey, { optionId: 'keep' }) === 'string' || TEXT_KEYS.includes(c.textKey), c.textKey);
  }
  const game = lifeGame({ setup: lifeSetup({ seed: 2 }) });
  for (const c of game.tables.choices.values()) {
    if (c.area !== 'life') continue;
    assert.ok(c.visibility === 'private', c.id);
  }
});
