// 夢と関連企画・録音の音声作品を含めた通し試験（DREAM D18、作業6）: 受入条件の3行目、AT66、実際の領域の夢と企画の人生。
// 夢を選んで始める開始設定（PERSON D13）と、形式の見直しで音声作品に移る方針（support.js の toAudio）を使う。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/api.js';
import { loadParamFiles } from '../helpers/params.js';
import { findChoiceSeed, runDreamLife, runLife } from './support.js';

const AUDIO_KINDS = ['asmr', 'voice_product', 'voice_trial'];

test('受入条件3行目: 形式の見直しで録音の音声作品に移った人生が、配信をせずに結果まで進み、作品の再生と販売本数を別に持つ', (t) => {
  const seed = findChoiceSeed('toAudio', 'activity.format_review', 'to_audio');
  const life = runLife(seed, 'toAudio');
  const s = life.game.state;
  t.diagnostic(`seed ${seed}: ${life.runMs.toFixed(0)} ms, end ${s.run.end.reason}`);
  assert.equal(life.game.status, 'RESULT');
  const moved = s.personas.find((p) => p.history.some((h) => h.field === 'format' && h.to === 'audio'));
  assert.ok(moved, 'a persona moved to audio');
  const movedDay = moved.history.find((h) => h.field === 'format' && h.to === 'audio').date;
  assert.ok(!moved.history.some((h) => h.field === 'liveMode' && h.to !== 'off'), 'never started streaming');
  const a = s.areas.activity;
  assert.equal(a.streams.count, 0);
  for (const w of s.weeks.filter((x) => x.channelId === moved.channelId)) {
    assert.equal(w.averageConcurrent, null);
    assert.equal(w.specialPeakConcurrent, null);
  }
  const audio = a.works.filter((w) => w.ch === moved.channelId && AUDIO_KINDS.includes(w.kind));
  assert.ok(audio.length > 0);
  assert.ok(audio.every((w) => w.pub >= movedDay));
  assert.equal(audio.find((w) => w.pub >= movedDay).kind, 'asmr');
  // 再生は作品と試聴だけで、有料の作品は販売本数で数える（5.5、AT63）。
  for (const w of audio.filter((x) => x.kind === 'voice_product')) {
    assert.equal(w.vx, 0);
    assert.ok(Number.isSafeInteger(w.sale.sold));
  }
  assert.ok(audio.some((w) => w.kind === 'asmr' && w.vx > 0));
  const summary = life.game.view('summary');
  const act = summary.sections.find((x) => x.id === 'activity');
  assert.ok(JSON.stringify(act).includes('ASMR・音声作品'));
});

test('AT66: 夢と企画を足しても、週の記録の3系列、月ごとの記入、保存と読込みは変わらず、結果に夢と企画の節が出る', (t) => {
  const plain = runLife(3, 'keyed');
  const life = runDreamLife(3, 'dreamer', 'D06');
  const s = life.game.state;
  t.diagnostic(`seed 3 dreamer D06: ${life.runMs.toFixed(0)} ms, save ${(life.saveBytes / 1e6).toFixed(2)} MB, projects ${s.areas.dream.projects.length}`);
  assert.equal(life.game.status, 'RESULT');
  // 週グラフの系列（登録者・同接・新規登録）と週の記録の形は、夢のない人生と同じ。
  const keys = (g) => Object.keys(g.view('weeks').rows[0]).sort();
  assert.deepEqual(keys(life.game), keys(plain.game));
  // 月ごとの記入はすべて閉じている。
  const months = Object.values(s.ledger.months);
  assert.ok(months.length > 0 && months.every((m) => m.closed));
  // 夢は開始設定の規則から始まり、結果の節に夢と企画が出る。
  assert.equal(s.areas.dream.dreams[0].origin, 'initial');
  assert.equal(s.areas.dream.dreams[0].definitionId, 'D06');
  const ids = life.game.view('summary').sections.map((x) => x.id);
  assert.ok(ids.includes('dream.dreams') && ids.includes('dream.projects'));
  // 保存して読み込み、もう一度保存すると同じ文字列（通信も登録も使わない。ARCHITECTURE D10）。
  const loaded = api.loadGame({ params: loadParamFiles(), text: life.text });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.game.save(), life.text);
});

test('dream: 実際の領域で、企画の話を引き受ける人生は企画を開催・公開まで進め、記録と結果の節がつながる', (t) => {
  let found = null;
  for (let seed = 1; seed <= 12 && !found; seed += 1) {
    const life = runDreamLife(seed, 'dreamer', 'D01.appear');
    if (life.game.state.areas.dream.projects.some((p) => p.status === 'completed')) found = life;
  }
  assert.ok(found, 'a life with a completed project');
  const s = found.game.state;
  const d = s.areas.dream;
  const done = d.projects.filter((p) => p.status === 'completed');
  t.diagnostic(`seed ${found.seed}: projects ${d.projects.map((p) => `${p.kind}${p.guest ? '(guest)' : ''}:${p.status}`).join(' ')}`);
  for (const p of done) {
    if (p.kind === 'live') assert.ok(d.performances.some((x) => x.projectId === p.id));
    if (p.kind === 'song' || p.kind === 'anime') assert.ok(s.releases.some((r) => r.data && r.data.projectId === p.id && r.kind === 'music_original'));
    if (p.kind === 'anime' || p.kind === 'voice') assert.ok(d.credits.some((x) => x.projectId === p.id));
    if (p.kind === 'game') assert.ok(d.games.some((x) => x.projectId === p.id));
  }
  // 公演の記録は到達の記録になり、「出演すること自体」の夢に届く。
  if (d.performances.length > 0) assert.equal(d.dreams[0].status, 'ACHIEVED');
  const section = found.game.view('summary').sections.find((x) => x.id === 'dream.projects');
  assert.ok(!JSON.stringify(section).includes('大きな企画の話はなかった'));
  // 名義の配信の状態は企画で変わらない（AT47）。
  assert.ok(s.personas.every((p) => !p.history.some((h) => h.field === 'liveMode' && /dream/.test(h.reason ?? ''))));
});
