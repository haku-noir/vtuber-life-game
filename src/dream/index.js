// 夢と関連企画の領域の入口（ARCHITECTURE D1、DREAM.md）。夢・到達の記録・演出は DREAM D2〜D7、D14〜D16。
// 企画（公演・オリジナル曲・主題歌・声の仕事・ゲーム化）は企画の作業で足す。

import { checkAchievements } from './achievements.js';
import { OPERATIONS } from './dreams.js';
import { initSlice, validateSlice } from './state.js';
import { dreamsSection } from './summary.js';
import { render } from './text.js';
import {
  candidatesSetupView, cardView, catalogView, marksView, overviewView, presentationsView, reviewView,
} from './views.js';

export default {
  id: 'dream',
  version: '1',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
    for (const op of OPERATIONS) reg.operation(op);
    // 到達の判定は結果の反映の最後（活動10〜19、生活20〜29の後、週末の確定の前。D6）。
    reg.processor({ id: 'achievements', phase: 'afterPeriod', order: 30, run: checkAchievements });
    reg.view({ name: 'dream.card', build: cardView });
    reg.view({ name: 'dream.catalog', build: catalogView });
    reg.view({ name: 'dream.overview', build: overviewView });
    reg.view({ name: 'dream.presentations', build: presentationsView });
    reg.view({ name: 'dream.review', build: reviewView });
    reg.view({ name: 'dream.marks', build: marksView });
    reg.setupView({ name: 'dream.candidates', build: candidatesSetupView });
    reg.summary({ id: 'dream.dreams', order: 60, build: dreamsSection });
    reg.text({ prefix: 'dream.', render });
  },
};
