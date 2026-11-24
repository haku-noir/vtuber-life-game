// 夢の領域の共通の小さな関数（DREAM D1、D14）。

// 領域の中だけで使う id の接頭辞（頭文字 d。核と他の領域の接頭辞と重ねない）。
export const ID_PREFIX = Object.freeze({
  dream: 'dm', achievement: 'da', presentation: 'dq', 'performance': 'dv', credit: 'dc', game: 'dg', project: 'dp',
});

export const CREDIT_KINDS = Object.freeze(['anime_op', 'anime_ed', 'anime_insert', 'voice_role']);

export function sliceOf(state) {
  return state.areas.dream;
}

export function nextDreamId(d, kind) {
  const n = d.nextIds[kind];
  d.nextIds[kind] = n + 1;
  return `${ID_PREFIX[kind]}${String(n).padStart(4, '0')}`;
}
