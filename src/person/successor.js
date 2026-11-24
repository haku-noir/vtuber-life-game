// 後継の名義のVの設定（ERA D8、仕様15.2）。差込口 personaInit の中身。
// 名前は台帳のテスト用のIDのうち、この人生でまだ使っていないもの。見た目は前の名義と違う組を選ぶ。
// 見せたいキャラは自然体、キャラ設定は開始時と同じ規則で引く（乱数は世界シードと名義の id の鍵）。
// 人物（中の人）の値は変えない。

import { hash32 } from '../core/hash.js';
import { generateV } from './vsetup.js';

export function buildSuccessor(ctx, { personaId, fromPersona }) {
  const params = ctx.params;
  const v = params.v;
  const setup = ctx.state.setup;
  const used = new Set(ctx.persona.list().map((p) => p.label));
  const free = v.nameLedger.filter((n) => !used.has(n.value));
  const names = free.length > 0 ? free : v.nameLedger;
  const name = names[ctx.rng.weighted(names.map(() => 1), 'successor', personaId, 'name')];
  const before = fromPersona.settings && fromPersona.settings.appearance ? fromPersona.settings.appearance.id : setup.runSetup.appearance.id;
  const others = v.appearance.filter((a) => a.id !== before);
  const looks = others.length > 0 ? others : v.appearance;
  const look = looks[ctx.rng.weighted(looks.map((a) => a.weight), 'successor', personaId, 'look')];
  const drawn = generateV(params, hash32(`successor|${personaId}`, ctx.state.run.seeds.world), setup.person);
  return {
    label: name.value,
    nameId: name.id,
    appearance: { id: look.id, hair: look.value.hair, outfit: look.value.outfit, color: look.value.color },
    personaStyle: { primary: v.personaStyleDefault.primary, secondary: v.personaStyleDefault.secondary },
    characterProfile: drawn.characterProfile,
    characterFacts: drawn.characterFacts,
  };
}
