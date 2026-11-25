// 公開表現の領域の入口（ARCHITECTURE D1、EXPRESSION.md）。見せたいキャラの履歴、演じることの安定と負担、
// 公開された表現の出来事、視聴者の印象と呼び名、話題化・誤解・修復、見直しの操作の持ち主。
// 読むのは核の器と公開の記録、開始設定の気質・普段の言い回し・経験の軸・見せたいキャラだけで、ほかの領域の状態を読まない（D2）。
// 登録者・再生・同接・コメントの総数・収支・能力・資格・仕事・気質・夢の判定を変えない（D9）。

import { closeMonth } from './acting.js';
import { reactionsView } from './reactions.js';
import { REVIEW_OPERATION, planReviews, reviewView } from './review.js';
import { scanScenes } from './scenes.js';
import { initSlice, validateSlice } from './state.js';
import { summarySection } from './summary.js';
import { line, render } from './text.js';
import { TOPIC_EVENTS, TOPIC_HEAVY_CHOICE, clearStaleTopic, planTopic } from './topic.js';
import { cardView, stylesSetupView } from './views.js';

function openMonth(ctx) {
  clearStaleTopic(ctx);
  planReviews(ctx);
  planTopic(ctx);
}

export default {
  id: 'expression',
  version: '2',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
    reg.operation(REVIEW_OPERATION);
    // 見直しの反映（月初の計画。D10）、安定と負担（月末。D4）、場面から表現を作る（境界の出来事。D5）。
    reg.planner({ id: 'reviews', order: 60, run: openMonth });
    reg.processor({ id: 'acting', phase: 'monthClose', order: 40, run: closeMonth });
    reg.eventSource({ id: 'scenes', order: 50, run: scanScenes });
    for (const def of TOPIC_EVENTS) reg.eventDef(def);
    reg.choice(TOPIC_HEAVY_CHOICE);
    reg.view({ name: 'expression.card', build: cardView });
    reg.view({ name: 'expression.reactions', build: reactionsView });
    reg.view({ name: 'expression.review', build: reviewView });
    reg.setupView({ name: 'expression.styles', build: stylesSetupView });
    reg.summary({ id: 'expression.summary', order: 80, build: summarySection });
    reg.text({ prefix: 'expression.', render, line });
  },
};
