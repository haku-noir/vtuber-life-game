// 組み込む領域の一覧（ARCHITECTURE D1）。持ち主は核。各領域の中身は src/<領域>/ の持ち主が書く。

import person from './person/index.js';
import activity from './activity/index.js';
import life from './life/index.js';

export const AREAS = Object.freeze([person, activity, life]);
