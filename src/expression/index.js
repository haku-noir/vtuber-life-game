// 公開表現の領域（EXPRESSION.md）。見せたいキャラの履歴、演じることの安定と負担、公開された表現の出来事、
// 視聴者の印象と呼び名、話題化・誤解・修復、見直しの操作の持ち主。
// 今は核に組み込んだ空の入口で、空の持ち分（state.areas.expression）だけを登録する。

function initSlice() {
  return {};
}

function validateSlice() {
  return [];
}

export default {
  id: 'expression',
  version: '1',
  register(reg) {
    reg.slice({ init: initSlice, validate: validateSlice });
  },
};
