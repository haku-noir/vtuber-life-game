// 別年代の人物（ERA D10、仕様16.1〜16.2、32.5）。差込口 setup.relocate の中身。
// 生成直後の開始設定を写し、開始日と誕生日を同じ年数だけずらす（同じ年齢の人を別の年に置く）。
// 経歴の記録（相対年齢）、初期能力、基本気質とハッシュ、普段の言い回し、仕事、暮らし、初期資金、世帯、
// Vの設定は変えない。モデルの方式と初期の所属は年代の領域が世界の部分で決め直す。

import { ageOn, fromDay, isLeapYear, toDay } from '../core/calendar.js';
import { monthsBetween } from './person.js';

function shiftYears(day, years) {
  const d = fromDay(day);
  const y = d.y + years;
  return toDay(y, d.m, d.m === 2 && d.d === 29 && !isLeapYear(y) ? 28 : d.d);
}

const clone = (v) => JSON.parse(JSON.stringify(v));

export function relocate({ params, setup, startYear }) {
  const from = setup.person.startYear;
  if (!params.start.years.includes(startYear)) throw new RangeError(`startYear must be one of ${params.start.years.join(', ')}: ${startYear}`);
  if (startYear === from) throw new RangeError('startYear must differ from the current start year');
  const years = startYear - from;
  const person = clone(setup.person);
  person.startYear = startYear;
  person.startDate = shiftYears(setup.person.startDate, years);
  // 2月29日をずらしたときも、開始時の満年齢と月齢が元と同じになる誕生日にする。
  let birthDay = shiftYears(setup.person.birthDay, years);
  for (const delta of [0, -1, 1, -2, 2]) {
    const b = birthDay + delta;
    if (ageOn(b, person.startDate) === person.ageAtStart && monthsBetween(b, person.startDate) === person.ageMonthsAtStart) {
      birthDay = b;
      break;
    }
  }
  person.birthDay = birthDay;
  return {
    person,
    runSetup: clone(setup.runSetup),
    provenance: { ...clone(setup.provenance), relocated: { fromYear: from, toYear: startYear } },
  };
}
