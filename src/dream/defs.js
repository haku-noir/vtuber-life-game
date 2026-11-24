// 夢の定義と条件の照合（DREAM D2、D4、D6）。調整値 dreams と roles だけから決まり、乱数を使わない。

export const DREAM_KINDS = Object.freeze(['performance', 'credit', 'subscribers', 'song', 'game']);
export const DREAM_STATUSES = Object.freeze(['ACTIVE', 'ON_HOLD', 'ACHIEVED', 'RETIRED']);
export const ROLE_INTENTS = Object.freeze(['solo', 'unit', 'appear']);
export const PERFORMANCE_ROLES = Object.freeze(['solo_headliner', 'unit_lead', 'guest']);
export const VENUE_CLASSES = Object.freeze(['livehouse', 'hall', 'arena', 'symbolic', 'dome']);
export const CONDITIONS = Object.freeze(['subscribers', 'original_views', 'performance', 'anime_op', 'official_game']);

// 開始設定の初期の夢の対象の規則（D4）。種類ごとに1つ。
export const SETUP_TARGET_RULES = Object.freeze({
  subscribers: { channel: 'first' },
  song: { song: 'any_own_original' },
  'performance': { 'performance': true },
  credit: { credit: 'anime_op' },
  game: { game: 'official_central' },
});

export function definitions(params) {
  return params.dreams;
}

export function defOf(params, id) {
  return params.dreams.find((d) => d.id === id) ?? null;
}

// 到達の記録 a が、夢 dream（定義 def）の条件を満たすか（D2の表、D4の対象）。
export function achievementMatches(params, def, dream, a) {
  switch (def.kind) {
    case 'subscribers':
      return a.conditionId === 'subscribers' && a.threshold === def.threshold
        && dream.target.kind === 'channel' && a.subjectId === dream.target.channelId;
    case 'song':
      return a.conditionId === 'original_views' && a.threshold === def.threshold
        && (dream.target.releaseId === null || dream.target.releaseId === a.subjectId);
    case 'performance':
      return a.conditionId === 'performance' && (params.roles[dream.role] ?? []).includes(a.role)
        && (def.venueClass === 'any' || def.venueClass === a.venueClass);
    case 'credit':
      return a.conditionId === 'anime_op';
    case 'game':
      return a.conditionId === 'official_game';
    default:
      return false;
  }
}

// 本人の適格なオリジナル曲か（D6）。種類・公開・公式・フル尺・主な歌唱者と、この人生のチャンネルにあること。
export function isEligibleOriginal(state, r) {
  if (r.kind !== 'music_original' || r.status !== 'published') return false;
  const d = r.data;
  if (!d || d.official !== true || d.fullLength !== true || d.mainVocal !== true) return false;
  return state.channels.some((c) => c.id === r.channelId);
}

// 開始設定の初期の夢（runSetup.dream）の形の問題の一覧（D4）。null は未設定で正しい。
export function setupDreamProblems(params, value) {
  if (value === null || value === undefined) return [];
  const out = [];
  if (typeof value !== 'object' || Array.isArray(value)) return ['runSetup.dream must be null or an object'];
  for (const key of Object.keys(value)) {
    if (!['definitionId', 'role', 'target'].includes(key)) out.push(`runSetup.dream has an unknown field ${key}`);
  }
  const def = defOf(params, value.definitionId);
  if (!def) return [...out, `runSetup.dream.definitionId is not a dream: ${value.definitionId}`];
  if (def.kind === 'performance') {
    if (!(value.role === undefined || value.role === null || ROLE_INTENTS.includes(value.role))) out.push('runSetup.dream.role is invalid');
  } else if (!(value.role === undefined || value.role === null)) out.push('runSetup.dream.role is only for performance dreams');
  const rule = SETUP_TARGET_RULES[def.kind];
  const target = value.target ?? rule;
  if (JSON.stringify(target) !== JSON.stringify(rule)) out.push(`runSetup.dream.target must be ${JSON.stringify(rule)}`);
  return out;
}
