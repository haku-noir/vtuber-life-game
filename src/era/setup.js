// 開始設定の世界の部分（ERA D1、D4、D5、D7、D10）。年表、初期の所属、モデルの方式、別年代の置換、由来。
// 差込口 worldSetup の build・describe・options の中身。

import { fromDay } from '../core/calendar.js';
import { bindRng } from '../core/rng.js';
import {
  MODES, agencyOf, agencyText, drawModel, fits, isFuture, modelText, periodAt, sizeAt, unlockDay,
} from './common.js';
import { buildTimeline } from './timeline.js';

// 練習・経験の最長の年数（P-18a の初期所属の条件）。経歴の記録は相対年齢の月（PERSON D3）。
export function practiceYears(person) {
  const career = person.career;
  if (!career) return 0;
  const age = person.ageMonthsAtStart;
  const records = [...(career.experience ?? []), ...[...(career.employment ?? []), ...(career.education ?? [])].filter((r) => Array.isArray(r.axes) && r.axes.length > 0)];
  let best = 0;
  for (const r of records) {
    if (!Number.isFinite(r.startAgeMonths)) continue;
    const end = r.endAgeMonths ?? age;
    best = Math.max(best, Math.floor(Math.max(0, end - r.startAgeMonths) / 12));
  }
  return best;
}

// 初期の所属（ERA D7。世界シードの鍵 era|initialAffiliation・era|initialAgency）。
function initialAffiliation(params, seeds, person, runSetup, agencies) {
  const day = person.startDate;
  const year = fromDay(day).y;
  const rng = bindRng('era', seeds.world);
  const practice = practiceYears(person);
  const open = agencies.filter((a) => sizeAt(a, day) !== null);
  const small = open.filter((a) => ['small', 'mid'].includes(sizeAt(a, day)));
  const large = open.filter((a) => sizeAt(a, day) === 'large');
  const w = params.initial.weights;
  const classes = [['independent', w.independent, []]];
  if (year >= params.initial.minYear.small && practice >= params.initial.minPracticeYears.small && small.length > 0) classes.push(['small', w.small, small]);
  if (year >= params.initial.minYear.large && practice >= params.initial.minPracticeYears.large && large.length > 0) classes.push(['large', w.large, large]);
  const [cls, , candidates] = classes[rng.weighted(classes.map((c) => c[1]), 'initialAffiliation')];
  if (cls === 'independent') return null;
  const ws = candidates.map((a) => (fits(params, a, runSetup.persona.format) ? params.initial.fitWeight : 1));
  const agency = candidates[rng.weighted(ws, 'initialAgency')];
  return { agencyId: agency.id, contract: params.contract.sizes[sizeAt(agency, day)].type };
}

const sameModel = (a, b) => a.mode === b.mode && a.environment === b.environment;

// 別年代の置換（ERA D10）: 元の世界と違った項目と、形式の置換。
function replacementsOf(params, base, world, person, runSetup) {
  const out = [{ item: 'period', from: base.period, to: world.period, fromYear: base.startYear, toYear: world.startYear }];
  const unlock = unlockDay(params, 'shorts');
  if (runSetup.persona.format === 'shorts' && unlock !== null && person.startDate < unlock) {
    out.push({ item: 'shortVideo', unlockYm: params.features.find((f) => f.id === 'shorts').unlockDate.slice(0, 7) });
  }
  if (!sameModel(base.avatar, world.avatar)) out.push({ item: 'avatar', from: base.avatar, to: world.avatar });
  const a = base.initial.affiliation;
  const b = world.initial.affiliation;
  if ((a ? a.agencyId : null) !== (b ? b.agencyId : null)) out.push({ item: 'affiliation', from: a ? a.agencyId : null, to: b ? b.agencyId : null });
  return out;
}

// worldSetup.build: seeds.v は引き直しの回数で作り直したVシード、base は別年代の元の世界、overrides.avatarMode は固定したモデルの方式。
export function buildWorld({ params, seeds, person, runSetup, base, overrides }) {
  const day = person.startDate;
  const agencies = base ? base.agencies : buildTimeline(params, seeds.world);
  const period = periodAt(params, day);
  const affiliation = initialAffiliation(params, seeds, person, runSetup, agencies);
  let avatar = drawModel(params, seeds.v, day, ['avatar'], affiliation !== null);
  let how = 'era_weights';
  const mode = overrides ? overrides.avatarMode : undefined;
  if (mode !== undefined) {
    if (!MODES.includes(mode)) throw new RangeError(`avatar mode must be ${MODES.join('/')}: ${mode}`);
    if (mode !== avatar.mode) {
      const env = mode === '3d' ? (affiliation ? 'agency' : drawModel(params, seeds.v, day, ['avatar'], false).environment ?? 'self_made') : null;
      avatar = { mode, environment: env };
    }
    how = 'player';
  }
  const world = {
    startYear: fromDay(day).y,
    period: period.id,
    future: isFuture(params, day),
    agencies,
    initial: { affiliation },
    avatar,
    provenance: {
      'world.avatar.mode': { method: how, class: how === 'player' ? 'プレイヤー' : '仮置き', from: ['avatar.weights', 'avatar.environment3d'], basis: 'ERA D4' },
      'world.affiliation': { method: 'weighted', class: '仮置き', from: ['initial.weights', 'initial.minYear', 'initial.minPracticeYears', 'initial.fitWeight'], basis: 'ERA D7、P-18a' },
    },
    base: base ? { startYear: base.startYear, period: base.period } : null,
    replacements: [],
  };
  if (base) world.replacements = replacementsOf(params, base, world, person, runSetup);
  return world;
}

// 置換の行の文（確認カードと比較の画面）。
export function replacementText(params, world, r) {
  const periodLabel = (id) => (params.periods.find((p) => p.id === id) ?? { label: id }).label;
  const agencyLabel = (id) => {
    const a = agencyOf(world, id);
    return a ? a.label : '個人';
  };
  if (r.item === 'period') return `時代: ${periodLabel(r.from)}（${r.fromYear}年）→ ${periodLabel(r.to)}（${r.toYear}年）`;
  if (r.item === 'shortVideo') {
    const [y, m] = r.unlockYm.split('-').map(Number);
    return `短い作品: Shorts のない年なので、通常の公開先に短い動画として出す。${y}年${m}月（ゲーム上の仮の時期）から Shorts を使う`;
  }
  if (r.item === 'avatar') return `モデルの方式: ${modelText(params, r.from)} → ${modelText(params, r.to)}（モデルの入手経路は年代の機会）`;
  if (r.item === 'affiliation') return `初期の所属: ${agencyLabel(r.from)} → ${agencyLabel(r.to)}（その年にあった事務所と募集）`;
  return r.item;
}

function affiliationText(params, world, day) {
  const aff = world.initial.affiliation;
  if (!aff) return '個人で活動';
  const a = agencyOf(world, aff.agencyId);
  return agencyText(params, a, sizeAt(a, day));
}

// worldSetup.describe: 確認カードに足す行。
export function describeWorld({ params, setup }) {
  const world = setup.world;
  const day = setup.person.startDate;
  const period = periodAt(params, day);
  const rows = [
    { label: '時代', value: `${period.label}（${world.startYear}年）${world.future ? '・架空の将来' : ''}` },
    { label: '所属', value: affiliationText(params, world, day) },
    { label: 'モデル', value: modelText(params, world.avatar) },
  ];
  return {
    rows,
    alternate: world.base ? { baseStartYear: world.base.startYear, title: `同じ人を${world.startYear}年に置きます` } : null,
    replacements: world.replacements.map((r) => replacementText(params, world, r)),
  };
}

// worldSetup.options: 開始前の設定の「見た目」の組の項目（CHARACTER D5）。
export function worldOptions({ params, setup }) {
  const l = params.avatar.labels;
  return [{ key: 'world.avatar.mode', group: 'look', value: setup.world.avatar.mode, candidates: MODES.map((id) => ({ id, label: l[id] })) }];
}
