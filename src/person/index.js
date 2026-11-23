// 人物と簡単スタートの領域の入口（ARCHITECTURE D1、D2、PERSON D11）。
// 開始設定（人物、Vの設定、由来）を作って検査し、確認カード・ダイジェスト・「この人について」の文を返す。
// 進行中の処理・出来事・選択は登録しない。別年代の人物（setup.relocate）と、後継の名義のVの設定（personaInit）を
// 核に渡す（ERA D8、D10）。

import { describe, profile } from './describe.js';
import { quickStart } from './quickstart.js';
import { relocate } from './relocate.js';
import { buildSuccessor } from './successor.js';
import { render } from './text.js';
import { validateState } from './validate.js';

export default {
  id: 'person',
  version: '3',
  register(reg) {
    reg.setup({ quickStart, describe, relocate });
    reg.personaInit({ build: buildSuccessor });
    reg.slice({ init: () => ({}), validate: validateState });
    reg.view({ name: 'person.profile', build: ({ state, params }) => profile(params, state.setup) });
    reg.text({ prefix: 'person.', render });
  },
};
