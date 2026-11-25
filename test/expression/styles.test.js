// 見せたいキャラの候補表、見せ方と気質の差、場面で使う要素と関係、発言の形（EXPRESSION D3、D4、D6、D7）。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidatesFor } from '../../src/expression/kinds.js';
import { ENDINGS, line } from '../../src/expression/lines.js';
import { elementFor, elementGap, gapOf, relationOf, startStability, styleName } from '../../src/expression/styles.js';
import { VALUES, XP } from './support.js';

const DISP = { sociability: 0.5, caution: 0.5, planning: 0.5, expressiveness: 0.5, competitiveness: 0.5, curiosity: 0.5, careOrientation: 0.5, feedbackSensitivity: 0.5 };
const VOICE_PLAIN = { style: 'soft', firstPerson: '我', catchphrase: { kind: 'custom', text: 'ぴょん' } };
const VOICE_POLITE = { style: 'polite', firstPerson: 'わたくし', catchphrase: null };

test('expression: 候補表は PT25 を除く35候補で、人物の写し v.personaStyles と id・名前・意味・言い換えが一致する', () => {
  const ids = XP.styles.map((r) => r.id);
  assert.equal(ids.length, 35);
  assert.ok(!ids.includes('PT25'));
  const copy = VALUES.person.v.personaStyles;
  assert.deepEqual(copy, XP.styles.map((r) => ({ id: r.id, label: r.label, meaning: r.meaning, ...(r.altLabel ? { altLabel: r.altLabel } : {}) })));
  for (const r of XP.styles) {
    assert.ok(XP.families.includes(r.family), r.id);
    for (const [axis, v] of Object.entries(r.profile)) assert.ok(axis in DISP && v >= 0 && v <= 1, `${r.id} ${axis}`);
    for (const k of [...r.affinity, ...r.staged]) assert.ok(['competitive', 'favorite', 'care', 'pon', 'backstage', 'peers'].includes(k), `${r.id} ${k}`);
  }
  assert.deepEqual(XP.styles.filter((r) => r.altLabel).map((r) => r.id), ['PT08', 'PT09', 'PT12']);
});

test('expression: 見せ方の差は主0.7＋副0.3、少し素を混ぜると半分、自然体は0。安定は経験で高く始まる', () => {
  const d = { ...DISP, expressiveness: 0.9 };
  const pt03 = XP.styles.find((r) => r.id === 'PT03');
  assert.equal(elementGap(pt03, d), Math.abs(0.2 - 0.9));
  const g1 = gapOf({ primary: 'PT03', secondary: null }, d, XP);
  const g2 = gapOf({ primary: 'PT03', secondary: 'PT02' }, d, XP);
  assert.equal(g1, 0.7);
  assert.equal(g2, 0.7 * 0.7 + elementGap(XP.styles.find((r) => r.id === 'PT02'), d) * 0.3);
  assert.equal(gapOf({ primary: 'PT03', secondary: null, blend: true }, d, XP), 0.35);
  assert.equal(gapOf({ primary: 'natural', secondary: null }, d, XP), 0);
  assert.ok(startStability(0.7, 1, XP) > startStability(0.7, 0, XP));
  assert.equal(startStability(0, 0, XP), 1);
  assert.equal(styleName({ primary: 'PT03', secondary: 'PT02' }, XP), 'クール＋PON');
  assert.equal(styleName({ primary: 'PT03', secondary: null, blend: true }, XP), '素も見せるクール');
});

test('AT76: 複合設定でも場面ごとに1つの要素だけを使い、31.3 の例の関係と発言の形になる', () => {
  const ex = [
    // クールなキャラがゲームで意外な成功（大会）: PT03・competitive・contrast。
    { style: { primary: 'PT03', secondary: null }, kind: 'competitive', facet: 'competitiveness', element: 'PT03', relation: 'contrast', voice: VOICE_PLAIN, has: '予定どおり……いや、今のは自分でも驚いた。' },
    // 真面目な人が破天荒な企画を進める（主PT11・副PT06の舞台裏）: PT06・backstage・consistent。
    { style: { primary: 'PT11', secondary: 'PT06' }, kind: 'backstage', facet: 'planning', element: 'PT06', relation: 'consistent', voice: VOICE_PLAIN, has: '自由に進めよう。先に全員の予定だけ確認させて。' },
    // 強気なキャラが共演者を助ける: PT22・care・contrast。
    { style: { primary: 'PT22', secondary: null }, kind: 'care', facet: 'careOrientation', element: 'PT22', relation: 'contrast', voice: VOICE_PLAIN, has: 'ここは任せて。焦らなくていいから。' },
    // 清楚を演じる人が好きな作品に夢中: PT07・favorite・neutral。丁寧な話し方のまま、普段より詳しく長く語る。
    { style: { primary: 'PT07', secondary: null }, kind: 'favorite', facet: 'curiosity', element: 'PT07', relation: 'neutral', voice: VOICE_POLITE, has: 'この題材は、細かいところまで見てほしいんです。順番にお話ししますね。' },
  ];
  for (const x of ex) {
    const row = elementFor(x.style, x.kind, XP);
    assert.equal(row.id, x.element, x.kind);
    assert.equal(relationOf(row, x.kind, x.facet, XP), x.relation, x.kind);
    const variant = x.has.startsWith('予定') || x.has.startsWith('ここは') || x.has.startsWith('自由') || x.has.startsWith('この題材') ? 0 : 1;
    const text = line(`expression.${x.kind}`, { kind: x.kind, relation: x.relation, family: row.family, variant }, { voice: x.voice, ending: x.voice.style });
    assert.ok(text.includes(x.has), text);
    // 1つの文に別の要素の型の頭の言い回しを混ぜない（主PT11 は bold、使う要素 PT06 は elegant）。
    if (x.style.secondary) assert.ok(!text.startsWith('よし、') && !text.startsWith('さあ、'), text);
  }
  // 動画の人の非公開の撮り直し: 発言を作らない。
  assert.equal(line('expression.take', { work: { kind: 'video' } }, { voice: VOICE_PLAIN, ending: 'soft' }), null);
});

test('expression: 発言は全部の語尾の型に答え、口癖は最後の文だけ、EV69 は普段の一人称が声と同じなら相づちの形', () => {
  const kinds = ['slip', 'competitive', 'favorite', 'care', 'pon', 'backstage', 'peers', 'gap'];
  for (const kind of kinds) {
    for (const relation of ['contrast', 'consistent', 'neutral', 'natural']) {
      for (const ending of ENDINGS) {
        const t = line(`expression.${kind}`, { kind, relation, family: 'calm', variant: 1, form: 'firstPerson', natural: { firstPerson: 'わたし', acknowledgement: 'うん' } }, { voice: VOICE_PLAIN, ending });
        assert.ok(typeof t === 'string' && t.length > 0, `${kind} ${ending}`);
        if (ending === 'custom') assert.ok(t.endsWith('ぴょん。') && t.split('ぴょん').length === 2, t);
      }
    }
  }
  const slip = (fp) => line('expression.slip', { kind: 'slip', family: 'bright', variant: 0, form: 'firstPerson', natural: { firstPerson: 'わたし', acknowledgement: 'うん' } }, { voice: { style: 'casual', firstPerson: fp }, ending: 'casual' });
  assert.ok(slip('我').includes('（わたし……じゃなくて）我は'), slip('我'));
  assert.ok(slip('わたし').includes('うん、うん……あっ、') && !slip('わたし').includes('じゃなくて'), slip('わたし'));
});

test('expression: 場面の候補は数値（登録者・再生）を見ず、自然体には素の言い回しと仲間の前の自然さがない', () => {
  const scene = { surprise: 'buzz', competitive: true, theme: 'game', peerScene: true, live: true, produced: true, familiar: true, gapScene: true };
  const look = (style) => ({ style, disposition: DISP, gap: gapOf(style, DISP, XP), L: gapOf(style, DISP, XP) * 0.5, tagCount: 3, axes: new Set(['gaming']) });
  const natural = candidatesFor(scene, look({ primary: 'natural', secondary: null }), XP).map((c) => c.kind);
  assert.ok(!natural.includes('slip') && !natural.includes('peers'));
  const styled = candidatesFor(scene, look({ primary: 'PT03', secondary: 'PT02' }), XP);
  assert.ok(styled.some((c) => c.kind === 'slip' && c.origin === 'spontaneous'));
  // PT02 は PON を演出として持つ（演出の印）。
  assert.equal(styled.find((c) => c.kind === 'pon').origin, 'staged');
  for (const c of styled) assert.ok(c.p > 0 && c.p <= 1, c.kind);
});
