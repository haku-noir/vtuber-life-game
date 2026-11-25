// 活動・人気・収支の領域の入口（ARCHITECTURE D1、D2。ACTIVITY D13、D14）。持ち主は活動・人気・収支の領域。

import { initSlice, validateSlice } from './state.js';
import { runPeriod } from './period.js';
import { closeMonthStep, closeWeek, openLesson, openModel, openMonth, runResults } from './steps.js';
import { registerChoices } from './choices.js';
import { line } from './lines.js';
import { render } from './text.js';
import { VIEWS } from './views.js';
import { buildSummary } from './summary.js';
import { PEER_EVENTS, peersSection, updatePeers } from './peers.js';
import { OCCASION_EVENTS } from './occasions.js';

export default {
  id: 'activity',
  version: '7',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
    reg.planner({ id: 'budget', order: 30, run: openMonth });
    reg.planner({ id: 'lesson', order: 31, run: openLesson });
    reg.planner({ id: 'model3d', order: 32, run: openModel });
    reg.planner({ id: 'peers', order: 33, run: updatePeers });
    reg.processor({ id: 'period', phase: 'period', order: 20, run: runPeriod });
    reg.processor({ id: 'results', phase: 'afterPeriod', order: 10, run: runResults });
    reg.processor({ id: 'week', phase: 'weekClose', order: 10, run: closeWeek });
    reg.processor({ id: 'settle', phase: 'monthClose', order: 10, run: closeMonthStep });
    registerChoices(reg);
    // 仲間と機会の出来事（CONTENT D3、D4。ACTIVITY D19、D20）。
    for (const def of [...PEER_EVENTS, ...OCCASION_EVENTS]) reg.eventDef(def);
    for (const [name, build] of Object.entries(VIEWS)) reg.view({ name, build });
    reg.summary({ id: 'activity', order: 10, build: buildSummary });
    reg.summary({ id: 'activity.peers', order: 11, build: peersSection });
    reg.text({ prefix: 'activity.', render, line });
  },
};
