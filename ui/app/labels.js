// 画面が持つ文（UI D14）: 核の値の名前、停止の理由、読込みの拒否の理由。
// 出来事・選択・人物・作品・暮らしの文は、領域の読取りの文をそのまま出す。

export const PERSONA_STATUS = Object.freeze({ preparing: '準備中', active: '活動中', hiatus: '休止中', ended: '活動終了' });

export const LIVE_MODE = Object.freeze({ off: '生配信はしない', one_off: '単発の配信', regular: '定期的に配信' });

// 名義の形式（核の器の値）。活動の読取り activity.policy があればそちらの名前を使う。
export const FORMAT = Object.freeze({ video: '動画', shorts: 'ショート動画', music: '楽曲', stream: '配信' });

export const REASON = Object.freeze({
  manual: '停止中',
  hidden: '画面が隠れています',
  choice: '選択を待っています',
  end: '観察は終わりました',
  error: '問題が起きました',
});

export const END_REASON = Object.freeze({
  final_end: '活動を終えました',
  period_limit: '観察の期間の終わり（まだ活動中）',
  observer_end: '観察を終えました（まだ活動中）',
});

export const LOAD_REASON = Object.freeze({
  not_a_save: 'VTuberの一生の保存ではありません。',
  corrupt: '保存が壊れているため読み込めません。',
  other_version: '別の版の保存なので、この版では読み込めません。新しい人生を始めてください。',
  invalid_state: '保存の中身に矛盾があるため読み込めません。',
  none: '続きの保存がありません。',
  unavailable: 'このブラウザでは保存を読めません。',
  too_large: 'ファイルが大きすぎるため読み込みません。',
  unreadable: 'ファイルを読めませんでした。',
});

export const SAVE_FAILED = '保存できませんでした。ファイルに書き出してください。';
export const STORAGE_NOTE = 'ブラウザの保存は、ブラウザの設定や掃除で消えることがあります。大切な人生はファイルに書き出してください。';

// 能力の軸（核の軸のid。仕様8.1の順と名前）。
export const SKILL_AXES = Object.freeze([
  ['singing', '歌唱'],
  ['drawing', '画力'],
  ['dance', 'ダンス・身体表現'],
  ['gaming', 'ゲーム'],
  ['talk', 'トーク・実況'],
  ['collaboration', 'コラボ・掛け合い'],
  ['planning', '企画・構成'],
  ['editing', '編集・制作'],
]);

export function speedLabel(x) {
  return `${x}倍`;
}
