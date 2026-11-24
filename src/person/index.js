// 人物と簡単スタートの領域の入口（ARCHITECTURE D1、D2、PERSON D11）。
// 開始設定（人物、Vの設定、由来）を作って検査し、確認カード・ダイジェスト・「この人について」の文を返す。
// 開始前のVの設定の操作とたねコード、名義ごとの声、結果の節「Vとしての設定」も持つ（CHARACTER D2、D5〜D7）。
// 進行中の処理・出来事・選択は登録しない。別年代の人物（setup.relocate）と、後継の名義のVの設定（personaInit）を
// 核に渡す（ERA D8、D10）。

import { checkSetup, pickSetupItem, rerollSetup, setupOptions } from './choices.js';
import { describe, profile, vSection } from './describe.js';
import { quickStart } from './quickstart.js';
import { relocate } from './relocate.js';
import { buildSuccessor } from './successor.js';
import { decodeSetupSeed, encodeSetupSeed } from './seedcode.js';
import { render } from './text.js';
import { validateState } from './validate.js';
import { buildVoice } from './voice.js';

export default {
  id: 'person',
  version: '5',
  register(reg) {
    reg.setup({
      quickStart, describe, relocate,
      options: setupOptions, reroll: rerollSetup, pick: pickSetupItem, check: checkSetup,
      encodeSeed: encodeSetupSeed, decodeSeed: decodeSetupSeed,
    });
    reg.voice({ build: buildVoice });
    reg.summary({ id: 'person.v', order: 30, build: vSection });
    reg.personaInit({ build: buildSuccessor });
    reg.slice({ init: () => ({}), validate: validateState });
    reg.view({ name: 'person.profile', build: ({ state, params }) => profile(params, state.setup) });
    reg.text({ prefix: 'person.', render });
  },
};
