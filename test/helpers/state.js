// 試験の補助（核）: 状態の比較に使うハッシュ（ARCHITECTURE D12）。
// makeGame・runToEnd・withPeriodSlot は、境界の進行を作る核の作業で足す。

import { hashJson } from '../../src/core/hash.js';

export function stateHash(state) {
  return hashJson(state);
}
