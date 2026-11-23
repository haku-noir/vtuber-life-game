// 提供名の公開前の検査（ERA D14、仕様24.3〜24.4）。repo の直下で `node tools/check-names.js` を実行する。
// 公開して配る版の検査は `--release`（APPROVED_FOR_RELEASE で期限内の名前だけを許す）。誤りがあれば終了コード1。
// 名前の台帳 names/ledger.json と、台帳の sources に挙げた調整値のファイルだけを読む。ネットワークは使わない。

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkLedger } from '../src/era/names.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function runCheck({ mode = 'dev', today = null } = {}) {
  const ledger = JSON.parse(readFileSync(join(root, 'names', 'ledger.json'), 'utf8'));
  const files = {};
  for (const src of ledger.sources ?? []) files[src.file] = JSON.parse(readFileSync(join(root, src.file), 'utf8'));
  return checkLedger({ ledger, files, mode, today });
}

function todayIso() {
  // 道具は Node で動くので時計を読んでよい（src/ の計算は時計を使わない）。期限の判定にだけ使う。
  return new Date().toISOString().slice(0, 10);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv.includes('--release') ? 'release' : 'dev';
  const result = runCheck({ mode, today: todayIso() });
  console.log(`名前の検査（${mode === 'release' ? '公開して配る版' : '普段'}）: 照らした提供名 ${result.used.length} 件`);
  for (const w of result.warnings) console.log(`  注意: ${w}`);
  for (const e of result.errors) console.log(`  誤り: ${e}`);
  if (result.errors.length > 0) {
    console.log(`通りません（誤り ${result.errors.length} 件）。`);
    process.exitCode = 1;
  } else console.log('通りました。');
}
