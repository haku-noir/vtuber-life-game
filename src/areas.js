// 組み込む領域の一覧（ARCHITECTURE D1）。持ち主は核。各領域の中身は src/<領域>/ の持ち主が書く。
// 順は開始の slice.init を呼ぶ順（person、era、activity、life、dream、expression）。

import person from './person/index.js';
import era from './era/index.js';
import activity from './activity/index.js';
import life from './life/index.js';
import dream from './dream/index.js';
import expression from './expression/index.js';

export const AREAS = Object.freeze([person, era, activity, life, dream, expression]);
