// 確認カード・人物ダイジェスト・「この人について」の文の試験（PERSON D10）。

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe, profile } from '../../src/person/describe.js';
import { render } from '../../src/person/text.js';
import { ITEMS } from '../../src/person/items.js';
import { PARAMS, sample } from './support.js';

const CARD_PERSON = ['始まり', '年齢', '住まい', '仕事', '家族', '好み', '経験'];
const CARD_V = ['名前', '一人称', '種族', '職業・地位', 'キャラ', '主活動', '夢'];
// 評価・希少度・成功の見込みと、性別を推定する続柄の語（3.2、33.4、37.1）。
const BANNED = ['レア', '★', '当たり', '総合', '成功確率', '予想', '才能', '上限', '夫', '妻', '母', '父', '彼氏', '彼女'];

function allText(value) {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(allText);
  if (value && typeof value === 'object') return Object.values(value).flatMap(allText);
  return [];
}

test('AT101: 開始年の決め方は一様だけで、確認カードに「一様［仮置き］」を出す', () => {
  assert.equal(PARAMS.start.yearWeightMode, 'uniform');
  for (const s of sample(300)) assert.equal(describe({ params: PARAMS, setup: s }).card.method, '開始年の決め方: 一様［仮置き］');
});

test('person: 確認カードは人物とVの行を決まった順で出し、どの行にも文がある', () => {
  for (const s of sample(1000)) {
    const d = describe({ params: PARAMS, setup: s });
    assert.equal(d.card.title, 'この人の人生が始まります');
    assert.deepEqual(d.card.person.map((r) => r.label), CARD_PERSON);
    assert.deepEqual(d.card.v.map((r) => r.label), CARD_V);
    for (const r of [...d.card.person, ...d.card.v]) assert.ok(typeof r.text === 'string' && r.text.length > 0, r.label);
    assert.equal(d.card.v[0].text, `${s.runSetup.persona.label}（テスト用のID）`);
    assert.equal(d.card.v[6].text, 'まだ決めていない');
  }
});

test('person: ダイジェストは3〜5場面で年齢順、特徴は3〜6項目、能力は8軸を表示名付きで返す', () => {
  for (const s of sample(1000)) {
    const d = describe({ params: PARAMS, setup: s });
    assert.ok(d.digest.length >= 3 && d.digest.length <= 5, `${d.digest.length} scenes`);
    for (let i = 1; i < d.digest.length; i += 1) assert.ok(d.digest[i].age >= d.digest[i - 1].age);
    assert.match(d.digest[d.digest.length - 1].text, /としてデビューする。/);
    assert.ok(d.traits.length >= 3 && d.traits.length <= 6, `${d.traits.length} traits`);
    assert.deepEqual(d.skills.map((x) => x.id), PARAMS.skills.axes);
    for (const x of d.skills) assert.equal(x.value, s.person.skillsInitial[x.id]);
  }
});

test('person: 文に評価・希少度・成功の見込み・性別を推定する語を出さない', () => {
  for (const s of sample(1000)) {
    const texts = [...allText(describe({ params: PARAMS, setup: s })), ...allText(profile(PARAMS, s))];
    // BG31 の名前「専業主婦（主夫）」は仕様の類型名で、両方を併記しているので除く。
    for (const t of texts.map((x) => x.replaceAll('専業主婦（主夫）', ''))) for (const w of BANNED) assert.ok(!t.includes(w), `${w} in ${t}`);
  }
});

test('AT138（一部）: 確認カードと「この人について」に婚姻・家族の行があり、人物の値と一致する', () => {
  for (const s of sample(1000)) {
    const d = describe({ params: PARAMS, setup: s });
    const family = d.card.person.find((r) => r.label === '家族').text;
    const hh = s.person.household;
    if (hh.children.length > 0) assert.ok(family.includes(`子供${hh.children.length}人`), family);
    if (hh.status === 'married') assert.ok(family.startsWith('配偶者'));
    if (hh.status === 'partnered') assert.ok(family.startsWith('パートナー'));
    if (hh.status === 'dating') assert.ok(family.includes('交際中'));
    if (hh.status === 'single' && hh.children.length === 0) assert.equal(family, '独身');
    assert.equal(profile(PARAMS, s).household, family);
  }
});

test('person: 「この人について」は所属の表示名、気質の中立的な説明3項目、経歴、Vの設定、全項目の由来を返す', () => {
  const labels = { independent: '個人で活動', small_agency: '小さな事務所に所属', large_agency: '大きな事務所に所属' };
  for (const s of sample(500)) {
    const p = profile(PARAMS, s);
    assert.deepEqual(p.affiliation, { value: s.person.affiliation, label: labels[s.person.affiliation] });
    assert.equal(p.disposition.length, 3);
    assert.ok(p.career.length >= 1);
    assert.equal(p.v.name, s.runSetup.persona.label);
    assert.equal(p.v.character.length, 14);
    assert.deepEqual(p.provenance.map((x) => x.key), ITEMS.map((i) => i.key));
    for (const x of p.provenance) assert.match(x.how, /^.+［(統計|推定|仮置き|ゲーム設定)］$/);
  }
});

test('person: 文の差込口は person. のキーだけを日本語にし、知らないキーは null を返す', () => {
  assert.equal(render('person.affiliation', { value: 'small_agency' }), '小さな事務所に所属');
  assert.equal(render('person.region', { value: 'metropolitan_area' }), '首都圏');
  assert.equal(render('person.distance', { value: 'career' }), '将来は専業志向');
  assert.equal(render('person.unknown', {}), null);
});
