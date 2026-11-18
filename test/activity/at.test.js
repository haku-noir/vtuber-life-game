// 活動に割り当てられたATの計算の試験（ARCHITECTURE D12。ACTIVITY D16）。表示の部分（代表コメントの読取り）は表示の作業で足す。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { weekIndex } from '../../src/core/calendar.js';
import { activityEntries, activityGame, answerBy, choicesWith, paramsWith } from './support.js';

function eventsOf(state, textKey) {
  return state.events.filter((e) => e.textKey === textKey);
}

test('AT09: ボイトレは毎月自動で続き、払えない月は見送って方針を残し、借入・退職・生活上の不足を作らない', () => {
  const params = paramsWith(choicesWith(), { months: 36 });
  const game = activityGame({ setup: { seed: 5, format: 'video', voiceTraining: true, openingBalanceYen: 0 }, life: { incomeYen: 104000, livingYen: 100000 }, params });
  let minCash = Infinity;
  runToEnd(game, answerBy({}), { onStep: (g) => { minCash = Math.min(minCash, g.state.ledger.cash); } });
  const s = game.state;
  const lessons = activityEntries(s).filter((e) => e.category === 'lesson');
  assert.ok(lessons.length >= 3, `lessons ${lessons.length}`);
  assert.ok(lessons.length < 37);
  assert.ok(eventsOf(s, 'activity.lesson.skipped').length >= 1);
  assert.equal(s.areas.activity.policy.voiceTraining, true);
  // 見送りの後も、払える月にまた続く。
  const lastSkip = eventsOf(s, 'activity.lesson.skipped').at(-1).date;
  assert.ok(lessons.some((e) => e.date > lastSkip) || lastSkip > s.run.endDate - 62);
  assert.ok(minCash >= 0);
  for (const e of activityEntries(s)) assert.ok(['sales', 'receipt', 'activityCost'].includes(e.kind), e.kind);
  for (const m of Object.values(s.ledger.months)) assert.ok(m.shortfalls.every((x) => x.area !== 'activity'));
  assert.ok(s.personas[0].history.every((h) => !(h.area === 'activity' && h.field === 'status')));
});

test('AT25: 週の寄与の和は新規登録と週の再生にちょうど一致し、出来事と作品が対象の週に結び付き、波及を二重に数えない', () => {
  const params = paramsWith({ ...choicesWith(), 'buzz.chance': 0.3, 'discovery.rediscoveryDailyChance': 0.005, 'limits.attributionEntries': 50 }, { months: 36 });
  const game = activityGame({ setup: { seed: 6, format: 'video' }, params });
  runToEnd(game, answerBy({}));
  const s = game.state;
  const byId = new Map(s.events.map((e) => [e.id, e]));
  let spills = 0;
  for (const w of s.weeks) {
    const at = w.attribution;
    assert.ok(at, `week ${w.weekIndex} has attribution`);
    assert.equal(at.subscribers.reduce((x, e) => x + e.amount, 0) + at.otherSubscribers, w.newSubscribers);
    assert.equal(at.views.reduce((x, e) => x + e.amount, 0) + at.otherViews, w.videoViews);
    for (const list of [at.subscribers, at.views]) {
      const keys = new Set(list.map((e) => `${e.source}|${e.releaseId}|${e.eventId}|${e.effect}`));
      assert.equal(keys.size, list.length);
      for (const e of list) {
        if (e.eventId === null) continue;
        const ev = byId.get(e.eventId);
        assert.ok(ev && ev.date < w.endDate, `event ${e.eventId} before the end of week ${w.weekIndex}`);
        if (['buzz', 'rediscovery', 'initial'].includes(e.source)) assert.ok(ev.targetIds.includes(e.releaseId));
        if (e.source === 'spill') {
          assert.equal(e.effect, 'spill');
          assert.equal(ev.textKey, 'activity.buzz');
          assert.notEqual(ev.targetIds[0], e.releaseId);
          spills += 1;
        }
      }
    }
  }
  assert.ok(spills > 0);
  // バズの始まりの週に、そのバズの寄与が付く。
  for (const ev of eventsOf(s, 'activity.buzz')) {
    const week = s.weeks.find((w) => w.weekIndex === ev.weekIndex);
    assert.ok(week.attribution.views.some((e) => e.source === 'buzz' && e.eventId === ev.id));
  }
});

test('AT27: 曲・動画の初動、遅れたバズ、旧作の再発見が、再生と登録に別々の源として、公開と別の週に現れる', () => {
  const params = paramsWith({ ...choicesWith(), 'buzz.chance': 1, 'discovery.rediscoveryDailyChance': 0.01, 'limits.attributionEntries': 200 }, { months: 30 });
  const game = activityGame({ setup: { seed: 7, format: 'mixed', startDate: undefined }, params });
  runToEnd(game, answerBy({}));
  const s = game.state;
  const all = (field) => s.weeks.flatMap((w) => w.attribution[field].map((e) => ({ ...e, weekIndex: w.weekIndex })));
  for (const field of ['views', 'subscribers']) {
    for (const source of ['initial', 'buzz', 'rediscovery']) assert.ok(all(field).some((e) => e.source === source && e.amount > 0), `${field} ${source}`);
  }
  const start = s.run.startDate;
  const buzz = eventsOf(s, 'activity.buzz');
  const red = eventsOf(s, 'activity.rediscovery');
  assert.ok(buzz.length > 0 && red.length > 0);
  for (const ev of [...buzz, ...red]) {
    const work = s.releases.find((r) => r.id === ev.targetIds[0]);
    assert.ok(ev.date > work.publishDate);
    if (ev.textKey === 'activity.buzz') assert.ok(weekIndex(start, ev.date) > weekIndex(start, work.publishDate));
  }
  assert.ok(red.some((e) => e.args.old === false));
  assert.ok(s.areas.activity.works.some((w) => w.kind === 'music'));
});

test('AT28: 配信開始を断っても投稿が続き、単発を選んでも一度だけ配信して定期化しない', () => {
  const offer = choicesWith({ videoToLive: { monthlyChance: 1, minMonthsSinceDebut: 1 } });
  const params = paramsWith(offer, { months: 36 });
  // 断る。
  const keep = activityGame({ setup: { seed: 8, format: 'video' }, params });
  runToEnd(keep, answerBy({ 'activity.video_to_live': 'keep' }));
  const ks = keep.state;
  const kd = ks.decisions.filter((d) => d.choiceId === 'activity.video_to_live' && d.status === 'answered');
  assert.ok(kd.length >= 1);
  assert.equal(ks.personas[0].liveMode, 'off');
  assert.ok(ks.weeks.every((w) => w.averageConcurrent === null));
  assert.ok(ks.releases.some((r) => r.status === 'published' && r.publishDate > kd[0].date));
  // 再通知には間隔がある（24か月）。
  if (kd.length > 1) assert.ok(kd[1].date - kd[0].date > 600);
  // 単発で試す（2回目からは断る）。
  let asked = 0;
  const trial = activityGame({ setup: { seed: 8, format: 'video' }, params });
  runToEnd(trial, (p) => {
    if (p.choiceId !== 'activity.video_to_live') return p.instance.options[0].id;
    asked += 1;
    return asked === 1 ? 'trial' : 'keep';
  });
  const ts = trial.state;
  const streamed = ts.weeks.filter((w) => w.regularStreamMinutes > 0);
  assert.equal(streamed.length, 1);
  assert.equal(typeof streamed[0].averageConcurrent, 'number');
  assert.ok(ts.weeks.filter((w) => w.weekIndex > streamed[0].weekIndex).every((w) => w.averageConcurrent === null));
  const modes = ts.personas[0].history.filter((h) => h.field === 'liveMode').map((h) => `${h.from}>${h.to}`);
  assert.deepEqual(modes, ['off>one_off', 'one_off>off']);
  assert.equal(eventsOf(ts, 'activity.stream.trial').filter((e) => e.args.done).length, 1);
  // 定期配信も始める。
  const regular = activityGame({ setup: { seed: 8, format: 'video' }, params });
  runToEnd(regular, answerBy({ 'activity.video_to_live': 'regular' }));
  assert.equal(regular.state.personas[0].liveMode, 'regular');
  assert.ok(regular.state.weeks.filter((w) => w.regularStreamMinutes > 0).length > 20);
});

test('AT31: 同接が null の週でも作品コメントは増え、配信コメントと混ざらない', () => {
  const params = paramsWith(choicesWith(), { months: 36 });
  const game = activityGame({ setup: { seed: 10, format: 'music' }, params });
  runToEnd(game, answerBy({}));
  const s = game.state;
  assert.ok(s.weeks.every((w) => w.averageConcurrent === null && w.liveChatCount === 0));
  assert.ok(s.weeks.reduce((x, w) => x + w.workCommentCount, 0) > 0);
  const withComments = s.weeks.filter((w) => w.workCommentCount > 0);
  assert.ok(withComments.length > s.weeks.length / 3);
  assert.ok(s.areas.activity.streams.recent.length === 0);
});

test('activity: 休止中は制作・公開・配信をせず、公開済みの作品の再生は続き、復帰後に再開する', () => {
  const params = paramsWith(choicesWith(), { months: 24 });
  const setup = { seed: 11, format: 'video', liveMode: 'regular' };
  const start = activityGame({ setup, params }).state.run.startDate;
  const hiatus = [start + 150, start + 300];
  const game = activityGame({ setup, life: { hiatus }, params });
  runToEnd(game, answerBy({}));
  const s = game.state;
  const inside = s.weeks.filter((w) => w.startDate >= hiatus[0] + 7 && w.endDate <= hiatus[1]);
  assert.ok(inside.length > 10);
  assert.ok(inside.every((w) => w.regularStreamMinutes === 0 && w.averageConcurrent === null));
  assert.ok(inside.every((w) => w.videoViews > 0));
  assert.ok(!s.releases.some((r) => r.publishDate !== null && r.publishDate >= hiatus[0] + 7 && r.publishDate < hiatus[1]));
  assert.ok(s.weeks.some((w) => w.startDate >= hiatus[1] + 7 && w.regularStreamMinutes > 0));
  assert.ok(s.releases.some((r) => r.publishDate !== null && r.publishDate >= hiatus[1]));
});
