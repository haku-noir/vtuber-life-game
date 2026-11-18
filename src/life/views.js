// 画面用の読取り（LIFE D12）。確定済みの状態だけから作る（核が写しを凍結して返す）。

import { ageOn, ym } from '../core/calendar.js';
import { mainPersona } from './state.js';
import { slotWeights } from './time.js';
import {
  PROFILE_LABELS, REGION_LABELS, SUPPORT_CARD, hiatusLabel, householdLabel, personLabel, relationLabel, slotsLabel,
} from './text.js';

const hours = (x) => Math.round(x);

// 今の暮らしの要約 life.status（観察の画面の横の欄。UI D3）。
export function statusView({ state, params }) {
  const life = state.areas.life;
  if (!life) return null;
  const day = Math.min(state.run.date, state.run.endDate - 1);
  const job = life.job;
  const unchanged = job.sinceDay === state.run.startDate && job.profile === state.setup.person.work.profile;
  const childAges = life.household.children
    .filter((c) => c.birthDay <= day)
    .sort((a, b) => a.birthDay - b.birthDay)
    .map((c) => ageOn(c.birthDay, day));
  const last = life.recentWeeks.length > 0 ? life.recentWeeks[life.recentWeeks.length - 1] : null;
  const slots = slotWeights(life, day, params);
  const persona = mainPersona(state);
  return {
    job: {
      profile: job.profile,
      label: PROFILE_LABELS[job.profile],
      detail: unchanged && state.setup.person.background ? state.setup.person.background.label ?? null : null,
      hoursPerWeek: hours(job.hoursPerWeek + (job.extra ? job.extra.hoursPerWeek : 0)),
      incomeYen: job.incomeYen + (job.extra ? job.extra.incomeYen : 0),
      extraWork: job.extra !== null,
    },
    home: {
      region: life.home.region,
      label: REGION_LABELS[life.home.region],
      commute: life.home.commute,
      apart: life.home.apart,
      metro: life.home.region === 'metropolitan_area' || life.home.apart,
    },
    household: {
      status: life.household.status,
      label: householdLabel(life.household, childAges),
      childAges,
    },
    time: last ? {
      weekIndex: last.index,
      freeHours: hours(last.freeHours),
      availableHours: hours(last.availableHours),
      activityHours: hours(last.activityHours),
      privateHours: hours(last.privateHours),
    } : null,
    slots,
    slotsLabel: slotsLabel(slots),
    people: life.people
      .filter((x) => x.state !== 'ended')
      .map((x) => ({ id: x.id, kind: x.kind, label: personLabel(x), sinceYm: ym(x.sinceDay), relation: relationLabel(x) })),
    hiatus: life.hiatus && persona.status === 'hiatus' ? {
      kind: life.hiatus.kind,
      label: hiatusLabel(life.hiatus.kind),
      sinceYm: ym(life.hiatus.sinceDay),
      returnYm: life.hiatus.returnDay !== null && life.hiatus.returnDay !== undefined ? ym(Math.min(life.hiatus.returnDay, state.run.endDate - 1)) : null,
    } : null,
  };
}

// 支援の案内カード life.supportCard（12.9、LIFE D5）。引数なしで題と本文を返す。
export function supportCardView() {
  return { title: SUPPORT_CARD.title, body: SUPPORT_CARD.body };
}
