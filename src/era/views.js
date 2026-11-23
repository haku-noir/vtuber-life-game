// 結果の振り返りの節「所属と時代」と、画面用の読取り era.now・era.premise（ERA D15）。

import { parseIso } from '../core/calendar.js';
import { agencyOf, agencyText, isFuture, modelText, periodAt, sizeAt, unlockDay } from './common.js';
import { replacementText } from './setup.js';
import { careerOf } from './world.js';

function currentPersona(state) {
  for (let i = state.personas.length - 1; i >= 0; i -= 1) if (state.personas[i].status !== 'ended') return state.personas[i];
  return state.personas[state.personas.length - 1];
}

function affiliationLabel(params, world, career, day) {
  const agency = agencyOf(world, career.agencyId);
  const size = agency ? sizeAt(agency, day) : null;
  return size ? agencyText(params, agency, size) : '個人で活動';
}

// era.now: 今の名義の所属・契約・モデル・時代の区分。
export function nowView({ state, params }) {
  const world = state.setup.world;
  const day = Math.min(state.run.date, state.run.endDate - 1);
  const persona = currentPersona(state);
  const career = careerOf(params, state.setup, state.areas.era, persona);
  const period = periodAt(params, day);
  const contractLabel = career.contract === 'support' ? '支援の契約（名義は本人のもの）' : career.contract === 'talent' ? '専属の契約（名義は事務所のもの）' : null;
  const affiliation = affiliationLabel(params, world, career, day);
  const model = modelText(params, career.model);
  return {
    personaId: persona.id,
    period: period.id,
    periodLabel: period.label,
    future: isFuture(params, day),
    affiliation,
    contract: contractLabel,
    model,
    rows: [
      { label: '時代', value: `${period.label}${isFuture(params, day) ? '（架空の将来）' : ''}` },
      { label: '所属', value: affiliation },
      ...(contractLabel ? [{ label: '契約', value: contractLabel }] : []),
      { label: 'モデル', value: model },
    ],
  };
}

// era.premise: 開始年と区分、元の人生の開始年、前提の行、置換の文。
export function premiseView({ state, params }) {
  const world = state.setup.world;
  const start = state.setup.person.startDate;
  const period = periodAt(params, start);
  const aff = world.initial.affiliation;
  return {
    startYear: world.startYear,
    period: period.id,
    periodLabel: period.label,
    baseStartYear: world.base ? world.base.startYear : null,
    rows: [
      { label: '開始の年', value: `${world.startYear}年（${period.label}）` },
      { label: '初期の所属', value: aff ? affiliationLabel(params, world, aff, start) : '個人で活動' },
      { label: 'モデルの方式', value: modelText(params, world.avatar) },
    ],
    replacements: world.replacements.map((r) => replacementText(params, world, r)),
  };
}

// 結果の振り返りの節（番号70）。
export function eraSummary(ctx) {
  const params = ctx.params;
  const state = ctx.state;
  const world = state.setup.world;
  const s = state.areas.era;
  const start = state.setup.person.startDate;
  const period = periodAt(params, start);
  const blocks = [{ type: 'text', textKey: 'era.summary.start', args: { year: world.startYear, period: period.label, affiliation: world.initial.affiliation ? affiliationLabel(params, world, world.initial.affiliation, start) : '個人で活動', model: modelText(params, world.avatar) } }];
  const rows = s.history.filter((h) => !h.kind.startsWith('start')).map((h) => {
    const agency = agencyOf(world, h.agencyId);
    return { date: h.day, textKey: `era.h.${h.kind}`, args: { ...h.args, agency: agency ? agency.label : null } };
  });
  if (rows.length) blocks.push({ type: 'rows', rows });
  const unlock = unlockDay(params, 'shorts');
  if (unlock !== null && start < unlock && state.run.date >= unlock) blocks.push({ type: 'text', textKey: 'era.summary.unlock', args: {} });
  if (state.run.date >= parseIso(params.futureFrom)) blocks.push({ type: 'text', textKey: 'era.summary.future', args: {} });
  return { titleKey: 'era.summary.title', args: {}, blocks };
}
