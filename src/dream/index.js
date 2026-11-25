// 夢と関連企画の領域の入口（ARCHITECTURE D1、DREAM.md）。夢・到達の記録・演出は DREAM D2〜D7、D14〜D16。
// 企画（公演・オリジナル曲・主題歌・声の仕事・ゲーム化）は DREAM D8〜D12。

import { checkAchievements } from './achievements.js';
import { registerChoices } from './choices.js';
import { planOffers } from './offers.js';
import { runProjects, settleGames, takeHours } from './projects.js';
import { OPERATIONS } from './dreams.js';
import { initSlice, validateSlice } from './state.js';
import { dreamsSection, projectsSection } from './summary.js';
import { render } from './text.js';
import {
  candidatesSetupView, cardView, catalogView, marksView, overviewView, presentationsView, projectsView, reviewView,
} from './views.js';

export default {
  id: 'dream',
  version: '3',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
    for (const op of OPERATIONS) reg.operation(op);
    // 企画の提案（月初の計画。D9）、日の節目と時間の求め（期間の進行の番号15。活動より前。D8、D10）。
    reg.planner({ id: 'offers', order: 50, run: planOffers });
    reg.processor({ id: 'projects', phase: 'period', order: 15, run: runProjects });
    // 到達の判定は結果の反映の最後（活動10〜19、生活20〜29の後、週末の確定の前。D6）。
    reg.processor({ id: 'achievements', phase: 'afterPeriod', order: 30, run: checkAchievements });
    // 活動が企画に回した時間を配る（D10）。
    reg.processor({ id: 'hours', phase: 'afterPeriod', order: 31, run: takeHours });
    // ゲームの販売本数と分配（月末。D12）。
    reg.processor({ id: 'games', phase: 'monthClose', order: 30, run: settleGames });
    registerChoices(reg);
    reg.view({ name: 'dream.card', build: cardView });
    reg.view({ name: 'dream.catalog', build: catalogView });
    reg.view({ name: 'dream.overview', build: overviewView });
    reg.view({ name: 'dream.presentations', build: presentationsView });
    reg.view({ name: 'dream.review', build: reviewView });
    reg.view({ name: 'dream.marks', build: marksView });
    reg.view({ name: 'dream.projects', build: projectsView });
    reg.setupView({ name: 'dream.candidates', build: candidatesSetupView });
    reg.summary({ id: 'dream.dreams', order: 60, build: dreamsSection });
    reg.summary({ id: 'dream.projects', order: 61, build: projectsSection });
    reg.text({ prefix: 'dream.', render });
  },
};
