// 代表コメントの情報の境界（AT39、AT145。ACTIVITY D7）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { runToEnd } from '../helpers/game.js';
import { allTemplates } from '../../src/activity/comments.js';
import { activityGame, answerBy, choicesWith, paramsWith } from './support.js';

// 非公開の私生活（交際・結婚・子供・別れ・住所・上京・勤務先・本名など）を指す語と、前世・中の人・性別と年齢の推測の語（EXPRESSION D9）。
const BANNED = ['交際', '恋人', '彼氏', '彼女', '結婚', '婚約', '夫', '妻', '子供', '子ども', '出産', '妊娠', '育児', '別れ', '離婚', '破局',
  '住所', '住まい', '自宅', '実家', '上京', '引越', '引っ越', '地元', '東京', '勤務', '会社', '職場', '本名', '素顔',
  '前世', '中の人', '中身', '男性', '女性', '男の子', '女の子', '年齢', '歳'];

test('AT39、AT145: 代表コメントの文面の候補（声と呼び名の候補を含む）に、私生活（交際・結婚・子供・別れ・住所・上京・勤務先・本名）と前世・中の人・性別と年齢の推測の語がない', () => {
  const found = [];
  for (const t of allTemplates()) for (const w of BANNED) if (t.includes(w)) found.push(`${w}: ${t}`);
  assert.deepEqual(found, []);
});

test('AT39、AT145: 非公開・公開の私生活の出来事があってもなくても、代表コメントは同じ文になる', () => {
  const params = paramsWith(choicesWith(), { months: 24 });
  const setup = { seed: 31, format: 'video', liveMode: 'regular' };
  const plain = activityGame({ setup, params });
  runToEnd(plain, answerBy({}));
  const withLife = activityGame({ setup, life: { lifeEvents: true }, params });
  runToEnd(withLife, answerBy({}));
  assert.ok(withLife.state.events.filter((e) => e.track === 'life').length > 100);
  const works = plain.view('activity.works', { sort: 'top', limit: 10 }).items;
  assert.deepEqual(withLife.view('activity.works', { sort: 'top', limit: 10 }).items.map((c) => c.id), works.map((c) => c.id));
  for (const w of works) {
    assert.deepEqual(withLife.view('activity.comments', { target: 'release', id: w.id }), plain.view('activity.comments', { target: 'release', id: w.id }));
  }
  const n = plain.view('activity.streams').items.length;
  assert.ok(n > 5);
  for (let index = 0; index < n; index += 1) {
    assert.deepEqual(withLife.view('activity.comments', { target: 'stream', index }), plain.view('activity.comments', { target: 'stream', index }));
  }
});
