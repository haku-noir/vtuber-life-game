// 活動・人気・収支の領域の入口（ARCHITECTURE D1、D2。ACTIVITY D13、D14）。持ち主は活動・人気・収支の領域。

import { initSlice, validateSlice } from './state.js';
import { runPeriod } from './period.js';
import { closeMonthStep, closeWeek, openLesson, openModel, openMonth, runResults } from './steps.js';
import { registerChoices } from './choices.js';
import { line } from './lines.js';
import { render } from './text.js';
import { VIEWS } from './views.js';
import { buildSummary } from './summary.js';

export default {
  id: 'activity',
  version: '4',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
    reg.planner({ id: 'budget', order: 30, run: openMonth });
    reg.planner({ id: 'lesson', order: 31, run: openLesson });
    reg.planner({ id: 'model3d', order: 32, run: openModel });
    reg.processor({ id: 'period', phase: 'period', order: 20, run: runPeriod });
    reg.processor({ id: 'results', phase: 'afterPeriod', order: 10, run: runResults });
    reg.processor({ id: 'week', phase: 'weekClose', order: 10, run: closeWeek });
    reg.processor({ id: 'settle', phase: 'monthClose', order: 10, run: closeMonthStep });
    registerChoices(reg);
    for (const [name, build] of Object.entries(VIEWS)) reg.view({ name, build });
    reg.summary({ id: 'activity', order: 10, build: buildSummary });
    reg.text({ prefix: 'activity.', render, line });
  },
};
