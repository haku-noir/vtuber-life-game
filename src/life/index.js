// 生活・イベント・活動の終わりの領域の入口（ARCHITECTURE D1、D2、LIFE.md）。
// 中の人の暮らし（仕事・住まい・世帯・人）と時間を、活動と同じ時間軸で進める。

import { initLife, validateLife } from './state.js';
import { maybeCloseWeek, monthCloseFriends, takeActivityHours, writeTimeBudget } from './time.js';
import { childcare, commute, jobIncome, livingCost, rent } from './money.js';
import { statusView } from './views.js';
import { render } from './text.js';

export default {
  id: 'life',
  version: '1',
  register(reg) {
    reg.slice({ init: initLife, validate: validateLife });
    // 月初の計画（LIFE D4）: 本業の収入、生活費、家賃の差額、育児費、通いの交通費の順。
    reg.planner({ id: 'jobIncome', order: 10, run: jobIncome });
    reg.planner({ id: 'livingCost', order: 11, run: livingCost });
    reg.planner({ id: 'rent', order: 12, run: rent });
    reg.planner({ id: 'childcare', order: 13, run: childcare });
    reg.planner({ id: 'commute', order: 14, run: commute });
    // 期間（LIFE D3）: 活動に使える時間を書き、活動に使った時間を積算する。
    reg.processor({ id: 'timeBudget', phase: 'period', order: 10, run: writeTimeBudget });
    reg.processor({ id: 'activityHours', phase: 'period', order: 30, run: takeActivityHours });
    reg.processor({ id: 'weekClose', phase: 'afterPeriod', order: 20, run: maybeCloseWeek });
    reg.processor({ id: 'friendsMonth', phase: 'monthClose', order: 20, run: monthCloseFriends });
    reg.view({ name: 'life.status', build: statusView });
    reg.text({ prefix: 'life.', render });
  },
};
