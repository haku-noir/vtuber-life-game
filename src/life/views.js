// 画面用の読取り（LIFE D12）。確定済みの状態だけから作る（核が写しを凍結して返す）。

import { ageOn, toIso, ym } from '../core/calendar.js';
import { mainPersona } from './state.js';
import { slotWeights } from './time.js';
import {
  PROFILE_LABELS, REGION_LABELS, SUPPORT_CARD, hiatusLabel, householdLabel, personLabel, relationLabel, render, slotsLabel, yen, ymJa,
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
  const out = {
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
    preparing: persona.status === 'preparing' ? { label: persona.label, debutYm: ym(Math.min(persona.debutDay, state.run.endDate - 1)) } : null,
    hiatus: life.hiatus && persona.status === 'hiatus' ? {
      kind: life.hiatus.kind,
      label: hiatusLabel(life.hiatus.kind),
      sinceYm: ym(life.hiatus.sinceDay),
      returnYm: life.hiatus.returnDay !== null && life.hiatus.returnDay !== undefined ? ym(Math.min(life.hiatus.returnDay, state.run.endDate - 1)) : null,
    } : null,
  };
  return { title: '今の暮らし', rows: displayRows(out), ...out };
}

const ymText = ymJa;

// 画面がそのまま出せる行（題と値の組。すべて日本語）。UI はこの rows を出し、ほかの欄は判断用の値として使う。
function displayRows(v) {
  const rows = [];
  const job = `${v.job.label}${v.job.detail ? `（${v.job.detail}）` : ''}${v.job.hoursPerWeek > 0 ? `、週${v.job.hoursPerWeek}時間` : ''}${v.job.incomeYen > 0 ? `、月収${yen(v.job.incomeYen)}` : ''}${v.job.extraWork ? '（アルバイトを増やしている）' : ''}`;
  rows.push({ label: '仕事', value: job });
  let home = v.home.label;
  if (v.home.apart) home += '（本人は単身で首都圏に移っている）';
  else if (v.home.commute) home += '（必要な時だけ首都圏に通う）';
  rows.push({ label: '住まい', value: home });
  rows.push({ label: '世帯', value: v.household.label });
  if (v.time) {
    rows.push({ label: '直近の週の時間', value: `自由な時間${v.time.freeHours}時間のうち、活動に使える時間${v.time.availableHours}時間、活動に使った時間${v.time.activityHours}時間、私生活${v.time.privateHours}時間` });
  }
  if (v.slotsLabel) rows.push({ label: '活動しやすい時間帯', value: v.slotsLabel });
  const people = v.people.filter((x) => x.kind !== 'acquaintance').map((x) => `${x.label}（${x.relation}）`);
  rows.push({ label: '身近な人', value: people.length > 0 ? people.join('、') : 'いない' });
  if (v.preparing) rows.push({ label: '活動', value: `新しい名義「${v.preparing.label}」のデビューを準備している（${ymText(v.preparing.debutYm)}の予定）` });
  if (v.hiatus) rows.push({ label: '休止', value: `${v.hiatus.label}（${ymText(v.hiatus.sinceYm)}から${v.hiatus.returnYm ? `、${ymText(v.hiatus.returnYm)}に戻る予定` : ''}）` });
  return rows;
}

// 支援の案内カード life.supportCard（12.9、LIFE D5）。引数なしで題と本文を返す。
export function supportCardView() {
  return { title: SUPPORT_CARD.title, body: SUPPORT_CARD.body };
}

// 暮らしの年表 life.timeline（LIFE D12）: 年表の行を日付の順に、日本語の文で返す。
export function timelineView({ state }) {
  const life = state.areas.life;
  if (!life) return [];
  return life.history.map((h) => ({ id: h.id, date: toIso(h.day), ym: ym(h.day), kind: h.kind, text: render('life.history', { row: h.kind, ...h.data }) }));
}
