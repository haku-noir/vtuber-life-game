// 活動の終わりと後日談、結果の振り返り（LIFE D10〜D12）: AT35（一部）、AT36、AT144（一部）、観察終了で卒業の文章を使わない。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashJson } from '../../src/core/hash.js';
import { answerWith, runToEnd } from '../helpers/game.js';
import { BANNED_WORDS } from '../../src/life/text.js';
import { advanceMonths, advanceToChoice, advanceWithTension, familyHousehold, lifeGame, lifeSetup, paramsWith } from './fixtures.js';
import { stubPerson } from '../helpers/stubAreas.js';
import life from '../../src/life/index.js';

const END = { 'choices.endConsider': { monthly: 1, afterMonths: 0 } };
const optionIds = (p) => p.instance.options.map((o) => o.id);
const epilogueText = (game) => game.view('epilogue').cards.map((c) => c.text);
const clean = (texts) => texts.every((t) => BANNED_WORDS.every((w) => !t.includes(w)));

function endedGame({ setup = lifeSetup(), months = 30, edits = {}, hours } = {}) {
  const game = lifeGame({ params: paramsWith({ ...END, ...edits }), setup, hours });
  advanceMonths(game, months);
  const p = advanceToChoice(game, 'life.end.consider');
  return { game, p };
}

test('AT35（一部）: 最終の活動終了は後日談を経て結果へ進み、名義は終了になる', () => {
  const { game, p } = endedGame({ hours: (ctx) => ctx.period.timeBudget.availableHours * 0.6 });
  assert.deepEqual(optionIds(p), ['continue', 'think', 'reborn', 'end']);
  game.choose(p.decisionId, 'end');
  assert.equal(game.status, 'EPILOGUE');
  assert.equal(game.state.run.end.reason, 'final_end');
  assert.equal(game.state.personas[0].status, 'ended');
  const e = game.view('epilogue');
  assert.equal(e.kind, 'afterword');
  assert.ok(e.cards.length >= 2 && e.cards.length <= 4, `${e.cards.length} cards`);
  const chars = e.cards.reduce((a, c) => a + c.text.length, 0);
  assert.ok(chars >= 150 && chars <= 350, `${chars} characters`);
  assert.deepEqual(e.cards.slice(0, 2).map((c) => c.when), ['months_later', 'years_later']);
  assert.ok(clean(e.cards.map((c) => c.text)));
  game.finishEpilogue();
  assert.equal(game.status, 'RESULT');
  const sections = game.view('summary').sections;
  assert.deepEqual(sections.filter((x) => x.area === 'life').map((x) => [x.id, x.title]), [['life.ending', '活動の区切り'], ['life.chronicle', '暮らしの年表'], ['life.people', '人との関係']]);
  const ending = sections.find((x) => x.id === 'life.ending');
  assert.ok(ending.blocks[0].text.includes('に活動を終えた。'));
  const chronicle = sections.find((x) => x.id === 'life.chronicle');
  assert.ok(chronicle.blocks[0].rows.some((r) => r.text.startsWith('活動を終えた（')));
});

test('AT36: 後日談は過去の活動記録を改変せず、記録にない結婚・子供・別れを書かない', () => {
  const single = endedGame({ setup: lifeSetup({ seed: 3 }) });
  const before = { events: hashJson(single.game.state.events.length), history: hashJson(single.game.state.areas.life.history) };
  single.game.choose(single.p.decisionId, 'end');
  const atEpilogue = { events: hashJson(single.game.state.events), weeks: hashJson(single.game.state.weeks), history: hashJson(single.game.state.areas.life.history) };
  single.game.finishEpilogue();
  assert.equal(hashJson(single.game.state.events), atEpilogue.events);
  assert.equal(hashJson(single.game.state.weeks), atEpilogue.weeks);
  assert.equal(hashJson(single.game.state.areas.life.history), atEpilogue.history);
  assert.notEqual(before.history, atEpilogue.history, 'the end itself is one history row');
  assert.ok(!single.game.state.events.some((e) => e.textKey.startsWith('life.epilogue')), 'the epilogue is not an event record');
  const texts = epilogueText(single.game);
  for (const word of ['パートナー', '結婚', '子ども', '交際']) assert.ok(texts.every((t) => !t.includes(word)), `${word} in ${texts.join('')}`);
  // 根拠の id は実在の年表の行・人・公開物だけ。
  const s = single.game.state;
  const known = new Set([...s.areas.life.history.map((h) => h.id), ...s.areas.life.people.map((x) => x.id), ...s.areas.life.household.children.map((c) => c.id), ...s.releases.map((r) => r.id)]);
  for (const c of s.epilogue.cards) for (const id of c.basis) assert.ok(known.has(id), id);
  // 既婚・子ありの人は、実際のパートナーと子を書く。
  const family = endedGame({ setup: lifeSetup({ seed: 3, household: familyHousehold([60]) }) });
  family.game.choose(family.p.decisionId, 'end');
  const ft = epilogueText(family.game).join('');
  assert.ok(ft.includes('パートナー') && ft.includes('子ども'), ft);
});

test('AT144（一部）: 年表と後日談は実際の婚姻・子供・別れだけを使う', () => {
  // 既婚で始まった人の年表に「結婚した」の行は作らない。
  const married = endedGame({ setup: lifeSetup({ household: familyHousehold([]) }) });
  married.game.choose(married.p.decisionId, 'end');
  assert.ok(!married.game.view('life.timeline').some((r) => r.text === '結婚した。'));
  // 別れた後の後日談は、その人を今のパートナーとして書かない。
  const game = lifeGame({ params: paramsWith({ 'family.crisis': { monthly: 1 }, ...END, 'choices.endConsider': { monthly: 0 } }), setup: lifeSetup({ household: familyHousehold([]) }) });
  const p = advanceWithTension(game, 'np1', 95);
  assert.equal(game.state.areas.life.people.find((x) => x.id === 'np1').tension, 95, 'the crisis comes at the pinned tension');
  game.choose(p.decisionId, 'accept');
  assert.ok(game.view('life.timeline').some((r) => r.text === '別々の道を選び、別居・離婚の手続きをした。'));
  game.endObservation();
  const texts = epilogueText(game);
  assert.ok(texts.every((t) => !t.includes('パートナー')), texts.join(''));
});

test('life: 観察の上限と観察の終了では「まだ活動中」を書き、卒業の文章を使わない（15.4、AT16の生活の側）', () => {
  const game = lifeGame({ setup: lifeSetup({ seed: 8, household: familyHousehold([24]) }), hours: (ctx) => ctx.period.timeBudget.availableHours * 0.5 });
  runToEnd(game, answerWith({ 'life.end.consider': 'continue', 'life.rest.return': 'back', 'life.family.return': 'back' }), { finish: false });
  assert.equal(game.state.run.end.reason, 'period_limit');
  const e = game.view('epilogue');
  assert.equal(e.kind, 'snapshot');
  const text = e.cards.map((c) => c.text).join('');
  assert.ok(text.includes('まだ続いている') || text.includes('休止中'), text);
  for (const word of ['活動を終え', '卒業', '数か月がたった', '数年後']) assert.ok(!text.includes(word), `${word} in ${text}`);
  assert.ok(text.length <= 150, `${text.length}`);
  assert.notEqual(game.state.personas[0].status, 'ended');
  game.finishEpilogue();
  const ending = game.view('summary').sections.find((x) => x.id === 'life.ending');
  assert.ok(ending.blocks[0].text.includes('観察の期間の終わりの時点で、活動は'));
  // 利用者が観察を終えた場合も同じ。
  const other = lifeGame({ setup: lifeSetup({ seed: 8 }) });
  advanceMonths(other, 5);
  other.endObservation();
  assert.equal(other.view('epilogue').kind, 'snapshot');
  assert.ok(other.view('epilogue').cards[0].text.startsWith('観察の終わりの時点で、VTuberとしての活動はまだ続いている。'));
});

test('life: 休止して考えると3か月の休止に入り、終わりに休止明けの選択が出る（D10）', () => {
  const { game, p } = endedGame();
  game.choose(p.decisionId, 'think');
  assert.equal(game.state.personas[0].status, 'hiatus');
  assert.equal(game.state.areas.life.hiatus.kind, 'consider');
  const q = advanceToChoice(game, 'life.rest.return');
  assert.ok(q);
  game.choose(q.decisionId, 'back');
  assert.equal(game.state.personas[0].status, 'active');
  assert.ok(game.view('life.timeline').some((r) => r.text === 'これからを考えるための休止に入った。'));
});

test('life: 育児休業明けに「卒業を考える」を選ぶと、休止のまま翌月に活動の区切りの選択が出る（EV96→EV27）', () => {
  const game = lifeGame({ params: paramsWith({ 'family.childWish': { monthly: 1 } }), setup: lifeSetup({ household: familyHousehold([], { birthRole: 'self' }), openingBalanceYen: 800000 }) });
  const w = advanceToChoice(game, 'life.family.child_wish');
  game.choose(w.decisionId, 'leave');
  const r = advanceToChoice(game, 'life.family.return');
  game.choose(r.decisionId, 'consider_end');
  assert.equal(game.state.personas[0].status, 'hiatus');
  const p = advanceToChoice(game, 'life.end.consider');
  assert.ok(p.date > r.date);
  assert.equal(p.instance.args.reason, 'family');
  assert.equal(game.view('pending').options[0].label, '活動に戻る');
  game.choose(p.decisionId, 'end');
  assert.equal(game.status, 'EPILOGUE');
  assert.equal(game.state.areas.life.ending.reason, 'family');
  assert.ok(epilogueText(game)[0].includes('家族と過ごす時間が増えた。'));
});

test('life: 暮らしの年表 life.timeline は日付の順の日本語の行を返す（D12）', () => {
  const game = lifeGame({ params: paramsWith({ 'choices.homeMove': { monthly: 1, afterMonths: 0 } }) });
  const p = advanceToChoice(game, 'life.home.move');
  game.choose(p.decisionId, 'move');
  // 年表の行が2つ以上になるまで進める（引越しのほかの行がいつ来るかは月ごとの抽選しだい）。
  for (let i = 0; i < 5000 && game.view('life.timeline').length < 2; i += 1) {
    if (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
    else if (game.status === 'RUNNING') game.advance();
    else break;
  }
  const rows = game.view('life.timeline');
  assert.ok(rows.length >= 2);
  assert.ok(rows.some((x) => x.text === '首都圏に引っ越した。'));
  for (const x of rows) assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(x.date) && typeof x.text === 'string');
  assert.ok(rows.every((x, i) => i === 0 || rows[i - 1].date <= x.date));
});

// 活動の仲間の記録（args.peerId・args.peer・args.peerKind。LIFE D16）を、最初の期間にまとめて順に残す仮の活動。
function peerActivity(plan) {
  return {
    id: 'activity',
    version: 'peer-1',
    register(reg) {
      reg.processor({
        id: 'slot-activityHours',
        phase: 'period',
        order: 20,
        run: (ctx) => {
          ctx.period.activityHours = { total: ctx.period.timeBudget.availableHours * 0.5 };
          if (ctx.state.events.some((e) => e.area === 'activity')) return;
          for (const [textKey, peerId, peer, peerKind] of plan) {
            ctx.events.record({ category: 'milestone', track: 'v', visibility: 'public', textKey, args: { peerId, peer, peerKind } });
          }
        },
      });
      reg.text({ prefix: 'activity.', render: (key) => key });
    },
  };
}

function endedWithPeers(plan, { seed = 3 } = {}) {
  const game = lifeGame({ params: paramsWith(END), setup: lifeSetup({ seed }), areas: [stubPerson, peerActivity(plan), life] });
  advanceMonths(game, 30);
  const p = advanceToChoice(game, 'life.end.consider');
  game.choose(p.decisionId, 'end');
  return game;
}

test('AT36（一部）: 後日談の仲間のカードは、活動の仲間の記録にある仲間と出来事だけを根拠にし、卒業の見送りは記録があるときだけ書く', () => {
  const plan = [
    ['activity.peer.collab', 'pf1', 'VF-01', 'creator'],
    ['activity.peer.relay', 'pf2', 'VF-02', 'creator'],
    ['activity.peer.collab', 'pf1', 'VF-01', 'creator'],
    ['activity.peer.collab', 'pf1', 'VF-01', 'creator'],
    ['activity.peer.graduate', 'pf1', 'VF-01', 'creator'],
  ];
  const game = endedWithPeers(plan);
  const s = game.state;
  const card = s.epilogue.cards.find((c) => c.id === 'e7');
  assert.ok(card, `e7 in ${s.epilogue.cards.map((c) => c.id).join(',')}`);
  const vf1 = s.events.filter((e) => e.area === 'activity' && e.args.peerId === 'pf1').map((e) => e.id);
  assert.deepEqual(card.basis, vf1, 'the basis is the records of the chosen peer');
  assert.deepEqual(card.added, ['memory']);
  const text = game.view('epilogue').cards.find((c) => c.id === 'e7').text;
  assert.ok(text.includes('VF-01') && text.includes('卒業を見送った'), text);
  const chars = game.view('epilogue').cards.reduce((a, c) => a + c.text.length, 0);
  assert.ok(chars <= 350 && s.epilogue.cards.length <= 4);
  assert.ok(clean([text]));

  // 卒業の記録がなければ見送りを書かない。切り抜きの投稿者なら切り抜きの文。共有した出来事が1件だけの仲間は書かない。
  const active = endedWithPeers(plan.slice(0, 4));
  const t2 = active.view('epilogue').cards.find((c) => c.id === 'e7').text;
  assert.ok(t2.includes('VF-01') && !t2.includes('卒業'), t2);
  const clipper = endedWithPeers([['activity.peer.clip', 'pf3', 'VF-03', 'clipper'], ['activity.peer.clip', 'pf3', 'VF-03', 'clipper']]);
  assert.ok(clipper.view('epilogue').cards.find((c) => c.id === 'e7').text.startsWith('切り抜きを作り続けてくれたVF-03'));
  const once = endedWithPeers([['activity.peer.relay', 'pf4', 'VF-04', 'creator']]);
  assert.equal(once.state.epilogue.cards.find((c) => c.id === 'e7'), undefined);
});

test('life: 観察の終わりの描写には仲間のカードを足さない（CONTENT D6）', () => {
  const plan = [['activity.peer.collab', 'pf1', 'VF-01', 'creator'], ['activity.peer.collab', 'pf1', 'VF-01', 'creator']];
  const game = lifeGame({ setup: lifeSetup({ seed: 3 }), areas: [stubPerson, peerActivity(plan), life] });
  advanceMonths(game, 6);
  while (game.status === 'CHOICE') game.choose(game.state.pending.decisionId, game.state.pending.instance.options[0].id);
  game.endObservation();
  assert.equal(game.state.epilogue.kind, 'snapshot');
  assert.ok(!game.state.epilogue.cards.some((c) => c.id === 'e7'));
});
