// 生活の状態（LIFE D2）: 開始時の写し、友人、検査、再現性、今の暮らしの読取り、最後までの進行。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, toDay, ym } from '../../src/core/calendar.js';
import { hashJson } from '../../src/core/hash.js';
import { loadParams } from '../helpers/params.js';
import { runToEnd } from '../helpers/game.js';
import { studentEndDay, validateLife } from '../../src/life/state.js';
import { START, advanceMonths, familyHousehold, lifeGame, lifeSetup } from './fixtures.js';

const params = loadParams().values.life;

test('life: 開始時の生活は人物の開始設定を写し、友人を社交性で1〜3人作る（D2）', () => {
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([30]), sociability: 0.99 }) });
  const life = game.state.areas.life;
  assert.deepEqual(life.job, { profile: 'salary', incomeYen: 220000, hoursPerWeek: 40, sinceDay: START, studentEndDay: null, extra: null });
  assert.equal(life.home.region, 'regional_city');
  assert.equal(life.home.startRegion, 'regional_city');
  assert.equal(life.household.status, 'married');
  assert.equal(life.household.partnerId, 'np1');
  assert.equal(life.household.careShare, 0.5);
  assert.deepEqual(life.household.children, [{ id: 'nc1', birthDay: addMonths(START, -30) }]);
  const ids = life.people.map((x) => x.id);
  assert.deepEqual(ids, ['np1', 'fr1', 'fr2', 'fr3']);
  for (const x of life.people.filter((p) => p.kind === 'friend')) {
    assert.ok(x.good >= 50 && x.good <= 80);
    assert.equal(x.origin, 'old');
  }
  assert.equal(life.people[0].good, 70);
  assert.deepEqual(life.nextIds, { friend: 4, partner: 2, child: 2, history: 1, modifier: 1 });
  const shy = lifeGame({ setup: lifeSetup({ sociability: 0 }) }).state.areas.life;
  assert.deepEqual(shy.people.map((x) => x.id), ['fr1']);
  assert.equal(shy.household.partnerId, null);
});

test('life: 学生の学業の終わりは22歳になった後の最初の4月1日（D7）', () => {
  const young = lifeSetup({ profile: 'student', ageAtStart: 19 });
  assert.equal(studentEndDay(young.person, START), toDay(2023, 4, 1));
  const older = lifeSetup({ profile: 'student', ageAtStart: 24 });
  assert.equal(studentEndDay(older.person, START), toDay(2022, 4, 1));
  const game = lifeGame({ setup: young });
  assert.equal(game.state.areas.life.job.studentEndDay, toDay(2023, 4, 1));
});

test('life: 検査は壊れた生活の状態を見つける（17.4）', () => {
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([12]) }) });
  advanceMonths(game, 1);
  assert.deepEqual(validateLife(game.state, params), []);
  const broken = (edit) => {
    const state = JSON.parse(JSON.stringify(game.state));
    edit(state.areas.life, state);
    return validateLife(state, params);
  };
  assert.ok(broken((l) => { l.job.incomeYen = -1; }).some((m) => m.includes('job.incomeYen')));
  assert.ok(broken((l) => { l.job.profile = 'astronaut'; }).some((m) => m.includes('job.profile')));
  assert.ok(broken((l) => { l.people.push({ ...l.people[1] }); }).some((m) => m.includes('duplicate person')));
  assert.ok(broken((l) => { l.people[0].tension = 101; }).some((m) => m.includes('out of range')));
  assert.ok(broken((l) => { l.household.partnerId = 'np9'; }).some((m) => m.includes('partnerId')));
  assert.ok(broken((l) => { l.household.birthRole = 'mother'; }).some((m) => m.includes('birthRole')));
  assert.ok(broken((l) => { l.hiatus = { kind: 'rest', sinceDay: START, returnDay: START + 30, extensions: 0 }; }).some((m) => m.includes('not on hiatus')));
  assert.ok(broken((l, s) => { s.personas[0].status = 'hiatus'; }).some((m) => m.includes('no hiatus')));
  assert.ok(broken((l) => { l.recentWeeks[0].activityHours = Number.NaN; }).some((m) => m.includes('recent week')));
});

test('life: 同じseedと同じ活動の時間から同じ生活と台帳になる（AT14の生活の側）', () => {
  const run = () => {
    const game = lifeGame({ setup: lifeSetup({ seed: 7, household: familyHousehold([12]) }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.9 });
    advanceMonths(game, 8);
    return game.state;
  };
  const a = run();
  const b = run();
  assert.equal(hashJson(a.areas.life), hashJson(b.areas.life));
  assert.equal(hashJson(a.ledger), hashJson(b.ledger));
});

test('life: 今の暮らしの読取り life.status は日本語のラベルと直近の週の時間を返す（D12）', () => {
  const game = lifeGame({ setup: lifeSetup({ household: familyHousehold([40, 100]) }), hours: (ctx) => 3 * (ctx.to - ctx.from) / 7 });
  advanceMonths(game, 1);
  const v = game.view('life.status');
  assert.equal(v.job.label, '会社勤め');
  assert.equal(v.job.detail, '事務の仕事');
  assert.equal(v.job.hoursPerWeek, 40);
  assert.equal(v.home.label, '地方都市');
  assert.equal(v.household.label, '結婚している、子ども2人（8歳、3歳）');
  assert.deepEqual(v.household.childAges, [8, 3]);
  assert.ok(v.time && v.time.weekIndex >= 1);
  assert.equal(v.time.activityHours, 3);
  assert.ok(v.time.availableHours > 0 && v.time.privateHours > v.time.activityHours);
  assert.equal(v.slotsLabel, '夜・早朝');
  assert.deepEqual(v.people.map((x) => x.label), ['パートナー', ...v.people.slice(1).map(() => '昔からの友人')]);
  assert.equal(v.people[0].sinceYm, ym(START));
  assert.equal(v.hiatus, null);
  assert.ok(Object.isFrozen(v));
  assert.ok(game.views().includes('life.status'));
});

test('life: 生活の領域だけで観察の終わりまで進み、毎月の記入が1件ずつ残る', () => {
  const game = lifeGame({ setup: lifeSetup({ seed: 3, household: familyHousehold([6]) }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.7 });
  const t0 = performance.now();
  runToEnd(game);
  const ms = performance.now() - t0;
  assert.equal(game.status, 'RESULT');
  const months = Object.values(game.state.ledger.months);
  assert.equal(months.length, 181);
  for (const m of months) {
    const jobs = m.entries.filter((e) => e.area === 'life' && e.category === 'job');
    if (m.factor > 0) assert.equal(jobs.length, 1, m.ym);
  }
  assert.ok(game.state.ledger.cash >= 0);
  assert.ok(game.state.areas.life.recentWeeks.length <= params.limits.recentWeeks);
  assert.deepEqual(validateLife(game.state, params), []);
  assert.ok(ms < 10000, `took ${ms} ms`);
});
