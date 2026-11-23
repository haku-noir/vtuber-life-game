// 画面に渡すゲームの窓口（ARCHITECTURE D9）。状態そのもの（state）、次の境界の日、表と調整値は見せない（D7、7.4）。
// 停止の制御は窓口から中のゲームを引いて作る（createSessionFor）。

import { createSession } from './session.js';

const inner = new WeakMap();

export function toFacade(game) {
  const f = Object.freeze({
    get status() {
      return game.status;
    },
    get error() {
      return game.error;
    },
    advance: () => game.advance(),
    choose: (decisionId, optionId) => game.choose(decisionId, optionId),
    endObservation: () => game.endObservation(),
    finishEpilogue: () => game.finishEpilogue(),
    act: (id, args) => game.act(id, args),
    alternateEraSetup: (options) => game.alternateEraSetup(options),
    view: (name, args) => game.view(name, args),
    views: () => game.views(),
    save: () => game.save(),
  });
  inner.set(f, game);
  return f;
}

export function createSessionFor(facade, options) {
  const game = inner.get(facade);
  if (!game) throw new TypeError('createSession needs a game returned by startRun or loadGame');
  return createSession(game, options);
}
