// 動画だけの人生と配信の人生を画面なしで最後まで進める試験（goalの受入条件1・2行目。ACTIVITY D16）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { stateHash } from '../helpers/state.js';
import { stubPerson } from '../helpers/stubAreas.js';
import { weekCount } from '../../src/core/calendar.js';
import { resumeGame } from '../../src/core/engine.js';
import { loadParamSet } from '../../src/core/params.js';
import activity from '../../src/activity/index.js';
import { validateSlice } from '../../src/activity/state.js';
import { activityGame, activitySetup, answerBy, choicesWith, paramsWith, testLife } from './support.js';
import { makeGame } from '../helpers/game.js';

function checkWeeks(state) {
  let prev = null;
  for (const w of state.weeks) {
    assert.equal(w.subscribersEnd, w.subscribersStart + w.newSubscribers - w.unsubscribers);
    if (prev) assert.equal(w.subscribersStart, prev.subscribersEnd);
    for (const k of ['newSubscribers', 'unsubscribers', 'videoViews', 'liveChatCount', 'workCommentCount']) assert.ok(Number.isSafeInteger(w[k]) && w[k] >= 0, k);
    prev = w;
  }
}

test('activity: 動画だけの人生が画面なしで最後まで進み、配信していない週の同接は全部 null（受入条件1・2行目）', () => {
  const params = paramsWith(choicesWith());
  const game = activityGame({ setup: { seed: 3, format: 'video', voiceTraining: true }, params, options: { strict: false } });
  runToEnd(game, answerBy({}));
  const s = game.state;
  assert.equal(s.run.status, 'RESULT');
  assert.equal(s.weeks.length, weekCount(s.run.startDate, s.run.endDate));
  assert.ok(s.weeks.every((w) => w.averageConcurrent === null && w.regularStreamMinutes === 0 && w.liveChatCount === 0 && w.specialPeakConcurrent === null));
  assert.ok(s.areas.activity.works.length > 50);
  assert.ok(s.weeks.reduce((x, w) => x + w.videoViews, 0) > 0);
  assert.equal(s.personas[0].liveMode, 'off');
  checkWeeks(s);
  assert.deepEqual(validateSlice(s, loadParamSet(params).values.activity), []);
  // 公開物の器の累計は観察の終わりに活動の状態と一致している。
  const rate = loadParamSet(params).values.activity.audience.commentRate;
  for (const w of s.areas.activity.works) {
    const r = s.releases.find((x) => x.id === w.id);
    assert.deepEqual(r.totals, { views: Math.floor(w.vx), workComments: Math.floor(w.vx * rate), subscribersGained: w.subs });
  }
});

test('activity: 配信の人生が最後まで進み、配信した週の同接は数で、初配信の最高同接は通常の平均と別に残る（受入条件1・2行目）', () => {
  const game = activityGame({ setup: { seed: 4, format: 'stream' }, params: paramsWith(choicesWith()), options: { strict: false } });
  runToEnd(game, answerBy({}));
  const s = game.state;
  assert.equal(s.run.status, 'RESULT');
  const streamed = s.weeks.filter((w) => w.regularStreamMinutes > 0);
  assert.ok(streamed.length > s.weeks.length * 0.9);
  assert.ok(streamed.every((w) => typeof w.averageConcurrent === 'number'));
  assert.ok(s.weeks.filter((w) => w.regularStreamMinutes === 0).every((w) => w.averageConcurrent === null));
  assert.notEqual(s.weeks[0].specialPeakConcurrent, null);
  assert.ok(s.weeks.reduce((x, w) => x + w.liveChatCount, 0) > 0);
  assert.ok(s.events.some((e) => e.textKey === 'activity.debut' && e.args.kind === 'stream' && e.date === s.run.startDate));
  checkWeeks(s);
});

test('activity: 配信して視聴者が0なら、その週の同接は0で、配信のない null と区別する（受入条件2行目、AT07）', () => {
  const params = paramsWith({ ...choicesWith(), 'audience.walkInMax': 0, 'stream.viewerPull': 0 }, { months: 6 });
  const game = activityGame({ setup: { seed: 4, format: 'stream' }, params });
  runToEnd(game, answerBy({}));
  const streamed = game.state.weeks.filter((w) => w.regularStreamMinutes > 0);
  assert.ok(streamed.length > 10);
  assert.ok(streamed.every((w) => w.averageConcurrent === 0));
});

test('activity: 同じ seed と操作から同じ結果になり、途中の状態の写しから続けても同じになる', () => {
  const params = paramsWith(choicesWith({ videoToLive: { monthlyChance: 0.3, minMonthsSinceDebut: 1 } }), { months: 30 });
  const answer = answerBy({ 'activity.video_to_live': 'regular' });
  const one = activityGame({ setup: { seed: 9, format: 'video', voiceTraining: true }, params });
  runToEnd(one, answer);
  const two = activityGame({ setup: { seed: 9, format: 'video', voiceTraining: true }, params });
  runToEnd(two, answer);
  assert.equal(stateHash(one.state), stateHash(two.state));
  assert.ok(one.state.decisions.some((d) => d.choiceId === 'activity.video_to_live' && d.status === 'answered'));

  const areas = [stubPerson, activity, testLife({})];
  const first = makeGame({ setup: activitySetup({ seed: 9, format: 'video', voiceTraining: true }), areas, params });
  let steps = 0;
  while (first.status === 'RUNNING' && steps < 300) {
    first.advance();
    steps += 1;
  }
  const resumed = resumeGame({ params, state: JSON.parse(JSON.stringify(first.state)), areas, options: { strict: true } });
  runToEnd(resumed, answer);
  assert.equal(stateHash(resumed.state), stateHash(one.state));
});
