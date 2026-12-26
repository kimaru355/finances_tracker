/**
 * Dates follow Kenyan time (UTC+3, no daylight saving), the clock M-Pesa messages use,
 * so a payment stays in the same month wherever the phone happens to be.
 * A "day" is a 'YYYY-MM-DD' string.
 */
const OFFSET = 3 * 3_600_000;
export const DAY_MS = 86_400_000;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');

export const dayOf = (time: number): string => new Date(time + OFFSET).toISOString().slice(0, 10);
export const timeAt = (day: string, hour = 0, minute = 0): number =>
  Date.parse(`${day}T${pad(hour)}:${pad(minute)}:00Z`) - OFFSET;
export const addDays = (day: string, days: number): string => dayOf(timeAt(day) + days * DAY_MS);

/** Month is 0 to 11. */
export function monthOf(time: number): { year: number; month: number } {
  const date = new Date(time + OFFSET);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

export function shiftMonth(year: number, month: number, by: number) {
  const index = year * 12 + month + by;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

export function monthRange(year: number, month: number): [start: number, end: number] {
  const next = shiftMonth(year, month, 1);
  const start = (y: number, m: number) => timeAt(`${y}-${pad(m + 1)}-01`);
  return [start(year, month), start(next.year, next.month)];
}

export const monthName = (year: number, month: number, now = Date.now()) =>
  MONTHS[month] + (monthOf(now).year === year ? '' : ` ${year}`);

/** "28 Dec", with the year when it is not this one. */
export function shortDay(day: string, now?: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const year = now !== undefined && monthOf(now).year !== y ? ` ${y}` : '';
  return `${d} ${MONTHS[m - 1].slice(0, 3)}${year}`;
}

/** "Today", "Yesterday", "Friday 18 December". */
export function longDay(day: string, now = Date.now()): string {
  const today = dayOf(now);
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${weekday} ${d} ${MONTHS[m - 1]}${monthOf(now).year === y ? '' : ` ${y}`}`;
}

export function clock(time: number): string {
  const date = new Date(time + OFFSET);
  const hour = date.getUTCHours();
  return `${hour % 12 || 12}:${pad(date.getUTCMinutes())} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export const daysBetween = (from: string, to: string) => Math.round((timeAt(to) - timeAt(from)) / DAY_MS);
