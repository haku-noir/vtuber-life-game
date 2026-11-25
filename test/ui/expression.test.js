// キャラと印象の画面の論理の試験（EXPRESSION D13、UI D6〜D9、D13、D16）: 言い換え、反応の表示の件数、見直しの欄と操作の順、
// 観察の横の欄のカードと出来事の反応、開始前の設定の見せたいキャラ、比較の前提の行。
// AT73（一部: 比較の画面の条件の差）、AT85（一部: 反応の表示「なし」・少なめで人生が同じ）、AT90（一部: カードを足してもレーダーが8軸のまま）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as realApi from '../../src/api.js';
import { loadParamFiles, readJson } from '../helpers/params.js';
import { unwrapUiParams } from '../../ui/app/uiparams.js';
import { createController } from '../../ui/app/controller.js';
import { createMemoryBackend, createSaveStore } from '../../ui/app/saves.js';
import { defaultSettings } from '../../ui/app/settings.js';
import { buildSetupScreen } from '../../ui/app/setup-model.js';
import { buildCompare } from '../../ui/app/compare-model.js';
import {
  aliasPairs, aliasText, initialStyleReview, missingReactionIds, reactionLimit, sideSummary, styleReviewArgs, withReactions,
} from '../../ui/app/expression-model.js';
import { readText, stripComments } from '../helpers/source.js';

const params = loadParamFiles();
const ui = unwrapUiParams(readJson('params/ui.json'));

function make({ seed = 11, settings = {} } = {}) {
  let n = seed;
  const ctrl = createController({
    api: realApi, params, ui, store: createSaveStore(createMemoryBackend()), settings: { ...defaultSettings(ui), speed: 1, ...settings },
    random: () => n++, now: () => new Date(2026, 10, 18),
  });
  let t = 1000;
  ctrl.frame(t);
  return { ctrl, step: (ms) => { t += ms; ctrl.frame(t); } };
}

async function toObserve(env) {
  await env.ctrl.init();
  await env.ctrl.dispatch('born');
  for (let i = 0; i < 40 && env.ctrl.screen.name !== 'observe'; i += 1) env.step(1000);
  assert.equal(env.ctrl.screen.name, 'observe');
  const speeds = env.ctrl.sessionInfo().speeds;
  await env.ctrl.dispatch('setSpeed', speeds[speeds.length - 1]);
}

test('expression-model: 言い換えは3つの語だけを言い換えの名前に置き換え、反応の件数は標準・少なめ・なしで変わる', () => {
  const pairs = aliasPairs(realApi.setupView('expression.styles', { params }));
  assert.deepEqual(pairs.map(([from]) => from), ['HENTAI', 'メンヘラ', 'バケモノ']);
  assert.equal(aliasText('クール＋HENTAI', pairs, true), 'クール＋オタク全開');
  assert.equal(aliasText('メンヘラとバケモノ', pairs, true), 'さみしがりと人外キャラ');
  assert.equal(aliasText('クール＋HENTAI', pairs, false), 'クール＋HENTAI');
  assert.equal(reactionLimit('normal', 1), Infinity);
  assert.equal(reactionLimit('few', 1), 1);
  assert.equal(reactionLimit('none', 1), 0);
  const events = [{ id: 'ev1', area: 'expression', visibility: 'public' }, { id: 'ev2', area: 'activity', visibility: 'public' }, { id: 'ev3', area: 'expression', visibility: 'private' }];
  assert.deepEqual(missingReactionIds(events, new Map()), ['ev1']);
  const r = { origin: 'staged', label: '架空のコメント', shown: ['意外な一面だ'] };
  assert.deepEqual(withReactions(events, new Map([['ev1', r]]))[0].reaction, r);
});

test('expression-model: 見直しの操作は、勧めていない欄を既定のまま決めたら送らず、別の見せ方は主を選び今と違うときだけ送る', () => {
  const view = { offered: true, decisionId: 'x@1', suggested: false, current: { primary: 'PT03', secondary: null, blend: false, label: 'クール' }, modes: [], candidates: [{ id: 'PT03' }, { id: 'PT02' }] };
  const r0 = initialStyleReview(view);
  assert.deepEqual([r0.open, r0.selected], [false, 'keep']);
  assert.equal(styleReviewArgs(r0), null);
  assert.deepEqual(styleReviewArgs(initialStyleReview({ ...view, suggested: true })), { decisionId: 'x@1', mode: 'keep' });
  assert.equal(initialStyleReview({ ...view, suggested: true }).open, true);
  assert.deepEqual(styleReviewArgs({ ...r0, selected: 'blend' }), { decisionId: 'x@1', mode: 'blend' });
  assert.ok(styleReviewArgs({ ...r0, selected: 'restyle' }).error);
  assert.ok(styleReviewArgs({ ...r0, selected: 'restyle', primary: 'PT03' }).error);
  assert.deepEqual(styleReviewArgs({ ...r0, selected: 'restyle', primary: 'PT03', secondary: 'PT02' }), { decisionId: 'x@1', mode: 'restyle', primary: 'PT03', secondary: 'PT02' });
  assert.equal(initialStyleReview({ offered: false }), null);
});

test('画面: 転換期の選択に「キャラの続け方を見直す（任意）」が畳んで出て、既定は「このまま続ける」。別の見せ方を選ぶと答える前に操作を送り、次の月初から反映する', { timeout: 120000 }, async () => {
  const env = make({ seed: 13 });
  await toObserve(env);
  const ctrl = env.ctrl;
  let found = null;
  for (let i = 0; i < 4000 && ctrl.screen.name === 'observe' && !found; i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      if (c.styleReview) {
        found = c;
        break;
      }
      await ctrl.dispatch('selectOption', c.pending.options[0].id);
      await ctrl.dispatch('confirmChoice');
    }
    env.step(250);
  }
  assert.ok(found, 'a turning-point choice comes');
  assert.equal(found.styleReview.selected, 'keep');
  assert.equal(found.styleReview.open, found.styleReview.view.suggested);
  assert.ok(ctrl.actions().includes('styleReviewSelect'));
  await ctrl.dispatch('styleReviewToggle');
  await ctrl.dispatch('styleReviewSelect', 'restyle');
  await ctrl.dispatch('selectOption', found.pending.options[0].id);
  // 主を選ばずに決めると、答えずに理由を出す。
  await ctrl.dispatch('confirmChoice');
  assert.ok(ctrl.screen.choice && ctrl.screen.choice.styleReview.message);
  await ctrl.dispatch('styleReviewPick', { primary: 'PT03' });
  await ctrl.dispatch('styleReviewPick', { secondary: 'PT02' });
  // 主と同じ副は選べない（なしに戻る）。
  await ctrl.dispatch('styleReviewPick', { secondary: 'PT03' });
  assert.equal(ctrl.screen.choice.styleReview.secondary, null);
  await ctrl.dispatch('styleReviewPick', { secondary: 'PT02' });
  await ctrl.dispatch('confirmChoice');
  assert.equal(ctrl.screen.choice, null);
  let label = null;
  for (let i = 0; i < 4000 && ctrl.screen.name === 'observe'; i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      await ctrl.dispatch('selectOption', c.pending.options[0].id);
      await ctrl.dispatch('confirmChoice');
    }
    label = ctrl.obs && ctrl.obs.expression ? ctrl.obs.expression.style.label : null;
    if (label === 'クール＋PON') break;
    env.step(250);
  }
  assert.equal(label, 'クール＋PON');
  assert.ok(ctrl.obs.expression.history.some((x) => x.text.includes('クール＋PON')));
  assert.ok(ctrl.actions().includes('toggleExpression'));
  await ctrl.dispatch('toggleExpression');
  assert.equal(ctrl.screen.expressionOpen, true);
  // 能力のレーダーは8軸のまま（AT90（一部））。
  assert.equal(ctrl.obs.skills.axes.length, 8);
});

test('AT85（一部）: 反応の表示を標準・少なめ・なしにしても人生は同じで、公開表現の公開の記録に反応が付く', { timeout: 120000 }, async () => {
  const saves = [];
  for (const density of ['normal', 'few', 'none']) {
    const env = make({ seed: 21, settings: { density } });
    await toObserve(env);
    const ctrl = env.ctrl;
    for (let i = 0; i < 600 && ctrl.screen.name === 'observe'; i += 1) {
      const c = ctrl.screen.choice;
      if (c && c.armed) {
        await ctrl.dispatch('selectOption', c.pending.options[0].id);
        await ctrl.dispatch('confirmChoice');
      }
      env.step(250);
    }
    const mine = ctrl.obs.events.v.filter((e) => e.area === 'expression' && e.visibility === 'public');
    assert.ok(mine.length > 0, 'expression records in the first years');
    for (const e of mine) assert.ok('reaction' in e, e.id);
    saves.push(await ctrl.dispatch('exportSave'));
  }
  assert.equal(saves[1].text, saves[0].text);
  assert.equal(saves[2].text, saves[0].text);
});

test('画面: 結果の画面に最後の名義の「キャラと印象」のカードと、結果の節「キャラと印象の歩み」が出る', { timeout: 120000 }, async () => {
  const env = make({ seed: 21 });
  await toObserve(env);
  const ctrl = env.ctrl;
  for (let i = 0; i < 400 && ctrl.screen.name === 'observe'; i += 1) {
    const c = ctrl.screen.choice;
    if (c && c.armed) {
      await ctrl.dispatch('selectOption', c.pending.options[0].id);
      await ctrl.dispatch('confirmChoice');
    }
    env.step(250);
  }
  await ctrl.dispatch('askEnd');
  await ctrl.dispatch('confirmDialog');
  await ctrl.dispatch('hold');
  await ctrl.dispatch('toResult');
  assert.equal(ctrl.screen.name, 'result');
  const card = ctrl.screen.expressionCard;
  assert.ok(card && typeof card.style.label === 'string');
  const sec = ctrl.screen.summary.sections.find((s) => s.area === 'expression');
  assert.equal(sec.title, 'キャラと印象の歩み');
  assert.ok(sec.blocks.some((b) => b.type === 'rows' && b.rows.some((r) => r.text.startsWith('始めの見せ方'))));
});

test('画面: 開始前の設定の「詳しい設定」に見せたいキャラの主と副があり、選んだ候補の意味を出す。主が自然体なら副は選べない', () => {
  const setup0 = realApi.quickStart({ params, seeds: realApi.seedsFromMaster(5) });
  const s0 = buildSetupScreen({ api: realApi, params, setup: setup0, described: realApi.describeSetup({ params, setup: setup0 }) });
  const prim0 = s0.details.find((i) => i.key === 'v.personaStyle.primary');
  const sec0 = s0.details.find((i) => i.key === 'v.personaStyle.secondary');
  assert.equal(prim0.value, 'natural');
  assert.equal(prim0.meaning, '演じ分けず、普段の自分のまま見せる');
  assert.equal(sec0.applicable, false);
  const setup1 = realApi.pickSetupItem({ params, setup: setup0, key: 'v.personaStyle.primary', id: 'PT08' });
  const s1 = buildSetupScreen({ api: realApi, params, setup: setup1, described: realApi.describeSetup({ params, setup: setup1 }) });
  const prim1 = s1.details.find((i) => i.key === 'v.personaStyle.primary');
  assert.equal(prim1.valueText, 'HENTAI');
  assert.ok(prim1.meaning.length > 0);
  assert.equal(s1.details.find((i) => i.key === 'v.personaStyle.secondary').applicable, true);
});

test('AT73（一部）: 比較の画面の前提に始めの見せ方と見直しの行があり、見直しが違えば条件の差として印が付く', () => {
  const week = (k) => ({ weekIndex: k, startDate: '2020-01-06', endDate: '2020-01-06', partial: false, subscribers: 10, subscribersStart: 10, newSubscribers: 0, unsubscribers: 0, averageConcurrent: null, specialPeakConcurrent: null, videoViews: 0, liveChatCount: 0, workCommentCount: 0, eventIds: [] });
  const life = (runId, startYear, expression, link = null) => ({
    runId, link, startYear, startDate: `${startYear}-04-01`, lastDate: '2030-01-01', end: null, premise: null, expression,
    personas: [{ id: 'pn1', label: 'VT-01', originName: '最初の名義', channelId: 'ch1', debutDate: `${startYear}-04-01`, plannedDebutDate: `${startYear}-04-01` }],
    channels: [{ channelId: 'ch1', label: 'VT-01', debutDate: `${startYear}-04-01`, originName: null, status: 'active', endedDate: null, openedDate: `${startYear}-04-01`, closedDate: null, worksTotal: 0, topWorks: [], rows: [week(1)] }],
    timeline: [],
  });
  const base = life('run-a', 2017, [{ date: '2017-04-01', text: 'クールで始めた' }]);
  const alt = life('run-b', 2024, [{ date: '2024-04-01', text: 'クールで始めた' }, { date: '2026-05-01', text: '自然な見せ方にした' }], { kind: 'alternate_era', baseRunId: 'run-a', baseStartYear: 2017 });
  const m = buildCompare({ base, alt });
  const start = m.premise.rows.find((r) => r.label === '始めの見せ方');
  const review = m.premise.rows.find((r) => r.label === '見せ方の見直し');
  assert.deepEqual([start.base, start.alt, start.changed], ['クールで始めた', 'クールで始めた', false]);
  assert.deepEqual([review.base, review.alt, review.changed], ['なし', '2026年05月 自然な見せ方にした', true]);
});

test('expression-model: 横の欄のカードの一行は、慣れの文が演じたい像の名前と同じ（自然体）なら慣れを省き、同じ語を二度並べない', () => {
  const card = (label, stage, words = []) => ({ style: { label }, stage, nicknames: words.map((word) => ({ word, date: '2020-01-01' })) });
  assert.equal(sideSummary(card('自然体', '自然体')), '自然体');
  assert.equal(sideSummary(card('自然体', '自然体', ['職人', '早口の人'])), '自然体・呼び名「早口の人」');
  assert.equal(sideSummary(card('クール', 'まだ慣れない')), 'クール・まだ慣れない');
  assert.equal(sideSummary(card('素も見せるクール', '板についた', ['職人'])), '素も見せるクール・板についた・呼び名「職人」');
  assert.equal(sideSummary(null), null);
});

test('画面: 横の欄の「キャラと印象」のカードは一行を sideSummary で作り、項目を1行に1組だけ並べ、カードの幅が足りなければ名前の下に値を置く', () => {
  const dom = stripComments(readText('ui/dom/expression.js'));
  assert.match(dom, /h\('p', \{ class: 'note' \}, sideSummary\(card\)\)/);
  assert.doesNotMatch(dom, /card\.style\.label\}・\$\{card\.stage/);
  const css = readText('ui/style.css').replace(/\r\n/g, '\n');
  assert.match(css, /\.side-expression \{ container-type: inline-size; \}/);
  // 初めは1列（名前の下に値）。カードの幅が文字の大きさに対して足りるときだけ、名前と値の2列にする。4列にはしない。
  assert.match(css, /\n\.side-expression dl\.pairs\.compact \{ grid-template-columns: minmax\(0, 1fr\); gap: 0; \}/);
  const container = css.match(/@container \(min-width: (\d+)em\) \{\n([^}]*\})/);
  assert.ok(container, '@container の規則がある');
  assert.match(container[2], /\.side-expression dl\.pairs\.compact \{ grid-template-columns: max-content minmax\(0, 1fr\);/);
  const sideRules = css.split('\n').filter((line) => line.includes('.side-expression dl'));
  assert.ok(sideRules.every((line) => (line.match(/minmax|max-content/g) ?? []).length <= 2), sideRules.join('\n'));
});
