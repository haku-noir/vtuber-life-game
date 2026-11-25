// 生活・イベント・活動の終わりの領域の入口（ARCHITECTURE D1、D2、LIFE.md）。
// 中の人の暮らし（仕事・住まい・世帯・人）と時間を、活動と同じ時間軸で進め、生活の出来事と重大選択を起こす。

import { initLife, validateLife } from './state.js';
import { maybeCloseWeek, monthCloseFriends, takeActivityHours, writeTimeBudget } from './time.js';
import { childcare, commute, jobIncome, livingCost, rent } from './money.js';
import { statusView, supportCardView, timelineView } from './views.js';
import { render } from './text.js';
import { EVENT_DEFS } from './events.js';
import { CHOICES, CHOICE_EVENT_DEFS } from './choices.js';
import { moveChoice, moveEventDef } from './move.js';
import { restConsider, restEventDef, restReturn } from './rest.js';
import {
  FAMILY_EVENT_DEFS, childWish, childWishEventDef, crisis, crisisEventDef, familyReturn, hintEventDef, respondToHints,
} from './family.js';
import { endConsider, endEventDef } from './endchoice.js';
import { HEAVY_CHOICES, HEAVY_EVENTS } from './heavy.js';
import { buildEpilogue } from './epilogue.js';
import { chronicleSection, endingSection, peopleSection } from './summary.js';

export default {
  id: 'life',
  version: '7',
  register(reg) {
    reg.slice({ init: initLife, validate: validateLife });
    // 月初の計画（LIFE D4）: 本業の収入、生活費、家賃の差額、育児費、通いの交通費の順。
    reg.planner({ id: 'jobIncome', order: 10, run: jobIncome });
    reg.planner({ id: 'livingCost', order: 11, run: livingCost });
    reg.planner({ id: 'rent', order: 12, run: rent });
    reg.planner({ id: 'childcare', order: 13, run: childcare });
    reg.planner({ id: 'commute', order: 14, run: commute });
    // EV94 の自動の対応（次の月初の計画。LIFE D9）。
    reg.planner({ id: 'hintResponse', order: 15, run: respondToHints });
    // 期間（LIFE D3）: 活動に使える時間を書き、活動に使った時間を積算する。
    reg.processor({ id: 'timeBudget', phase: 'period', order: 10, run: writeTimeBudget });
    reg.processor({ id: 'activityHours', phase: 'period', order: 30, run: takeActivityHours });
    reg.processor({ id: 'weekClose', phase: 'afterPeriod', order: 20, run: maybeCloseWeek });
    reg.processor({ id: 'friendsMonth', phase: 'monthClose', order: 20, run: monthCloseFriends });
    // 出来事と重大選択（LIFE D6〜D8、D10）。
    for (const def of EVENT_DEFS) reg.eventDef(def);
    for (const def of [...CHOICE_EVENT_DEFS, moveEventDef, restEventDef]) reg.eventDef(def);
    for (const choice of [...CHOICES, moveChoice, restConsider, restReturn]) reg.choice(choice);
    // 家族と関係の重大イベント（LIFE D9、37章）。
    for (const def of [...FAMILY_EVENT_DEFS, hintEventDef, childWishEventDef, crisisEventDef]) reg.eventDef(def);
    for (const choice of [childWish, familyReturn, crisis]) reg.choice(choice);
    // 重い出来事（EV86〜EV88。LIFE D15、CONTENT D7）。
    for (const def of HEAVY_EVENTS) reg.eventDef(def);
    for (const choice of HEAVY_CHOICES) reg.choice(choice);
    // 活動の区切り、後日談、結果の振り返り（LIFE D10〜D12）。
    reg.eventDef(endEventDef);
    reg.choice(endConsider);
    reg.epilogue({ build: buildEpilogue });
    reg.summary({ id: 'life.ending', order: 50, build: endingSection });
    reg.summary({ id: 'life.chronicle', order: 51, build: chronicleSection });
    reg.summary({ id: 'life.people', order: 52, build: peopleSection });
    reg.view({ name: 'life.status', build: statusView });
    reg.view({ name: 'life.supportCard', build: supportCardView });
    reg.view({ name: 'life.timeline', build: timelineView });
    reg.text({ prefix: 'life.', render });
  },
};
