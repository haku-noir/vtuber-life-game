// 年代と所属の領域の入口（ARCHITECTURE D1、D2、ERA.md）。開始設定の世界の部分、世界の値、
// 所属の出来事と重大選択、結果の節、読取り、文章を登録する。

import { CHOICES, EVENT_DEFS, syncCareer } from './events.js';
import { buildWorld, describeWorld, worldOptions } from './setup.js';
import { initEra, validateEra } from './state.js';
import { render } from './text.js';
import { eraSummary, nowView, premiseView } from './views.js';
import { worldAt } from './world.js';

export default {
  id: 'era',
  version: '3',
  register(reg) {
    reg.worldSetup({ build: buildWorld, describe: describeWorld, options: worldOptions });
    reg.world({ at: worldAt });
    reg.slice({ init: initEra, validate: validateEra });
    reg.processor({ id: 'sync', phase: 'period', order: 5, run: syncCareer });
    for (const def of EVENT_DEFS) reg.eventDef(def);
    for (const choice of CHOICES) reg.choice(choice);
    reg.summary({ id: 'era.summary', order: 70, build: eraSummary });
    reg.view({ name: 'era.now', build: nowView });
    reg.view({ name: 'era.premise', build: premiseView });
    reg.text({ prefix: 'era.', render });
  },
};
