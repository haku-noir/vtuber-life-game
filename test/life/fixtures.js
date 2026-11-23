// 生活の試験の補助: PERSON.md の「他の領域に渡すもの」の形の開始設定と、生活と仮の人物・活動の組。
// 人物と活動の実装はまだ使わず、核の補助（stubSetup、stubPerson、withPeriodSlot）で作る。

import { addMonths, toDay } from '../../src/core/calendar.js';
import { stubPerson, stubSetup } from '../helpers/stubAreas.js';
import { makeGame, withPeriodSlot } from '../helpers/game.js';
import { loadParamFiles } from '../helpers/params.js';
import life from '../../src/life/index.js';

export const START = toDay(2020, 4, 10);

export function lifeSetup({
  seed = 1,
  startDate = START,
  profile = 'salary',
  incomeYen = 220000,
  hoursPerWeek = 40,
  region = 'regional_city',
  livingCostYen = 90000,
  openingBalanceYen = 300000,
  ageAtStart = 25,
  sociability = 0.5,
  household = {},
} = {}) {
  const base = stubSetup({ seed, startDate, openingBalanceYen, livingCostYen });
  const ageMonthsAtStart = ageAtStart * 12 + 3;
  base.person = {
    ...base.person,
    startYear: 2020,
    birthDay: addMonths(startDate, -ageMonthsAtStart),
    ageAtStart,
    ageMonthsAtStart,
    background: { id: 'BG18', category: 'office', kind: 'employment', lifeProfile: profile, label: '事務の仕事' },
    work: { profile, backgroundId: 'BG18', monthlyIncomeYen: incomeYen, hoursPerWeek },
    life: { region, motivation: 'hobby', livingCostYen, openingBalanceYen },
    household: { status: 'single', singleParent: false, partner: null, children: [], birthRole: 'not_applicable', ...household },
    coreDisposition: {
      sociability, caution: 0.5, planning: 0.5, expressiveness: 0.5, competitiveness: 0.5, curiosity: 0.5, careOrientation: 0.5, feedbackSensitivity: 0.5,
    },
    affiliation: 'independent',
  };
  return base;
}

// 既婚・同居のパートナーと子（開始時の月齢）を持つ世帯。
export function familyHousehold(childMonths = [], { careShare = 0.5, birthRole = 'partner' } = {}) {
  return {
    status: 'married',
    singleParent: false,
    partner: { id: 'np1', cohabiting: true, incomeBand: 'mid', careShare, goodness: 70 },
    children: childMonths.map((m, i) => ({ id: `nc${i + 1}`, ageMonthsAtStart: m })),
    birthRole,
  };
}

// 生活と、仮の人物、活動に使った時間を書く仮の活動。hours(ctx) は期間に使った時間（省略なら0）。
export function lifeAreas(hours = () => 0) {
  return [stubPerson, withPeriodSlot('activityHours', (ctx) => ({ total: hours(ctx) })), life];
}

// 調整値のファイルの写しに、生活の値の一部を上書きする（{ 'choices.homeMove': { monthly: 1 } } は値の欄に混ぜる）。
export function paramsWith(edits = {}) {
  const files = loadParamFiles();
  const life = JSON.parse(JSON.stringify(files.life));
  for (const [name, value] of Object.entries(edits)) {
    const entry = life.entries[name];
    if (!entry) throw new Error(`no life param ${name}`);
    entry.value = value !== null && typeof value === 'object' && !Array.isArray(value) ? { ...entry.value, ...value } : value;
  }
  return { ...files, life };
}

export function lifeGame({ setup = lifeSetup(), hours, params, areas } = {}) {
  return makeGame({ setup, areas: areas ?? lifeAreas(hours), ...(params ? { params } : {}) });
}

// 選択待ちになるまで進める（月の上限まで）。choiceId を渡すとその選択まで進め、ほかの選択は first の答えで答える。
export function advanceToChoice(game, choiceId, { maxSteps = 3000, answer = (p) => p.instance.options[0].id } = {}) {
  for (let i = 0; i < maxSteps; i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (!choiceId || p.choiceId === choiceId) return p;
      game.choose(p.decisionId, answer(p));
    } else if (game.status === 'RUNNING') game.advance();
    else return null;
  }
  return null;
}

// 関係の危機（EV95）が出るまで、相手の緊張度をちょうど tension に、予兆の回数を2以上に保って進める（試験用。
// 予定の日に条件を確かめ直すので、月ごとの抽選の日が月の後ろでも条件が残るようにする）。ほかの選択は最初の選択肢で答える。
// 選択は期間を進める前に出るので、出たときの緊張度は tension のまま。
export function advanceWithTension(game, personId, tension, { maxSteps = 3000 } = {}) {
  for (let i = 0; i < maxSteps; i += 1) {
    if (game.status === 'CHOICE') {
      const p = game.state.pending;
      if (p.choiceId === 'life.rel.crisis') return p;
      game.choose(p.decisionId, p.instance.options[0].id);
    } else if (game.status === 'RUNNING') {
      const partner = game.state.areas.life ? game.state.areas.life.people.find((x) => x.id === personId) : undefined;
      if (partner && partner.state !== 'ended') {
        partner.tension = tension;
        partner.hintCount = Math.max(partner.hintCount, 2);
      }
      game.advance();
    } else return null;
  }
  return null;
}

// 期間ごとの timeBudget を集める仮の活動（life の period 10 の後、period 20 で読む）。
export function capturingGame({ setup = lifeSetup(), hours = () => 0 } = {}) {
  const budgets = [];
  const game = makeGame({
    setup,
    areas: lifeAreas((ctx) => {
      budgets.push({ from: ctx.from, to: ctx.to, ...ctx.period.timeBudget });
      return hours(ctx);
    }),
  });
  return { game, budgets };
}

// 暦月の数だけ進める（選択はない）。
export function advanceMonths(game, months) {
  const start = game.state.run.date;
  const target = addMonths(start, months);
  while (game.status === 'RUNNING' && game.state.run.date < target) game.advance();
}
