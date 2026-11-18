import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as cal from '../../src/core/calendar.js';

const MS_PER_DAY = 86400000;
// 試験では Date を照合の基準にだけ使う（計算の src/ は使わない）。
const oracle = (y, m, d) => Date.UTC(y, m - 1, d) / MS_PER_DAY;

test('core: 日番号と年月日の変換が1900〜2100年の全日で往復し、暦と一致する', () => {
  assert.equal(cal.toDay(1970, 1, 1), 0);
  assert.equal(cal.toIso(0), '1970-01-01');
  const first = cal.toDay(1900, 1, 1);
  const last = cal.toDay(2100, 12, 31);
  for (let day = first; day <= last; day += 1) {
    const { y, m, d } = cal.fromDay(day);
    if (cal.toDay(y, m, d) !== day || oracle(y, m, d) !== day) assert.fail(`mismatch at ${day}`);
  }
  assert.equal(cal.parseIso('2024-02-29'), oracle(2024, 2, 29));
  assert.throws(() => cal.parseIso('2023-02-29'), RangeError);
  assert.throws(() => cal.toDay(2023, 13, 1), RangeError);
});

test('core: うるう年と月の日数', () => {
  assert.equal(cal.isLeapYear(2000), true);
  assert.equal(cal.isLeapYear(2100), false);
  assert.equal(cal.isLeapYear(2024), true);
  assert.equal(cal.daysInMonth(2016, 2), 29);
  assert.equal(cal.daysInMonth(2019, 2), 28);
  assert.equal(cal.daysInMonth(2019, 4), 30);
  assert.equal(cal.ym(cal.toDay(2019, 4, 30)), '2019-04');
  assert.equal(cal.nextMonthStart(cal.toDay(2019, 12, 31)), cal.toDay(2020, 1, 1));
  assert.equal(cal.monthStart(cal.toDay(2019, 12, 31)), cal.toDay(2019, 12, 1));
});

test('core: n か月後はその日がなければ翌月1日、観察の終わりは180か月後', () => {
  assert.equal(cal.addMonths(cal.toDay(2016, 1, 31), 1), cal.toDay(2016, 3, 1));
  assert.equal(cal.addMonths(cal.toDay(2016, 1, 30), 1), cal.toDay(2016, 3, 1));
  assert.equal(cal.addMonths(cal.toDay(2016, 1, 29), 1), cal.toDay(2016, 2, 29));
  assert.equal(cal.addMonths(cal.toDay(2019, 11, 15), 3), cal.toDay(2020, 2, 15));
  assert.equal(cal.endDateFor(cal.toDay(2016, 3, 15), 180), cal.toDay(2031, 3, 15));
  assert.equal(cal.endDateFor(cal.toDay(2016, 2, 29), 180), cal.toDay(2031, 3, 1));
  assert.equal(cal.endDateFor(cal.toDay(2024, 2, 29), 180), cal.toDay(2039, 3, 1));
});

// 観察の範囲を境界で切った期間の列（核の進行と同じ切り方。D4）。
function periods(start, end, extra = []) {
  const out = [];
  let day = start;
  while (day < end) {
    const to = cal.nextBoundary(start, end, day, extra);
    out.push([day, to]);
    day = to;
  }
  return out;
}

const STARTS = [
  cal.toDay(2016, 1, 1),
  cal.toDay(2016, 2, 29),
  cal.toDay(2019, 12, 31),
  cal.toDay(2020, 2, 10),
  cal.toDay(2023, 7, 19),
  cal.toDay(2026, 12, 31),
];

test('AT23（一部）: 週は初公開日から連続する7日で、最後の端数週を partial として数える', () => {
  for (const start of STARTS) {
    const end = cal.endDateFor(start, 180);
    const days = end - start;
    const weeks = cal.weekCount(start, end);
    assert.equal(weeks, Math.ceil(days / 7));
    for (let k = 1; k <= weeks; k += 1) {
      const from = cal.weekStart(start, k);
      const to = Math.min(cal.weekStart(start, k + 1), end);
      const partial = to - from < 7;
      assert.equal(partial, k === weeks && days % 7 !== 0, `week ${k}`);
      assert.equal(cal.weekIndex(start, from), k);
      assert.equal(cal.weekIndex(start, to - 1), k);
    }
    assert.ok(weeks <= 783);
  }
});

test('AT23（一部）: 月をまたぐ週は月初で分かれ、1回の期間は1つの週と1つの暦月に収まる', () => {
  for (const start of STARTS) {
    const end = cal.endDateFor(start, 180);
    const list = periods(start, end);
    let splitWeeks = 0;
    let cursor = start;
    const perMonth = new Map();
    for (const [from, to] of list) {
      assert.equal(from, cursor, 'periods are contiguous');
      assert.ok(to > from);
      assert.equal(cal.weekIndex(start, from), cal.weekIndex(start, to - 1), 'one week');
      assert.equal(cal.ym(from), cal.ym(to - 1), 'one calendar month');
      if (to === cal.nextMonthStart(from) && to !== cal.nextWeekStart(start, from)) splitWeeks += 1;
      perMonth.set(cal.ym(from), (perMonth.get(cal.ym(from)) ?? 0) + (to - from));
      cursor = to;
    }
    assert.equal(cursor, end);
    assert.ok(splitWeeks > 100, 'weeks crossing a month start are split');
    const segments = cal.monthSegments(start, end);
    assert.deepEqual([...perMonth.entries()], segments.map((s) => [s.ym, s.observedDays]));
  }
});

test('AT23（一部）: うるう年の日を含み、180暦月を52×15週と同一視しない', () => {
  const start = cal.toDay(2016, 3, 1);
  const end = cal.endDateFor(start, 180);
  assert.equal(end - start, oracle(2031, 3, 1) - oracle(2016, 3, 1));
  assert.notEqual(end - start, 52 * 15 * 7);
  const segments = cal.monthSegments(start, end);
  assert.equal(segments.length, 180, 'starting on the 1st gives 180 whole months');
  assert.ok(segments.some((s) => s.ym === '2020-02' && s.observedDays === 29));
  const mid = cal.toDay(2016, 3, 15);
  const midSegments = cal.monthSegments(mid, cal.endDateFor(mid, 180));
  assert.equal(midSegments.length, 181, 'a mid-month start has partial first and last months');
  assert.equal(midSegments[0].observedDays + midSegments[180].observedDays, 31);
  assert.equal(cal.monthIndex(mid, mid), 1);
  assert.equal(cal.monthIndex(mid, cal.endDateFor(mid, 180) - 1), 181);
});

test('core: 予定の日も境界になり、境界は日付より後で最も早い日', () => {
  const start = cal.toDay(2020, 1, 30);
  const end = cal.endDateFor(start, 180);
  assert.equal(cal.nextBoundary(start, end, start), cal.toDay(2020, 2, 1));
  assert.equal(cal.nextBoundary(start, end, start, [start + 1]), start + 1);
  assert.equal(cal.nextBoundary(start, end, start, [start, start - 3]), cal.toDay(2020, 2, 1));
  assert.equal(cal.nextBoundary(start, end, end - 1), end);
  assert.throws(() => cal.nextBoundary(start, end, end), RangeError);
});

test('core: 満年齢', () => {
  const birth = cal.toDay(2000, 2, 29);
  assert.equal(cal.ageOn(birth, cal.toDay(2018, 2, 28)), 17);
  assert.equal(cal.ageOn(birth, cal.toDay(2018, 3, 1)), 18);
  assert.equal(cal.ageOn(birth, cal.toDay(2020, 2, 29)), 20);
});
