// 生活の時間（LIFE D3、D9）: 活動に使える時間、子供と時間帯（AT147）、休止、週の緊張度。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../../src/core/calendar.js';
import { loadParams } from '../helpers/params.js';
import { careHoursPerWeek, computeTimeBudget, slotWeights, tensionDelta } from '../../src/life/time.js';
import { START, advanceMonths, capturingGame, familyHousehold, lifeGame, lifeSetup } from './fixtures.js';

const params = loadParams().values.life;

test('life: 活動に使える時間は、本業・休養・生活と私生活の取り分を引いた残り（D3）', () => {
  const { game, budgets } = capturingGame();
  game.advance();
  const b = budgets[0];
  assert.equal(b.to - b.from, 7);
  // 会社勤め週40時間: 1日あたり 24 − 9 − 4 − 40/7 = 37/7 時間、7日で37時間。私生活の取り分6時間を引いて31時間。
  assert.equal(b.freeHours, 37);
  assert.equal(b.availableHours, 31);
  assert.deepEqual(b.perDay, { work: 5.71, care: 0, rest: 9, life: 4, privateReserve: 0.86 });
  assert.equal(b.paceFactor, 1);
  assert.equal(b.onHiatus, false);
  assert.equal(b.metro, false);
});

test('life: 期間の長さに比例し、週・月の境界で切った期間でも1日あたりは同じ（D3）', () => {
  const { game, budgets } = capturingGame();
  advanceMonths(game, 2);
  for (const b of budgets) {
    assert.ok(Math.abs(b.freeHours - 37 / 7 * (b.to - b.from)) < 0.01, `${b.from}`);
    assert.ok(Math.abs(b.availableHours - 31 / 7 * (b.to - b.from)) < 0.01, `${b.from}`);
  }
});

test('AT147: 子供の有無・年齢で週の可処分時間と配信の候補時間帯が変わり、技術・レーダーは変わらない', () => {
  const runs = {
    none: capturingGame({ setup: lifeSetup({ household: familyHousehold([]) }) }),
    baby: capturingGame({ setup: lifeSetup({ household: familyHousehold([12]) }) }),
    school: capturingGame({ setup: lifeSetup({ household: familyHousehold([120]) }) }),
    two: capturingGame({ setup: lifeSetup({ household: familyHousehold([120, 12]) }) }),
  };
  for (const r of Object.values(runs)) advanceMonths(r.game, 6);
  const first = (k) => runs[k].budgets[0];
  // 1歳の子: 週20時間×(1−分担0.5)=10時間を引く。10歳の子: 週8時間×0.5=4時間。2人目は×0.6（年齢の高い子が1人目）。
  assert.equal(first('none').availableHours, 31);
  assert.equal(first('baby').availableHours, 21);
  assert.equal(first('school').availableHours, 27);
  assert.equal(first('two').availableHours, 31 - 4 - 20 * 0.6 * 0.5);
  assert.deepEqual(first('none').slots, { weekdayDaytime: 0.2, evening: 1, night: 1, earlyMorning: 1 });
  assert.deepEqual(first('baby').slots, { weekdayDaytime: 0.3, evening: 0.5, night: 1.5, earlyMorning: 1.5 });
  for (const r of Object.values(runs)) {
    assert.deepEqual(r.game.state.skills.current, r.game.state.setup.person.skillsInitial);
    assert.deepEqual(r.game.view('skills').atDebut, r.game.state.setup.person.skillsInitial);
  }
});

test('AT147: 子の年齢の区分が変わると育児の時間が変わる（2歳→3歳）', () => {
  const setup = lifeSetup({ household: familyHousehold([12 * 2 + 11]) });
  const game = lifeGame({ setup });
  const life = game.state.areas.life;
  const birth = life.household.children[0].birthDay;
  assert.equal(careHoursPerWeek(life, addMonths(birth, 35), params), 20 * 0.5);
  assert.equal(careHoursPerWeek(life, addMonths(birth, 36), params), 14 * 0.5);
  assert.equal(careHoursPerWeek(life, addMonths(birth, 12 * 18), params), 0);
  // 単身で移っている間は同居の家族が受け持つ。
  assert.equal(careHoursPerWeek({ ...life, home: { ...life.home, apart: true } }, addMonths(birth, 35), params), 0);
});

test('life: 休止中と終了の名義では活動に使える時間が0（D8）', () => {
  const game = lifeGame();
  const life = game.state.areas.life;
  const hiatus = computeTimeBudget({ life, personaStatus: 'hiatus', from: START, to: START + 7, params });
  assert.equal(hiatus.availableHours, 0);
  assert.equal(hiatus.onHiatus, true);
  assert.equal(hiatus.freeHours, 37);
  assert.equal(computeTimeBudget({ life, personaStatus: 'ended', from: START, to: START + 7, params }).availableHours, 0);
});

test('life: 期限付きの調整（ペース、繁忙、会う約束、引越し、通い）を期間の始めの日で掛ける（D3）', () => {
  const game = lifeGame();
  const base = game.state.areas.life;
  const withMods = (mods, home = base.home) => computeTimeBudget({ life: { ...base, home, modifiers: mods }, personaStatus: 'active', from: START, to: START + 7, params });
  const mod = (kind, factor, hours = 0, fromDay = START, untilDay = START + 30) => ({ id: `lm${kind}`, kind, factor, hours, fromDay, untilDay, eventId: null });
  assert.equal(withMods([mod('pace', 0.6), mod('pace', 0.8)]).availableHours, 18.6);
  assert.equal(withMods([mod('pace', 0.6, 0, START + 1)]).availableHours, 31);
  assert.equal(withMods([mod('busy', 1)]).freeHours, Math.round((7 * (11 - 40 * 1.3 / 7)) * 100) / 100);
  assert.equal(withMods([mod('together', 1, 4)]).availableHours, 27);
  assert.equal(withMods([mod('move', 0.5)]).availableHours, 15.5);
  const commuting = withMods([], { ...base.home, commute: true });
  assert.ok(Math.abs(commuting.availableHours - (31 - 16 * 7 / 30)) < 0.01);
});

test('life: 時間帯の重みは仕事の型で変わる（D3）', () => {
  const game = lifeGame({ setup: lifeSetup({ profile: 'shift' }) });
  assert.deepEqual(slotWeights(game.state.areas.life, START, params), { weekdayDaytime: 0.6, evening: 1, night: 1, earlyMorning: 1 });
  const home = lifeGame({ setup: lifeSetup({ profile: 'homemaker', incomeYen: 0, hoursPerWeek: 0 }) });
  assert.deepEqual(slotWeights(home.state.areas.life, START, params), { weekdayDaytime: 1, evening: 1, night: 1, earlyMorning: 1 });
});

test('life: 緊張度の週の変化はP-21の係数どおり（D9）', () => {
  const base = { activityHours: 20, privateHours: 20, streak: 0, neglectWeeks: 0, together: true, canceled: false, hiatusDays: 0 };
  assert.equal(tensionDelta(base, params), -6);
  assert.equal(tensionDelta({ ...base, activityHours: 46, streak: 1, together: false, neglectWeeks: 1 }, params), 4);
  assert.equal(tensionDelta({ ...base, activityHours: 46, streak: 4, privateHours: 9, together: false, neglectWeeks: 8, canceled: true }, params), 4 + 3 + 3 + 2 + 5);
  assert.equal(tensionDelta({ ...base, hiatusDays: 4 }, params), -9);
  assert.equal(tensionDelta({ ...base, hiatusDays: 3, together: false }, params), 0);
});

test('life: 私生活の時間がない週が続くとパートナーの緊張度が上がり、時間があれば0のまま（D9）', () => {
  const setup = lifeSetup({ household: familyHousehold([]) });
  const heavy = lifeGame({ setup, hours: (ctx) => ctx.period.timeBudget.freeHours });
  const light = lifeGame({ setup, hours: () => 0 });
  advanceMonths(heavy, 4);
  advanceMonths(light, 4);
  const partner = (g) => g.state.areas.life.people.find((x) => x.id === 'np1');
  assert.ok(partner(heavy).tension >= 40, `heavy tension ${partner(heavy).tension}`);
  assert.ok(partner(heavy).neglectWeeks >= 8);
  assert.equal(partner(light).tension, 0);
  assert.equal(partner(light).neglectWeeks, 0);
  const weeks = heavy.state.areas.life.recentWeeks;
  assert.ok(weeks.length > 10 && weeks.every((w) => w.privateHours === 0));
});
