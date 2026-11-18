// 暦（ARCHITECTURE D4）。日付は1970-01-01を0とする整数の日番号で持つ。
// グレゴリオ暦の日付と日番号の変換は整数の計算だけで行い、Date を使わない（D8）。

function assertInt(n, name) {
  if (!Number.isSafeInteger(n)) throw new TypeError(`${name} must be a safe integer: ${n}`);
}

export function isLeapYear(y) {
  assertInt(y, 'year');
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function daysInMonth(y, m) {
  assertInt(m, 'month');
  if (m < 1 || m > 12) throw new RangeError(`month out of range: ${m}`);
  return m === 2 && isLeapYear(y) ? 29 : MONTH_DAYS[m - 1];
}

// 年月日 → 日番号（days_from_civil の整数版）。
export function toDay(y, m, d) {
  assertInt(y, 'year');
  assertInt(d, 'day');
  if (d < 1 || d > daysInMonth(y, m)) throw new RangeError(`day out of range: ${y}-${m}-${d}`);
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

// 日番号 → { y, m, d }（civil_from_days の整数版）。
export function fromDay(day) {
  assertInt(day, 'day number');
  const z = day + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return { y, m, d };
}

function pad(n, width) {
  return String(n).padStart(width, '0');
}

export function toIso(day) {
  const { y, m, d } = fromDay(day);
  return `${pad(y, 4)}-${pad(m, 2)}-${pad(d, 2)}`;
}

export function parseIso(text) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text));
  if (!match) throw new RangeError(`not a YYYY-MM-DD date: ${text}`);
  return toDay(Number(match[1]), Number(match[2]), Number(match[3]));
}

// 暦月の名前 'YYYY-MM'。
export function ym(day) {
  const { y, m } = fromDay(day);
  return `${pad(y, 4)}-${pad(m, 2)}`;
}

export function monthStart(day) {
  const { y, m } = fromDay(day);
  return toDay(y, m, 1);
}

export function nextMonthStart(day) {
  const { y, m } = fromDay(day);
  return m === 12 ? toDay(y + 1, 1, 1) : toDay(y, m + 1, 1);
}

export function daysInMonthOf(day) {
  const { y, m } = fromDay(day);
  return daysInMonth(y, m);
}

// n か月後の同じ日。その月にその日がなければ翌月1日（D4）。
export function addMonths(day, n) {
  assertInt(n, 'months');
  const { y, m, d } = fromDay(day);
  const index = y * 12 + (m - 1) + n;
  const ty = Math.floor(index / 12);
  const tm = index - ty * 12 + 1;
  if (d <= daysInMonth(ty, tm)) return toDay(ty, tm, d);
  return tm === 12 ? toDay(ty + 1, 1, 1) : toDay(ty, tm + 1, 1);
}

// 観察の終わり（含まない）。startDate から periodMonths か月後（D4）。
export function endDateFor(startDay, periodMonths) {
  assertInt(periodMonths, 'periodMonths');
  if (periodMonths < 1) throw new RangeError('periodMonths must be positive');
  return addMonths(startDay, periodMonths);
}

// 第k週は [startDay+7(k-1), startDay+7k)（6.1）。k は1から。
export function weekIndex(startDay, day) {
  assertInt(startDay, 'startDay');
  assertInt(day, 'day');
  if (day < startDay) throw new RangeError('day before the start');
  return Math.floor((day - startDay) / 7) + 1;
}

export function weekStart(startDay, k) {
  assertInt(k, 'week index');
  if (k < 1) throw new RangeError('week index starts at 1');
  return startDay + 7 * (k - 1);
}

export function nextWeekStart(startDay, day) {
  return weekStart(startDay, weekIndex(startDay, day) + 1);
}

// 観察の範囲 [startDay, endDay) の週の数（最後の端数週を含む）。
export function weekCount(startDay, endDay) {
  if (endDay <= startDay) return 0;
  return Math.floor((endDay - startDay + 6) / 7);
}

// 暦月の経過（デビュー月を1とする）。
export function monthIndex(startDay, day) {
  const a = fromDay(startDay);
  const b = fromDay(day);
  return (b.y * 12 + b.m) - (a.y * 12 + a.m) + 1;
}

// 次の暦の境界: 次の週の始まり、次の月の始まり、endDay と、追加の日（予定の日）のうち最も早い日（D4）。
// 追加の日は day より後のものだけを使う。
export function nextBoundary(startDay, endDay, day, extraDays = []) {
  if (day >= endDay) throw new RangeError('no boundary after the end');
  let to = Math.min(nextWeekStart(startDay, day), nextMonthStart(day), endDay);
  for (const extra of extraDays) {
    assertInt(extra, 'extra day');
    if (extra > day && extra < to) to = extra;
  }
  return to;
}

// [fromDay, toDay) を暦月ごとに分けた区間（観察した日数と、その暦月の日数）。
export function monthSegments(fromDayNumber, toDayNumber) {
  const segments = [];
  let cur = fromDayNumber;
  while (cur < toDayNumber) {
    const next = Math.min(nextMonthStart(cur), toDayNumber);
    segments.push({ ym: ym(cur), from: cur, to: next, observedDays: next - cur, monthDays: daysInMonthOf(cur) });
    cur = next;
  }
  return segments;
}

// 満年齢。誕生日がない年（2月29日生まれの平年）は3月1日に1つ上がる。
export function ageOn(birthDay, day) {
  const b = fromDay(birthDay);
  const t = fromDay(day);
  let age = t.y - b.y;
  if (t.m < b.m || (t.m === b.m && t.d < b.d)) age -= 1;
  return age;
}
