// 人物と簡単スタートの領域の入口（ARCHITECTURE D1、D2、PERSON D11）。
// 開始設定（人物、Vの設定、由来）を作り、検査する。進行中の処理・出来事・選択は登録しない。

import { quickStart } from './quickstart.js';
import { validateState } from './validate.js';

// 確認カードと人物ダイジェストの文は、次の作業（PERSON「実装と確認」の2）で作る。今は空の形を返す。
function describe() {
  return { card: null, digest: [], traits: [] };
}

export default {
  id: 'person',
  version: '1',
  register(reg) {
    reg.setup({ quickStart, describe });
    reg.slice({ init: () => ({}), validate: validateState });
  },
};
