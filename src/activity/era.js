// 年代と所属の倍率（ERA D2、D4、D6）。世界の値 ctx.world.at(day, 名義id) から、活動の計算に掛ける値を作る。
// どれも1つの経路にだけ効く: 公開の日の発見の基準 b（普及・3Dの表現・所属の宣伝）、制作の時間と費用（3Dと支援）。

// 公開の日の発見の基準 b に掛ける倍率。
export function eraReach(world, kind, params) {
  const reach = world.spread.reach[kind] ?? 1;
  const p = world.persona;
  const kinds3d = params ? params.model3d.production.kinds : ['video', 'stream_video'];
  const m3 = p.model.mode === '3d' && kinds3d.includes(kind) ? world.spread.model3dVideo : 1;
  const s = p.support;
  const promotion = p.agency ? (s.promotionKinds.includes(kind) ? s.promotion : (s.offKindPromotion ?? 1)) : 1;
  return reach * m3 * promotion;
}

// 制作1件の時間と本人が払う制作費（3Dで作る種類は時間×hoursFactor と使う費用を足し、所属先の支援の割合を除く）。
export function productionSpec(params, world, kind) {
  const base = params.kinds[kind];
  const m = params.model3d.production;
  const uses3d = world.persona.model.mode === '3d' && m.kinds.includes(kind);
  const hours = base.productionHours * (uses3d ? m.hoursFactor : 1);
  const fullYen = base.productionCostYen + (uses3d ? m.useCostYen : 0);
  return { hours, costYen: ownCost(fullYen, world.persona.support.costShare), uses3d };
}

// 本人が払う額（円未満は切り捨て。割合の掛け算の小数の誤差で1円少なくならないように、わずかに足してから切り捨てる）。
export function ownCost(yen, costShare) {
  return Math.floor(yen * (1 - costShare) + 1e-9);
}
